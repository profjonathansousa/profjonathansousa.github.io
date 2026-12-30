/* Testes da Fase 9A (infraestrutura) e 9B (prioridades online).
 *
 *     node scripts/teste_sync.js
 *
 * NAO TOCAM A REDE E NAO TOCAM O REPOSITORIO. O Supabase e um servidor de
 * mentira que roda dentro do processo — e que EMULA O GATILHO DO RELOGIO
 * (cron_estado_relogio): um upsert com `em` que nao seja estritamente mais novo
 * e descartado em silencio, exatamente como o Postgres faz. Sem isso o teste
 * provaria o cliente contra um servidor complacente, que e nao provar nada.
 *
 * O CODIGO TESTADO E O QUE VAI PARA O AR: os arquivos reais sao lidos do
 * index.html, na ordem em que ele os declara, e avaliados num contexto do vm —
 * mesmo desenho do teste_hoje.js.
 *
 * O QUE ESTE TESTE NAO ALCANCA, e esta dito de proposito:
 *   · isolamento entre usuarios (RLS) e regra do Postgres, nao do JavaScript.
 *     Prova-se contra o banco, com SQL. Ver o relatorio da Fase 9A no README.
 *   · a integridade do CONTAS_CASA, pela mesma razao.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const RAIZ = path.dirname(__dirname);
const HTML = fs.readFileSync(path.join(RAIZ, "Cronograma", "index.html"), "utf8");
const CAMINHOS = (HTML.match(/<script[^>]*\ssrc="[^"]+"[^>]*><\/script>/g) || [])
  .map(t => t.match(/src="([^"]+)"/)[1]).map(s => s.split("?")[0]);
const FONTE = CAMINHOS
  .map(src => fs.readFileSync(path.join(RAIZ, "Cronograma", src), "utf8"))
  .join("\n") + "\n;globalThis.__const = {DIAS, SINCRONIA, SYNC_FILA_KEY, SYNC_CACHE_KEY, SYNC_MARCA_KEY, SYNC_MARCA_REG_KEY, SYNC_LIGADO_KEY, SYNC_SESSAO_KEY, dateKey, monthKey, now, TOEFL_FASES, TOEFL_GUIA, ROTEIRO, ROTEIRO_ANTERIOR};\n;globalThis.__checks = function(){ return checks; };";

/* O 20-regras.js entra nos guardas de lista desde a 9E: o funil do TOEFL
   (marcarGuia) mora la, e um guarda que so varresse o 30-render.js diria que o
   dominio nao esta conectado. */
const regrasSrc = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "20-regras.js"), "utf8");

let falhas = [];
function ok(cond, nome, detalhe) {
  console.log((cond ? "  PASSA  " : "  FALHA  ") + nome +
    (!cond && detalhe !== undefined ? "  <- " + JSON.stringify(detalhe) : ""));
  if (!cond) falhas.push(nome);
}

/* ================= O SUPABASE DE MENTIRA =================
   Uma tabela em memoria, compartilhada por todos os aparelhos do teste — que e
   exatamente o que o Postgres e para eles. */
function criarServidor() {
  const srv = {
    linhas: [],            /* cron_estado */
    donos: ["dono-1"],     /* cron_dono */
    seq: 0,
    falhar: false,         /* simula rede fora */
    assinantes: [],        /* callbacks do Realtime */
    recusados: 0,          /* upserts descartados pelo gatilho */
    escritas: 0,
    registros: [],         /* cron_registro */
    repetidos: 0,          /* inserts de registro que bateram na chave primaria */
    base: []               /* cron_estrutura_base: so leitura para o aplicativo */
  };
  srv.chave = (l) => l.dono + "|" + l.dominio + "|" + l.chave;

  /* O GATILHO. Espelha cron_estado_relogio: em <= old.em -> descarta. */
  srv.upsert = function (linha) {
    if (srv.falhar) throw new Error("sem rede");
    const k = srv.chave(linha);
    const atual = srv.linhas.find(x => srv.chave(x) === k);
    if (atual && String(linha.em) <= String(atual.em)) { srv.recusados++; return {ok: true}; }
    srv.seq++;
    const nova = Object.assign({}, linha,
      {servidor_em: new Date(Date.UTC(2030, 0, 1) + srv.seq * 1000).toISOString()});
    if (atual) Object.assign(atual, nova); else srv.linhas.push(nova);
    srv.escritas++;
    const entregue = atual || nova;
    srv.assinantes.forEach(a => {
      if (a.tabela !== "cron_estado") return;
      try { a.fn({new: JSON.parse(JSON.stringify(entregue))}); } catch (e) {}
    });
    return {ok: true};
  };
  /* cron_registro: SO CRESCE. A chave primaria e (dono, id), e o id e o do
     toque. O `ignoreDuplicates` do cliente vira ON CONFLICT DO NOTHING: mandar
     a mesma linha de novo e silencio, e nao erro — sem isso uma drenagem que
     caiu no meio travaria a fila para sempre no mesmo item. E NAO HA UPDATE:
     o grant da tabela e `select, insert`, entao reescrever linha de historico
     nem sequer e uma possibilidade. */
  srv.inserirRegistro = function (linha) {
    if (srv.falhar) throw new Error("sem rede");
    const k = linha.dono + "|" + linha.id;
    if (srv.registros.some(x => x.dono + "|" + x.id === k)) { srv.repetidos++; return {ok: true}; }
    srv.seq++;
    const nova = Object.assign({}, linha,
      {servidor_em: new Date(Date.UTC(2030, 0, 1) + srv.seq * 1000).toISOString()});
    srv.registros.push(nova);
    srv.escritas++;
    srv.assinantes.forEach(a => {
      if (a.tabela !== "cron_registro") return;
      try { a.fn({new: JSON.parse(JSON.stringify(nova))}); } catch (e) {}
    });
    return {ok: true};
  };
  return srv;
}

/* O cliente: so o que o 15-sync.js realmente usa. Cada metodo devolve o proprio
   construtor de consulta, e o `then` no fim o torna aguardavel. */
function criarCliente(srv, uid) {
  function consulta(tabela) {
    const f = {tabela, filtros: [], _limite: null, _de: 0, _ate: 1e9};
    f.select = () => f;
    f.eq = (c, v) => { f.filtros.push([c, "eq", v]); return f; };
    f.in = (c, v) => { f.filtros.push([c, "in", v]); return f; };
    f.gte = (c, v) => { f.filtros.push([c, "gte", v]); return f; };
    f.order = () => f;
    f.limit = (n) => { f._limite = n; return f; };
    f.range = (a, b) => { f._de = a; f._ate = b; return f; };
    f.upsert = (linha, opts) => {
      const p = {};
      p.then = (res, rej) => {
        try {
          if (f.tabela === "cron_registro") {
            /* O 15-sync.js TEM de pedir ON CONFLICT DO NOTHING aqui: a tabela
               nao da UPDATE ao aplicativo. Um upsert de verdade seria negado
               pelo Postgres, e o teste passaria contra um servidor mais
               permissivo do que o real. */
            if (!opts || opts.ignoreDuplicates !== true || opts.onConflict !== "dono,id") {
              throw new Error("cron_registro so aceita insert com ON CONFLICT DO NOTHING");
            }
            srv.inserirRegistro(linha);
          } else {
            srv.upsert(linha);
          }
          return Promise.resolve({error: null}).then(res, rej);
        }
        catch (e) { return Promise.resolve({error: {message: e.message}}).then(res, rej); }
      };
      return p;
    };
    f.then = (res, rej) => {
      let out;
      try {
        if (srv.falhar) throw new Error("sem rede");
        if (f.tabela === "cron_dono") {
          out = srv.donos.filter(d => d === uid).map(d => ({uid: d}));
        } else {
          /* A BASE TEM TABELA PROPRIA (30/10/2026). Ate aqui nenhum teste lia a
             base pela rede, e a consulta dela caia nas linhas do cron_estado. */
          const fonte = f.tabela === "cron_registro" ? srv.registros
                      : f.tabela === "cron_estrutura_base" ? srv.base : srv.linhas;
          out = fonte.filter(l => f.filtros.every(([c, op, v]) =>
            op === "eq" ? l[c] === v : op === "in" ? v.indexOf(l[c]) >= 0 : String(l[c]) >= String(v)));
          out = out.slice(f._de, f._ate + 1);
        }
        if (f._limite) out = out.slice(0, f._limite);
      } catch (e) {
        return Promise.resolve({data: null, error: {message: e.message}}).then(res, rej);
      }
      return Promise.resolve({data: JSON.parse(JSON.stringify(out)), error: null}).then(res, rej);
    };
    return f;
  }
  return {
    from: consulta,
    removeChannel() {},
    channel() {
      /* UM canal, VARIOS .on — um por tabela, como o Realtime de verdade. Guardar
         so o ultimo callback (era o que este falso fazia) faria o teste do
         registro passar e o do estado sumir, sem ninguem perceber. */
      const c = {_ons: []};
      c.on = (_t, o, fn) => { c._ons.push({tabela: o && o.table, fn}); return c; };
      c.subscribe = (cb) => {
        c._ons.forEach(x => srv.assinantes.push({tabela: x.tabela, fn: x.fn}));
        if (cb) cb("SUBSCRIBED");
        return c;
      };
      return c;
    },
    auth: {
      getSession: () => Promise.resolve({data: {session: {user: {id: uid}}}}),
      signInWithPassword: () => Promise.resolve({error: null}),
      signOut: (o) => { (srv.saidas = srv.saidas || []).push((o && o.scope) || "global"); return Promise.resolve({}); }
    }
  };
}

function criarAparelho(nome, srv, opcoes) {
  opcoes = opcoes || {};
  const uid = opcoes.uid || "dono-1";
  const armazem = Object.assign({
    "cron:aparelho": JSON.stringify(nome),
    "cron:sync-ligado": JSON.stringify(opcoes.ligado !== false)
  }, opcoes.storage || {});
  /* `length` e `key(i)` NAO sao enfeite: o coletarDados() do backup varre o
     armazenamento por indice, e sem eles ele percorreria zero chaves — o teste
     do backup passaria por vacuidade, provando nada. */
  const localStorage = {
    getItem: (k) => (k in armazem ? armazem[k] : null),
    setItem: (k, v) => { armazem[k] = String(v); },
    removeItem: (k) => { delete armazem[k]; },
    key: (i) => Object.keys(armazem)[i] ?? null,
    get length() { return Object.keys(armazem).length; },
    clear: () => { for (const k of Object.keys(armazem)) delete armazem[k]; }
  };
  const noFalso = () => ({
    innerHTML: "", hidden: false, value: "", open: false, isContentEditable: false,
    tagName: "DIV", classList: {add(){}, remove(){}, toggle(){}, contains: () => false},
    appendChild(){}, setAttribute(){}, removeAttribute(){}, addEventListener(){},
    querySelector: () => null, querySelectorAll: () => [], focus(){}, blur(){}, remove(){}
  });
  const nos = {};
  /* Quem escuta a janela e o documento, para o teste poder tocar na tela: ver __evento. */
  const ouvintes = {};
  const escutar = (t, f) => { (ouvintes[t] = ouvintes[t] || []).push(f); };
  const document = {
    getElementById: (id) => (nos[id] = nos[id] || noFalso()),
    querySelector: () => null, querySelectorAll: () => [],
    addEventListener: escutar, removeEventListener(){},
    createElement: () => noFalso(), head: noFalso(),
    body: noFalso(), documentElement: noFalso(),
    visibilityState: opcoes.escondido ? "hidden" : "visible", activeElement: null
  };
  const ctx = {
    localStorage, document, console,
    window: {addEventListener: escutar, location: {href: "", reload(){}}},
    navigator: {userAgent: "node", onLine: true, maxTouchPoints: opcoes.toque ? 5 : 0},
    location: {href: "", replace(){}, reload(){}, pathname: "/Cronograma/"},
    setTimeout: (f) => 0, clearTimeout(){}, setInterval: () => 0, clearInterval(){},
    fetch: () => Promise.reject(new Error("sem rede no teste")),
    alert(){}, confirm: () => true, prompt: () => ctx.__prompt || null,
    Promise, Date, Math, JSON, String, Number, Object, Array, Boolean, RegExp,
    Error, isFinite, isNaN, TextEncoder, btoa: (s) => Buffer.from(s, "binary").toString("base64"),
    atob: (s) => Buffer.from(s, "base64").toString("binary")
  };
  /* RELOGIO CONGELAVEL — new Date() E Date.now() ao mesmo tempo. Congelar so
     o Date.now() faria o caller ler o relogio real e o instanteDoToque ler o
     congelado: a divergencia medida seria artefato da instrumentacao, e nao o
     mecanismo. Com os dois de acordo, sobra so o que se quer medir — o
     desempate do relogio monotonico quando duas acoes caem no mesmo ms. */
  let congelado = null;
  class DataFalsa extends Date {
    constructor(...a){ if(!a.length && congelado !== null) super(congelado); else super(...a); }
    static now(){ return congelado !== null ? congelado : Date.now(); }
  }
  ctx.Date = DataFalsa;
  ctx.__congelar = (ms) => { congelado = ms; };
  ctx.__descongelar = () => { congelado = null; };
  ctx.window.localStorage = localStorage;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(FONTE, ctx, {filename: "cronograma"});
  Object.assign(ctx, ctx.__const || {});
  ctx.__armazem = armazem;
  ctx.__uid = uid;
  ctx.__prompt = null;
  ctx.__evento = (t) => { (ouvintes[t] || []).slice().forEach(f => f({type: t})); return ctx; };
  /* Injeta a sessao ja pronta: o SDK nao e carregado, porque o que se quer testar e a
     logica, e nao a biblioteca. */
  ctx.__conectar = function () {
    ctx.SYNC_CLI = criarCliente(srv, uid);
    ctx.SYNC_DONO = uid;
    return ctx;
  };
  return ctx;
}

const P = (v) => Promise.resolve(v);
async function principal() {

console.log("\n=== 1. Carrega, e nao liga nada por conta propria ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv, {ligado: false});
  ok(typeof A.SYNC === "object", "SYNC existe depois do carregamento");
  ok(typeof A.SYNC.salvarAlteracao === "function", "salvarAlteracao existe");
  ok(A.SYNC.ligado() === false, "sem cron:sync-ligado, a sincronia esta DESLIGADA");
  const r = await A.SYNC.iniciar();
  ok(r.ligado === false && /desligado/.test(r.motivo),
     "e iniciar() devolve na primeira linha", r);
  ok(srv.escritas === 0 && srv.linhas.length === 0,
     "nada foi escrito no servidor por carregar a pagina");
  /* 9G: o GitHub saiu dos DOIS lados — subida na 9G-2, descida na 9G-3. */
  ok(typeof A.enviarToques === "undefined" && typeof A.gravarNoGitHub === "undefined" &&
     typeof A.enfileirarToque === "undefined" && typeof A.getToques === "undefined",
     "13. a subida para o GitHub nao existe mais");
  ok(typeof A.buscarEstado === "undefined",
     "    e a descida tambem nao: o buscarEstado saiu na 9G-3");
  ["aplicarPrioridadesDoEstado", "aplicarMetasDoEstado", "aplicarEventosDoEstado",
   "aplicarRetomadasDoEstado", "aplicarTriagemDoEstado", "aplicarToeflDoEstado"
  ].forEach(function (f) {
    ok(typeof A[f] === "undefined", "    nem o " + f);
  });
  /* O QUE PROVA QUE A LEITURA SUMIU, e nao so o nome: o unico fetch que o
     aparelho ainda faz no repositorio e o do entrada.json (estrutura) e o do
     00-config.js (versao). O estado.json nao e pedido por ninguem. */
  const nucleoSrc = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  const appSrc    = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "40-app.js"), "utf8");
  const semCom = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const alvos = ((semCom(nucleoSrc) + semCom(appSrc) +
                  semCom(fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8")) +
                  semCom(regrasSrc)).match(/fetch\(\s*"([^"?]+)/g) || [])
                .map(x => x.replace(/^fetch\(\s*"/, "")).sort();
  ok(alvos.indexOf("estado.json") < 0,
     "    e nenhum arquivo do aparelho faz fetch de estado.json", alvos);
  ok(alvos.indexOf("entrada.json") > -1,
     "    o entrada.json (ESTRUTURA) continua sendo buscado", alvos);
}

console.log("\n=== 2. O relogio: quem vence, quem nao vence, e o empate ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const S = A.SYNC;
  ok(S.venceRemoto("2026-01-01T00:00:00.000Z", "2026-06-01T00:00:00.000Z") === true,
     "1. remoto mais novo vence local antigo");
  ok(S.venceRemoto("2026-06-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z") === false,
     "2. remoto antigo NAO vence local mais novo");
  ok(S.venceRemoto("2026-06-01T00:00:00.000Z", "2026-06-01T00:00:00.000Z") === false,
     "3. empate fica como esta");
  ok(S.venceRemoto("", "2026-01-01T00:00:00.000Z") === true, "   sem local, remoto entra");
  ok(S.venceRemoto("2026-01-01T00:00:00.000Z", "") === false, "   sem instante nao vence nada");

  /* Agora contra o cache de verdade, e nao so a funcao pura. */
  S.salvarAlteracao("toefl", "t1", {feito: true}, {em: "2026-06-01T00:00:00.000Z"});
  const velho = S.aplicarRemoto({dono: "dono-1", dominio: "toefl", chave: "t1",
    valor: {feito: false}, em: "2026-01-01T00:00:00.000Z", aparelho: "celular",
    servidor_em: "2030-01-01T00:00:10.000Z"});
  ok(velho.aplicou === false && /mais novo/.test(velho.motivo),
     "   linha antiga nao sobrescreve o cache mais novo", velho);
  const novo = S.aplicarRemoto({dono: "dono-1", dominio: "toefl", chave: "t1",
    valor: {feito: false}, em: "2026-12-01T00:00:00.000Z", aparelho: "celular",
    servidor_em: "2030-01-01T00:00:20.000Z"});
  ok(novo.aplicou === true, "   linha mais nova entra", novo);
}

console.log("\n=== 3. Eco proprio e ausencia de toque ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const S = A.SYNC;
  const it = S.salvarAlteracao("meta", "2026-09/m1", {done: true});
  /* Medido DEPOIS da escrita propria: prova-se que RECEBER nao acrescenta a
     fila, e nao que a fila esteja vazia. */
  const antesToques = A.SYNC.situacao().fila;
  const eco = S.aplicarRemoto({dono: "dono-1", dominio: "meta", chave: "2026-09/m1",
    valor: {done: true}, em: it.em, aparelho: "mac", servidor_em: "2030-01-01T00:00:30.000Z"});
  ok(eco.aplicou === false && /eco/.test(eco.motivo),
     "5. o proprio evento nao e reaplicado", eco);
  const deOutro = S.aplicarRemoto({dono: "dono-1", dominio: "meta", chave: "2026-09/m2",
    valor: {done: true}, em: "2027-01-01T00:00:00.000Z", aparelho: "celular",
    servidor_em: "2030-01-01T00:00:40.000Z"});
  ok(deOutro.aplicou === true, "   evento de outro aparelho e aplicado");
  ok(A.SYNC.situacao().fila === antesToques,
     "4. NADA foi enfileirado — receber nao e tocar", A.SYNC.situacao().fila);
  ok(S.aplicarRemoto({dono: "dono-2", dominio: "meta", chave: "x",
     valor: {}, em: "2027-01-01T00:00:00.000Z", aparelho: "estranho"}).aplicou === false,
     "   linha de outro dono e recusada antes de tocar o cache");
  ok(S.aplicarRemoto({dono: "dono-1", dominio: "inventado", chave: "x",
     valor: {}, em: "2027-01-01T00:00:00.000Z"}).aplicou === false,
     "   dominio fora dos onze e recusado");
}

console.log("\n=== 4. Offline: a fila guarda, persiste e espera ===");
{
  const srv = criarServidor();
  srv.falhar = true;
  const A = criarAparelho("mac", srv).__conectar();
  const S = A.SYNC;
  S.salvarAlteracao("triagem", "philjobs-1", {st: 2});
  S.salvarAlteracao("triagem", "philjobs-2", {st: 1});
  ok(S.situacao().fila === 2, "6. alteracao sem rede entra na fila", S.situacao().fila);
  ok(JSON.parse(A.__armazem["cron:sync-fila"]).length === 2,
     "7. e a fila esta no localStorage, nao so na memoria");
  const r = await S.drenarFila();
  ok(r.enviados === 0 && !!r.falha, "   drenar sem rede nao envia nada", r);
  ok(S.situacao().fila === 2, "9. falha de rede NAO perde a alteracao", S.situacao().fila);

  /* O aparelho fecha e reabre: a fila tem de sobreviver. */
  const B = criarAparelho("mac", srv, {storage: A.__armazem}).__conectar();
  ok(B.SYNC.situacao().fila === 2, "   e sobrevive a recarregar a pagina");

  srv.falhar = false;
  const r2 = await B.SYNC.drenarFila();
  ok(r2.enviados === 2, "8. a rede volta e a fila sobe", r2);
  ok(B.SYNC.situacao().fila === 0, "   e a fila so esvazia depois de confirmada");
  ok(srv.linhas.length === 2, "   as duas linhas chegaram ao servidor", srv.linhas.length);
}

console.log("\n=== 5. Persistencia parcial: o que falhou continua na fila ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const S = A.SYNC;
  S.salvarAlteracao("evento", "e1", {data: "2026-11-30"});
  await S.drenarFila();
  ok(S.situacao().fila === 0 && srv.linhas.length === 1, "primeira sobe e sai da fila");
  srv.falhar = true;
  S.salvarAlteracao("evento", "e2", {data: "2026-12-01"});
  await S.drenarFila();
  ok(S.situacao().fila === 1, "a segunda falha e FICA", S.situacao().fila);
  ok(JSON.parse(A.__armazem["cron:sync-fila"])[0].chave === "e2",
     "e a que ficou e exatamente a que falhou");
}

console.log("\n=== 6. Reconexao: recupera o que se perdeu, depois envia ===");
{
  const srv = criarServidor();
  const MAC = criarAparelho("mac", srv).__conectar();
  const CEL = criarAparelho("celular", srv).__conectar();

  /* O Mac decide duas coisas enquanto o celular esta fora. */
  MAC.SYNC.salvarAlteracao("retomada", "pipeline/a01", {ate: "2026-10-01"});
  MAC.SYNC.salvarAlteracao("prioridade", "2026-W37/p1", {t: "Lutero"});
  await MAC.SYNC.drenarFila();
  ok(srv.linhas.length === 2, "o Mac publicou duas decisoes", srv.linhas.length);

  /* O celular, offline, decidiu uma terceira. */
  srv.falhar = true;
  CEL.SYNC.salvarAlteracao("toefl", "t9", {feito: true});
  await CEL.SYNC.drenarFila();
  ok(CEL.SYNC.situacao().fila === 1, "o celular tem uma decisao presa na fila");
  ok(CEL.SYNC.situacao().marca === "", "e nunca recebeu nada");

  /* Volta. */
  srv.falhar = false;
  await CEL.SYNC.reconectar(true);
  const cache = JSON.parse(CEL.__armazem["cron:sync-cache"]);
  ok(!!cache["retomada␟pipeline/a01"] && !!cache["prioridade␟2026-W37/p1"],
     "10. a reconexao trouxe o que se perdeu", Object.keys(cache));
  ok(CEL.SYNC.situacao().fila === 0, "    e so entao subiu o que estava preso");
  ok(srv.linhas.length === 3, "    o servidor tem as tres", srv.linhas.length);
  ok(CEL.SYNC.situacao().marca !== "", "    e a marca de entrega avancou",
     CEL.SYNC.situacao().marca);

  /* Reconectar de novo nao pode duplicar nem regredir. */
  const marcaAntes = CEL.SYNC.situacao().marca;
  const d = await CEL.SYNC.buscarDelta();
  ok(d.lidas > 0 && d.aplicadas === 0,
     "    reler o mesmo trecho nao aplica nada de novo (idempotente)", d);
  ok(CEL.SYNC.situacao().marca >= marcaAntes, "    e a marca nunca anda para tras");
}

console.log("\n=== 7. Realtime: chega no outro aparelho, sem toque e sem volta ===");
{
  const srv = criarServidor();
  const MAC = criarAparelho("mac", srv).__conectar();
  const CEL = criarAparelho("celular", srv).__conectar();
  await CEL.SYNC.assinarMudancas();

  MAC.SYNC.salvarAlteracao("item", "pipeline/a01/a01-4", {st: 2});
  await MAC.SYNC.drenarFila();

  const cache = JSON.parse(CEL.__armazem["cron:sync-cache"]);
  ok(!!cache["item␟pipeline/a01/a01-4"], "o evento chegou ao celular pelo Realtime",
     Object.keys(cache));
  ok(cache["item␟pipeline/a01/a01-4"].valor.st === 2, "com o valor certo");
  ok(CEL.SYNC.situacao().fila === 0,
     "4. e nao enfileirou nada no celular — receber nao e tocar",
     CEL.SYNC.situacao().fila);
  ok(srv.escritas === 1, "   o servidor recebeu UMA escrita, nao um laco", srv.escritas);
}

console.log("\n=== 8. O gatilho do servidor recusa o atrasado ===");
{
  const srv = criarServidor();
  const MAC = criarAparelho("mac", srv).__conectar();
  const CEL = criarAparelho("celular", srv).__conectar();
  MAC.SYNC.salvarAlteracao("meta", "2026-09/m1", {t: "novo"}, {em: "2027-01-01T00:00:00.000Z"});
  await MAC.SYNC.drenarFila();
  /* O celular estava offline e decidiu ANTES; a fila dele so sobe agora. */
  CEL.SYNC.salvarAlteracao("meta", "2026-09/m1", {t: "velho"}, {em: "2026-01-01T00:00:00.000Z"});
  const r = await CEL.SYNC.drenarFila();
  ok(r.enviados === 1, "o atrasado sobe (o cliente nao adivinha)", r);
  ok(srv.recusados === 1, "mas o gatilho o RECUSA no servidor", srv.recusados);
  ok(srv.linhas[0].valor.t === "novo", "e o valor mais novo permanece", srv.linhas[0].valor);
  ok(CEL.SYNC.situacao().fila === 0, "e ele sai da fila: perdeu por ser velho, nao por falhar");
}

console.log("\n=== 9. Render seguro: nao destroi o que se esta digitando ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const S = A.SYNC;
  let desenhos = 0;
  A.renderTesteX = function () { desenhos++; };

  ok(S.podeRenderizar() === true, "sem foco em campo, pode desenhar");
  S.pedirRender(["renderTesteX"]);
  S.descarregarRender();
  ok(desenhos === 1, "e desenha", desenhos);

  A.document.activeElement = {isContentEditable: true, tagName: "DIV"};
  ok(S.editando() === true, "com o cursor num contenteditable, esta editando");
  ok(S.podeRenderizar() === false, "e NAO pode desenhar");
  S.pedirRender(["renderTesteX"]);
  const r = S.descarregarRender();
  ok(r.adiado === true && desenhos === 1, "o desenho fica ADIADO, nao perdido", r);

  A.document.activeElement = null;
  S.descarregarRender();
  ok(desenhos === 2, "e sai assim que o campo perde o foco", desenhos);

  /* Rajada: dez eventos, um desenho. */
  A.renderTesteY = function () { desenhos++; };
  for (let i = 0; i < 10; i++) S.pedirRender(["renderTesteY"]);
  S.descarregarRender();
  ok(desenhos === 3, "dez eventos seguidos viram UM desenho", desenhos);
  ok(S.descarregarRender().renderizados.length === 0, "e a fila de desenho esvazia");
}

console.log("\n=== 10. Compatibilidade: quebrar o Supabase nao quebra o app ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv);          /* sem __conectar: sem SDK */
  const S = A.SYNC;
  ok(S.pronto() === false, "sem sessao, a camada se declara nao-pronta");
  S.salvarAlteracao("rotina", "2026-09-06/seg-min", {feito: true});
  ok(S.situacao().fila === 1, "mas a decisao e guardada do mesmo jeito");
  const r = await S.drenarFila();
  ok(r.enviados === 0 && /sem sessão/.test(r.motivo), "e espera sessao para subir", r);
  ok(S.situacao().fila === 1, "sem perder nada");
  const c = await S.carregarEstado();
  ok(c.lidas === 0 && !!c.motivo, "carregarEstado sem sessao nao lanca", c);
  const d = await S.buscarDelta();
  ok(d.lidas === 0 && !!d.motivo, "buscarDelta sem sessao nao lanca", d);
  ok(A.SYNC.situacao().aparelho === "mac", "e a identidade do aparelho continua de pe");

  /* A conta autenticada que NAO e dona do Cronograma. */
  const B = criarAparelho("mac", srv, {uid: "dono-2"});
  B.SYNC_CLI = criarCliente(srv, "dono-2");
  B.SYNC_DONO = "dono-2";
  const sou = await B.SYNC.souDono();
  ok(sou === false, "11. conta autenticada fora da cron_dono nao e dona (lado cliente)");
  const souSim = await A.__conectar().SYNC.souDono();
  ok(souSim === true, "    e a conta da allowlist e");
}

console.log("\n=== 11. Guardas de escrita ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  let erro1 = null, erro2 = null;
  try { A.SYNC.salvarAlteracao("inventado", "x", {}); } catch (e) { erro1 = e.message; }
  try { A.SYNC.salvarAlteracao("meta", "", {}); } catch (e) { erro2 = e.message; }
  ok(/desconhecido/.test(erro1 || ""), "dominio fora dos onze e recusado antes da rede", erro1);
  ok(/sem chave/.test(erro2 || ""), "alteracao sem chave e recusada", erro2);
  ok(A.SYNC.situacao().fila === 0, "e nenhuma das duas sujou a fila");
  ok(A.SINCRONIA.DOMINIOS.length === 11, "os onze dominios do esquema estao declarados",
     A.SINCRONIA.DOMINIOS.length);
}

console.log("\n=== 12. O que continua local ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  A.SYNC.salvarAlteracao("toefl", "t1", {feito: true});
  await A.SYNC.drenarFila();
  const subiram = srv.linhas.map(l => l.dominio + "/" + l.chave).join(" ");
  ["cron:aparelho", "sync:token", "cron:contexto"].forEach(k => {
    ok(subiram.indexOf(k) < 0, k + " nao viajou");
  });
  ok(A.__armazem["cron:aparelho"] === '"mac"', "e cron:aparelho segue local e intacto");
  const cache = JSON.parse(A.__armazem["cron:sync-cache"]);
  ok(Object.keys(cache).length === 1 && !!cache["toefl␟t1"],
     "o cache guarda so o que passou pela camada", Object.keys(cache));
}

console.log("\n=== 13. Dominios AINDA nao conectados nao tocam o estado local ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  /* ESTA SECAO NASCEU NA 9A como "nenhum dominio foi conectado", e o seu
     sentido evoluiu a cada fase: prioridade (9B), meta (9C-2), evento (9C-3) e
     triagem (9D) passaram a escrever o proprio estado, de proposito. O que ela
     guarda agora e o COMPLEMENTO — os dominios que ainda NAO foram conectados
     continuam inertes, e a linha deles fica no cache esperando a fase que os
     conectar. Ela quebra na hora em que alguem conectar um deles sem passar
     por uma fase que o autorize. */
  const antes = {
    pipeline: A.__armazem["cron:pipeline"],
    toefl: A.__armazem["cron:toefl-guia"],
    triagem: A.__armazem["cron:triagem"],
    prio: A.__armazem["cron:prioridades:2026-W37"]
  };
  A.SINCRONIA.DOMINIOS.forEach((d, i) => {
    A.SYNC.aplicarRemoto({dono: "dono-1", dominio: d, chave: "k" + i, valor: {x: 1},
      em: "2027-01-01T00:00:0" + (i % 10) + ".000Z",
      aparelho: "celular", servidor_em: "2030-02-01T00:00:00.000Z"});
  });
  ok(A.__armazem["cron:pipeline"] === antes.pipeline, "cron:pipeline intacto");
  /* O toefl SAIU desta lista na 9E, junto com o item. */
  ok(A.__armazem["cron:toefl-guia"] !== antes.toefl,
     "cron:toefl-guia JA responde — conectado na 9E");
  /* A triagem SAIU desta lista na 9D: agora ela tem aplicador e escreve. */
  ok(A.__armazem["cron:triagem"] !== antes.triagem,
     "cron:triagem JA responde — conectada na 9D");
  ok(A.__armazem["cron:prioridades:2026-W37"] === antes.prio,
     "e a chave sem periodo nao vira prioridade (o aplicador exige AAAA-Wnn/id)");
  ok(Object.keys(JSON.parse(A.__armazem["cron:sync-cache"])).length === 11,
     "as onze linhas ficaram no cache, esperando 9B");
}

/* ================= FASE 9B — AS PRIORIDADES ONLINE =================
   Dois aparelhos de verdade contra o mesmo servidor de mentira. O que se prova
   aqui e o caminho inteiro: a acao da tela (addPrioridadeLivre, editPrioridade,
   togglePrioridadeFeita, delPrioridade) -> tocarPrioridade -> SYNC -> gatilho
   -> Realtime -> aplicarPrioridadeOnline -> cron:prioridades do outro. */
function parOnline(srv) {
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  return [A, B];
}
/* O estado que a TELA le, e nao o cache do SYNC: e ele que prova que o dominio
   foi mesmo conectado, e nao so que a linha chegou. */
const prioridades = (ap, sem) => ap.getPrio(sem || ap.semanaAtual);
const acharPrio = (ap, id, sem) => prioridades(ap, sem).filter(x => x.id === id)[0] || null;

console.log("\n=== 15. Criar no A aparece no B (9B) ===");
{
  const srv = criarServidor();
  const [A, B] = parOnline(srv);
  await B.SYNC.assinarMudancas();
  ok(prioridades(B).length === 0, "o celular comeca sem prioridade nenhuma");

  A.__prompt = "Reler o De servo arbitrio";
  A.addPrioridadeLivre();
  const criada = prioridades(A)[0];
  ok(!!criada && criada.t === "Reler o De servo arbitrio",
     "1. o Mac criou, e ela ja esta na tela dele (otimista)", criada && criada.t);
  await A.SYNC.drenarFila();

  const noCel = acharPrio(B, criada.id);
  ok(!!noCel, "   e chegou ao celular pelo Realtime", prioridades(B));
  ok(noCel && noCel.t === "Reler o De servo arbitrio" && noCel.tipo === "livre",
     "   com texto e tipo certos", noCel);
  ok(noCel && noCel.em === criada.em, "   e com o MESMO instante da decisao", noCel && noCel.em);
}

console.log("\n=== 16. Marcar, desmarcar, editar e excluir (9B) ===");
{
  const srv = criarServidor();
  const [A, B] = parOnline(srv);
  await B.SYNC.assinarMudancas();
  A.__prompt = "Fichar o Tratado Teologico-Politico";
  A.addPrioridadeLivre();
  const id = prioridades(A)[0].id;
  await A.SYNC.drenarFila();
  ok(!!acharPrio(B, id), "a prioridade existe nos dois");

  A.togglePrioridadeFeita(id);
  await A.SYNC.drenarFila();
  ok(acharPrio(A, id).feito_em === A.dateKey, "2. o Mac marcou", acharPrio(A, id).feito_em);
  ok(acharPrio(B, id).feito_em === A.dateKey,
     "   e o celular recebeu o feito_em com a DATA", acharPrio(B, id).feito_em);

  A.togglePrioridadeFeita(id);
  await A.SYNC.drenarFila();
  ok(acharPrio(A, id).feito_em === "", "3. o Mac desmarcou");
  ok(acharPrio(B, id).feito_em === "",
     "   e o celular recebeu feito_em vazio — nao a ausencia do campo",
     acharPrio(B, id));
  ok("feito_em" in acharPrio(B, id), "   o campo EXISTE e esta vazio");

  A.editPrioridade(id, "Fichar o TTP, capitulos 1 a 7");
  await A.SYNC.drenarFila();
  ok(acharPrio(B, id).t === "Fichar o TTP, capitulos 1 a 7",
     "4. edicao no Mac chega ao celular", acharPrio(B, id).t);

  A.delPrioridade(id);
  await A.SYNC.drenarFila();
  ok(acharPrio(A, id) === null, "5. o Mac apagou");
  ok(acharPrio(B, id) === null, "   e ela sumiu do celular tambem");
  const linha = srv.linhas.filter(l => l.dominio === "prioridade" && l.chave.indexOf(id) > 0)[0];
  ok(!!linha && linha.del === true,
     "   e a exclusao e LAPIDE no servidor, nao ausencia de linha", linha && linha.del);
}

console.log("\n=== 17. O caminho de volta: alteracao no B chega ao A (9B) ===");
{
  const srv = criarServidor();
  const [A, B] = parOnline(srv);
  await A.SYNC.assinarMudancas();
  B.__prompt = "Preparar a aula de Galatas";
  B.addPrioridadeLivre();
  const id = prioridades(B)[0].id;
  await B.SYNC.drenarFila();
  ok(!!acharPrio(A, id), "6. o celular criou e o Mac recebeu", prioridades(A));
  B.togglePrioridadeFeita(id);
  await B.SYNC.drenarFila();
  ok(acharPrio(A, id).feito_em === B.dateKey, "   e a marca tambem volta");
}

console.log("\n=== 18. Duas prioridades da mesma semana nao se atropelam (9B) ===");
{
  const srv = criarServidor();
  const [A, B] = parOnline(srv);
  await A.SYNC.assinarMudancas();
  await B.SYNC.assinarMudancas();

  A.__prompt = "Escrever a secao 2 do artigo";
  A.addPrioridadeLivre();
  const idA = prioridades(A)[0].id;
  await A.SYNC.drenarFila();

  B.__prompt = "Responder o parecer da revista";
  B.addPrioridadeLivre();
  const idB = prioridades(B).filter(x => x.id !== idA)[0].id;
  await B.SYNC.drenarFila();

  ok(idA !== idB, "sao duas prioridades distintas");
  ok(prioridades(A).length === 2 && prioridades(B).length === 2,
     "7. os dois aparelhos veem AS DUAS",
     {mac: prioridades(A).map(x => x.t), cel: prioridades(B).map(x => x.t)});
  ok(!!acharPrio(A, idB) && !!acharPrio(B, idA),
     "   e cada um recebeu a do outro sem perder a sua");

  /* A prova de que nao e snapshot de semana: cada uma e uma LINHA. */
  const chaves = srv.linhas.filter(l => l.dominio === "prioridade").map(l => l.chave);
  ok(chaves.length === 2 && chaves.every(k => k.indexOf(A.semanaAtual + "/") === 0),
     "   e o servidor tem DUAS linhas da semana, nao um retrato dela", chaves);

  /* Cada um edita a SUA: nenhuma edicao apaga a do outro. */
  A.editPrioridade(idA, "Escrever a secao 2 e a 3");
  await A.SYNC.drenarFila();
  B.editPrioridade(idB, "Responder o parecer ate sexta");
  await B.SYNC.drenarFila();
  ok(acharPrio(A, idA).t === "Escrever a secao 2 e a 3" &&
     acharPrio(A, idB).t === "Responder o parecer ate sexta",
     "   edicoes cruzadas convivem no Mac", prioridades(A).map(x => x.t));
  ok(acharPrio(B, idA).t === "Escrever a secao 2 e a 3" &&
     acharPrio(B, idB).t === "Responder o parecer ate sexta",
     "   e no celular", prioridades(B).map(x => x.t));
}

console.log("\n=== 19. Offline, reconexao e precedencia (9B) ===");
{
  const srv = criarServidor();
  const [A, B] = parOnline(srv);
  await B.SYNC.assinarMudancas();

  srv.falhar = true;
  A.__prompt = "Revisar o writing sample";
  A.addPrioridadeLivre();
  const id = prioridades(A)[0].id;
  await A.SYNC.drenarFila();
  ok(prioridades(A).length === 1, "8. sem rede, a prioridade existe na tela do Mac");
  ok(A.SYNC.situacao().fila === 1, "   e fica pendente na fila", A.SYNC.situacao().fila);
  ok(prioridades(B).length === 0, "   o celular ainda nao sabe de nada");

  srv.falhar = false;
  await A.SYNC.reconectar(true);
  ok(A.SYNC.situacao().fila === 0, "   a rede volta e a fila sobe");
  ok(!!acharPrio(B, id), "   e o celular recebe", prioridades(B));

  /* Enquanto o CELULAR esta fora, o Mac decide mais uma coisa. */
  const C = criarAparelho("ipad", srv, {storage: {}}).__conectar();
  await C.SYNC.reconectar(true);
  ok(!!acharPrio(C, id), "9. um aparelho que chega depois recupera pelo delta", prioridades(C));
  A.editPrioridade(id, "Revisar o writing sample e as cartas");
  await A.SYNC.drenarFila();
  await C.SYNC.reconectar(true);
  ok(acharPrio(C, id).t === "Revisar o writing sample e as cartas",
     "   e a reconexao traz o que mudou no intervalo", acharPrio(C, id).t);
}

console.log("\n=== 20. Receber nao gera envio, nem eco, nem toque (9B) ===");
{
  const srv = criarServidor();
  const [A, B] = parOnline(srv);
  await B.SYNC.assinarMudancas();

  A.__prompt = "Fechar o capitulo 3";
  A.addPrioridadeLivre();
  const id = prioridades(A)[0].id;
  await A.SYNC.drenarFila();

  ok(!!acharPrio(B, id), "a prioridade chegou ao celular");
  ok(B.SYNC.situacao().fila === 0,
     "10. e NAO enfileirou no celular — receber nao e tocar", B.SYNC.situacao().fila);
  ok(srv.escritas === 1, "    o servidor recebeu UMA escrita, nao um laco", srv.escritas);

  /* O proprio evento voltando: nao pode ser reaplicado. */
  const antes = JSON.stringify(prioridades(A));
  const r = A.SYNC.aplicarRemoto(srv.linhas[0]);
  ok(r.aplicou === false && /eco/.test(r.motivo), "    e o eco proprio e recusado no Mac", r);
  ok(JSON.stringify(prioridades(A)) === antes, "    sem mexer na lista dele");
}

console.log("\n=== 21. Prioridade antiga nao vence a mais nova (9B) ===");
{
  const srv = criarServidor();
  const [A, B] = parOnline(srv);
  A.__prompt = "Ler Ebeling";
  A.addPrioridadeLivre();
  const id = prioridades(A)[0].id;
  await A.SYNC.drenarFila();
  await B.SYNC.reconectar(true);
  B.editPrioridade(id, "Ler Ebeling — texto DEFINITIVO");
  await B.SYNC.drenarFila();

  /* Uma linha ANTIGA chega ao celular: nao pode desfazer o que ele acabou de
     escrever. Duas guardas a recusam — o cache do SYNC e o `em` do item. */
  const velha = {dono: "dono-1", dominio: "prioridade",
                 chave: A.semanaAtual + "/" + id,
                 valor: {tipo: "livre", painel: "", projId: "", t: "Ler Ebeling", feito_em: ""},
                 del: false, em: "2020-01-01T00:00:00.000Z", aparelho: "mac",
                 servidor_em: "2030-06-01T00:00:00.000Z"};
  const r = B.SYNC.aplicarRemoto(velha);
  ok(r.aplicou === false, "11. a linha antiga e recusada", r);
  ok(acharPrio(B, id).t === "Ler Ebeling — texto DEFINITIVO",
     "    e o texto mais novo permanece", acharPrio(B, id).t);

  /* E a mesma guarda, aplicada direto ao merge, sem passar pelo cache: e o que
     protege o caso em que o caminho LEGADO aplicou algo mais novo por fora. */
  const lista = B.getPrio(A.semanaAtual);
  const mudou = B.mesclarPrioridade(lista, id,
    {quando: "2020-01-01T00:00:00.000Z", t: "velho", tipo: "livre"});
  ok(mudou === false, "    e o mesclarPrioridade tambem a recusa sozinho");
  ok(B.mesclarPrioridade(lista, id,
    {quando: "2099-01-01T00:00:00.000Z", t: "futuro", tipo: "livre"}) === true,
    "    mas aceita a mais nova");
}

console.log("\n=== 22. O que a 9B NAO mudou ===");
{
  const srv = criarServidor();
  const [A] = parOnline(srv);

  /* 13. trilho e livre continuam com a semantica de sempre. */
  A.addPrioridadeTrilho("pipeline/a01");
  const t = prioridades(A).filter(x => x.tipo === "trilho")[0];
  ok(!!t && t.painel === "pipeline" && t.projId === "a01",
     "13. a prioridade de trilho guarda o ENDERECO, nao o texto da etapa", t);
  ok(!t.t || t.t.indexOf("etapa") < 0, "    o texto e o titulo do projeto, como sempre", t.t);
  A.addPrioridadeTrilho("pipeline/a01");
  ok(prioridades(A).filter(x => x.projId === "a01").length === 1,
     "    e a mesma peca nao entra duas vezes");
  A.__prompt = "uma livre";
  A.addPrioridadeLivre();
  const l = prioridades(A).filter(x => x.tipo === "livre")[0];
  ok(!!l && l.painel === "" && l.projId === "", "    a livre continua sem endereco", l);

  /* 12. o motor continua funcionando com as prioridades existentes. */
  const pr = A.prioridadesDoDia();
  ok(!!pr && Array.isArray(pr.manuais) && Array.isArray(pr.sugeridas),
     "12. prioridadesDoDia continua devolvendo manuais e sugeridas", Object.keys(pr));
  ok(pr.manuais.length === 2, "    e enxerga as duas que acabamos de criar", pr.manuais.length);
  ok(typeof A.renderHoje === "function" && (A.renderHoje(), true),
     "    e o Hoje desenha sem erro");

  /* 14. cron:checks passou a viajar na 9D.4 — e continua morando aqui. */
  A.toggleCheck("seg-min");
  await A.SYNC.drenarFila();
  const dominios = srv.linhas.map(l => l.dominio);
  ok(dominios.indexOf("rotina") >= 0,
     "14. marcar rotina virou dominio online na 9D.4", dominios);
  ok(!!A.__armazem["cron:checks:" + A.dateKey],
     "    e cron:checks continua sendo onde a marca mora no aparelho");
  ok(dominios.every(d => d === "prioridade" || d === "rotina"),
     "    e nenhum outro dominio foi conectado por tabela", dominios);

  /* 9G-2: a subida legada saiu. O ato continua produzindo UMA escrita online
     por operacao — DUAS, e nao tres: o segundo addPrioridadeTrilho e recusado
     por duplicata antes de tocar em nada, que e a semantica de sempre. */
  ok(srv.linhas.filter(l => l.dominio === "prioridade").length === 2,
     "    e cada operacao continua produzindo a sua escrita online",
     srv.linhas.filter(l => l.dominio === "prioridade").length);
  ok(typeof A.aplicarPrioridadesDoEstado === "undefined",
     "    e a descida pelo estado.json nao existe mais (9G-3)");
}

console.log("\n=== 23. Um escritor so, e uma implementacao de merge so (9B) ===");
{
  const fonte = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const nucleo = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  /* SO o tocarPrioridade escreve prioridade online. Se um dia alguem
     acrescentar um segundo escritor, este teste cai. */
  const escritores = (fonte.match(/SYNC\.salvarAlteracao\(\s*"prioridade"/g) || []).length;
  ok(escritores === 1, "ha UM unico ponto que escreve prioridade online", escritores);
  ok(/function tocarPrioridade[\s\S]{0,1400}SYNC\.salvarAlteracao\(\s*"prioridade"/.test(fonte),
     "e ele e o tocarPrioridade, por onde as cinco operacoes ja passavam");
  /* E UMA implementacao de merge. Enquanto houve duas descidas, isto provava
     que as duas usavam a mesma; com a legada aposentada na 9G-3, o que resta a
     provar e que o merge continua SEPARADO do aplicador — e o que o mantem
     testavel sem rede e impede que uma descida futura nasca com regra propria. */
  ok((nucleo.match(/function mesclarPrioridade/g) || []).length === 1,
     "ha UMA implementacao de merge");
  ok(!/function aplicarPrioridadesDoEstado/.test(nucleo),
     "o caminho legado (estado.json) saiu na 9G-3");
  ok(/aplicarPrioridadeOnline[\s\S]*?mesclarPrioridade/.test(nucleo),
     "e o caminho online a usa — nao ha logica de relogio paralela");
  /* O mesmo instante nos dois caminhos. */
  ok(/var iso = instanteISO\(\);[\s\S]{0,400}\{em: iso, del: d\.del\}/.test(fonte),
     "e o instante da decisao vem do relogio, e e o que sobe");
}

console.log("\n=== 24. A tela do estado online (9B) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv, {ligado: false});

  ok(typeof A.entrarSincronia === "function", "entrarSincronia existe");
  ok(typeof A.sairSincronia === "function", "sairSincronia existe");
  ok(typeof A.renderSincroniaOnline === "function", "renderSincroniaOnline existe");

  /* A camada tinha SYNC.entrar() desde a 9A e NADA a chamava: estava no ar e
     era inalcancavel de dentro do aplicativo. Num PWA de iPhone nao ha console. */
  const html = fs.readFileSync(path.join(RAIZ, "Cronograma", "index.html"), "utf8");
  ok(/id="sync-email"/.test(html) && /id="sync-senha"/.test(html),
     "e a tela tem os campos de e-mail e senha");
  ok(/onsubmit="entrarSincronia\(\); return false;"/.test(html) && /onclick="sairSincronia\(\)"/.test(html),
     "com o formulario e o Sair ligados aos handlers");
  ok(/type="password"[^>]*id="sync-senha"/.test(html), "a senha e campo de senha");
  ok(!/id="sync-token"/.test(html) && !/onclick="salvarToken\(\)"/.test(html),
     "e o bloco do token do GitHub SAIU na 9G-2");

  /* A frase muda com a situacao, e a diferenca entre "nao entrei" e "entrei com
     a conta errada" e o caso que a allowlist cron_dono cria. */
  A.renderSincroniaOnline();
  const alvo = A.document.getElementById("sync-online");
  ok(/fora da conta/i.test(alvo.textContent), "fora da conta: a tela diz isso", alvo.textContent);
  A.save(A.SYNC_LIGADO_KEY, true);
  A.renderSincroniaOnline();
  ok(/conectando/i.test(alvo.textContent),
     "na conta, antes de o servidor responder: conectando, e nao fora", alvo.textContent);
  A.SYNC_FORA = "dono";
  A.renderSincroniaOnline();
  ok(/não é dona/i.test(alvo.textContent),
     "conta sem Cronograma: a tela distingue de 'nao entrei'", alvo.textContent);
  A.SYNC_FORA = "";
  A.SYNC_SITUACAO = "pronto";
  A.renderSincroniaOnline();
  ok(/segundos/i.test(alvo.textContent), "ligada: diz o que passa a acontecer", alvo.textContent);
  A.SYNC_SITUACAO = "offline";
  A.renderSincroniaOnline();
  ok(/nada se perde/i.test(alvo.textContent),
     "offline: diz que nada se perde", alvo.textContent);
}

console.log("\n=== 25. A sessao NAO entra no backup exportado (9B) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  /* O coletarDados() varre TODA chave que comece com "cron:", excluindo so o
     que casa com /token/i. Uma sessao guardada em "cron:sync-sessao" — como
     estava ate aqui — iria para o .json que se baixa e as vezes se manda por
     e-mail, com JWT e refresh token dentro. */
  ok(A.SYNC_SESSAO_KEY === "sync:sessao",
     "a chave da sessao mora fora do prefixo cron:", A.SYNC_SESSAO_KEY);
  ok(A.SYNC_SESSAO_KEY.indexOf("cron:") !== 0, "e por isso o backup nao a alcanca");

  A.__armazem[A.SYNC_SESSAO_KEY] = JSON.stringify({access_token: "SEGREDO", refresh_token: "SEGREDO"});
  A.__armazem["sync:token"] = "github_pat_SEGREDO";
  A.SYNC.salvarAlteracao("prioridade", "2026-W37/p9", {t: "uma qualquer"});
  const backup = JSON.stringify(A.coletarDados());
  ok(backup.indexOf("SEGREDO") < 0, "nenhum segredo no backup exportado");
  ok(backup.indexOf("cron:sync-fila") > -1,
     "mas a fila vai — ela nao tem segredo e o backup deve preserva-la");
  ok(Object.keys(A.coletarDados()).length > 3,
     "e o backup nao esta vazio — a varredura de fato aconteceu",
     Object.keys(A.coletarDados()).length);

  const fonte = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "15-sync.js"), "utf8");
  ok(/storageKey:SYNC_SESSAO_KEY/.test(fonte),
     "e o cliente do Supabase usa essa chave, nao uma literal solta");
  ok(!/storageKey:\s*"cron:/.test(fonte), "nenhuma sessao guardada sob cron:");
}

console.log("\n=== 26. O relogio de Metas e Eventos (9C-0) ===");
{
  /* A DIVERGENCIA ERA REAL E FOI MEDIDA. Antes da 9C-0, tocarMeta/tocarEvento
     nao devolviam nada e cada caller carimbava o `em` com new Date(). No
     caminho feliz os dois relogios coincidem — por isso o defeito ficou
     invisivel. Mas o instanteDoToque() e MONOTONICO: na 2a acao de um mesmo
     milissegundo ele soma 1ms e o new Date() do caller nao acompanha.
     Medido no codigo de antes: 1a acao coincide, 2a diverge +1ms, 3a +2ms.
     Este bloco existe para que nao volte. */
  const srv = criarServidor();
  /* 9G-2: LIGADO. Este bloco media o `em` do dominio contra o `quando` do
     toque; o toque saiu, e o que resta para comparar e o item da fila do SYNC —
     que carrega o MESMO instante. A propriedade medida nao mudou. */
  const A = criarAparelho("mac", srv).__conectar();
  const ultimoToque = () => {
    const f = A.LS("cron:sync-fila", []) || []; return {quando: (f[f.length - 1] || {}).em};
  };

  const casos = [];
  function medir(nome, acao, lerEm) {
    const antes = A.SYNC.situacao().fila;
    acao();
    const t = ultimoToque();
    casos.push({nome, em: lerEm(), quando: t.quando, novos: A.SYNC.situacao().fila - antes});
    return casos[casos.length - 1];
  }

  A.addMeta();
  const mi = A.getMetas().length - 1;
  A.__congelar(1800000000000);
  const m1 = medir("editMeta 1a no ms",  () => A.editMeta(mi, "primeira"),  () => A.getMetas()[mi].em);
  const m2 = medir("editMeta 2a no ms",  () => A.editMeta(mi, "segunda"),   () => A.getMetas()[mi].em);
  const m3 = medir("toggleMeta 3a no ms",() => A.toggleMeta(mi),            () => A.getMetas()[mi].em);
  A.__descongelar();

  ok(m1.em === m1.quando, "4. o `em` da meta e o ISO que sobe online (1a no milissegundo)", m1);
  ok(m2.em === m2.quando, "   e continua sendo na 2a — onde o monotonico desempata", m2);
  ok(m3.em === m3.quando, "   e na 3a", m3);
  ok(m2.quando > m1.quando && m3.quando > m2.quando,
     "   os instantes avancam de verdade (o desempate aconteceu)",
     [m1.quando, m2.quando, m3.quando]);
  ok([m1, m2, m3].every(c => c.novos === 1),
     "11. cada operacao de meta gera EXATAMENTE uma escrita online", casos.map(c => c.novos));

  A.addEv();
  const eid = A.getEventos()[A.getEventos().length - 1].id;
  const achaEv = () => A.getEventos().filter(x => x.id === eid)[0];
  A.__congelar(1800000001000);
  const e1 = medir("editEv 1a no ms", () => A.editEv(eid, "uma data"),      () => achaEv().em);
  const e2 = medir("dateEv 2a no ms", () => A.dateEv(eid, "2027-04-01"),    () => achaEv().em);
  A.__descongelar();

  ok(e1.em === e1.quando, "9. o `em` do evento e o ISO que sobe online (1a no milissegundo)", e1);
  ok(e2.em === e2.quando, "   e continua sendo na 2a", e2);
  ok(e2.quando > e1.quando, "   com os instantes avancando", [e1.quando, e2.quando]);
  ok(e1.novos === 1 && e2.novos === 1,
     "11. cada operacao de evento gera EXATAMENTE um toque", [e1.novos, e2.novos]);

  /* trazerTodas era o pior caso: N metas com UM `agora` compartilhado. */
  const B = criarAparelho("celular", srv, {ligado: false});
  B.__armazem["cron:metas:2026-07"] = JSON.stringify([
    {id: "old1", t: "pendente um",  done: false, em: "2026-07-01T00:00:00.000Z"},
    {id: "old2", t: "pendente dois", done: false, em: "2026-07-01T00:00:00.000Z"}
  ]);
  B.__congelar(1800000002000);
  B.trazerTodas();
  B.__descongelar();
  const trazidas = B.getMetas(B.monthKey).filter(m => m.de === "2026-07");
  ok(trazidas.length === 2, "trazerTodas trouxe as duas", trazidas.length);
  /* 9G-2: sem fila de toques, o que prova o ponto e o proprio instante de cada
     meta — DISTINTOS entre si, que e a definicao de "nao um `agora`
     compartilhado". O relogio monotonico e quem os separa. */
  const instantes = trazidas.map(m => m.em);
  ok(instantes.every(e => !!e) && new Set(instantes).size === instantes.length,
     "e cada meta trazida ficou com o SEU instante, nao um `agora` compartilhado",
     trazidas.map(m => ({id: m.id, em: m.em})));
  ok(new Set(trazidas.map(m => m.em)).size === 2,
     "os dois `em` sao distintos — era aqui que o defeito mordia");
}

console.log("\n=== 27. Um escritor so para Meta e Evento (9C-0) ===");
{
  const fonte = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  ["meta", "evento", "prioridade"].forEach(function (d) {
    const n = (fonte.match(new RegExp('salvarAlteracao\\(\\s*"' + d + '"', "g")) || []).length;
    ok(n === 1, "10. ha UMA unica escrita online de \"" + d + "\" no codigo", n);
  });
  /* O BOTAO DO ACERVO SAIU NA 9G-3, e com ele as duas chamadas que este teste
     verificava. Ele existia para publicar no estado.json as metas e datas
     escritas antes de a sincronia existir; publicadas, e sem estado.json a
     alimentar, nao havia mais o que migrar. O que a secao guarda continua de
     pe pelas assercoes de "UMA unica escrita online" acima. */
  ok(!/function publicarAcervoUmaVez/.test(fonte) && !/function marcarLaForaLocal/.test(fonte) &&
     !/function renderAcervoEstado/.test(fonte),
     "    e o botao do acervo saiu inteiro do 30-render.js (9G-3)");
  /* O corpo do tocarMeta cresceu na 9C-2 (ganhou a escrita online), entao a
     verificacao passou a ser sobre o CONTRATO e nao sobre a proximidade das
     linhas: aceita quandoISO, repassa-o ao relogio, e devolve o iso. */
  const tocarM = fonte.split("function tocarMeta(")[1].split("\n}")[0];
  ok(/^mes, m, apagada, quandoISO\)/.test(tocarM), "    o funil da meta aceita quandoISO");
  ok(/instanteISO\(quandoISO\)/.test(tocarM), "    e o repassa ao relogio");
  ok(/return iso;/.test(tocarM), "    e DEVOLVE o instante que subiu");
  /* Mesmo motivo do tocarMeta acima: o corpo cresceu na 9C-3 (ganhou a escrita
     online), entao verifica-se o CONTRATO e nao a proximidade das linhas. */
  const tocarE = fonte.split("function tocarEvento(")[1].split("\n}")[0];
  /* O `opts` saiu na 9G-3: o unico chamador que o passava decidia pelo
     eventoJaSubiu(), que lia a fotografia do estado.json. O `quandoISO` fica —
     e por ele que as migracoes de uma vez por aparelho escrevem com piso. */
  ok(/^ev, apagado, quandoISO\)/.test(tocarE),
     "    o funil do evento aceita quandoISO, e o `opts` inerte saiu (9G-3)");
  ok(/instanteISO\(quandoISO\)/.test(tocarE), "    e o repassa ao relogio");
  ok(/return iso;/.test(tocarE), "    e DEVOLVE o instante que subiu");
  /* 4. NENHUM caminho novo de sincronia foi criado nesta etapa. */
  /* Esta lista cresce a cada dominio conectado — prioridade (9B), meta (9C-2),
     evento (9C-3) — e e atualizada de proposito a cada fase. O que ela guarda e
     que NENHUM dominio entre online sem uma fase que o autorize: os proximos
     (triagem, toefl, retomada, rotina, dispensa, item, estrutura_*) sao 9D. */
  const online = ((fonte + regrasSrc).match(/SYNC\.salvarAlteracao\(\s*"(\w+)"/g) || [])
    .map(x => x.match(/"(\w+)"/)[1]).filter((d, i, l) => l.indexOf(d) === i).sort();
  ok(JSON.stringify(online) === JSON.stringify(["dispensa", "evento", "item", "meta", "prioridade", "retomada", "rotina", "toefl", "triagem"]),
     "12. os nove dominios online (9B, 9C, 9D e o progresso da 9E)", online);
  ok(["estrutura_proj","estrutura_sub"]
       .every(d => online.indexOf(d) < 0),
     "    e nenhum dominio ainda nao autorizado foi antecipado", online);
}

console.log("\n=== 28. A vista da Revisao volta a se atualizar (9C-1) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();

  ok(typeof A.renderVistaRevisao === "function", "renderVistaRevisao existe");
  const nucleo = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  ok(/return \["renderHoje", "renderVistaRevisao"\]/.test(nucleo),
     "2. e o aplicador remoto de prioridade a pede");
  /* MENOR REPERCUSSAO CORRETA: renderSemana NAO entra. A auditoria dizia que a
     revisao morava nele; nao mora — a linha estava no setView. */
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  /* O CORPO VAI ATE O PRIMEIRO `}` NA COLUNA 0, e nao ate o proximo `function`:
     cortar no `function` seguinte atravessa para dentro do setView e captura
     106 linhas em vez de 90 — foi o que fez esta assercao falhar por engano na
     primeira escrita. */
  const corpoDe = (fonte, nome) => fonte.split("function " + nome + "(")[1].split("\n}")[0];
  const corpoSemana = corpoDe(render, "renderSemana");
  ok(!/getPrio|getMetas|getEventos|renderRevisao/.test(corpoSemana),
     "5. renderSemana nao depende de prioridade, meta nem evento — e por isso NAO foi acrescentado",
     corpoSemana.match(/getPrio|getMetas|getEventos|renderRevisao/g));
  ok(!/renderSemana/.test(corpoDe(nucleo, "aplicarPrioridadeOnline")),
     "   nenhum render extra foi introduzido");

  /* A view escondida nao e redesenhada; a visivel e. */
  const vista = A.document.getElementById("view-revisao");
  vista.hidden = true; vista.innerHTML = "";
  A.renderVistaRevisao();
  ok(vista.innerHTML === "", "com a aba escondida, nao redesenha (nada a atualizar)");
  vista.hidden = false;
  A.renderVistaRevisao();
  ok(/Revis/.test(vista.innerHTML), "com a aba na frente, redesenha", vista.innerHTML.slice(0, 40));

  /* O caminho inteiro: chega do Realtime e a vista muda. */
  const B = criarAparelho("celular", srv).__conectar();
  await A.SYNC.assinarMudancas();
  const vistaA = A.document.getElementById("view-revisao");
  vistaA.hidden = false; vistaA.innerHTML = "";
  B.__prompt = "prioridade vinda do celular";
  B.addPrioridadeLivre();
  await B.SYNC.drenarFila();
  A.SYNC.descarregarRender(true);
  ok(/prioridade vinda do celular/.test(vistaA.innerHTML),
     "1+2. alteracao remota com a aba Revisao aberta atualiza a tela",
     vistaA.innerHTML.slice(0, 80));
  ok(A.SYNC.situacao().fila === 0,
     "6. e continua sem escrever de volta: receber nao e tocar", A.SYNC.situacao().fila);
}

/* ================= FASE 9C-2 — AS METAS ONLINE ================= */
const metas    = (ap, mes) => ap.getMetas(mes || ap.monthKey);
const achaMeta = (ap, id, mes) => metas(ap, mes).filter(x => x.id === id)[0] || null;
/* addMeta nasce sem texto e NAO emite toque nenhum; o primeiro editMeta e que
   publica. Este atalho reproduz o gesto real da tela: criar e nomear. */
function criarMeta(ap, texto) {
  ap.addMeta();
  const i = ap.getMetas().length - 1;
  ap.editMeta(i, texto);
  return ap.getMetas()[i].id;
}

console.log("\n=== 29. Criar, editar, concluir, desconcluir, excluir (9C-2) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();

  const id = criarMeta(A, "Submeter o artigo do patriotismo");
  await A.SYNC.drenarFila();
  const noCel = achaMeta(B, id);
  ok(!!noCel, "1. criar no Mac chega ao celular", metas(B).map(m => m.t));
  ok(noCel && noCel.t === "Submeter o artigo do patriotismo", "   com o texto certo", noCel && noCel.t);
  ok(noCel && noCel.em === achaMeta(A, id).em, "   e com o MESMO instante da decisao");

  const i = A.getMetas().findIndex(m => m.id === id);
  A.editMeta(i, "Submeter o artigo ate sexta");
  await A.SYNC.drenarFila();
  ok(achaMeta(B, id).t === "Submeter o artigo ate sexta", "2. editar chega", achaMeta(B, id).t);

  A.toggleMeta(i);
  await A.SYNC.drenarFila();
  ok(achaMeta(A, id).done === true, "3. o Mac concluiu");
  ok(achaMeta(B, id).done === true, "   e o celular recebeu done=true");

  A.toggleMeta(i);
  await A.SYNC.drenarFila();
  ok(achaMeta(A, id).done === false, "4. o Mac desconcluiu");
  ok(achaMeta(B, id).done === false, "   e o celular recebeu done=false");

  A.delMeta(i);
  await A.SYNC.drenarFila();
  ok(achaMeta(A, id) === null, "5. o Mac apagou");
  ok(achaMeta(B, id) === null, "   e sumiu do celular");
  const linha = srv.linhas.filter(l => l.dominio === "meta" && l.chave.indexOf(id) > 0)[0];
  ok(!!linha && linha.del === true, "   e a exclusao e LAPIDE, nao ausencia de linha", linha && linha.del);
  ok(!!linha && linha.chave === A.monthKey + "/" + id,
     "   a chave e AAAA-MM/mid", linha && linha.chave);
}

console.log("\n=== 30. Duas metas do mesmo mes nao se atropelam (9C-2) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await A.SYNC.assinarMudancas();
  await B.SYNC.assinarMudancas();

  const idA = criarMeta(A, "Meta do Mac");
  await A.SYNC.drenarFila();
  const idB = criarMeta(B, "Meta do celular");
  await B.SYNC.drenarFila();

  ok(idA !== idB, "sao duas metas distintas");
  ok(!!achaMeta(A, idB) && !!achaMeta(B, idA),
     "6+7. cada aparelho recebeu a do outro sem perder a sua",
     {mac: metas(A).filter(m => m.t).map(m => m.t), cel: metas(B).filter(m => m.t).map(m => m.t)});

  const chaves = srv.linhas.filter(l => l.dominio === "meta").map(l => l.chave);
  ok(chaves.length === 2, "   o servidor tem DUAS linhas, nao um retrato do mes", chaves);

  A.editMeta(A.getMetas().findIndex(m => m.id === idA), "Meta do Mac, revisada");
  await A.SYNC.drenarFila();
  ok(achaMeta(B, idA).t === "Meta do Mac, revisada" && achaMeta(B, idB).t === "Meta do celular",
     "   editar uma nao encosta na outra", metas(B).filter(m => m.t).map(m => m.t));
}

console.log("\n=== 31. A mesma meta, dois aparelhos: vence o relogio (9C-2) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  const id = criarMeta(A, "disputada");
  await A.SYNC.drenarFila();
  await B.SYNC.reconectar(true);
  ok(!!achaMeta(B, id), "os dois conhecem a meta");

  B.editMeta(B.getMetas().findIndex(m => m.id === id), "versao do celular");
  await B.SYNC.drenarFila();
  ok(achaMeta(B, id).t === "versao do celular", "8. o celular escreveu por ultimo");

  /* Uma linha ANTIGA nao pode desfazer o que ele acabou de escrever. */
  const velha = {dono: "dono-1", dominio: "meta", chave: A.monthKey + "/" + id,
                 valor: {t: "versao antiga do mac", done: false, de: null},
                 del: false, em: "2020-01-01T00:00:00.000Z", aparelho: "mac",
                 servidor_em: "2030-06-01T00:00:00.000Z"};
  const r = B.SYNC.aplicarRemoto(velha);
  ok(r.aplicou === false, "9. a linha antiga e recusada", r);
  ok(achaMeta(B, id).t === "versao do celular", "   e o texto mais novo permanece");

  const lista = B.getMetas(A.monthKey);
  ok(B.mesclarMeta(lista, id, {quando: "2020-01-01T00:00:00.000Z", t: "velha"}) === false,
     "   e o mesclarMeta a recusa sozinho — a guarda do caminho legado");
  ok(B.mesclarMeta(lista, id, {quando: "2099-01-01T00:00:00.000Z", t: "futura"}) === true,
     "   mas aceita a mais nova");
}

console.log("\n=== 32. Receber nao gera eco nem toque (9C-2) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const id = criarMeta(A, "vinda do Mac");
  await A.SYNC.drenarFila();

  ok(!!achaMeta(B, id), "a meta chegou ao celular");
  ok(B.SYNC.situacao().fila === 0, "    nem enfileirou envio de volta");
  ok(srv.escritas === 1, "    o servidor recebeu UMA escrita, nao um laco", srv.escritas);
  const eco = A.SYNC.aplicarRemoto(srv.linhas[0]);
  ok(eco.aplicou === false && /eco/.test(eco.motivo), "    e o eco proprio e recusado no Mac", eco);
}

console.log("\n=== 33. Offline, fila e reconexao cruzada (9C-2) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  /* O MAC NAO ASSINA O CANAL — e o que "offline" quer dizer aqui. Com ele
     assinado, o Realtime do servidor de mentira entregaria a escrita do celular
     na hora e o cenario deixaria de existir: nao haveria nada para o delta
     recuperar, e o teste passaria provando outra coisa. */
  srv.falhar = true;
  const idA = criarMeta(A, "escrita do Mac, sem rede");
  await A.SYNC.drenarFila();
  ok(A.SYNC.situacao().fila === 1, "11. sem rede, a alteracao fica na fila", A.SYNC.situacao().fila);
  ok(!!achaMeta(A, idA), "    e existe na tela do Mac (otimista)");

  srv.falhar = false;
  const idB = criarMeta(B, "escrita do celular, com rede");
  await B.SYNC.drenarFila();
  ok(!achaMeta(A, idB), "    o Mac ainda nao sabe da meta do celular");

  await A.SYNC.reconectar(true);
  ok(!!achaMeta(A, idB), "13. o delta trouxe o que se perdeu na desconexao", metas(A).filter(m=>m.t).map(m=>m.t));
  ok(A.SYNC.situacao().fila === 0, "12. e so entao a fila subiu");
  ok(!!achaMeta(B, idA), "    e o celular recebeu a do Mac");
  ok(srv.linhas.filter(l => l.dominio === "meta").length === 2,
     "    nenhum estado foi perdido: as duas estao no servidor");
}

console.log("\n=== 34. trazerMeta e trazerTodas (9C-2) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv, {storage: {
    "cron:metas:2026-07": JSON.stringify([
      {id: "velha1", t: "pendente um",  done: false, em: "2026-07-01T00:00:00.000Z"},
      {id: "velha2", t: "pendente dois", done: false, em: "2026-07-01T00:00:00.000Z"}
    ])
  }}).__conectar();
  const B = criarAparelho("celular", srv, {storage: {
    "cron:metas:2026-07": JSON.stringify([
      {id: "velha1", t: "pendente um",  done: false, em: "2026-07-01T00:00:00.000Z"},
      {id: "velha2", t: "pendente dois", done: false, em: "2026-07-01T00:00:00.000Z"}
    ])
  }}).__conectar();
  await B.SYNC.assinarMudancas();

  A.trazerMeta(0);
  await A.SYNC.drenarFila();
  const linhas = srv.linhas.filter(l => l.dominio === "meta");
  const criada = linhas.filter(l => !l.del)[0];
  const lapide = linhas.filter(l => l.del)[0];
  ok(!!criada && criada.chave.indexOf(A.monthKey + "/") === 0,
     "14. trazerMeta CRIA no mes de destino", criada && criada.chave);
  ok(!!lapide && lapide.chave === "2026-07/velha1",
     "    e deixa LAPIDE no mes de origem", lapide && lapide.chave);
  ok(B.getMetas("2026-07").filter(m => m.id === "velha1").length === 0,
     "    o celular perdeu a da origem");
  ok(B.getMetas(A.monthKey).filter(m => m.de === "2026-07").length === 1,
     "    e ganhou a do destino", B.getMetas(A.monthKey).map(m => m.t));

  /* 15. Falha ENTRE as duas: a fila para na primeira e nada se perde. */
  const C = criarAparelho("ipad", srv, {storage: {
    "cron:metas:2026-08": JSON.stringify([
      {id: "v9", t: "outra pendente", done: false, em: "2026-08-01T00:00:00.000Z"}
    ])
  }}).__conectar();
  C.trazerMeta(C.pendencias().findIndex(o => o.meta.id === "v9"));
  ok(C.SYNC.situacao().fila === 2, "15. trazerMeta enfileira DUAS operacoes", C.SYNC.situacao().fila);
  srv.falhar = true;
  await C.SYNC.drenarFila();
  ok(C.SYNC.situacao().fila === 2, "    sem rede, as duas ficam — nada se perde");
  srv.falhar = false;
  await C.SYNC.drenarFila();
  ok(C.SYNC.situacao().fila === 0, "    e sobem juntas quando a rede volta");
  const daC = srv.linhas.filter(l => l.chave.indexOf("v9") > 0 || l.valor.t === "outra pendente");
  ok(daC.length === 2 && daC.some(l => l.del) && daC.some(l => !l.del),
     "    criacao e lapide, na ordem", daC.map(l => ({c: l.chave, del: l.del})));

  /* 16. trazerTodas com varias. */
  /* MES ANTERIOR AO CORRENTE, e nao o corrente: pendencias() varre k < monthKey.
     Metas do mes de hoje nao sao pendencias — sao as metas do mes. E o mes tem
     as suas proprias sementes (ROTEIRO/METAS_DEFAULT), entao a contagem e feita
     sobre AS TRES, e nao sobre o total de linhas do servidor. */
  const MESPEND = "2026-08";
  const D = criarAparelho("outro", srv, {storage: {
    ["cron:metas:" + MESPEND]: JSON.stringify([
      {id: "t1", t: "tres",   done: false, em: "2026-08-01T00:00:00.000Z"},
      {id: "t2", t: "quatro", done: false, em: "2026-08-01T00:00:00.000Z"},
      {id: "t3", t: "cinco",  done: false, em: "2026-08-01T00:00:00.000Z"}
    ])
  }}).__conectar();
  ok(D.pendencias().filter(o => ["t1","t2","t3"].indexOf(o.meta.id) >= 0).length === 3,
     "as tres estao pendentes antes de trazer");
  D.trazerTodas();
  await D.SYNC.drenarFila();
  const meus = ["tres", "quatro", "cinco"];
  const lapides = srv.linhas.filter(l => l.del && l.chave.indexOf(MESPEND + "/t") === 0);
  const criadas = srv.linhas.filter(l => !l.del && meus.indexOf(l.valor.t) >= 0
                                      && l.chave.indexOf(D.monthKey + "/") === 0);
  ok(lapides.length === 3 && criadas.length === 3,
     "16. trazerTodas com 3 metas produz 3 criacoes + 3 lapides",
     {lapides: lapides.length, criadas: criadas.length});
  /* TRAZER TODAS TRAZ TODAS, e a semente do ROTEIRO daquele mes e uma pendencia
     legitima como qualquer outra — metaEhSementeIntocada so vale para o acervo,
     nao para pendencias(). Entao a assercao e sobre AS MINHAS tres, e a
     propriedade do instante e verificada sobre o conjunto inteiro, que e onde
     ela realmente importa. */
  const trazidas = D.getMetas(D.monthKey).filter(m => m.de === MESPEND);
  ok(meus.every(t => trazidas.some(m => m.t === t)),
     "    as tres foram trazidas", trazidas.map(m => m.t));
  ok(trazidas.length >= 3, "    junto com as demais pendencias do mes", trazidas.length);
  const ems = trazidas.map(m => m.em);
  ok(new Set(ems).size === trazidas.length,
     "    e CADA UMA com o seu instante, sem repetir (a 9C-0 continua valendo)", ems);
  ok(D.getMetas(MESPEND).filter(m => ["t1","t2","t3"].indexOf(m.id) >= 0).length === 0,
     "    e sairam do mes de origem");
}

console.log("\n=== 35. O que a 9C-2 NAO mudou ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();

  /* 17. mes diferente nao mexe no mesAtivo. */
  const antesMes = A.mesAtivo;
  A.SYNC.aplicarRemoto({dono: "dono-1", dominio: "meta", chave: "2027-05/futura",
    valor: {t: "meta de maio de 2027", done: false, de: null}, del: false,
    em: "2027-01-01T00:00:00.000Z", aparelho: "celular", servidor_em: "2030-03-01T00:00:00.000Z"});
  ok(A.mesAtivo === antesMes, "17. meta de outro mes nao mexe no mesAtivo", A.mesAtivo);
  ok(A.getMetas("2027-05").filter(m => m.id === "futura").length === 1,
     "    mas foi gravada no mes dela", A.getMetas("2027-05").length);

  /* 18+19+20. Acervo, legado e online no mesmo ato. */
  const B = criarAparelho("celular", srv).__conectar();
  /* 9G-2: um caminho so. O ato produz UMA escrita online, e o instante dela e
     o mesmo que ficou na meta no aparelho. */
  const antesLinhas = srv.linhas.filter(l => l.dominio === "meta").length;
  const id = criarMeta(B, "uma meta qualquer");
  await B.SYNC.drenarFila();
  ok(srv.linhas.filter(l => l.dominio === "meta").length === antesLinhas + 1,
     "19+20. o ato produz UMA escrita online");
  const online = srv.linhas.filter(l => l.chave.indexOf(id) > 0)[0];
  const noAparelho = B.getMetas(B.monthKey).filter(m => m.id === id)[0];
  ok(!!noAparelho && noAparelho.em === online.em,
     "    com o MESMO instante no aparelho e online",
     {aparelho: noAparelho && noAparelho.em, online: online.em});
  ok(noAparelho.t === online.valor.t && !!noAparelho.done === !!online.valor.done,
     "    e o mesmo conteudo", {aparelho: noAparelho, online: online.valor});

  /* Eventos permanecem intocados. */
  const fonte = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const dominiosOnline = ((fonte + regrasSrc).match(/SYNC\.salvarAlteracao\(\s*"(\w+)"/g) || [])
    .map(x => x.match(/"(\w+)"/)[1]).filter((d, i, l) => l.indexOf(d) === i).sort();
  ok(JSON.stringify(dominiosOnline) === JSON.stringify(["dispensa", "evento", "item", "meta", "prioridade", "retomada", "rotina", "toefl", "triagem"]),
     "13. os tres da 9C, os quatro da 9D e os dois da 9E", dominiosOnline);
  const app = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "40-app.js"), "utf8");
  const assinados = (app.match(/assinarDominio\("(\w+)"/g) || []).map(x => x.match(/"(\w+)"/)[1]).sort();
  ok(JSON.stringify(assinados) === JSON.stringify(["dispensa", "estrutura_proj", "estrutura_sub", "evento", "item", "meta", "prioridade", "retomada", "rotina", "toefl", "triagem"]),  /* onze desde 19/11/2026: a estrutura ganhou aplicador */
     "    e os seis tem aplicador registrado", assinados);
}

console.log("\n=== 36. Um escritor e um merge, tambem para Meta (9C-2) ===");
{
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const nucleo = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  ok((render.match(/SYNC\.salvarAlteracao\(\s*"meta"/g) || []).length === 1,
     "18. ha UM unico ponto que escreve meta online");
  ok(/function tocarMeta[\s\S]{0,2200}SYNC\.salvarAlteracao\(\s*"meta"/.test(render),
     "    e ele e o tocarMeta, o funil por onde todas as operacoes passam");
  ok((render.match(/salvarAlteracao\(\s*"meta"/g) || []).length === 1,
     "    e continua havendo UM escrita online de meta (a 9C-0 nao regrediu)");
  ok((nucleo.match(/function mesclarMeta/g) || []).length === 1, "ha UMA implementacao de merge");
  ok(!/function aplicarMetasDoEstado/.test(nucleo), "o caminho legado saiu na 9G-3");
  ok(/aplicarMetaOnline[\s\S]*?mesclarMeta/.test(nucleo), "e o online a usa");
  /* Os renders minimos. */
  const corpo = nucleo.split("function aplicarMetaOnline(")[1].split("\n}")[0];
  ok(/renderMetas/.test(corpo) && /renderVistaRevisao/.test(corpo),
     "os renders da meta sao renderMetas e renderVistaRevisao");
  ok(!/renderSemana/.test(corpo), "e NAO renderSemana — ele nao le getMetas");
  ok(/todayIdx === 0/.test(corpo),
     "renderHoje so no domingo, o unico dia em que a revisao mora dentro dele");
}

/* ================= FASE 9C-3 — OS EVENTOS ONLINE ================= */
const eventos  = (ap) => ap.getEventos();
const achaEv   = (ap, id) => eventos(ap).filter(x => x.id === id)[0] || null;
/* addEv nasce sem nome e NAO emite toque; o primeiro editEv ou dateEv publica.
   Este atalho reproduz o gesto real da tela: criar e nomear. */
function criarEvento(ap, texto, data) {
  ap.addEv();
  const id = eventos(ap)[eventos(ap).length - 1].id;
  if (data) ap.dateEv(id, data);
  ap.editEv(id, texto);
  return id;
}

console.log("\n=== 37. Criar, editar, mover e excluir (9C-3) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();

  const id = criarEvento(A, "Defesa do pos-doc", "2027-03-10");
  await A.SYNC.drenarFila();
  const noCel = achaEv(B, id);
  ok(!!noCel, "A. criar no Mac chega ao celular", eventos(B).map(e => e.t));
  ok(noCel && noCel.t === "Defesa do pos-doc", "   com o titulo", noCel && noCel.t);
  ok(noCel && noCel.data === "2027-03-10", "   e com a data", noCel && noCel.data);
  ok(noCel && noCel.em === achaEv(A, id).em, "L. e com o MESMO instante da decisao");
  const linha = srv.linhas.filter(l => l.dominio === "evento")[0];
  ok(!!linha && linha.chave === id, "   a chave e o proprio id do evento", linha && linha.chave);

  A.editEv(id, "Defesa do pos-doc na UFRJ");
  await A.SYNC.drenarFila();
  ok(achaEv(B, id).t === "Defesa do pos-doc na UFRJ", "B. editar chega", achaEv(B, id).t);

  /* J. MOVER = editar a data. O id e estavel; nao ha criacao no destino nem
     lapide na origem, porque nao ha origem — e o mesmo evento, noutro dia. */
  A.dateEv(id, "2027-04-22");
  await A.SYNC.drenarFila();
  ok(achaEv(B, id).data === "2027-04-22", "J. mover a data chega", achaEv(B, id).data);
  ok(achaEv(B, id).id === id, "   e o evento continua sendo O MESMO (id estavel)");
  ok(srv.linhas.filter(l => l.dominio === "evento").length === 1,
     "   uma linha so: mover e edicao, nao criar+lapide",
     srv.linhas.filter(l => l.dominio === "evento").length);
  ok(achaEv(B, id).t === "Defesa do pos-doc na UFRJ", "   e o titulo sobreviveu a mudanca de data");

  A.delEv(id);
  await A.SYNC.drenarFila();
  ok(achaEv(A, id) === null, "E. o Mac apagou");
  ok(achaEv(B, id) === null, "   e sumiu do celular");
  const lap = srv.linhas.filter(l => l.dominio === "evento" && l.chave === id)[0];
  ok(!!lap && lap.del === true, "K. a exclusao e LAPIDE, nao ausencia de linha", lap && lap.del);
}

console.log("\n=== 38. Varios eventos, conflito e eco (9C-3) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await A.SYNC.assinarMudancas();
  await B.SYNC.assinarMudancas();

  const idA = criarEvento(A, "Banca de qualificacao", "2027-05-01");
  await A.SYNC.drenarFila();
  const idB = criarEvento(B, "Congresso da ANPOF", "2027-06-15");
  await B.SYNC.drenarFila();

  ok(idA !== idB, "F. sao dois eventos distintos");
  ok(!!achaEv(A, idB) && !!achaEv(B, idA),
     "   cada aparelho recebeu o do outro sem perder o seu",
     {mac: eventos(A).filter(e => e.t).map(e => e.t), cel: eventos(B).filter(e => e.t).map(e => e.t)});
  ok(srv.linhas.filter(l => l.dominio === "evento").length === 2,
     "   duas linhas no servidor, uma por evento");

  /* G. conflito: linha antiga nao vence a mais nova. */
  B.editEv(idA, "Banca de qualificacao — remarcada");
  await B.SYNC.drenarFila();
  const velha = {dono: "dono-1", dominio: "evento", chave: idA,
                 valor: {t: "Banca de qualificacao", data: "2027-05-01", priv: false},
                 del: false, em: "2020-01-01T00:00:00.000Z", aparelho: "mac",
                 servidor_em: "2030-06-01T00:00:00.000Z"};
  const r = B.SYNC.aplicarRemoto(velha);
  ok(r.aplicou === false, "G. a linha antiga e recusada", r);
  ok(achaEv(B, idA).t === "Banca de qualificacao — remarcada", "   e o texto mais novo permanece");
  const lista = B.getEventos();
  ok(B.mesclarEvento(lista, idA, {quando: "2020-01-01T00:00:00.000Z", data: "2020-01-01"}) === false,
     "   e o mesclarEvento a recusa sozinho — a guarda do caminho legado");
  ok(B.mesclarEvento(lista, idA, {quando: "2099-01-01T00:00:00.000Z", data: "2099-01-01"}) === true,
     "   mas aceita a mais nova");

  /* H. RECEBER NAO E TOCAR. A medicao cerca SO a recepcao, e sobre um evento
     NOVO que so o Mac tocou.

     POR QUE NAO SOBRE O `idA`, que os dois ja editaram: os relogios monotonicos
     sao POR APARELHO, e num teste as escritas caem todas no mesmo
     milissegundo. Medido: o `em` do celular e o da escrita seguinte do Mac
     saem IDENTICOS — e a regra e "empate fica como esta", entao a escrita do
     Mac perde. Isso e o LWW funcionando como desenhado, nao um defeito; mas
     amarrar a medicao do no-echo a essa corrida seria medir o relogio em vez de
     medir o eco. */
  const filaB = B.SYNC.situacao().fila;
  const idNovo = criarEvento(A, "Aula inaugural", "2027-08-01");
  await A.SYNC.drenarFila();
  ok(!!achaEv(B, idNovo), "   um evento novo do Mac chega ao celular", eventos(B).map(e => e.t));
  ok(B.SYNC.situacao().fila === filaB, "   nem enfileirou envio de volta");
  const eco = A.SYNC.aplicarRemoto(srv.linhas.filter(l => l.chave === idNovo)[0]);
  ok(eco.aplicou === false && /eco/.test(eco.motivo), "   e o eco proprio e recusado no Mac", eco);
}

console.log("\n=== 39. Offline e reconexao (9C-3) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  /* O Mac nao assina: e o que "desconectado" quer dizer aqui. */

  srv.falhar = true;
  const idA = criarEvento(A, "Prova do TOEFL remarcada", "2027-02-08");
  await A.SYNC.drenarFila();
  ok(A.SYNC.situacao().fila > 0, "I. sem rede, a alteracao fica na fila", A.SYNC.situacao().fila);
  ok(!!achaEv(A, idA), "   e existe na tela do Mac (otimista)");

  srv.falhar = false;
  const idB = criarEvento(B, "Entrevista em Northwestern", "2027-02-20");
  await B.SYNC.drenarFila();
  ok(!achaEv(A, idB), "   o Mac ainda nao sabe do evento do celular");

  await A.SYNC.reconectar(true);
  ok(!!achaEv(A, idB), "I. o delta trouxe o que se perdeu", eventos(A).filter(e => e.t).map(e => e.t));
  ok(A.SYNC.situacao().fila === 0, "   e so entao a fila subiu");
  ok(!!achaEv(B, idA), "   e o celular recebeu o do Mac");
}

console.log("\n=== 40. Privacidade: a fronteira nao foi ampliada (9C-3) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();

  const id = criarEvento(A, "Consulta medica", "2027-01-20");
  await A.SYNC.drenarFila();
  ok(achaEv(B, id).t === "Consulta medica", "publico: o titulo viaja, como sempre");

  A.privEv(id);                       /* o confirm() do harness devolve true */
  await A.SYNC.drenarFila();
  ok(achaEv(A, id).priv === true, "O. o Mac marcou como privado");
  const linha = srv.linhas.filter(l => l.chave === id)[0];
  ok(linha.valor.priv === true, "   a MARCA sobe", linha.valor);
  /* ESTA ASSERCAO INVERTEU NA 9C-4, de proposito. Ate a 9C-3 o titulo privado
     nao subia a lugar nenhum; agora ele sobe para o registro ONLINE, que e
     privado por RLS, e continua fora do caminho legado. O que a secao guarda
     passou a ser a fronteira nova, e ela e verificada nos dois lados. */
  ok(Object.prototype.hasOwnProperty.call(linha.valor, "t"),
     "O. o titulo sobe para o registro ONLINE (9C-4)", Object.keys(linha.valor));
  /* 9G-2: nao ha mais payload legado. O que continua valendo — e e o que se
     verifica — e que o `d` montado pelo funil nao tem `t` quando priv. */
  ok(!("t" in A.dadosDoEvento({id:id, t:"x", data:"2027-01-01", priv:true}, false)),
     "O. e o payload de um privado continua sem montar o `t`");
  ok(achaEv(B, id).priv === true, "   o celular recebeu a marca");

  /* O titulo que o celular JA tinha nao pode ser apagado pela descida. */
  ok(achaEv(B, id).t === "Consulta medica",
     "O. e o titulo que o celular ja tinha NAO foi apagado", achaEv(B, id).t);

  /* Renomear um privado que ja subiu nao publica nada de novo. */
  const antes = srv.linhas.filter(l => l.chave === id)[0].em;
  const linhasAntes = srv.linhas.filter(l => l.dominio === "evento").length;
  /* Ate a 9G-3 era preciso plantar aqui a fotografia do cron:la-fora, para que
     o editEv soubesse que o evento "ja subiu". A fotografia saiu com o acervo:
     renomear escreve online sempre, privado ou nao. */
  A.editEv(id, "Consulta com o cardiologista");
  await A.SYNC.drenarFila();
  const depois = srv.linhas.filter(l => l.chave === id)[0];
  /* TAMBEM INVERTEU NA 9C-4: renomear um privado ja publicado passou a gerar
     escrita ONLINE (era a lacuna que a 9C-3 deixou), e continua NAO gerando
     toque legado — que e o que protege o repositorio publico. */
  ok(depois.em !== antes, "   renomear um privado ja publicado ATUALIZA o online (9C-4)", depois.em);
  ok(depois.valor.t === "Consulta com o cardiologista",
     "   com o nome novo", depois.valor.t);
  ok(srv.linhas.filter(l => l.dominio === "evento").length === linhasAntes,
     "   e nao cria linha nova: e a MESMA, atualizada");
  ok(achaEv(A, id).t === "Consulta com o cardiologista", "   e o nome novo fica no aparelho");

  /* A garantia estrutural: o payload nem monta o campo. */
  const regras = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "20-regras.js"), "utf8");
  ok(/if\(!ev\.priv\) d\.t = ev\.t \|\| "";/.test(regras),
     "   dadosDoEvento nao MONTA o `t` quando priv — nao ha segundo filtro a esquecer");
}

console.log("\n=== 41. Legado e online no mesmo ato, e o que nao mudou (9C-3) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const id = criarEvento(A, "Prazo da FAPERJ", "2026-12-15");
  await A.SYNC.drenarFila();

  /* 9G-2: um caminho so. O instante do evento no aparelho e o da linha. */
  const online = srv.linhas.filter(l => l.chave === id)[0];
  ok(!!online, "M. o ato produz a escrita online", online && online.chave);
  const noAparelho = achaEv(A, id);
  ok(noAparelho.em === online.em, "M. com o MESMO ISO no aparelho e online",
     {aparelho: noAparelho.em, online: online.em});
  ok(noAparelho.data === online.valor.data && noAparelho.t === online.valor.t,
     "   e o mesmo conteudo", {aparelho: noAparelho, online: online.valor});
  ok(typeof A.aplicarEventosDoEstado === "undefined",
     "   e a descida pelo estado.json nao existe mais (9G-3)");

  /* O evento NAO tem `done`: nao existe concluir/desconcluir neste dominio. */
  ok(!("done" in (A.getEventos()[0] || {})),
     "C/D. o modelo de evento nao tem `done` — nao ha o que concluir",
     Object.keys(A.getEventos()[0] || {}));
  ok(typeof A.toggleEv === "undefined" && typeof A.concluirEv === "undefined",
     "     e nao existe handler de conclusao");

  /* Os tres dominios online, e so eles. */
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const app = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "40-app.js"), "utf8");
  const dominios = ((render + regrasSrc).match(/SYNC\.salvarAlteracao\(\s*"(\w+)"/g) || [])
    .map(x => x.match(/"(\w+)"/)[1]).filter((d, i, l) => l.indexOf(d) === i).sort();
  ok(JSON.stringify(dominios) === JSON.stringify(["dispensa", "evento", "item", "meta", "prioridade", "retomada", "rotina", "toefl", "triagem"]),
     "os nove dominios de estado escrevem online", dominios);
  const assinados = (app.match(/assinarDominio\("(\w+)"/g) || []).map(x => x.match(/"(\w+)"/)[1]).sort();
  ok(JSON.stringify(assinados) === JSON.stringify(["dispensa", "estrutura_proj", "estrutura_sub", "evento", "item", "meta", "prioridade", "retomada", "rotina", "toefl", "triagem"]),  /* onze desde 19/11/2026: a estrutura ganhou aplicador */
     "   e os nove tem aplicador registrado", assinados);
}

console.log("\n=== 42. Um escritor e um merge, tambem para Evento (9C-3) ===");
{
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const nucleo = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  ok((render.match(/SYNC\.salvarAlteracao\(\s*"evento"/g) || []).length === 1,
     "ha UM unico ponto que escreve evento online");
  ok((render.match(/salvarAlteracao\(\s*"evento"/g) || []).length === 1,
     "e UM unico escrita online de evento (a 9C-0 nao regrediu)");
  ok(/function tocarEvento[\s\S]{0,2200}SYNC\.salvarAlteracao\(\s*"evento"/.test(render),
     "e ele e o tocarEvento, o funil por onde todas as operacoes passam");
  ok((nucleo.match(/function mesclarEvento/g) || []).length === 1, "ha UMA implementacao de merge");
  ok(!/function aplicarEventosDoEstado/.test(nucleo), "o caminho legado saiu na 9G-3");
  ok(/aplicarEventoOnline[\s\S]*?mesclarEvento/.test(nucleo), "e o online a usa");

  const corpo = nucleo.split("function aplicarEventoOnline(")[1].split("\n}")[0];
  ok(/renderEventos/.test(corpo) && /renderVistaRevisao/.test(corpo),
     "N. os renders sao renderEventos e renderVistaRevisao");
  ok(!/renderSemana/.test(corpo), "   e NAO renderSemana — ele nao le getEventos");
  ok(/todayIdx === 0/.test(corpo), "   renderHoje so no domingo");
  /* A clausula que protege o titulo local nao pode ser simplificada. */
  const merge = nucleo.split("function mesclarEvento(")[1].split("\n}")[0];
  ok(/typeof r\.t === "string"/.test(merge),
     "   e o merge distingue `t` vazio de `t` ausente — apagar um titulo e um ato");
  ok(/if\(!r\.data\) return false;/.test(merge), "   evento sem data continua sendo ignorado");
}

console.log("\n=== 43. O titulo privado no caminho online (9C-4) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  /* 9G-2: o payload legado saiu, e com ele o repositorio publico onde um titulo
     privado poderia vazar. O que resta guardar e o `d` que o funil monta. */
  const payload = (ev) => A.dadosDoEvento(ev, false);
  const linhaDe = (id) => srv.linhas.filter(l => l.dominio === "evento" && l.chave === id)[0];

  /* A. publico: o titulo viaja pelos DOIS caminhos, como sempre. */
  const id = criarEvento(A, "Retiro de casais", "2027-07-10");
  await A.SYNC.drenarFila();
  ok(achaEv(B, id).t === "Retiro de casais", "A. publico: o titulo chega ao outro aparelho");
  ok(payload({id:id, t:"Retiro de casais", data:"2027-07-10"}).t === "Retiro de casais",
     "   e o payload de um publico carrega o titulo");
  ok(linhaDe(id).valor.t === "Retiro de casais", "   e no online");

  /* B + D. marcar privado: a marca viaja pelos dois; o titulo, so pelo online. */
  A.privEv(id);
  await A.SYNC.drenarFila();
  const dPriv = payload({id:id, t:"Retiro de casais", data:"2027-07-10", priv:true});
  ok(dPriv.priv === true, "B. marcar privado leva a MARCA", dPriv);
  ok(!("t" in dPriv),
     "C. e SEM o titulo — o campo nem e montado quando priv", Object.keys(dPriv));
  ok(achaEv(B, id).priv === true, "   o celular recebeu a marca");
  ok(linhaDe(id).valor.priv === true && linhaDe(id).valor.t === "Retiro de casais",
     "D. e o titulo esta no registro ONLINE", linhaDe(id).valor);

  /* E. editar o titulo enquanto privado: sincroniza online, nao vaza no legado. */
  A.editEv(id, "Retiro de casais — Igreja de Nova Iguacu");
  await A.SYNC.drenarFila();
  ok(linhaDe(id).valor.t === "Retiro de casais — Igreja de Nova Iguacu",
     "E. mas ATUALIZA o registro online", linhaDe(id).valor.t);
  ok(achaEv(B, id).t === "Retiro de casais — Igreja de Nova Iguacu",
     "D. e o nome novo chega ao outro aparelho autorizado", achaEv(B, id).t);
  ok(achaEv(B, id).priv === true, "   ainda marcado como privado la");

  /* K. o payload de um privado nunca monta o titulo, qualquer que seja o nome. */
  ok(!("t" in payload({id:"x", t:"qualquer coisa", data:"2027-01-01", priv:true})),
     "K. nenhum payload de evento privado carrega titulo");

  /* F. reconectar recupera o titulo privado. */
  const C = criarAparelho("ipad", srv).__conectar();
  ok(!achaEv(C, id) || !achaEv(C, id).t, "um aparelho novo comeca sem o titulo");
  await C.SYNC.reconectar(true);
  ok(achaEv(C, id) && achaEv(C, id).t === "Retiro de casais — Igreja de Nova Iguacu",
     "F. reconectar recupera o titulo privado pelo delta", achaEv(C, id) && achaEv(C, id).t);
  ok(achaEv(C, id).priv === true, "   com a marca de privado junto");

  /* G. tornar publico de novo: o titulo volta a poder ser publicado. */
  A.privEv(id);
  await A.SYNC.drenarFila();
  const dPub = payload({id:id, t:"Retiro de casais — Igreja de Nova Iguacu",
                        data:"2027-07-10", priv:false});
  ok(dPub.priv === false, "G. tornar publico devolve priv=false");
  ok(dPub.t === "Retiro de casais — Igreja de Nova Iguacu",
     "G. e o titulo volta a ser montado no payload", dPub.t);
  ok(achaEv(B, id).priv === false && achaEv(B, id).t === "Retiro de casais — Igreja de Nova Iguacu",
     "   e os dois aparelhos convergem", achaEv(B, id));

  /* H. exclusao: lapide, e sem deixar o titulo na tabela. */
  A.delEv(id);
  await A.SYNC.drenarFila();
  ok(achaEv(A, id) === null && achaEv(B, id) === null, "H. apagar remove nos dois aparelhos");
  ok(linhaDe(id).del === true, "   a lapide fica");
  ok(!("t" in linhaDe(id).valor),
     "H. e a lapide NAO carrega o titulo — o conteudo privado sai da tabela",
     linhaDe(id).valor);
}

console.log("\n=== 44. Conflito, eco e limites da 9C-4 ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const id = criarEvento(A, "Consulta", "2027-09-09");
  A.privEv(id);
  await A.SYNC.drenarFila();

  /* I. o relogio continua decidindo, tambem para o titulo privado. */
  const velha = {dono: "dono-1", dominio: "evento", chave: id,
                 valor: {t: "titulo antigo", data: "2027-09-09", priv: true},
                 del: false, em: "2020-01-01T00:00:00.000Z", aparelho: "mac",
                 servidor_em: "2030-07-01T00:00:00.000Z"};
  const r = B.SYNC.aplicarRemoto(velha);
  ok(r.aplicou === false, "I. linha antiga com titulo privado e recusada", r);
  ok(achaEv(B, id).t === "Consulta", "   e o titulo mais novo permanece", achaEv(B, id).t);

  /* J. no-echo. */
  const idNovo = criarEvento(A, "Outra consulta", "2027-10-10");
  A.privEv(idNovo);
  await A.SYNC.drenarFila();
  ok(achaEv(B, idNovo).t === "Outra consulta", "   um privado novo chega ao celular");
  ok(B.SYNC.situacao().fila === 0, "   nem enfileirou envio de volta");

  /* AUSENCIA vs VAZIO continua distinguida: apagar um titulo e um ato. */
  const lista = B.getEventos();
  ok(B.mesclarEvento(lista, id, {quando: "2099-01-01T00:00:00.000Z", data: "2027-09-09", priv: true}) === true,
     "sem `t` no registro, a data desce e o titulo local fica");
  ok(lista.filter(e => e.id === id)[0].t === "Consulta", "   o titulo local sobreviveu");
  ok(B.mesclarEvento(lista, id, {quando: "2099-02-01T00:00:00.000Z", data: "2027-09-09", priv: true, t: ""}) === true,
     "com `t` vazio, apagar o titulo E um ato");
  ok(lista.filter(e => e.id === id)[0].t === "", "   e ele e apagado", lista.filter(e => e.id === id)[0].t);

  /* L. nenhum dominio da 9D foi antecipado. */
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const online = ((render + regrasSrc).match(/SYNC\.salvarAlteracao\(\s*"(\w+)"/g) || [])
    .map(x => x.match(/"(\w+)"/)[1]).filter((d, i, l) => l.indexOf(d) === i).sort();
  ok(JSON.stringify(online) === JSON.stringify(["dispensa", "evento", "item", "meta", "prioridade", "retomada", "rotina", "toefl", "triagem"]),
     "L. nove dominios online — a 9E acrescentou item e toefl", online);
}

console.log("\n=== 45. A fronteira publica, verificada nos artefatos (9C-4) ===");
{
  /* As perguntas de privacidade da 9C-4, respondidas contra o codigo e nao
     contra a intencao. */
  const regras = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "20-regras.js"), "utf8");
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const dobra  = fs.readFileSync(path.join(RAIZ, "scripts", "dobrar_toques.py"), "utf8");
  const sql    = fs.readFileSync(path.join(RAIZ, "sql", "cron_estado.sql"), "utf8");

  ok(/if\(!ev\.priv\) d\.t = ev\.t \|\| "";/.test(regras),
     "1/4. dadosDoEvento (payload legado) nao MONTA o titulo quando priv");
  ok(/if not d\.get\("priv"\) and isinstance\(d\.get\("t"\), str\):/.test(dobra),
     "1. e a dobra tambem o recusa — dois guardas independentes no cano publico");
  /* O cron:la-fora guardava do titulo so um booleano, nunca o texto. A chave
     saiu inteira na 9G-3 junto com o acervo, entao a garantia deixou de ser
     "guarda so um booleano" e passou a ser "nao existe": nao ha mais nenhum
     lugar no aparelho onde o titulo de um evento privado seja copiado para
     fora do cron:eventos. */
  /* MENCIONAR NAO E USAR: os comentarios que contam por que a chave saiu ficam,
     e nao podem reprovar o corte. O que se le e o CODIGO, sem comentario. */
  const semComent = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const codigoApp = ["00-config.js", "10-nucleo.js", "15-sync.js", "20-regras.js",
                     "30-render.js", "40-app.js"]
    .map(f => semComent(fs.readFileSync(path.join(RAIZ, "Cronograma", "js", f), "utf8"))).join("\n");
  ok(!/la-fora|ACERVO_LA_FORA_KEY|ACERVO_EM/.test(codigoApp),
     "3. o cron:la-fora nao existe mais no codigo do aparelho (9G-3)");
  ok(!/eventoJaSubiu|jaEstaLaFora|pisoJaGasto|marcarLaForaLocal/.test(codigoApp),
     "   nem os quatro leitores que dependiam dela");
  /* O titulo privado so entra no payload ONLINE, e a partir de ev.t. */
  const tocar = render.split("function tocarEvento(")[1].split("\n}")[0];
  ok(/if\(!apagado\) valor\.t = ev\.t \|\| "";/.test(tocar),
     "5. o titulo entra no registro online — e so ali");
  ok(!/valor\.t = d\.t/.test(tocar),
     "   lido de ev.t e nao de d.t: `d` e o payload publico e nele o campo nao existe");
  /* 6. Quem pode ler cron_estado. */
  ok(/using \(dono = auth\.uid\(\) and cron_e_dono\(\)\)/.test(sql),
     "6. a leitura de cron_estado exige dono = auth.uid() E a allowlist");
  ok(!/create policy[^;]*cron_estado[^;]*to anon/.test(sql),
     "   e nao ha politica nenhuma para o papel anon");
  ok(/revoke all on public\.cron_estado\s+from anon;/.test(sql),
     "   com revoke explicito");
}

/* ================= FASE 9D (1 de 5) — A TRIAGEM DAS VAGAS ================= */
const triagem  = (ap) => ap.vgTriagem();
const stDe     = (ap, vid) => ap.vgEstado(vid);
const linhaTri = (srv, vid) => srv.linhas.filter(l => l.dominio === "triagem" && l.chave === vid)[0];

console.log("\n=== 46. Registrar, mudar e propagar a decisao (9D) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const VAGA = "philjobs-31649";

  ok(stDe(B, VAGA) === A.VG_ST.NOVO, "o celular comeca sem decisao sobre a vaga");

  A.vgMarcar(VAGA, A.VG_ST.SIM);
  await A.SYNC.drenarFila();
  ok(stDe(A, VAGA) === A.VG_ST.SIM, "A. o Mac decidiu 'vou me candidatar'");
  ok(stDe(B, VAGA) === A.VG_ST.SIM, "C. e a decisao chegou ao celular", stDe(B, VAGA));
  ok(triagem(B)[VAGA].em === triagem(A)[VAGA].em,
     "L. com o MESMO instante da decisao", triagem(B)[VAGA]);

  const l = linhaTri(srv, VAGA);
  ok(!!l && l.chave === VAGA, "M. a chave online e o ID DA VAGA", l && l.chave);
  ok(JSON.stringify(Object.keys(l.valor)) === JSON.stringify(["st"]),
     "N. e o valor leva SO a decisao — nada de veredicto", Object.keys(l.valor));

  A.vgMarcar(VAGA, A.VG_ST.NAO);
  await A.SYNC.drenarFila();
  ok(stDe(A, VAGA) === A.VG_ST.NAO && stDe(B, VAGA) === A.VG_ST.NAO,
     "B. mudar a decisao propaga", stDe(B, VAGA));

  /* Tocar de novo desmarca: st 0 e um VALOR, nao uma exclusao. */
  A.vgMarcar(VAGA, A.VG_ST.NAO);
  await A.SYNC.drenarFila();
  ok(stDe(A, VAGA) === A.VG_ST.NOVO, "   tocar de novo desmarca, como sempre");
  ok(stDe(B, VAGA) === A.VG_ST.NOVO, "   e o desmarcar tambem viaja", stDe(B, VAGA));
  ok(linhaTri(srv, VAGA).del === false,
     "   sem lapide: descartar uma vaga nao a apaga do lote", linhaTri(srv, VAGA).del);
}

console.log("\n=== 47. Varias vagas, conflito, empate e eco (9D) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await A.SYNC.assinarMudancas();
  await B.SYNC.assinarMudancas();

  A.vgMarcar("vaga-1", A.VG_ST.SIM);
  await A.SYNC.drenarFila();
  B.vgMarcar("vaga-2", B.VG_ST.NAO);
  await B.SYNC.drenarFila();
  ok(stDe(A, "vaga-1") === 1 && stDe(A, "vaga-2") === 2,
     "D. o Mac tem as duas decisoes", [stDe(A, "vaga-1"), stDe(A, "vaga-2")]);
  ok(stDe(B, "vaga-1") === 1 && stDe(B, "vaga-2") === 2, "   e o celular tambem");
  ok(srv.linhas.filter(l => l.dominio === "triagem").length === 2,
     "   duas linhas no servidor, uma por vaga");

  /* E/G. relogio: linha antiga recusada. */
  const velha = {dono: "dono-1", dominio: "triagem", chave: "vaga-1",
                 valor: {st: 2}, del: false, em: "2020-01-01T00:00:00.000Z",
                 aparelho: "mac", servidor_em: "2030-08-01T00:00:00.000Z"};
  const r = B.SYNC.aplicarRemoto(velha);
  ok(r.aplicou === false, "G. a linha antiga e recusada", r);
  ok(stDe(B, "vaga-1") === 1, "   e a decisao mais nova permanece");

  /* F. empate fica como esta. */
  const emAtual = triagem(B)["vaga-1"].em;
  const lista = B.vgTriagem();
  ok(B.mesclarTriagem(lista, "vaga-1", {quando: emAtual, st: 3}) === false,
     "F. empate exato nao muda nada");
  ok(B.mesclarTriagem(lista, "vaga-1", {quando: "2099-01-01T00:00:00.000Z", st: 3}) === true,
     "E. mas o mais novo vence");

  /* J+K. no-echo, e receber nao e tocar. */
  const filaB = B.SYNC.situacao().fila;
  A.vgMarcar("vaga-3", A.VG_ST.ARQ);
  await A.SYNC.drenarFila();
  ok(stDe(B, "vaga-3") === 3, "   a terceira decisao chegou ao celular");
  ok(B.SYNC.situacao().fila === filaB, "   nem enfileirou envio de volta");
  const eco = A.SYNC.aplicarRemoto(linhaTri(srv, "vaga-3"));
  ok(eco.aplicou === false && /eco/.test(eco.motivo), "J. e o eco proprio e recusado", eco);
}

console.log("\n=== 48. Offline, fila e delta antes da fila (9D) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  /* O Mac NAO assina: e o que "desconectado" quer dizer aqui. */

  srv.falhar = true;
  A.vgMarcar("vaga-X", A.VG_ST.SIM);
  await A.SYNC.drenarFila();
  ok(stDe(A, "vaga-X") === 1, "H. sem rede, a decisao aparece na tela do Mac (otimista)");
  ok(A.SYNC.situacao().fila === 1, "   e fica na fila", A.SYNC.situacao().fila);

  srv.falhar = false;
  B.vgMarcar("vaga-Y", B.VG_ST.NAO);
  await B.SYNC.drenarFila();
  ok(stDe(A, "vaga-Y") === 0, "   o Mac ainda nao sabe da decisao do celular");

  await A.SYNC.reconectar(true);
  ok(stDe(A, "vaga-Y") === 2, "I. o delta de Y chegou ANTES de a fila de X subir",
     stDe(A, "vaga-Y"));
  ok(A.SYNC.situacao().fila === 0, "H. e so entao a fila subiu");
  ok(stDe(B, "vaga-X") === 1, "   e o celular recebeu a do Mac");
  ok(srv.linhas.filter(l => l.dominio === "triagem").length === 2,
     "   nenhuma decisao foi perdida");
}

console.log("\n=== 49. O que a 9D NAO mudou (9D) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();

  /* N. veredicto e triagem sao eixos separados: o veredicto vem do coletor,
     em dados/vagas.json, e nao passa por aqui. */
  A.vgMarcar("vaga-Z", A.VG_ST.SIM);
  await A.SYNC.drenarFila();
  const l = linhaTri(srv, "vaga-Z");
  ["veredicto", "t", "titulo", "prazo", "url", "novo", "urgente"].forEach(function (campo) {
    ok(!(campo in l.valor), "N. `" + campo + "` nao viaja na triagem", Object.keys(l.valor));
  });

  /* 9G-2: um caminho so. O instante que ficou na triagem e o da linha. */
  const noAp = A.vgTriagem()[l.chave];
  ok(!!noAp && noAp.em === l.em, "L. o aparelho e o online com o MESMO ISO",
     {aparelho: noAp && noAp.em, online: l.em});
  ok(noAp.st === l.valor.st, "   e o mesmo st", {aparelho: noAp.st, online: l.valor.st});
  ok(typeof A.aplicarTriagemDoEstado === "undefined",
     "   e a descida pelo estado.json nao existe mais (9G-3)");

  /* O. nenhum dominio posterior da 9D/9E foi antecipado. */
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const app = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "40-app.js"), "utf8");
  const online = ((render + regrasSrc).match(/SYNC\.salvarAlteracao\(\s*"(\w+)"/g) || [])
    .map(x => x.match(/"(\w+)"/)[1]).filter((d, i, l) => l.indexOf(d) === i).sort();
  ok(JSON.stringify(online) === JSON.stringify(["dispensa", "evento", "item", "meta", "prioridade", "retomada", "rotina", "toefl", "triagem"]),
     "O. nove dominios online: 9C, 9D e o progresso da 9E", online);
  ok(["estrutura_proj", "estrutura_sub"]
       .every(d => online.indexOf(d) < 0),
     "O. e a ESTRUTURA nao foi antecipada: ela espera o merge de tres vias", online);
  const assinados = (app.match(/assinarDominio\("(\w+)"/g) || []).map(x => x.match(/"(\w+)"/)[1]).sort();
  ok(JSON.stringify(assinados) === JSON.stringify(["dispensa", "estrutura_proj", "estrutura_sub", "evento", "item", "meta", "prioridade", "retomada", "rotina", "toefl", "triagem"]),  /* onze desde 19/11/2026: a estrutura ganhou aplicador */
     "   e os nove tem aplicador registrado", assinados);
}

console.log("\n=== 50. Um escritor e um merge, tambem para a Triagem (9D) ===");
{
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const nucleo = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  ok((render.match(/SYNC\.salvarAlteracao\(\s*"triagem"/g) || []).length === 1,
     "ha UM unico ponto que escreve triagem online");
  /* Ate a 9D havia DOIS escrita online de triagem: o vgMarcar e a migracao. */
  const toquesRender = (render.match(/salvarAlteracao\(\s*"triagem"/g) || []).length;
  const toquesNucleo = (nucleo.match(/salvarAlteracao\(\s*"triagem"/g) || []).length;
  ok(toquesRender + toquesNucleo === 1,
     "e UM unico escrita online de triagem (a migracao passou a usar o funil)",
     {render: toquesRender, nucleo: toquesNucleo});
  ok(/migrarTriagemUmaVez[\s\S]*?tocarTriagem\(vid, r\.st, em\)/.test(nucleo),
     "e a migracao das marcacoes antigas passa pelo funil");
  /* A ESCRITA SAIU DE DENTRO DO tocarTriagem (10/09) e virou o
     escreverTriagemOnline, para que a republicacao das decisoes antigas use o
     MESMO payload sem passar pelo relogio — republicar nao e decidir. Entao a
     assercao deixou de ser sobre proximidade de linhas e passou a ser sobre a
     cadeia: ha UM lugar que escreve, o funil chama esse lugar, e o vgMarcar
     chama o funil. A contagem acima e que garante o "um lugar so". */
  ok((render.match(/function escreverTriagemOnline/g) || []).length === 1,
     "ha UM escritor online de triagem");
  ok(/function escreverTriagemOnline[\s\S]{0,500}SYNC\.salvarAlteracao\(\s*"triagem"/.test(render),
     "   e e nele que a salvarAlteracao mora");
  ok(/function tocarTriagem[\s\S]{0,400}escreverTriagemOnline\(/.test(render),
     "o funil tocarTriagem chama esse escritor, e o vgMarcar passa pelo funil");
  const vg = render.split("function vgMarcar(")[1].split("\n}")[0];
  ok(/var iso = tocarTriagem\(id, st\)/.test(vg), "   o vgMarcar chama o funil");
  ok(!/new Date\(\)\.toISOString\(\)/.test(vg.split("iso ? new Date(iso)")[0]),
     "   e nao carimba um `em` proprio antes dele");
  ok((nucleo.match(/function mesclarTriagem/g) || []).length === 1, "ha UMA implementacao de merge");
  ok(!/function aplicarTriagemDoEstado/.test(nucleo), "o caminho legado saiu na 9G-3");
  ok(/aplicarTriagemOnline[\s\S]*?mesclarTriagem/.test(nucleo), "e o online a usa");

  /* Os renders, todos comprovados por leitura de vgEstado(). */
  const corpo = nucleo.split("function aplicarTriagemOnline(")[1].split("\n}")[0];
  ["renderVistaVagas", "renderHoje", "renderSemana", "renderVistaRevisao"].forEach(function (r) {
    ok(corpo.indexOf(r) > -1, "o aplicador pede " + r);
  });
  const regras = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "20-regras.js"), "utf8");
  const corpoDe = (fonte, nome) => fonte.split("function " + nome + "(")[1].split("\n}")[0];
  ok(/vgEstado/.test(corpoDe(render, "renderSemana")),
     "   e renderSemana ENTRA por prova: ele le vgEstado (ao contrario de meta e evento)");
  ok(/vgEstado/.test(corpoDe(regras, "revisaoDaSemana")), "   a revisao tambem le vgEstado");
  ok(/vgEstado/.test(corpoDe(regras, "contagemDeVagas")),
     "   e o indicador do Hoje passa pelo contagemDeVagas");
}

/* ================= FASE 9D (2 de 5) — AS RETOMADAS SILENCIADAS ================= */
const silencio  = (ap, pid, projId) => ap.retomadasAdiadas()[pid + "/" + projId] || null;
const linhaRet  = (srv, chave) => srv.linhas.filter(l => l.dominio === "retomada" && l.chave === chave)[0];

console.log("\n=== 51. Silenciar propaga entre aparelhos (9D.2) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const CHAVE = "pipeline/a01";

  ok(silencio(B, "pipeline", "a01") === null, "o celular comeca sem silencio sobre o a01");

  A.adiarRetomada("pipeline", "a01");
  await A.SYNC.drenarFila();
  const noMac = silencio(A, "pipeline", "a01");
  const noCel = silencio(B, "pipeline", "a01");
  ok(!!noMac && /^\d{4}-\d{2}-\d{2}$/.test(noMac.ate), "o Mac silenciou ate uma data", noMac);
  ok(!!noCel, "e o silencio chegou ao celular", noCel);
  ok(noCel.ate === noMac.ate, "com a MESMA data absoluta", {mac: noMac.ate, cel: noCel.ate});
  ok(noCel.em === noMac.em, "e o MESMO instante da decisao");

  const l = linhaRet(srv, CHAVE);
  ok(!!l && l.chave === CHAVE, "a chave online e painel/projeto", l && l.chave);
  ok(JSON.stringify(Object.keys(l.valor)) === JSON.stringify(["ate"]),
     "e o valor leva SO o `ate` — nem titulo nem estagio", Object.keys(l.valor));
  ok(l.del === false, "sem lapide: nao existe operacao de dessilenciar", l.del);
}

console.log("\n=== 52. Relogio, eco e ausencia de toque ao receber (9D.2) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await A.SYNC.assinarMudancas();
  await B.SYNC.assinarMudancas();

  A.adiarRetomada("pipeline", "a01");
  await A.SYNC.drenarFila();
  B.adiarRetomada("leituras", "l1");
  await B.SYNC.drenarFila();
  ok(!!silencio(A, "leituras", "l1") && !!silencio(B, "pipeline", "a01"),
     "dois silencios independentes convivem nos dois aparelhos");
  ok(srv.linhas.filter(l => l.dominio === "retomada").length === 2,
     "duas linhas no servidor, uma por projeto");

  /* Linha antiga nao vence a mais nova. */
  const emAtual = silencio(B, "pipeline", "a01").em;
  const velha = {dono: "dono-1", dominio: "retomada", chave: "pipeline/a01",
                 valor: {ate: "2020-01-01"}, del: false, em: "2020-01-01T00:00:00.000Z",
                 aparelho: "mac", servidor_em: "2030-09-01T00:00:00.000Z"};
  const r = B.SYNC.aplicarRemoto(velha);
  ok(r.aplicou === false, "a linha antiga e recusada", r);
  ok(silencio(B, "pipeline", "a01").em === emAtual, "e o silencio mais novo permanece");

  /* Empate e mais-novo, direto no merge. */
  const m = B.retomadasAdiadas();
  ok(B.mesclarRetomada(m, "pipeline/a01", {quando: emAtual, ate: "2099-01-01"}) === false,
     "empate exato nao muda nada");
  ok(B.mesclarRetomada(m, "pipeline/a01", {quando: "2099-01-01T00:00:00.000Z", ate: "2099-01-01"}) === true,
     "mas o mais novo vence");
  ok(B.mesclarRetomada(m, "pipeline/a01", {quando: "2099-02-01T00:00:00.000Z"}) === false,
     "e sem `ate` nao ha silencio a aplicar");

  /* A FORMA ANTIGA (string) continua sendo lida — a clausula que nao pode ser
     simplificada. Uma entrada string vale como "sem instante", entao qualquer
     coisa com `quando` vence. */
  const m2 = {"tecnico/p1": "2027-01-01"};
  ok(B.mesclarRetomada(m2, "tecnico/p1", {quando: "2026-01-01T00:00:00.000Z", ate: "2026-06-01"}) === true,
     "a entrada em forma ANTIGA (string) e tratada como sem instante");
  ok(m2["tecnico/p1"].em === "2026-01-01T00:00:00.000Z", "e vira a forma nova", m2["tecnico/p1"]);

  /* Receber nao e tocar; eco proprio recusado. */
  const filaB = B.SYNC.situacao().fila;
  A.adiarRetomada("posdoc", "pd1");
  await A.SYNC.drenarFila();
  ok(!!silencio(B, "posdoc", "pd1"), "o terceiro silencio chegou ao celular");
  ok(B.SYNC.situacao().fila === filaB, "nem enfileirou envio de volta");
  const eco = A.SYNC.aplicarRemoto(linhaRet(srv, "posdoc/pd1"));
  ok(eco.aplicou === false && /eco/.test(eco.motivo), "e o eco proprio e recusado", eco);
}

console.log("\n=== 53. Offline, fila e delta antes da fila (9D.2) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  /* O Mac NAO assina: e o que "desconectado" quer dizer aqui. */

  srv.falhar = true;
  A.adiarRetomada("pipeline", "a01");
  await A.SYNC.drenarFila();
  ok(!!silencio(A, "pipeline", "a01"), "sem rede, o silencio vale na hora no Mac");
  ok(A.SYNC.situacao().fila === 1, "e fica na fila", A.SYNC.situacao().fila);

  srv.falhar = false;
  B.adiarRetomada("leituras", "l1");
  await B.SYNC.drenarFila();
  ok(silencio(A, "leituras", "l1") === null, "o Mac ainda nao sabe do silencio do celular");

  await A.SYNC.reconectar(true);
  ok(!!silencio(A, "leituras", "l1"), "o delta chegou ANTES de a fila subir");
  ok(A.SYNC.situacao().fila === 0, "e so entao a fila subiu");
  ok(!!silencio(B, "pipeline", "a01"), "e o celular recebeu o do Mac");
  ok(srv.linhas.filter(l => l.dominio === "retomada").length === 2, "nada se perdeu");
}

console.log("\n=== 54. Um escritor, um merge, e o que a 9D.2 NAO mudou ===");
{
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const nucleo = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  const regras = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "20-regras.js"), "utf8");
  const app = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "40-app.js"), "utf8");
  const corpoDe = (f, n) => { const p = f.split("function " + n + "(")[1]; return p ? p.split("\n}")[0] : ""; };

  ok((render.match(/SYNC\.salvarAlteracao\(\s*"retomada"/g) || []).length === 1,
     "ha UM unico ponto que escreve retomada online");
  const tr = (render.match(/salvarAlteracao\(\s*"retomada"/g) || []).length;
  const tn = (nucleo.match(/salvarAlteracao\(\s*"retomada"/g) || []).length;
  ok(tr + tn === 1, "e UMA unica escrita online (a migracao passou a usar o funil)",
     {render: tr, nucleo: tn});
  ok(/migrarRetomadas[\s\S]*?tocarRetomada\(chave\.slice\(0, corte\)/.test(nucleo),
     "e a migracao das entradas antigas passa pelo funil");
  ok(/var iso = tocarRetomada\(pid, projId, ate\)/.test(corpoDe(render, "adiarRetomada")),
     "o adiarRetomada chama o funil");
  ok((nucleo.match(/function mesclarRetomada/g) || []).length === 1, "ha UMA implementacao de merge");
  ok(!/function aplicarRetomadasDoEstado/.test(nucleo), "o caminho legado saiu na 9G-3");
  ok(/aplicarRetomadaOnline[\s\S]*?mesclarRetomada/.test(nucleo), "e o online a usa");
  /* A clausula que le as DUAS formas nao pode ser simplificada. */
  ok(/typeof loc === "object"/.test(corpoDe(nucleo, "mesclarRetomada")),
     "o merge le a entrada local nas duas formas (string antiga e objeto)");

  /* Os renders: dois, e ambos comprovados. */
  const corpo = corpoDe(nucleo, "aplicarRetomadaOnline");
  ok(/renderHoje/.test(corpo) && /renderVistaRevisao/.test(corpo),
     "os renders sao renderHoje e renderVistaRevisao");
  ok(!/renderSemana/.test(corpo),
     "e NAO renderSemana — ele nao le retomada (ao contrario da triagem da 9D.1)");
  ok(!/renderSemana/.test(corpo) &&
     !/retomadasAdiadas|renderRetomadas/.test(corpoDe(render, "renderSemana")),
     "   verificado: renderSemana nao le retomada nenhuma");
  ok(/renderRetomadas/.test(corpoDe(render, "renderHoje")), "   renderHoje desenha as retomadas");
  ok(/retomadas\(\)/.test(corpoDe(regras, "revisaoDaSemana")), "   e a revisao le retomadas()");
  ok(/retomadasAdiadas/.test(corpoDe(regras, "motorDePrioridades")),
     "   e o motor de prioridades le o que esta silenciado");

  /* Seis dominios online, e nenhum a mais. */
  const online = ((render + regrasSrc).match(/SYNC\.salvarAlteracao\(\s*"(\w+)"/g) || [])
    .map(x => x.match(/"(\w+)"/)[1]).filter((d, i, l) => l.indexOf(d) === i).sort();
  ok(JSON.stringify(online) === JSON.stringify(["dispensa", "evento", "item", "meta", "prioridade", "retomada", "rotina", "toefl", "triagem"]),
     "nove dominios online: 9B, 9C, 9D e o progresso da 9E", online);
  ok(["estrutura_proj", "estrutura_sub"]
       .every(d => online.indexOf(d) < 0),
     "e nenhum dominio ainda nao autorizado foi antecipado", online);
  const assinados = (app.match(/assinarDominio\("(\w+)"/g) || []).map(x => x.match(/"(\w+)"/)[1]).sort();
  ok(JSON.stringify(assinados) === JSON.stringify(["dispensa", "estrutura_proj", "estrutura_sub", "evento", "item", "meta", "prioridade", "retomada", "rotina", "toefl", "triagem"]),  /* onze desde 19/11/2026: a estrutura ganhou aplicador */
     "e os nove tem aplicador registrado", assinados);

  /* Legado e online no mesmo ato, com o mesmo ISO. */
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  A.adiarRetomada("concursos", "c1");
  await A.SYNC.drenarFila();
  const l = linhaRet(srv, "concursos/c1");
  const noAp = (A.LS("cron:retomadas-adiadas", {}) || {})["concursos/c1"];
  ok(!!noAp && noAp.em === l.em, "o aparelho e o online com o MESMO ISO",
     {aparelho: noAp && noAp.em, online: l.em});
  ok(noAp.ate === l.valor.ate, "e a mesma data absoluta");
  ok(!("t" in l.valor) && !("projT" in l.valor),
     "e nem titulo nem estagio viajam (regra da Fase 6B)", Object.keys(l.valor));
}

console.log("\n=== 55. Um ato, tres consumidores, um id so (9D.3) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const PROJ = {id: "a01", t: "Artigo sobre Lutero"};
  const SUB  = {id: "s1", t: "Levantamento", vida: "ativo", motivo: "parei na Dieta de Worms"};

  const antes = A.getReg().length;
  A.logar("pipeline", PROJ, SUB, 0, 2);
  await A.SYNC.drenarFila();

  ok(A.getReg().length === antes + 1, "a linha entrou em cron:registro na hora");
  ok(srv.registros.length === 1, "e UMA linha subiu para cron_registro", srv.registros.length);

  const l = srv.registros[0];
  /* 9G-2: nao ha mais toque, mas a CHAVE continua sendo a do toque —
     `idDoToque(iso)` = ISO com os dois-pontos trocados + o aparelho. E por ela
     que a descida pelo estado.json (que fica ate a 9G-3) e o --registrar do
     pipeline reconhecem a mesma linha e nao a duplicam. */
  ok(/^\d{4}-\d{2}-\d{2}T[\d-]+Z-mac$/.test(l.id),
     "com a chave no formato do id do toque: ISO + aparelho", l.id);
  ok(l.pid === "pipeline" && l.proj_id === "a01" && l.sub_id === "s1",
     "o endereco viaja em colunas, nao num blob", {pid: l.pid, proj: l.proj_id, sub: l.sub_id});
  ok(l.de === 0 && l.para === 2, "o de/para viaja inteiro", {de: l.de, para: l.para});
  ok(l.proj_t === PROJ.t && l.sub_t === SUB.t, "e os titulos fotografados no momento");
  ok(l.aparelho === "mac", "carimbado com o aparelho que escreveu", l.aparelho);

  /* O MOTIVO viaja. O corte que o semMotivo() fazia era do caminho publico, e
     esse caminho saiu na 9G-2 — junto com o unico lugar onde o motivo nao
     podia aparecer. */
  ok(l.motivo === SUB.motivo, "o motivo VIAJA no caminho online — a base e privada", l.motivo);

  /* Nao ha relogio nem lapide: historico nao tem versao. */
  ok(!("em" in l) && !("del" in l), "sem `em` e sem lapide: historico nao tem versao",
     Object.keys(l));
  ok(srv.linhas.length === 0, "e nada disso foi parar em cron_estado", srv.linhas.length);
}

console.log("\n=== 56. O registro chega ao outro aparelho, e no lugar certo (9D.3) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();

  ok(B.getReg().length === 0, "o celular comeca sem registro");
  A.logar("pipeline", {id: "a01", t: "Artigo"}, {id: "s1", t: "Levantamento", motivo: "com razao"}, 0, 2);
  await A.SYNC.drenarFila();

  const noCel = B.getReg();
  ok(noCel.length === 1, "a linha do Mac chegou ao celular pelo Realtime", noCel.length);
  ok(noCel[0].projId === "a01" && noCel[0].subId === "s1", "com o endereco certo", noCel[0]);
  ok(noCel[0].para === 2 && noCel[0].de === 0, "e o de/para inteiro");
  ok(noCel[0].motivo === "com razao", "e com o motivo, e nao com um rotulo", noCel[0].motivo);
  ok(!!noCel[0].tid, "a linha recebida guarda o tid — e por ele que ela nao repete");

  /* APPEND-ONLY: fechar de novo nao substitui, acrescenta. */
  A.logar("pipeline", {id: "a01", t: "Artigo"}, {id: "s1", t: "Levantamento"}, 2, 1);
  await A.SYNC.drenarFila();
  ok(srv.registros.length === 2, "o recuo virou OUTRA linha, e nao uma correcao da primeira",
     srv.registros.length);
  ok(B.getReg().length === 2, "e as duas estao no celular");
  ok(B.getReg().filter(o => o.para === 1).length === 1, "inclusive o recuo");

  /* ORDEM POR DATA DE ORIGEM, e nao por ordem de chegada. */
  const antiga = {id: "2020-01-01T00-00-00-000Z-tablet", dono: "dono-1", d: "2020-01-01",
                  pid: "leituras", proj_id: "l1", sub_id: "x1", proj_t: "Spinoza", sub_t: "Etica",
                  de: null, para: 2, vida: "ativo", motivo: "", aparelho: "tablet",
                  servidor_em: "2030-09-01T00:00:00.000Z"};
  const renders = B.aplicarRegistroOnline(antiga);
  const reg = B.getReg();
  ok(reg.length === 3 && reg[0].subId === "x1",
     "uma linha de 2020 entra NA FRENTE, e nao no fim da lista", reg.map(o => o.d));
  ok(JSON.stringify(renders) === JSON.stringify(["renderRegistro", "renderSemana", "renderVistaRevisao"]),
     "e pede os tres renders que leem o registro", renders);
}

console.log("\n=== 57. Nao duplica: por id, por aparelho, e entre os dois caminhos (9D.3) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();

  A.logar("pipeline", {id: "a01", t: "Artigo"}, {id: "s1", t: "Levantamento"}, 0, 2);
  await A.SYNC.drenarFila();
  const linha = JSON.parse(JSON.stringify(srv.registros[0]));
  ok(B.getReg().length === 1, "chegou uma vez");

  /* 1. Reler a mesma linha (delta com sobreposicao) nao repete. */
  ok(B.aplicarRegistroOnline(linha).length === 0, "reaplicar a MESMA linha nao devolve render");
  ok(B.getReg().length === 1, "e nao cria segunda copia");
  await B.SYNC.buscarDeltaRegistro();
  ok(B.getReg().length === 1, "nem o delta com sobreposicao de 30s");

  /* 2. Eco proprio: quem escreveu ja tem a linha. */
  const eco = A.SYNC.aplicarRegistroRemoto(linha);
  ok(eco.aplicou === false && /eco/.test(eco.motivo), "toque meu nao desce nunca", eco);
  ok(A.getReg().length === 1, "e o Mac continua com uma linha so");

  /* 3. A PONTE ENTRE OS DOIS CAMINHOS. O mesmo toque, agora chegando pelo
        estado.json: o tid ja esta visto, entao a descida legada o ignora. */
  const vistos = {};
  B.getReg().forEach(o => { if (o && o.tid) vistos[o.tid] = true; });
  /* A descida legada, que fica ate a 9G-3, nao repete o que ja desceu por aqui. */
  ok(srv.registros.every(r => vistos[r.id] === true),
     "toda linha do Supabase ja esta vista pelo criterio do estado.json",
     Object.keys(vistos));

  /* 4. Receber nao e tocar. */
  const filaB = B.SYNC.situacao().fila;
  A.logar("leituras", {id: "l1", t: "Spinoza"}, {id: "s9", t: "Etica II"}, 1, 2);
  await A.SYNC.drenarFila();
  ok(B.getReg().length === 2, "a segunda linha chegou ao celular");
  ok(B.SYNC.situacao().fila === filaB, "nem enfileirou subida de volta");

  /* 5. Reenviar o mesmo item, depois de uma drenagem que caiu no meio, e
        silencio — e nao erro que trava a fila. */
  const item = A.SYNC.registrar(
    {d: "2026-09-09", pid: "pipeline", projId: "a01", subId: "s1", para: 2},
    {id: srv.registros[0].id});
  const r = await A.SYNC.drenarFila();
  ok(!r.falha, "reenviar id ja gravado nao e falha", r.falha);
  ok(srv.repetidos === 1, "o servidor o descartou pela chave primaria", srv.repetidos);
  ok(A.SYNC.situacao().fila === 0, "e a fila nao travou", A.SYNC.situacao().fila);
}

console.log("\n=== 58. Offline, marca propria, e o que a 9D.3 NAO mudou ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();

  /* A fila e a MESMA, e a garantia de offline tambem. */
  srv.falhar = true;
  A.logar("pipeline", {id: "a01", t: "Artigo"}, {id: "s1", t: "Levantamento"}, 0, 2);
  ok(A.getReg().length === 1, "sem rede, a linha vale na hora no Mac");
  await A.SYNC.drenarFila();
  ok(A.SYNC.situacao().fila === 1, "e espera na fila", A.SYNC.situacao().fila);

  srv.falhar = false;
  B.logar("leituras", {id: "l1", t: "Spinoza"}, {id: "s9", t: "Etica"}, 1, 2);
  await B.SYNC.drenarFila();
  ok(A.getReg().length === 1, "o Mac ainda nao sabe da linha do celular");

  await A.SYNC.reconectar(true);
  ok(A.getReg().length === 2, "o delta do registro trouxe a linha do celular");
  ok(A.SYNC.situacao().fila === 0, "e a fila do Mac subiu depois", A.SYNC.situacao().fila);
  ok(B.getReg().length === 2, "e o celular recebeu a do Mac");
  ok(srv.registros.length === 2, "duas linhas no servidor, nenhuma perdida");

  /* MARCA PROPRIA: uma marca so faria a entrega de uma tabela adiantar o
     ponto de partida da outra. */
  const est = A.__armazem[A.SYNC_MARCA_KEY], reg = A.__armazem[A.SYNC_MARCA_REG_KEY];
  ok(A.SYNC_MARCA_REG_KEY === "cron:sync-marca-reg", "o registro tem marca propria",
     A.SYNC_MARCA_REG_KEY);
  ok(!!reg, "e ela avancou com a entrega do registro", reg);
  ok(est !== reg, "as duas marcas sao independentes", {estado: est, registro: reg});

  const nucleo = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  const sync = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "15-sync.js"), "utf8");
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const app = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "40-app.js"), "utf8");
  const corpoDe = (f, n) => { const p = f.split("function " + n + "(")[1]; return p ? p.split("\n}")[0] : ""; };

  /* UM ESCRITOR. */
  ok((nucleo.match(/SYNC\.registrar\(/g) || []).length === 1,
     "ha UM unico ponto que escreve registro online");
  ok((nucleo.match(/SYNC\.registrar\(/g) || []).length === 1,
     "e ele e o unico — o registro nao tem `salvarAlteracao`, tem tabela propria");
  ok(/instanteISO\(\)[\s\S]{0,600}?SYNC\.registrar\(/.test(corpoDe(nucleo, "logar")),
     "o instante e a subida no MESMO ato, dentro do logar()");
  ok((render.match(/SYNC\.registrar\(/g) || []).length === 0,
     "e nada no 30-render.js escreve registro por fora");

  /* UMA FORMULA PARA O ID, que e o que faz a ponte funcionar. */
  ok((nucleo.match(/replace\(\/\[:\.\]\/g,"-"\) \+ "-" \+ aparelhoId\(\)/g) || []).length === 1,
     "ha UMA formula do id do toque, e nao duas");
  ok(/idDoToque\(iso\)/.test(corpoDe(nucleo, "logar")),
     "o logar a usa para a chave do registro online");
  ok(/idDoToque\(iso\)/.test(corpoDe(nucleo, "logar")), "e o registro online tambem");

  /* NAO E DOMINIO DO cron_estado: o CHECK do Postgres nao o conhece. */
  const dominios = A.SINCRONIA.DOMINIOS;
  ok(dominios.indexOf("registro") < 0,
     "`registro` NAO entrou na lista de dominios do cron_estado", dominios);
  ok(/assinarRegistro\(aplicarRegistroOnline\)/.test(app),
     "ele tem caminho proprio, registrado pelo assinarRegistro");
  const assinados = (app.match(/assinarDominio\("(\w+)"/g) || []).map(x => x.match(/"(\w+)"/)[1]).sort();
  ok(JSON.stringify(assinados) === JSON.stringify(["dispensa", "estrutura_proj", "estrutura_sub", "evento", "item", "meta", "prioridade", "retomada", "rotina", "toefl", "triagem"]),  /* onze desde 19/11/2026: a estrutura ganhou aplicador */
     "e os dominios de estado agora sao nove", assinados);

  /* SEM MERGE, SEM RELOGIO, SEM LAPIDE — e a ausencia e o desenho. */
  const corpo = corpoDe(nucleo, "aplicarRegistroOnline");
  ok(!/venceRemoto|mesclar|\bdel\b/.test(corpo),
     "o aplicador do registro nao tem relogio, merge nem lapide");
  ok(/tid === linha\.id/.test(corpo), "a unica pergunta e se o id ja esta aqui");
  ok(/REG_TETO/.test(corpo) && /registro-arquivo/.test(corpo),
     "e o teto e o arquivo do excedente sao os mesmos do logar()");

  /* OS RENDERS, cada um comprovado no arquivo que o justifica. */
  ok(/renderRegistro/.test(corpoDe(render, "renderTrilhos")),
     "   renderRegistro desenha o painel");
  const regras = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "20-regras.js"), "utf8");
  ok(/getReg\(\)/.test(corpoDe(regras, "ritmoDoRegistro")) &&
     /ritmoDoRegistro/.test(corpoDe(render, "renderSemana")),
     "   renderSemana le o registro pelo ritmoDoRegistro");
  ok(/getReg\(\)/.test(corpoDe(regras, "revisaoDaSemana")),
     "   e a revisao da semana tambem le");

  /* O CAMINHO LEGADO SAIU INTEIRO (9G-3). A descida do registro pelo
     `est.historico` era a metade que o Supabase ja tinha absorvido na 9D.3: as
     duas conviviam pela chave `tid`, e sobrou a online. */
  ok(!/est\.historico/.test(nucleo) && !/t\.tipo !== "registro"/.test(nucleo),
     "a descida do registro pelo estado.json saiu na 9G-3");
  ok(/function aplicarRegistroOnline/.test(nucleo) && /\btid\b/.test(nucleo),
     "   e a descida online, com o mesmo criterio de `tid`, continua");
  /* 9G-2: o semMotivo saiu com o caminho publico — nao ha mais onde cortar. */
  ok(!/function semMotivo/.test(nucleo),
     "e o semMotivo saiu: o caminho publico que o exigia nao existe mais");
  ok((sync.match(/TABELA_REGISTRO/g) || []).length >= 4,
     "a camada fala com cron_registro em leitura, delta, Realtime e escrita");
  ok(/ignoreDuplicates:true/.test(sync.replace(/\s/g, "")),
     "e escreve com ON CONFLICT DO NOTHING — a tabela nao da UPDATE ao app");
}

console.log("\n=== 59. Marcar e DESMARCAR rotina atravessa aparelhos (9D.4) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const ID = "seg-min", DIA = A.dateKey;
  const linhaRot = (k) => srv.linhas.find(l => l.dominio === "rotina" && l.chave === k);
  const marcado = (X, dia, id) => !!(X.LS("cron:checks:" + dia, {}) || {})[id];

  ok(marcado(B, DIA, ID) === false, "o celular comeca sem a rotina marcada");
  A.toggleCheck(ID);
  await A.SYNC.drenarFila();

  ok(marcado(A, DIA, ID) === true, "o Mac marcou");
  ok(marcado(B, DIA, ID) === true, "e a marca chegou ao celular");
  const l = linhaRot(DIA + "/" + ID);
  ok(!!l && l.chave === DIA + "/" + ID, "a chave online e AAAA-MM-DD/idDaRotina", l && l.chave);
  ok(JSON.stringify(Object.keys(l.valor)) === JSON.stringify(["feito"]),
     "e o valor leva SO o `feito`", Object.keys(l.valor));
  ok(l.valor.feito === true, "com o valor certo");
  ok(l.del === false, "sem lapide: `feito:false` e um estado, nao uma ausencia", l.del);

  /* EXPIRA DE VELHA: a marca do dia nao e decisao, e cron_podar() a leva. */
  ok(!!l.expira_em, "a linha carrega expira_em", l.expira_em);
  const vida = (new Date(l.expira_em) - new Date(DIA + "T00:00:00.000Z")) / 86400000;
  ok(vida === 90, "de 90 dias contados a partir do DIA da marca, nao do envio", vida);

  /* DESMARCAR e o caso que so um estado resolve. */
  A.toggleCheck(ID);
  await A.SYNC.drenarFila();
  ok(marcado(A, DIA, ID) === false, "desmarcar no Mac desmarca ali");
  ok(marcado(B, DIA, ID) === false, "e desmarca tambem no celular");
  ok(linhaRot(DIA + "/" + ID).valor.feito === false,
     "porque `feito:false` viajou como estado", linhaRot(DIA + "/" + ID).valor);
  ok(srv.linhas.filter(l2 => l2.dominio === "rotina").length === 1,
     "e continua UMA linha: e a mesma chave", srv.linhas.filter(l2 => l2.dominio === "rotina").length);

  /* A COPIA EM MEMORIA. Sem atualiza-la, o renderHoje repinta o valor velho. */
  A.toggleCheck(ID);
  await A.SYNC.drenarFila();
  ok(B.__checks()[ID] === true, "o `checks` em memoria do celular acompanha o que desceu", B.__checks()[ID]);
  ok(A.__checks()[ID] === true, "e o do Mac, o que ele mesmo escreveu");
}

console.log("\n=== 60. Um funil, tres escritores, e o que a 9D.4 NAO tem (9D.4) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const linhaRot = (k) => srv.linhas.find(l => l.dominio === "rotina" && l.chave === k);
  const marcado = (X, dia, id) => !!(X.LS("cron:checks:" + dia, {}) || {})[id];
  const DIA = A.dateKey, ONTEM = "2026-09-08";

  /* marcarAtrasada grava na DATA DE ORIGEM, e e ela que viaja. */
  A.marcarAtrasada(ONTEM, "ter-art");
  await A.SYNC.drenarFila();
  ok(marcado(B, ONTEM, "ter-art") === true, "a marca de um dia passado chegou ao celular");
  ok(!!linhaRot(ONTEM + "/ter-art"), "na chave do dia de ORIGEM", ONTEM + "/ter-art");
  ok(!linhaRot(DIA + "/ter-art"), "e nao na de hoje");

  /* limparHoje desmarca uma a uma, e o outro aparelho fica sabendo. */
  A.toggleCheck("seg-min");
  A.toggleCheck("seg-esc");
  await A.SYNC.drenarFila();
  ok(marcado(B, DIA, "seg-min") && marcado(B, DIA, "seg-esc"), "duas marcas de hoje no celular");
  A.limparHoje();
  await A.SYNC.drenarFila();
  ok(!marcado(A, DIA, "seg-min") && !marcado(A, DIA, "seg-esc"), "limpar desmarcou as duas no Mac");
  ok(!marcado(B, DIA, "seg-min") && !marcado(B, DIA, "seg-esc"),
     "e o celular soube — limpar nao e esvaziar a gaveta em silencio");
  ok(marcado(B, ONTEM, "ter-art") === true, "e limpar HOJE nao encostou em ontem");

  /* Receber nao e tocar. */
  const filaB = B.SYNC.situacao().fila;
  A.toggleCheck("seg-acad");
  await A.SYNC.drenarFila();
  ok(marcado(B, DIA, "seg-acad"), "a marca seguinte chegou");
  ok(B.SYNC.situacao().fila === filaB, "nem enfileirou subida de volta");
  const eco = A.SYNC.aplicarRemoto(linhaRot(DIA + "/seg-acad"));
  ok(eco.aplicou === false && /eco/.test(eco.motivo), "e o eco proprio e recusado", eco);

  /* Aplicar duas vezes o mesmo valor nao pede render a toa. */
  ok(B.aplicarRotinaOnline({chave: DIA + "/seg-acad", valor: {feito: true}}).length === 0,
     "reaplicar o mesmo valor nao pede render");
  const renders = B.aplicarRotinaOnline({chave: DIA + "/seg-acad", valor: {feito: false}});
  ok(JSON.stringify(renders) === JSON.stringify(["renderHoje", "renderVistaRevisao"]),
     "e a mudanca pede os dois renders que leem cron:checks", renders);

  /* ESTRUTURA: um funil, e nenhum caminho legado a preservar. */
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const nucleo = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  const regras = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "20-regras.js"), "utf8");
  const corpoDe = (f, n) => { const p = f.split("function " + n + "(")[1]; return p ? p.split("\n}")[0] : ""; };

  const pontos = (f, d) => (f.match(new RegExp('salvarAlteracao\\(\\s*"' + d + '"', "g")) || []).length;
  ok(pontos(render, "rotina") === 2 && pontos(corpoDe(render, "tocarRotina"), "rotina") === 1 &&
     pontos(corpoDe(render, "tocarMinhaRotina"), "rotina") === 1,
     "ha DOIS pontos que escrevem rotina online: o da marca e, desde 28/12/2026, o da rotina que voce cria");
  const grava = (render.match(/save\("cron:checks:"/g) || []).length +
                (nucleo.match(/save\("cron:checks:"/g) || []).length;
  ok(grava === 2, "e so DOIS lugares gravam cron:checks: o funil e a descida", grava);
  ok(/save\("cron:checks:"/.test(corpoDe(render, "tocarRotina")), "   o funil");
  ok(/save\("cron:checks:"/.test(corpoDe(nucleo, "aplicarRotinaOnline")), "   e o aplicador");
  ["toggleCheck", "marcarAtrasada", "limparHoje"].forEach(f => {
    ok(/tocarRotina\(/.test(corpoDe(render, f)), "   " + f + " passa pelo funil");
  });

  /* NAO HA CAMINHO LEGADO PARA ESTE DOMINIO, e nao se inventou um. */
  ok(pontos(nucleo, "rotina") === 0, "e nenhum mora no nucleo: receber nao escreve");
  ok(typeof A.enfileirarToque === "undefined",
     "e nao ha mais toque nenhum a emitir: a subida legada saiu na 9G-2");
  /* A assercao media isto contra o corpo do buscarEstado, que saiu na 9G-3 —
     e contra uma funcao que nao existe ela passaria sozinha, provando nada.
     O sujeito, agora, e o ARTEFATO: a dobra continua sem secao de rotina, e e
     por isso que nao ha caminho legado a preservar neste dominio. */
  const dobraSrc = fs.readFileSync(path.join(RAIZ, "scripts", "dobrar_toques.py"), "utf8");
  const secoes = (dobraSrc.match(/^\s{8}"(\w+)": \{\},$/gm) || []).map(l => l.match(/"(\w+)"/)[1]);
  ok(secoes.indexOf("rotina") < 0 && secoes.indexOf("rotinas") < 0,
     "e o estado.json do pipeline nunca ganhou secao de rotina", secoes);

  /* Os leitores, cada um comprovado onde mora. */
  ok(/cron:checks:/.test(corpoDe(regras, "atrasadas")), "   atrasadas() le cron:checks");
  ok(/cron:checks:/.test(corpoDe(regras, "revisaoDaSemana")), "   e a revisao da semana tambem");
  ok(!/cron:checks/.test(corpoDe(render, "renderSemana")),
     "   e renderSemana NAO le — por isso ele nao entra nos renders");
}

console.log("\n=== 61. Dispensar uma rotina atrasada atravessa aparelhos (9D.5) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const DIA = "2026-09-08", ID = "ter-art";
  const K = DIA + "|" + ID, ONLINE = "rotina/" + DIA + "/" + ID;
  const dispensada = (X, k) => !!(X.LS("cron:hoje-dispensados", {}) || {})[k];
  const linhaDisp = (k) => srv.linhas.find(l => l.dominio === "dispensa" && l.chave === k);

  ok(dispensada(B, K) === false, "o celular comeca sem a dispensa");
  A.dispensarAtrasada(DIA, ID);
  await A.SYNC.drenarFila();

  ok(dispensada(A, K) === true, "o Mac dispensou");
  ok(dispensada(B, K) === true, "e a dispensa chegou ao celular");

  /* AS DUAS FORMAS DA CHAVE: `|` no aparelho, `rotina/.../...` no estado. */
  const l = linhaDisp(ONLINE);
  ok(!!l, "a chave online e rotina/AAAA-MM-DD/id", srv.linhas.filter(x => x.dominio === "dispensa").map(x => x.chave));
  ok(Object.keys(B.LS("cron:hoje-dispensados", {})).indexOf(K) >= 0,
     "e no aparelho ela continua sendo AAAA-MM-DD|id", Object.keys(B.LS("cron:hoje-dispensados", {})));
  ok(JSON.stringify(l.valor) === "{}", "o valor e vazio: a chave ja diz tudo", l.valor);
  ok(l.del === false, "sem lapide: nao existe desdispensar", l.del);

  /* Expira de velha, com a mesma vida da marca de rotina. */
  ok(!!l.expira_em, "a linha carrega expira_em", l.expira_em);
  const vida = (new Date(l.expira_em) - new Date(DIA + "T00:00:00.000Z")) / 86400000;
  ok(vida === 90, "de 90 dias a partir do DIA dispensado, nao do envio", vida);

  /* O efeito de verdade: a rotina para de aparecer no bloco do celular. */
  ok(B.atrasadas().every(o => !(o.dia === DIA && o.id === ID)),
     "e o `ficou para tras` do celular deixou de listar aquela rotina");

  /* Chave de outra forma e IGNORADA, e nao adivinhada. */
  const antes = JSON.stringify(B.LS("cron:hoje-dispensados", {}));
  /* A forma `meta-aviso/AAAA-MM` vale desde 28/12/2026: ver a secao 88. */
  ok(["meta-aviso/", "meta-aviso/2026-9", "outra/2026-09"].every(k => B.aplicarDispensaOnline({chave: k}).length === 0),
     "uma chave de duas partes que nao e o aviso de um mes e ignorada");
  ok(B.aplicarDispensaOnline({chave: "rotina/so-duas-partes"}).length === 0,
     "e uma chave malformada tambem");
  /* O caso que so o PREFIXO pega: tres partes, forma errada. */
  ok(B.aplicarDispensaOnline({chave: "meta-aviso/2026-09/x"}).length === 0,
     "e uma de tres partes com o prefixo errado — quem recusa aqui e o prefixo");
  ok(JSON.stringify(B.LS("cron:hoje-dispensados", {})) === antes,
     "nenhuma das duas sujou a gaveta");
}

console.log("\n=== 62. Um funil, sem caminho legado, e a 9D fechada (9D.5) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const DIA = "2026-09-07", ID = "seg-esc";
  const dispensada = (X, k) => !!(X.LS("cron:hoje-dispensados", {}) || {})[k];

  /* Receber nao e tocar. */
  const filaB = B.SYNC.situacao().fila;
  A.dispensarAtrasada(DIA, ID);
  await A.SYNC.drenarFila();
  ok(dispensada(B, DIA + "|" + ID), "a dispensa chegou");
  ok(B.SYNC.situacao().fila === filaB, "nem enfileirou subida de volta");
  const eco = A.SYNC.aplicarRemoto(
    srv.linhas.find(l => l.dominio === "dispensa" && l.chave === "rotina/" + DIA + "/" + ID));
  ok(eco.aplicou === false && /eco/.test(eco.motivo), "e o eco proprio e recusado", eco);
  ok(B.aplicarDispensaOnline({chave: "rotina/" + DIA + "/" + ID}).length === 0,
     "reaplicar a mesma dispensa nao pede render");

  /* Offline: a decisao vale na hora e espera na fila. */
  srv.falhar = true;
  A.dispensarAtrasada("2026-09-06", "dom-rev");
  ok(dispensada(A, "2026-09-06|dom-rev"), "sem rede, a dispensa vale na hora no Mac");
  await A.SYNC.drenarFila();
  ok(A.SYNC.situacao().fila === 1, "e fica na fila", A.SYNC.situacao().fila);
  srv.falhar = false;
  await A.SYNC.reconectar(true);
  ok(A.SYNC.situacao().fila === 0, "que sobe na reconexao");
  ok(dispensada(B, "2026-09-06|dom-rev"), "e chega ao celular");

  /* ESTRUTURA. */
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const nucleo = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  const regras = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "20-regras.js"), "utf8");
  const corpoDe = (f, n) => { const p = f.split("function " + n + "(")[1]; return p ? p.split("\n}")[0] : ""; };

  const pontos = (f, d) => (f.match(new RegExp('salvarAlteracao\\(\\s*"' + d + '"', "g")) || []).length;
  ok(pontos(render, "dispensa") === 2 && pontos(corpoDe(render, "tocarDispensa"), "dispensa") === 1 &&
     pontos(corpoDe(render, "dispensarAviso"), "dispensa") === 1,
     "ha DOIS pontos que escrevem dispensa online: o da rotina e, desde 28/12/2026, o do aviso de metas");
  const app = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "40-app.js"), "utf8");
  ok(pontos(app, "dispensa") === 1 && pontos(corpoDe(app, "marcarAbertura"), "dispensa") === 1,
     "   e um terceiro, no 40-app.js, que nao e decisao sua: a abertura do dia (ver a secao 89)");
  const grava = (render.match(/save\(ATRASO_KEY/g) || []).length +
                (nucleo.match(/save\(ATRASO_KEY/g) || []).length +
                (regras.match(/save\(ATRASO_KEY/g) || []).length;
  ok(grava === 2, "e so DOIS lugares gravam a chave: o funil e a descida", grava);
  ok(/save\(ATRASO_KEY/.test(corpoDe(render, "tocarDispensa")), "   o funil");
  ok(/save\(ATRASO_KEY/.test(corpoDe(nucleo, "aplicarDispensaOnline")), "   e o aplicador");
  ok(/tocarDispensa\(/.test(corpoDe(render, "dispensarAtrasada")),
     "   e dispensarAtrasada passa por ele");
  ok(/podarDispensados\(\)/.test(corpoDe(render, "tocarDispensa")),
     "a poda local dos sete dias continua acontecendo na escrita");

  /* Sem caminho legado — nao havia, e nao se inventou um. */
  ok(pontos(nucleo, "dispensa") === 0, "e nenhum mora no nucleo: receber nao escreve");
  ok(typeof A.enfileirarToque === "undefined",
     "e nao ha mais toque nenhum a emitir: a subida legada saiu na 9G-2");

  /* Um render, e so um. */
  const corpo = corpoDe(nucleo, "aplicarDispensaOnline");
  ok(/renderHoje/.test(corpo) && !/renderVistaRevisao|renderSemana/.test(corpo),
     "o unico render e renderHoje", corpo.match(/render\w+/g));
  ok(/ATRASO_KEY/.test(corpoDe(regras, "atrasadas")),
     "   porque atrasadas() e o unico leitor, e ele desenha no Hoje");

  /* A 9D esta fechada: os onze dominios do esquema, sete conectados. */
  const dominios = A.SINCRONIA.DOMINIOS;
  ok(dominios.length === 11, "o esquema segue com onze dominios", dominios.length);
  ["triagem", "retomada", "rotina", "dispensa"].forEach(d => {
    ok(dominios.indexOf(d) >= 0, "   " + d + " esta no esquema desde a 9A");
  });
  ok(["estrutura_proj", "estrutura_sub"]
       .every(d => !new RegExp('salvarAlteracao\\(\\s*"' + d + '"').test(render + regrasSrc)),
     "e a estrutura, que sobra da 9E, nao foi antecipada");
}

console.log("\n=== 63. Progresso do trilho online, e o `em` que era do relogio errado (9E) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const sub = (X, pid, projId, subId) => {
    let achado = null;
    (X.getProjs(pid) || []).forEach(pr => { if (pr.id === projId)
      (pr.subs || []).forEach(x => { if (x.id === subId) achado = x; }); });
    return achado;
  };
  const alvo = (() => {
    const pr = (A.getProjs("pipeline") || [])[0];
    return pr && pr.subs && pr.subs[0] ? {projId: pr.id, subId: pr.subs[0].id} : null;
  })();
  ok(!!alvo, "ha um subitem de trilho para exercitar", alvo);

  const antes = sub(B, "pipeline", alvo.projId, alvo.subId).st;
  const r = A.marcarSub("pipeline", alvo.projId, alvo.subId, (antes + 1) % 3);
  await A.SYNC.drenarFila();
  ok(!!r, "o Mac marcou o subitem", r);

  const noMac = sub(A, "pipeline", alvo.projId, alvo.subId);
  const noCel = sub(B, "pipeline", alvo.projId, alvo.subId);
  ok(noCel.st === noMac.st, "e o progresso chegou ao celular", {mac: noMac.st, cel: noCel.st});
  ok(noCel.em === noMac.em, "com o MESMO instante da decisao", {mac: noMac.em, cel: noCel.em});

  /* O `em` VEM DO RELOGIO MONOTONICO, e nao de um new Date() proprio. */
  const l = srv.linhas.find(x => x.dominio === "item" &&
                            x.chave === "pipeline/" + alvo.projId + "/" + alvo.subId);
  ok(!!l && l.em === noMac.em,
     "o `em` do subitem e o MESMO ISO que subiu na linha online",
     {sub: noMac.em, online: l && l.em});
  const reg = srv.registros[srv.registros.length - 1];
  ok(!!reg && reg.id.indexOf(noMac.em.replace(/[:.]/g, "-")) === 0,
     "e a linha do registro carrega esse mesmo instante na chave", reg && reg.id);
  ok(l.valor.st === noMac.st, "com o st", l.valor);
  ok("vida" in l.valor && "voltar_em" in l.valor && "vidaDesde" in l.valor,
     "e a vida inteira, como o esquema declara", Object.keys(l.valor));

  /* O MONOTONICO DESEMPATA. Duas marcacoes seguidas no mesmo milissegundo
     recebiam o mesmo `em` quando ele vinha do relogio de parede. */
  A.__congelar(Date.UTC(2026, 8, 9, 12, 0, 0));
  const e1 = A.marcarSub("pipeline", alvo.projId, alvo.subId, (noMac.st + 1) % 3);
  const em1 = sub(A, "pipeline", alvo.projId, alvo.subId).em;
  A.marcarSub("pipeline", alvo.projId, alvo.subId, (noMac.st + 2) % 3);
  const em2 = sub(A, "pipeline", alvo.projId, alvo.subId).em;
  A.__descongelar();
  ok(!!e1 && em1 !== em2, "duas marcacoes no MESMO milissegundo recebem instantes distintos",
     {primeira: em1, segunda: em2});
  ok(em2 > em1, "e a segunda e mais nova — o desempate funciona", {em1, em2});
}

console.log("\n=== 64. Dois escritores: voce e o pipeline (9E) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const sub = (X, pid, projId, subId) => {
    let achado = null;
    (X.getProjs(pid) || []).forEach(pr => { if (pr.id === projId)
      (pr.subs || []).forEach(x => { if (x.id === subId) achado = x; }); });
    return achado;
  };
  const pr = (A.getProjs("pipeline") || [])[0];
  const projId = pr.id, subId = pr.subs[0].id;

  /* O pipeline escreve pelo caminho legado, como "mais um aparelho": um toque
     `registro` com aparelho "cowork", dobrado em est.itens. E por ali que ele
     desce — a 9E NAO o transformou num escritor do Supabase. */
  A.marcarSub("pipeline", projId, subId, 1);
  await A.SYNC.drenarFila();
  const meuEm = sub(A, "pipeline", projId, subId).em;

  /* 1. O pipeline mais NOVO vence: progresso e fato verificavel. */
  const doPipeline = {quando: "2099-01-01T00:00:00.000Z", st: 2, vida: "ativo", motivo: ""};
  const x = sub(A, "pipeline", projId, subId);
  ok(A.mesclarItem(x, doPipeline) === true, "o pipeline mais novo entra");
  ok(x.st === 2 && x.em === doPipeline.quando, "e o progresso dele manda", {st: x.st, em: x.em});

  /* 2. O pipeline mais VELHO nao desfaz a sua decisao. */
  const velho = {quando: "2020-01-01T00:00:00.000Z", st: 0, vida: "ativo", motivo: ""};
  ok(A.mesclarItem(x, velho) === false, "o pipeline mais velho NAO desfaz o que voce fez");
  ok(x.st === 2, "e o st fica onde estava", x.st);
  ok(A.mesclarItem(x, {quando: x.em, st: 0}) === false, "empate exato tambem fica como esta");

  /* 3. A FRONTEIRA NAO E O DESEMPATE, e ela esta no dado: o pipeline RECUSA
        subitem de prova "estrela". Isso e do pipeline, e a 9E nao o move.
        Desde 2026-10-13 a recusa mora na funcao do banco que o --registrar e
        o Cowork chamam (sql/cron_pipeline_marcar.sql), ANTES de qualquer
        escrita — e nao ha mais --forcar que a atravesse. */
  const pipe = fs.readFileSync(path.join(RAIZ, "scripts", "dobrar_toques.py"), "utf8");
  const fn = fs.readFileSync(path.join(RAIZ, "sql", "cron_pipeline_marcar.sql"), "utf8")
    .split("as $$")[1].split("$$;")[0];
  const iEstrela = fn.indexOf("= 'estrela' then");
  const iEscrita = fn.indexOf("update public.cron_estado");
  ok(iEstrela > 0 && iEscrita > iEstrela, "a funcao recusa subitem de prova `estrela` antes de escrever",
     {estrela: iEstrela, escrita: iEscrita});
  ok(/decisão do autor/.test(fn) && !/p_forcar/.test(fn), "e diz por que, sem porta de excecao");
  ok(/aparelho = 'cowork'/.test(fn) && /'cowork', null\)/.test(fn),
     "e escreve como um aparelho a mais, e nao como autoridade");
  ok(/RPC_MARCAR = "\/rpc\/cron_pipeline_marcar"/.test(pipe) && !/def publicar_online/.test(pipe),
     "o --registrar so pede a marcacao a funcao; o publicador proprio saiu");
  const dominios = (fn.match(/dominio = '(\w+)'|values \(v_dono, '(\w+)'/g) || [])
    .map(x => x.match(/'(\w+)'/)[1]);
  ok(dominios.length >= 2 && dominios.every(d => d === "item"),
     "e so no dominio `item`: continua afirmando um fato seu, nao espelhando estado", dominios);

  /* 4. Receber nao e tocar: aplicar um item remoto nao gera toque nem fila. */
  const B = criarAparelho("celular", srv).__conectar();
  const filaB = B.SYNC.situacao().fila;
  const linha = srv.linhas.find(l => l.dominio === "item");
  const renders = B.aplicarItemOnline(linha);
  ok(renders.length === 4, "o item aplicado pede os quatro renders do progresso", renders);
  ok(B.SYNC.situacao().fila === filaB, "nem enfileirou subida de volta");
  ok(B.aplicarItemOnline(linha).length === 0, "e reaplicar a mesma linha nao repinta");

  /* 5. Progresso NAO cria estrutura. */
  ok(B.aplicarItemOnline({chave: "pipeline/nao-existe/x1", em: "2099-01-01T00:00:00.000Z",
                          valor: {st: 2}}).length === 0,
     "progresso de peca que este aparelho nao conhece nao pousa em lugar nenhum");
  ok(!(B.getProjs("pipeline") || []).some(p => p.id === "nao-existe"),
     "e nao inventa o projeto: estrutura e outro dominio");
}

console.log("\n=== 65. O guia do TOEFL online, e a estrutura que a 9E NAO fez (9E) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const IID = Object.keys(A.guiaStore()).length ? Object.keys(A.guiaStore())[0]
            : A.TOEFL_GUIA[A.TOEFL_FASES[0]].itens[0].id;

  A.marcarGuia(IID, true);
  await A.SYNC.drenarFila();
  ok(A.guiaStore()[IID].feito === true, "o Mac marcou o item do guia");
  ok(!!B.guiaStore()[IID] && B.guiaStore()[IID].feito === true, "e chegou ao celular",
     B.guiaStore()[IID]);
  ok(B.guiaStore()[IID].em === A.guiaStore()[IID].em, "com o mesmo instante");

  const l = srv.linhas.find(x => x.dominio === "toefl" && x.chave === IID);
  ok(!!l && l.chave === IID, "a chave online e o id do item do guia", l && l.chave);
  ok(JSON.stringify(Object.keys(l.valor)) === JSON.stringify(["feito"]),
     "e o valor leva SO o `feito`", Object.keys(l.valor));

  /* DESMARCAR viaja; ausencia nao e false. */
  A.marcarGuia(IID, false);
  await A.SYNC.drenarFila();
  ok(B.guiaStore()[IID].feito === false, "desmarcar tambem atravessa");
  ok(A.mesclarToefl({}, "x9", {quando: "", feito: true}) === false,
     "e sem instante nada entra — ausencia e `nunca decidido`, nao false");

  /* Um merge, duas descidas. */
  const nucleo = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  const corpoDe = (f, n) => { const p = f.split("function " + n + "(")[1]; return p ? p.split("\n}")[0] : ""; };

  ok((nucleo.match(/function mesclarToefl/g) || []).length === 1, "ha UMA implementacao de merge do guia");
  ok(!/function aplicarToeflDoEstado/.test(nucleo), "o caminho legado saiu na 9G-3");
  ok(/aplicarToeflOnline[\s\S]*?mesclarToefl/.test(nucleo), "e o online a usa");
  ok((nucleo.match(/function mesclarItem/g) || []).length === 1, "ha UMA implementacao de merge do item");
  ok(/mesclarItem/.test(corpoDe(nucleo, "aplicarItemOnline")), "o online a usa");
  ok(!/mesclarItem\(x, r &&/.test(nucleo),
     "e a descida do estado.json, que era a outra consumidora, saiu na 9G-3");

  /* UM FUNIL POR ESCRITOR HUMANO. */
  ok((regrasSrc.match(/SYNC\.salvarAlteracao\(\s*"toefl"/g) || []).length === 1,
     "ha UM unico ponto que escreve toefl online");
  ok((nucleo.match(/salvarAlteracao\(\s*"toefl"/g) || []).length +
     (regrasSrc.match(/salvarAlteracao\(\s*"toefl"/g) || []).length === 1,
     "e UMA unica escrita online de toefl — a migracao passou a usar o funil");
  ok(/marcarGuia\(it\.id, true, TOEFL_EM\)/.test(nucleo),
     "a migracao do guia passa pelo funil, com o piso fixo no passado");
  ok((render.match(/SYNC\.salvarAlteracao\(\s*"item"/g) || []).length === 1,
     "ha UM unico ponto que escreve item online");
  ok((render.match(/x\.em\s*=\s*new Date\(\)/g) || []).length === 0,
     "e NENHUM subitem carimba mais o proprio new Date()");
  ["marcarSub", "ciclarVida"].forEach(f => {
    ok(/tocarItem\(/.test(corpoDe(render, f)), "   " + f + " passa pelo funil");
  });

  /* A ESTRUTURA FICOU FORA DA 9E, de proposito: esperava o merge de tres vias.
     Desde 19/11/2026 ela entra — o nome, o arquivamento da peca e a submissao —,
     e so pelos dois escritores proprios. */
  ok(/escreverEstruturaOnline\("estrutura_proj"/.test(render) && /escreverEstruturaOnline\("estrutura_sub"/.test(render),
     "estrutura_proj e estrutura_sub estao conectadas desde 19/11/2026, pelo escreverEstruturaOnline");
  const SQL = fs.readFileSync(path.join(RAIZ, "sql", "cron_estado.sql"), "utf8");
  ok(/cron_estrutura_base/.test(SQL), "a cron_estrutura_base continua no esquema, intacta");
  ok(/grant select\s+on public\.cron_estrutura_base/.test(SQL),
     "e o app segue com SELECT e mais nada: quem escreve a base e o pipeline");
  /* SUPERADO PELA 9G-0 B1: o pipeline passou a escrever a base, e e justamente
     isso que destrava o merge de tres vias. O que a 9E guardava aqui — que a
     base nao fosse forjada — continua guardado na secao 67, com mais precisao.
     A ESTRUTURA em si segue sem escritor no aplicativo, que e o outro metade
     do bloqueio. */
  const PIPE_CODIGO = fs.readFileSync(path.join(RAIZ, "scripts", "dobrar_toques.py"), "utf8")
    .split("\n").filter(l => !/^\s*#/.test(l)).join("\n");
  ok(/cron_estrutura_base/.test(PIPE_CODIGO),
     "e a base passou a ser escrita pelo publicador da estrutura (9G-0 B1)");
}

console.log("\n=== 66. O merge de tres vias da estrutura (9G-0 B1) ===");
{
  const A = criarAparelho("mac", criarServidor());
  const M = (local, entrada, base, temBase) => A.mesclarEstrutura(local, entrada, base, temBase);

  /* (a) MUDANCA APENAS LOCAL. O pipeline publicou "Artigo", voce renomeou para
         "Artigo sobre Lutero", e a publicacao seguinte traz "Artigo" de novo —
         porque o pipeline nao mexeu nisso. E o defeito que a base corrige. */
  let r = M("Artigo sobre Lutero", "Artigo", "Artigo", true);
  ok(r.escreve === false, "(a) so voce mexeu: o pipeline NAO desfaz o seu rename", r);
  ok(r.conflito === false, "    e nao ha conflito a registrar");

  /* (b) MUDANCA APENAS REMOTA. Voce nao tocou; o pipeline renomeou. Entra. */
  r = M("Artigo", "Artigo revisado", "Artigo", true);
  ok(r.escreve === true, "(b) so o pipeline mexeu: e atualizacao legitima, e entra", r);
  ok(r.conflito === false, "    e tambem nao ha conflito");

  /* (c) MUDANCA CONCORRENTE. Os dois mexeram no MESMO campo, a partir da mesma
         base. Ai sim ha conflito — e ele nao pode ser silencioso. */
  r = M("Artigo do Jonathan", "Artigo revisado", "Artigo", true);
  ok(r.escreve === true && r.conflito === true,
     "(c) os dois mexeram no mesmo campo: conflito real, e fica registrado", r);

  /* Nada mudou em lugar nenhum: nao escreve e nao inventa conflito. */
  r = M("Artigo", "Artigo", "Artigo", true);
  ok(r.escreve === false && r.conflito === false, "ninguem mexeu: nada acontece", r);

  /* SEM BASE, DUAS VIAS — e e o certo. Uma peca publicada pela primeira vez nao
     tem terceira via, e tem de entrar. E tambem o motivo de a regra ainda nao
     estar ligada: contra uma base VAZIA, "o pipeline nunca mudou nada" e
     verdade sobre tudo, e nenhuma atualizacao legitima passaria. */
  r = M("", "Artigo novo", null, false);
  ok(r.escreve === true, "sem base, uma peca nova entra (duas vias, como hoje)", r);
  r = M("Artigo", "Artigo", null, false);
  ok(r.escreve === false, "e sem base, o que ja e igual continua nao escrevendo", r);

  /* Vale para qualquer campo, e nao so texto: `medida` e `ordem` sao objetos e
     numeros, e a comparacao e por valor. */
  ok(M({n: 3}, {n: 3}, {n: 3}, true).escreve === false, "compara objetos por valor");
  ok(M({n: 3}, {n: 4}, {n: 3}, true).escreve === true, "e ve a mudanca dentro deles");

  /* A REGRA ESTA LIGADA desde a primeira publicacao real. */
  const nucleo = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  const corpoEntrada = nucleo.split("function mesclarEntrada(")[1].split("\n}")[0];
  ok(/entradaPodeEscrever\(/.test(corpoEntrada),
     "o mesclarEntrada consulta a terceira via, campo a campo");
  ok(/estruturaBase\(\)/.test(corpoEntrada),
     "e a baseline vem da copia local da cron_estrutura_base");
  ok((nucleo.match(/function mesclarEstrutura/g) || []).length === 1,
     "e ha UMA implementacao da regra");
  ok(/mesclarEstrutura\(/.test(nucleo.split("function entradaPodeEscrever(")[1].split("\n}")[0]),
     "usada por um ponto so");
}

console.log("\n=== 68. A baseline real no merge de entrada (9G-0 B1) ===");
{
  const srv = criarServidor();
  /* A baseline como ela existe em producao: o projeto sem `t` (o entrada.json
     so traz `id` no nivel do projeto) e o subitem com `t`. */
  const A = criarAparelho("mac", srv, {storage: {
    "cron:estrutura-base": JSON.stringify({
      "pipeline/a01":        {tipo:"projeto", valor:{}, gerado_em:"2026-08-26T14:05:00Z"},
      "pipeline/a01/a01-1":  {tipo:"subitem", valor:{t:"Levantamento"}, gerado_em:"2026-08-26T14:05:00Z"}
    })
  }});

  ok(Object.keys(A.estruturaBase()).length === 2, "a copia local da baseline e lida",
     Object.keys(A.estruturaBase()));

  const sub = () => {
    let x = null;
    (A.getProjs("pipeline") || []).forEach(p => { if (p.id === "a01")
      (p.subs || []).forEach(s => { if (s.id === "a01-1") x = s; }); });
    return x;
  };
  const publicar = (tSub) => {
    A.save("cron:entrada", {_gerado_em: "2026-09-10T10:00:00Z", paineis: {pipeline: [
      {id: "a01", subs: [{id: "a01-1", t: tSub}]}]}});
    A.mesclarEntrada();
  };

  /* (1) SO VOCE MEXEU. A baseline diz "Levantamento", voce renomeou, e a
         publicacao repete "Levantamento": o pipeline nao mexeu, e o seu
         rename SOBREVIVE. E o defeito que a terceira via corrige. */
  const projs = A.getProjs("pipeline");
  projs.forEach(p => { if (p.id === "a01") (p.subs||[]).forEach(x => {
    if (x.id === "a01-1") x.t = "Levantamento do Jonathan"; }); });
  A.setProjs("pipeline", projs);
  publicar("Levantamento");
  ok(sub().t === "Levantamento do Jonathan",
     "(1) so voce mexeu: a publicacao NAO desfaz o seu rename", sub().t);

  /* (2) SO O PIPELINE MEXEU. Volta o local ao valor da baseline; a publicacao
         traz outro. Entra. */
  const p2 = A.getProjs("pipeline");
  p2.forEach(p => { if (p.id === "a01") (p.subs||[]).forEach(x => {
    if (x.id === "a01-1") x.t = "Levantamento"; }); });
  A.setProjs("pipeline", p2);
  publicar("Levantamento revisado");
  ok(sub().t === "Levantamento revisado",
     "(2) so o pipeline mexeu: atualizacao legitima entra", sub().t);

  /* (3) OS DOIS MEXERAM. Vence o relogio da publicacao, e o conflito FICA
         REGISTRADO — escrever em silencio e o que esta fase acaba. */
  const p3 = A.getProjs("pipeline");
  p3.forEach(p => { if (p.id === "a01") (p.subs||[]).forEach(x => {
    if (x.id === "a01-1") x.t = "Levantamento do Jonathan"; }); });
  A.setProjs("pipeline", p3);
  const antes = (A.LS("cron:estrutura-conflitos", []) || []).length;
  publicar("Levantamento auditado");
  ok(sub().t === "Levantamento auditado", "(3) conflito real: vence a publicacao", sub().t);
  const conf = A.LS("cron:estrutura-conflitos", []) || [];
  ok(conf.length === antes + 1, "e o conflito ficou registrado", conf.length - antes);
  ok(conf[conf.length-1].seu === "Levantamento do Jonathan" &&
     conf[conf.length-1].campo === "t" &&
     conf[conf.length-1].chave === "pipeline/a01/a01-1",
     "com o que era seu, o campo e a peca", conf[conf.length-1]);

  /* (4) SEM BASELINE PARA O CAMPO: duas vias, como antes. O projeto tem linha
         na base, mas o `valor` nao conhece `t` — e o caso real da producao. */
  A.save("cron:entrada", {_gerado_em: "2026-09-10T11:00:00Z", paineis: {pipeline: [
    {id: "a01", t: "Titulo vindo do pipeline"}]}});
  A.mesclarEntrada();
  const proj = (A.getProjs("pipeline") || []).find(p => p.id === "a01");
  ok(proj.t === "Titulo vindo do pipeline",
     "(4) baseline sem o campo: duas vias, e a publicacao entra", proj.t);

  /* (5) SEM BASELINE NENHUMA: idem — e o estado de um aparelho que nunca ligou
         a sincronia. */
  const B = criarAparelho("celular", srv);
  ok(Object.keys(B.estruturaBase()).length === 0, "o celular nao tem baseline");
  B.save("cron:entrada", {_gerado_em: "2026-09-10T12:00:00Z", paineis: {pipeline: [
    {id: "a01", subs: [{id: "a01-1", t: "Do pipeline, sem baseline"}]}]}});
  B.mesclarEntrada();
  let sb = null;
  (B.getProjs("pipeline") || []).forEach(p => { if (p.id === "a01")
    (p.subs || []).forEach(x => { if (x.id === "a01-1") sb = x; }); });
  ok(sb.t === "Do pipeline, sem baseline",
     "(5) sem baseline, o merge continua de duas vias", sb.t);

  /* (6) PROGRESSO CONTINUA SEPARADO. O merge de entrada nao encosta em st nem
         em vida, e a baseline nao carrega progresso. */
  const nucleo68 = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "10-nucleo.js"), "utf8");
  const corpoEntrada68 = nucleo68.split("function mesclarEntrada(")[1].split("\n}")[0];
  ok(!/\bst\b|\bvida\b/.test(corpoEntrada68),
     "o mesclarEntrada nao escreve st nem vida");
  const stAntes = sub().st, vidaAntes = sub().vida;
  publicar("Mais um titulo");
  ok(sub().st === stAntes && sub().vida === vidaAntes,
     "e uma publicacao de estrutura nao mexe no progresso",
     {st: sub().st, vida: sub().vida});
  const base = A.estruturaBase();
  ok(Object.keys(base).every(k => !("st" in (base[k].valor || {})) &&
                                  !("vida" in (base[k].valor || {}))),
     "nem a baseline carrega progresso");

  /* A leitura da base e SO leitura, e de um lugar so. */
  const sync = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "15-sync.js"), "utf8");
  ok((sync.match(/TABELA_BASE/g) || []).length === 1 &&
     /from\(SINCRONIA\.TABELA_BASE\)\.select/.test(sync),
     "o aplicativo so LE a cron_estrutura_base, num ponto so");
  ok(!/TABELA_BASE[\s\S]{0,200}(upsert|insert|delete|rpc)/.test(sync),
     "e nao escreve nela por caminho nenhum");
}

console.log("\n=== 67. Quem escreve a cron_estrutura_base, e quem so le (9G-0 B1) ===");
{
  const SQL = fs.readFileSync(path.join(RAIZ, "sql", "cron_estado.sql"), "utf8");
  const CODIGO = SQL.split("\n").filter(l => !/^\s*--/.test(l)).join("\n");

  /* O NAVEGADOR SO LE, e a ausencia de politica de escrita e o ponto: se o app
     pudesse reescrever a base, poderia forjar "o pipeline nunca mudou isso" e o
     merge de tres vias viraria de duas outra vez. */
  ok(/create policy cron_estrutura_base_ler[\s\S]{0,200}for select/.test(CODIGO),
     "o app tem politica de SELECT na cron_estrutura_base");
  ok(!/create policy[^;]*on public\.cron_estrutura_base[^;]*for (insert|update|delete)/i.test(CODIGO),
     "e NENHUMA de escrita: ele nao pode forjar a base");
  ok(/grant select\s+on public\.cron_estrutura_base\s+to authenticated/.test(CODIGO),
     "o grant tambem e so de leitura");
  ok(/revoke all on public\.cron_estrutura_base\s+from anon/.test(CODIGO),
     "e o anon nao alcanca nada");

  /* Nada no aplicativo escreve a base — nem por acidente. */
  const app = ["00-config", "10-nucleo", "15-sync", "20-regras", "30-render", "40-app"]
    .map(f => fs.readFileSync(path.join(RAIZ, "Cronograma", "js", f + ".js"), "utf8")).join("\n");
  ok(!/TABELA_BASE[\s\S]{0,120}(upsert|insert|delete)/.test(app),
     "e nenhum arquivo do aplicativo escreve nela");

  /* QUEM ESCREVE E O PUBLICADOR DA ESTRUTURA, e so ele. */
  const pipe = fs.readFileSync(path.join(RAIZ, "scripts", "dobrar_toques.py"), "utf8");
  ok((pipe.match(/"\/rpc\/cron_publicar_estrutura"/g) || []).length === 1,
     "ha UM unico ponto que escreve a base, e ele e a RPC transacional");
  ok(!/"\/cron_estrutura_base/.test(pipe),
     "e nenhuma escrita direta na tabela: gravar e retirar sao um ato so");
  const corpo = pipe.split("def publicar_estrutura")[1].split("\ndef ")[0];
  ok(/linhas_da_base\(entrada\)/.test(corpo),
     "e ele registra a estrutura que RECEBEU, e nao outra reconstruida");
  ok(!/ARQ_ENTRADA[^)]*\)\s*as f:\s*\n\s*entrada = json\.load/.test(corpo),
     "nao le o entrada.json do disco para semear a base");
  /* MEDE A CHAMADA, e nao a mencao: a docstring da funcao fala da
     cron_estrutura_base logo na primeira linha, e comparar posicoes de texto
     media o comentario. O que importa e onde esta a RPC. */
  const iRpc = corpo.indexOf('"/rpc/cron_publicar_estrutura"');
  ok(/os\.replace\(temporario, ARQ_ENTRADA\)/.test(corpo) &&
     iRpc > 0 && iRpc < corpo.indexOf("os.replace"),
     "a base e registrada ANTES de o arquivo tomar o lugar do anterior",
     {rpc: iRpc, replace: corpo.indexOf("os.replace")});

  /* A GARANTIA MORA NO SQL. Chamada unica no cliente e metade da historia: a
     outra metade e a funcao substituir a base inteira dentro de uma transacao. */
  const fn = SQL.split("create or replace function public.cron_publicar_estrutura")[1] || "";
  const corpoFn = fn.split("$$;")[0];
  ok(/insert into public\.cron_estrutura_base/.test(corpoFn) &&
     /delete from public\.cron_estrutura_base/.test(corpoFn),
     "gravar e retirar acontecem dentro da MESMA funcao");
  ok(/jsonb_array_length\(p_linhas\) = 0/.test(corpoFn),
     "e estrutura vazia e recusada: publicar nada nao e apagar tudo");
  ok(!/create policy[^;]*cron_publicar_estrutura/i.test(CODIGO) &&
     /revoke all on function public\.cron_publicar_estrutura/.test(SQL),
     "a funcao nao e alcancavel pelo navegador");
  ok(/RECUSADO: faltam/.test(corpo),
     "e sem credenciais o comando recusa a publicacao inteira");
}

console.log("\n=== 69. Arquivar virou `vida`, e a posicao foi aposentada (9G-0 B2) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const acha = (X, projId, subId) => {
    let x = null;
    (X.getProjs("pipeline") || []).forEach(p => { if (p.id === projId)
      (p.subs || []).forEach(s => { if (s.id === subId) x = s; }); });
    return x;
  };
  const proj = (X, projId) => (X.getProjs("pipeline") || []).find(p => p.id === projId);
  const pr = (A.getProjs("pipeline") || [])[0];
  const subId = pr.subs[0].id;

  /* ARQUIVAR SUBITEM: a peca FICA no armazenamento, com vida trocada. */
  A.delSub("pipeline", pr.id, subId);
  await A.SYNC.drenarFila();
  ok(!!acha(A, pr.id, subId), "a peca continua no armazenamento — nada de splice");
  ok(acha(A, pr.id, subId).vida === "arquivado", "com vida='arquivado'",
     acha(A, pr.id, subId).vida);
  ok(A.vivos(proj(A, pr.id).subs).every(x => x.id !== subId),
     "e some da lista de vivos, que e o que a tela desenha");

  /* ATRAVESSA: vida ja e campo do dominio `item`. */
  const l = srv.linhas.find(x => x.dominio === "item" &&
                            x.chave === "pipeline/" + pr.id + "/" + subId);
  ok(!!l && l.valor.vida === "arquivado", "e subiu pelo dominio `item`", l && l.valor);
  ok(acha(B, pr.id, subId).vida === "arquivado",
     "chegando ao celular: arquivar atravessa aparelhos", acha(B, pr.id, subId).vida);
  const reg = srv.registros[srv.registros.length - 1];
  ok(!!reg && reg.vida === "arquivado",
     "e a linha do registro carrega a mesma vida", reg && reg.vida);
  ok(reg.id.indexOf(l.em.replace(/[:.]/g, "-")) === 0,
     "com o mesmo instante nas duas linhas", {registro: reg.id, item: l.em});

  /* RESTAURAR: so o campo de volta, sem posicao nenhuma. */
  A.restaurarSub("pipeline", pr.id, subId);
  await A.SYNC.drenarFila();
  ok(acha(A, pr.id, subId).vida === "ativo", "restaurar devolve vida='ativo'");
  ok(acha(B, pr.id, subId).vida === "ativo", "e isso tambem atravessa");
  ok(A.vivos(proj(A, pr.id).subs).some(x => x.id === subId), "a peca volta aos vivos");

  /* PROJETO: desde 19/11/2026 arquivar a peca tambem viaja, pela linha
     `painel/projeto#vida` do dominio estrutura_proj. */
  const linhasAntes = srv.linhas.length;
  A.delProj("pipeline", pr.id);
  await A.SYNC.drenarFila();
  ok(proj(A, pr.id).vida === "arquivado", "o projeto arquiva por vida tambem",
     proj(A, pr.id).vida);
  ok(A.vivos(A.getProjs("pipeline")).every(p => p.id !== pr.id), "e sai dos vivos");
  const lv = srv.linhas.find(x => x.dominio === "estrutura_proj" && x.chave === "pipeline/" + pr.id + "#vida");
  ok(srv.linhas.length === linhasAntes + 1 && !!lv && lv.valor.vida === "arquivado",
     "e viaja: uma linha `#vida` no estrutura_proj", lv && lv.valor);
  A.restaurarProj("pipeline", pr.id);
  ok(proj(A, pr.id).vida === "ativo", "e restaurar o projeto e o mesmo campo de volta");
}

console.log("\n=== 70. O que a peca arquivada NAO faz mais (9G-0 B2) ===");
{
  const A = criarAparelho("mac", criarServidor());
  /* A primeira peca VIVA: desde 19/11/2026 a semente traz a a02 arquivada. */
  const pr = A.vivos(A.getProjs("pipeline") || [])[0];
  const subId = pr.subs[0].id;

  const antesEtapa = A.estagioDoTrilho("pipeline", pr.id);
  const antesPeca  = A.pecaDoMes();
  A.delSub("pipeline", pr.id, subId);

  /* O motor, a revisao e a esteira deixam de ve-la. */
  const et = A.estagioDoTrilho("pipeline", pr.id);
  ok(!et || et.subId !== subId, "a etapa arquivada nao e mais a proxima do trilho",
     et && et.subId);
  const mot = A.motorDePrioridades([]);
  ok((mot || []).every(o => o.subId !== subId),
     "nem e sugerida pelo motor de prioridades");
  const rev = A.revisaoDaSemana();
  ok(!!rev && !!rev.concluido, "a revisao da semana continua funcionando", Object.keys(rev));

  /* A TELA. Sem isto o teste media so o motor — e o painel e justamente onde
     uma peca arquivada nao pode reaparecer. O document falso devolve [] em
     querySelectorAll, entao aqui ele ganha um alvo para o render escrever. */
  const alvo = {innerHTML: ""};
  A.document.querySelectorAll = (sel) =>
    (String(sel).indexOf('data-painel="pipeline"') >= 0 ? [alvo] : []);
  A.renderPainel("pipeline");
  ok(alvo.innerHTML.length > 0, "o painel desenhou", alvo.innerHTML.length);
  ok(alvo.innerHTML.indexOf("'" + subId + "'") < 0,
     "e a etapa arquivada NAO aparece no painel", subId);
  ok(alvo.innerHTML.indexOf("'" + pr.subs[1].id + "'") > 0,
     "enquanto as vivas continuam la", pr.subs[1].id);
  /* E os handlers que ele emite enderecam por id. */
  ok(/delSub\('pipeline','[^']+','[^']+'\)/.test(alvo.innerHTML),
     "com delSub por painel/projeto/subitem, sem posicao");
  ok(!/delSub\('pipeline',\d/.test(alvo.innerHTML), "e nunca por indice");

  /* E o contador do painel nao a conta. RELE do armazenamento: o `pr` de cima
     e uma copia anterior ao arquivamento, e mediria a si mesma. */
  const prAgora = (A.getProjs("pipeline") || []).find(p => p.id === pr.id);
  const contam = A.vivos(prAgora.subs).filter(x => x.vida !== "inaplicavel");
  ok(contam.every(x => x.id !== subId), "e o contador do painel nao a conta",
     contam.map(x => x.id));

  /* PROJETO arquivado sai da esteira. */
  A.delProj("pipeline", pr.id);
  ok((A.projetosAtivos("pipeline") || []).every(p => p.id !== pr.id),
     "projeto arquivado sai dos projetos ativos");
  const pc = A.pecaDoMes();
  ok(!pc || pc.projId !== pr.id, "e deixa de ser a peca do mes", pc && pc.projId);
  ok(!!antesEtapa || antesEtapa === null, "(controle: havia etapa antes)", !!antesEtapa);
  ok(antesPeca !== undefined, "(controle: pecaDoMes respondia antes)");
}

console.log("\n=== 71. A gaveta `cron:arquivo` foi aposentada (9G-0 B2) ===");
{
  /* MIGRACAO: a gaveta antiga vira vida='arquivado' no painel, uma vez. */
  const antiga = [
    {quando:"2026-09-01T10:00:00Z", d:"2026-09-01", pid:"pipeline", tipo:"subtarefa",
     ondeEstava:{projId:"a01", projT:"Artigo", indice:2},
     item:{id:"a01-9", t:"Etapa arquivada faz tempo", st:1, vida:"ativo"}},
    {quando:"2026-09-02T10:00:00Z", d:"2026-09-02", pid:"pipeline", tipo:"projeto",
     ondeEstava:{indice:5},
     item:{id:"aZZ", t:"Projeto arquivado faz tempo", subs:[{id:"aZZ-1", t:"uma etapa"}]}}
  ];
  const A = criarAparelho("mac", criarServidor(),
                          {storage:{"cron:arquivo": JSON.stringify(antiga)}});
  ok(A.LS("cron:arquivo", null) === null || A.__armazem["cron:arquivo"] === undefined,
     "a gaveta some do armazenamento depois da migracao no boot",
     A.__armazem["cron:arquivo"]);

  const projs = A.getProjs("pipeline") || [];
  const sub = (projs.find(p => p.id === "a01") || {subs:[]}).subs.find(x => x.id === "a01-9");
  ok(!!sub && sub.vida === "arquivado", "o subitem voltou ao painel, arquivado", sub && sub.vida);
  ok(sub.t === "Etapa arquivada faz tempo" && sub.st === 1,
     "com o que ele era: nada foi inventado nem perdido", {t: sub.t, st: sub.st});
  const pz = projs.find(p => p.id === "aZZ");
  ok(!!pz && pz.vida === "arquivado", "e o projeto tambem", pz && pz.vida);
  ok((pz.subs || []).length === 1, "com os subitens que tinha", pz && pz.subs.length);
  /* So os dois da gaveta: a semente de 19/11/2026 ja traz a02 e a07 arquivadas. */
  const daGaveta = A.arquivados().filter(x => x.subId === "a01-9" || (x.tipo === "projeto" && x.projId === "aZZ"));
  ok(daGaveta.length === 2, "e os dois aparecem na aba Arquivo", A.arquivados());

  /* NAO PUBLICA TOQUE: o arquivamento antigo nunca atravessou aparelho. */

  /* TRAVA EM VEZ DE MIGRAR PELA METADE. */
  const orfa = [{quando:"2026-09-01T10:00:00Z", d:"2026-09-01", pid:"pipeline",
                 tipo:"subtarefa", ondeEstava:{projId:"nao-existe", projT:"sumiu"},
                 item:{id:"x-1", t:"orfa"}}];
  const B = criarAparelho("celular", criarServidor(),
                          {storage:{"cron:arquivo": JSON.stringify(orfa)}});
  ok(!!B.__armazem["cron:arquivo"],
     "com uma entrada sem projeto-pai, a gaveta fica INTACTA");
  const r = B.migrarArquivo();
  ok(r.migrados === 0 && r.travados.length === 1,
     "e a migracao devolve o que travou, sem migrar nada", r);

  /* NENHUM CONSUMIDOR DE `cron:arquivo` SOBROU. */
  const app = ["00-config", "10-nucleo", "15-sync", "20-regras", "30-render", "40-app"]
    .map(f => fs.readFileSync(path.join(RAIZ, "Cronograma", "js", f + ".js"), "utf8"));
  const codigo = app.join("\n").split("\n")
    .filter(l => !/^\s*(\/\*|\*|\/\/)/.test(l)).join("\n");
  const usos = (codigo.match(/["']cron:arquivo["']/g) || []).length;
  ok(usos === 3, "so a migracao fala em cron:arquivo (ler, apagar, marcar)", usos);
  ok(/function migrarArquivo/.test(codigo), "e ela e a migracao");
  ok(!/getArquivo|restaurarArquivo|function arquivar\(/.test(codigo),
     "getArquivo, arquivar e restaurarArquivo nao existem mais");
  /* `ondeEstava` so pode aparecer DENTRO da migracao: e a forma da gaveta
     antiga, e ninguem mais deve conhece-la. */
  const semMigracao = codigo.split("function migrarArquivo")[0] +
                      (codigo.split("function migrarArquivo")[1] || "").split("\n}").slice(1).join("\n}");
  ok(!/ondeEstava/.test(semMigracao),
     "e `ondeEstava` so existe dentro da migracao");

  /* E NENHUM HANDLER ENDERECA POR POSICAO. */
  const render = app[4];
  ["editProj", "editSub", "delProj", "delSub", "cycleSub", "ciclarVida", "addSub"]
    .forEach(f => {
      const corpo = render.split("function " + f + "(")[1] || "";
      const assinatura = corpo.split(")")[0];
      ok(!/\bpi\b|\bsi\b|\bi\b(?!d)/.test(assinatura),
         "   " + f + " endereca por id, e nao por posicao", assinatura);
    });
  ok(!/restaurarArquivo\(/.test(render) && /restaurarProj\(|restaurarSub\(/.test(render),
     "e restaurar e por id, sem posicao");
}

console.log("\n=== 14. O esquema: isolamento do CONTAS_CASA e forma das politicas ===");
{
  /* O PROJETO SUPABASE E COMPARTILHADO. Este bloco le o sql/cron_estado.sql e
     prova, mecanicamente, que ele nao encosta em nada do CONTAS_CASA — em vez
     de confiar em ter lido com atencao. A lista abaixo foi tirada do banco de
     verdade (pg_class e pg_proc do schema public) em 06/09. */
  const CASA_TABELAS = ["casa", "perfil", "lancamento", "modelo",
                        "push_inscricao", "aviso_enviado", "mes_gerado"];
  const CASA_FUNCOES = ["calc_vencimento", "fixar_mes", "garantir_mes", "gerar_mes",
                        "minha_casa", "parcela_no_mes", "resumo_do_dia",
                        "tg_lancamento", "tg_modelo"];
  const SQL = fs.readFileSync(path.join(RAIZ, "sql", "cron_estado.sql"), "utf8");
  /* So o codigo: comentario que MENCIONA minha_casa() nao e tocar em
     minha_casa(). Um teste que nao distingue os dois proibiria documentar. */
  const CODIGO = SQL.split("\n").filter(l => !/^\s*--/.test(l)).join("\n");

  CASA_TABELAS.forEach(t => {
    const usa = new RegExp("\\b(public\\.)?" + t + "\\b").test(
      CODIGO.replace(/\bcron_push_inscricao\b/g, "").replace(/\bcron_[a-z_]+\b/g, ""));
    ok(!usa, "12. o SQL nao encosta na tabela " + t + " do CONTAS_CASA");
  });
  CASA_FUNCOES.forEach(f => {
    ok(CODIGO.indexOf(f + "(") < 0, "    nem na funcao " + f + "()");
  });

  /* Todo objeto criado tem de nascer no espaco de nomes do Cronograma. */
  const CRIADOS = (CODIGO.match(/create (?:table if not exists|or replace function|policy|index if not exists) ([a-z_.]+)/g) || [])
    .map(m => m.split(" ").pop().replace("public.", ""));
  ok(CRIADOS.length > 0 && CRIADOS.every(n => n.indexOf("cron_") === 0),
     "    e todo objeto criado tem o prefixo cron_", CRIADOS.filter(n => n.indexOf("cron_") !== 0));

  /* A publicacao do Realtime e ACRESCIMO, nunca substituicao: o CONTAS_CASA ja
     publica lancamento e modelo, e um `drop publication` os derrubaria. */
  ok(!/drop publication/i.test(CODIGO) && /alter publication supabase_realtime add table/i.test(CODIGO),
     "    e o Realtime e acrescentado, nunca recriado");

  /* Forma das politicas do Cronograma. */
  const POLITICAS = CODIGO.match(/create policy[\s\S]*?;/g) || [];
  ok(POLITICAS.length >= 7, "as politicas do Cronograma existem", POLITICAS.length);
  ok(POLITICAS.every(p => /to authenticated/.test(p)),
     "11. nenhuma politica do Cronograma e do papel anon");
  ok(!/for all to authenticated/.test(CODIGO),
     "    nenhuma politica `for all` — a ausencia de DELETE e explicita");
  const DE_ESTADO = POLITICAS.filter(p => /on public\.cron_(estado|registro|estrutura_base)/.test(p));
  ok(DE_ESTADO.length === 6 && DE_ESTADO.every(p => /dono = auth\.uid\(\)/.test(p)),
     "    toda politica de estado exige dono = auth.uid()", DE_ESTADO.length);
  ok(DE_ESTADO.every(p => /cron_e_dono\(\)/.test(p)),
     "    e exige tambem estar na allowlist cron_dono");
  ok(!/create policy[^;]*cron_estado[^;]*for delete/i.test(CODIGO) &&
     !/grant[^;]*delete[^;]*cron_estado/i.test(CODIGO),
     "    e nao ha DELETE de cron_estado para o app: a lapide fica");
  /* A allowlist e so de leitura: o app nao se declara dono. */
  ok(!/create policy[^;]*on public\.cron_dono[^;]*for (insert|update|delete)/i.test(CODIGO),
     "    o app nao pode escrever na cron_dono");
  ok(!/create policy[^;]*on public\.cron_estrutura_base[^;]*for (insert|update|delete)/i.test(CODIGO),
     "    nem na cron_estrutura_base (merge de tres vias)");
}

console.log("\n=== 72. As decisoes anteriores ao corte, publicadas uma vez (10/09) ===");
{
  /* O PROBLEMA QUE ESTA SECAO GUARDA. Ate a 9G-3 uma decisao de triagem ou de
     subitem viajava pelo GitHub: o funil carimbava `em` e o toque subia para o
     estado.json. Cortado esse caminho, as decisoes tomadas ANTES do corte
     ficaram com instante e sem linha online. Medido em producao: 103 vagas
     triadas num aparelho, DUAS linhas de triagem no banco.

     O migrarTriagemUmaVez nao as alcanca — ele pula quem tem `em`, tratando o
     instante como prova de que a marca "ja viaja". Isso valia com dois
     caminhos; com um so, nao diz nada. */
  const srv = criarServidor();
  const ANTES_TRI = "2026-08-20T10:00:00.000Z";
  const ANTES_SUB = "2026-08-21T11:00:00.000Z";
  const A = criarAparelho("mac", srv, {storage: {
    /* Duas decididas (com instante) e uma nunca tocada (sem instante). */
    "cron:triagem": JSON.stringify({
      "philjobs-1": {st:2, quando:"2026-08-20", em:ANTES_TRI},
      "philjobs-2": {st:0, quando:"2026-08-20", em:ANTES_TRI},
      "philjobs-3": {st:0}
    }),
    /* A trava do migrarTriagemUmaVez JA esta posta, como esta nos aparelhos
       reais: se a rotina nova dependesse dele, nada seria publicado. */
    "cron:triagem-publicada": "true"
  }}).__conectar();

  /* Um subitem com instante antigo, no trilho real. */
  const pr = (A.getProjs("pipeline") || [])[0];
  const projs = A.getProjs("pipeline");
  projs[0].subs[0].st = 2;
  projs[0].subs[0].em = ANTES_SUB;
  A.setProjs("pipeline", projs);

  const regAntes = A.getReg().length;
  const fora = A.publicarDecisoesAntigas();
  await A.SYNC.drenarFila();

  ok(fora.correu === true, "1. a rotina correu com a sincronia ligada", fora);
  ok(fora.triagem === 2,
     "2. as DUAS decididas subiram, e a nunca tocada nao", fora.triagem);
  const tri = srv.linhas.filter(l => l.dominio === "triagem");
  ok(tri.length === 2 && tri.every(l => l.chave !== "philjobs-3"),
     "   e a philjobs-3, sem instante, nao virou linha", tri.map(l => l.chave));

  /* O QUE TORNA ISTO SEGURO DE RODAR NOS DOIS APARELHOS: o instante publicado
     e o VERDADEIRO da decisao, e nao o de agora. Com o instante de agora, uma
     marca de agosto atropelaria uma decisao de setembro do outro aparelho. */
  ok(tri.every(l => l.em === ANTES_TRI),
     "3. e sobem com o instante VERDADEIRO da decisao, nao com o de agora",
     tri.map(l => l.em));

  /* st = 0 COM INSTANTE E UMA DECISAO — a vaga foi desmarcada de proposito, e
     desmarcar precisa atravessar tanto quanto marcar. */
  const zero = tri.filter(l => l.chave === "philjobs-2")[0];
  ok(zero && zero.valor.st === 0,
     "4. `st:0` com instante viaja: desmarcar tambem e decisao", zero && zero.valor);

  const itens = srv.linhas.filter(l => l.dominio === "item");
  ok(itens.length >= 1, "5. o subitem com instante tambem subiu", itens.length);
  ok(itens.every(l => l.em !== null && /^2026-08-21/.test(l.em)),
     "   com o instante dele, e nao com o de agora", itens.map(l => l.em));
  ok(itens.every(l => l.valor && typeof l.valor.st === "number" && "vida" in l.valor),
     "   e com o MESMO payload do funil (st, vida, motivo, voltar_em, vidaDesde)",
     itens[0] && Object.keys(itens[0].valor));

  /* REPUBLICAR NAO E DECIDIR. As linhas de registro daquelas decisoes ja
     existem aqui, escritas no dia em que foram tomadas: criar outras seria
     inventar historico. */
  ok(A.getReg().length === regAntes,
     "6. e NADA foi escrito no registro: republicar nao e decidir",
     A.getReg().length - regAntes);
  ok(srv.registros.length === 0,
     "   nem no cron_registro", srv.registros.length);

  /* UMA VEZ SO. */
  const linhasAntes = srv.linhas.length;
  const denovo = A.publicarDecisoesAntigas();
  await A.SYNC.drenarFila();
  ok(denovo.triagem === 0 && denovo.itens === 0 && srv.linhas.length === linhasAntes,
     "7. rodar de novo nao republica nada: a trava foi posta", denovo);

  /* E A TRAVA SO E POSTA QUANDO CORREU. Um aparelho que abre a pagina antes de
     a sessao subir nao pode gastar a unica chance que tem. */
  const B = criarAparelho("cel", srv, {ligado: false, storage: {
    "cron:triagem": JSON.stringify({"philjobs-9": {st:1, em:ANTES_TRI}})
  }});
  const semRede = B.publicarDecisoesAntigas();
  ok(semRede.correu === false && semRede.triagem === 0,
     "8. com a sincronia desligada nao publica nada", semRede);
  ok(B.LS("cron:publicado-online", false) === false,
     "   e NAO grava a trava: tenta de novo quando a conta entrar");
}

console.log("\n=== 73. Etapa NOVA entra no lugar que a entrada declara (11/09) ===");
{
  /* O PORTAO SO PORTA SE ESTIVER NA FRENTE. O estagioDoTrilho devolve o
     PRIMEIRO subitem nao concluido na ORDEM DO ARRAY, e a ordem do array e a
     ordem da tela. Ate 11/09 o mesclarEntrada fazia `alvo.subs.push()` para
     toda etapa nova: o `-4b` — a verificacao de fontes no NotebookLM, que
     existe para travar a Janela 2 — cairia DEPOIS do `-6` e o trilho apontaria
     para o `-5` antes dele. A etapa apareceria na tela e nao portaria nada. */
  const srv = criarServidor();
  const A = criarAparelho("mac", srv);
  const subsDe = (pid, projId) => {
    let fora = [];
    (A.getProjs(pid) || []).forEach(p => { if (p.id === projId)
      fora = (p.subs || []).map(s => s.id); });
    return fora;
  };
  const antes = subsDe("pipeline", "a01");
  ok(antes.indexOf("a01-4") > -1 && antes.indexOf("a01-5") > -1,
     "1. a peca tem o -4 e o -5 antes da mesclagem", antes);

  A.save("cron:entrada", {_gerado_em: "2026-09-11T00:00:00Z", paineis: {pipeline: [
    {id: "a01", subs: [
      {id: "a01-4"},
      {id: "a01-4b", t: "NotebookLM · 2.0 a 2.3 · verificação de fontes",
       prova: "estrela", onde: "manual"},
      {id: "a01-5"}
    ]}]}});
  A.mesclarEntrada();

  const depois = subsDe("pipeline", "a01");
  ok(depois.indexOf("a01-4b") === depois.indexOf("a01-4") + 1,
     "2. o -4b entra LOGO DEPOIS do -4", depois);
  ok(depois.indexOf("a01-4b") < depois.indexOf("a01-5"),
     "   e ANTES do -5, que e o que ele existe para travar", depois);
  ok(depois.indexOf("a01-4b") < depois.length - 1,
     "   e nao no fim da lista, que era o defeito", depois);

  /* A PROVA QUE IMPORTA, e nao a posicao por si: com o -4 concluido e o -4b em
     aberto, o "Agora" do trilho tem de parar NO -4b. Se ele apontasse para o
     -5, a etapa estaria na tela sem efeito nenhum — que e exatamente como o
     mapa_portal.json descreve o problema: "da para marcar aNN-4 e pular direto
     para aNN-5 sem aviso". */
  const projs = A.getProjs("pipeline");
  projs.forEach(p => { if (p.id === "a01") (p.subs || []).forEach(s => {
    if (s.id === "a01-1" || s.id === "a01-2" || s.id === "a01-3" || s.id === "a01-4") s.st = 2;
  }); });
  A.setProjs("pipeline", projs);
  const et = A.estagioDoTrilho("pipeline", "a01");
  ok(et && et.subId === "a01-4b",
     "3. com o -4 fechado, o Agora do trilho PARA no -4b", et && et.subId);
  ok(et && et.prova === "estrela",
     "   e ele chega como `estrela`: a conclusao e decisao sua, nao artefato",
     et && et.prova);

  /* ETAPA SEM NOME NAO E CRIADA — e esta assercao existe porque a anterior a
     descobriu. A entrada de renomeacao manda `{id, t}` de itens que JA
     existem; um id desconhecido e um aparelho atrasado ou um id errado, e
     criar a partir dele punha uma etapa EM BRANCO no meio do trilho, que o
     "Agora" podia apontar. A guarda ja existia para projetos, com o mesmo
     argumento, e faltava para subitens. */
  const quantasAntes = subsDe("pipeline", "a01").length;
  A.save("cron:entrada", {_gerado_em: "2026-09-11T00:00:01Z", paineis: {pipeline: [
    {id: "a01", subs: [{id: "zzz-sem-nome"}]}]}});
  A.mesclarEntrada();
  const semNome = subsDe("pipeline", "a01");
  ok(semNome.indexOf("zzz-sem-nome") < 0 && semNome.length === quantasAntes,
     "4. id desconhecido SEM titulo nao cria etapa em branco", semNome);

  /* A ENTRADA CORRIGE A POSICAO DE QUEM JA ESTA AQUI. Este e o caso que
     aconteceu em producao: o aparelho recebeu o arquivo novo com o codigo
     velho — que ainda fazia push() —, ficou com o -4b no FIM, gravou o
     cron:entrada-aplicada, e nenhuma remesclagem o movia. A correcao da
     insercao nao alcanca quem ja errou; so a entrada mandando na ORDEM
     alcanca. */
  {
    const B = criarAparelho("reparo", srv);
    const idsB = () => {
      let o = [];
      (B.getProjs("pipeline") || []).forEach(p => { if (p.id === "a02") o = (p.subs||[]).map(s => s.id); });
      return o;
    };
    const projsB = B.getProjs("pipeline");
    projsB.forEach(p => { if (p.id === "a02")
      p.subs.push({id: "a02-4b", t: "NotebookLM", prova: "estrela", st: 0}); });
    B.setProjs("pipeline", projsB);
    ok(idsB()[idsB().length - 1] === "a02-4b",
       "6. o aparelho comeca com a etapa no lugar errado, no fim", idsB());

    B.save("cron:entrada", {_gerado_em: "2026-09-11T09:00:00Z", paineis: {pipeline: [
      {id: "a02", subs: [{id: "a02-4"}, {id: "a02-4b", t: "NotebookLM"}, {id: "a02-5"}]}]}});
    B.mesclarEntrada();
    const arr = idsB();
    ok(arr.indexOf("a02-4b") === arr.indexOf("a02-4") + 1 &&
       arr.indexOf("a02-4b") < arr.indexOf("a02-5"),
       "   e a remesclagem a traz para o lugar declarado", arr);
    ok(arr.length === new Set(arr).size,
       "   sem duplicar nada no caminho", arr);
  }

  /* SUBITEM QUE A ENTRADA NAO MENCIONA NAO E REORDENADO. Ela nao fala dele, e
     nao lhe cabe opinar sobre onde ele fica. */
  {
    const C = criarAparelho("intacto", srv);
    const idsC = () => {
      let o = [];
      (C.getProjs("pipeline") || []).forEach(p => { if (p.id === "a03") o = (p.subs||[]).map(s => s.id); });
      return o;
    };
    const projsC = C.getProjs("pipeline");
    projsC.forEach(p => { if (p.id === "a03")
      p.subs.splice(1, 0, {id: "a03-meu", t: "Coisa minha", st: 0}); });
    C.setProjs("pipeline", projsC);
    C.save("cron:entrada", {_gerado_em: "2026-09-11T09:00:00Z", paineis: {pipeline: [
      {id: "a03", subs: [{id: "a03-1"}, {id: "a03-2"}, {id: "a03-3"}]}]}});
    C.mesclarEntrada();
    ok(idsC().indexOf("a03-meu") === 1,
       "7. subitem local que a entrada nao menciona fica onde estava", idsC());
  }

  /* E uma etapa nova declarada em PRIMEIRO lugar entra em primeiro. */
  A.save("cron:entrada", {_gerado_em: "2026-09-11T00:00:02Z", paineis: {pipeline: [
    {id: "a01", subs: [{id: "a01-0", t: "Antes de tudo"}, {id: "a01-1"}]}]}});
  A.mesclarEntrada();
  const comPrimeira = subsDe("pipeline", "a01");
  ok(comPrimeira[0] === "a01-0",
     "5. etapa declarada em primeiro lugar entra em primeiro", comPrimeira);
}

console.log("\n=== 74. O desfecho e o porque atravessam aparelhos (15/10/2026) ===");
{
  /* "Me candidatei", "desisti" e o motivo de um descarte sao decisao sua, e
     decisao atravessa. O formato e o mesmo `valor` da triagem, com dois campos
     que so existem quando ha porque — sem eles, a linha continua sendo `{st}`. */
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();

  A.vgMarcar("v-env", A.VG_ST.SIM);
  A.vgMarcar("v-env", A.VG_ST.ENV);
  await A.SYNC.drenarFila();
  ok(stDe(B, "v-env") === 4, "1. 'me candidatei' chega ao celular", stDe(B, "v-env"));
  ok(JSON.stringify(Object.keys(linhaTri(srv, "v-env").valor)) === JSON.stringify(["st"]),
     "   e sem motivo a linha continua sendo so `{st}`", linhaTri(srv, "v-env").valor);

  A.vgMarcar("v-des", A.VG_ST.SIM);
  A.vgMarcar("v-des", A.VG_ST.DES);
  A.vgMotivo("v-des", "custo");
  await A.SYNC.drenarFila();
  const lDes = linhaTri(srv, "v-des");
  ok(lDes.valor.st === 5 && lDes.valor.mot === "custo" &&
     JSON.stringify(Object.keys(lDes.valor)) === JSON.stringify(["st", "mot"]),
     "2. a desistencia sobe com o porque, na MESMA linha", lDes.valor);
  ok(triagem(B)["v-des"].st === 5 && triagem(B)["v-des"].mot === "custo",
     "   e o celular recebe os dois", triagem(B)["v-des"]);
  ok(triagem(B)["v-des"].em === triagem(A)["v-des"].em,
     "   com o mesmo instante");
  ["veredicto", "t", "titulo", "prazo", "url"].forEach(function (campo) {
    ok(!(campo in lDes.valor), "   `" + campo + "` continua sem viajar");
  });

  A.__prompt = "banca ja escolhida";
  A.vgMarcar("v-out", A.VG_ST.NAO);
  A.vgMotivo("v-out", "outro");
  await A.SYNC.drenarFila();
  ok(triagem(B)["v-out"].mot === "outro" && triagem(B)["v-out"].nota === "banca ja escolhida",
     "3. o texto do 'outro' tambem atravessa", triagem(B)["v-out"]);

  A.vgMarcar("v-des", A.VG_ST.SIM);
  await A.SYNC.drenarFila();
  ok(JSON.stringify(Object.keys(linhaTri(srv, "v-des").valor)) === JSON.stringify(["st"]),
     "4. voltar a 'vou me candidatar' tira o motivo da linha", linhaTri(srv, "v-des").valor);
  ok(stDe(B, "v-des") === 1 && !("mot" in triagem(B)["v-des"]),
     "   e do celular — o 'custo' de antes nao fica pendurado", triagem(B)["v-des"]);

  /* A linha e dado de fora: o merge nao confia que o motivo venha so com o st
     que o pede. */
  const tri = B.vgTriagem();
  B.mesclarTriagem(tri, "v-x", {quando: "2099-01-01T00:00:00.000Z", st: 1, mot: "area"});
  ok(tri["v-x"].st === 1 && !("mot" in tri["v-x"]),
     "5. o merge descarta motivo que chega com um st que nao pede motivo", tri["v-x"]);

  /* A republicacao das decisoes anteriores ao corte leva o motivo junto. */
  const srv2 = criarServidor();
  const ANTES = "2026-10-01T10:00:00.000Z";
  const C = criarAparelho("cel2", srv2, {storage: {
    "cron:triagem": JSON.stringify({"v-rep": {st:2, quando:"2026-10-01", em:ANTES, mot:"idioma"}}),
    "cron:triagem-publicada": "true"
  }}).__conectar();
  C.publicarDecisoesAntigas();
  await C.SYNC.drenarFila();
  const lRep = srv2.linhas.filter(l => l.dominio === "triagem" && l.chave === "v-rep")[0];
  ok(lRep && lRep.valor.mot === "idioma" && lRep.em === ANTES,
     "6. republicar leva o motivo, com o instante verdadeiro", lRep);

  /* E ainda um escritor so. */
  const render = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "30-render.js"), "utf8");
  ok((render.match(/SYNC\.salvarAlteracao\(\s*"triagem"/g) || []).length === 1,
     "7. o motivo nao abriu um segundo escritor de triagem");
  const vm2 = render.split("function vgMotivo(")[1].split("\n}")[0];
  ok(/tocarTriagem\(id, st, null, r\)/.test(vm2), "   o vgMotivo passa pelo mesmo funil do vgMarcar");
}

console.log("\n=== 75. A entrada move o mes da peca (30/10/2026) ===");
{
  /* ATE AQUI O MES SO ENTRAVA QUANDO A PECA NASCIA. A esteira andou — duas
     pecas novas em novembro e dezembro de 2026, e as nove seguintes dois meses
     para a frente —, e a peca que muda de mes pela entrada tem de mudar em todo
     aparelho que ja a tinha, pela MESMA porta do titulo e da nota: a regra de
     tres vias, campo a campo. */
  const srv = criarServidor();
  const mesDe = (D, id) => ((D.getProjs("pipeline") || []).find(p => p.id === id) || {}).mes;
  const fixarMes = (D, id, mes) => {
    const ps = D.getProjs("pipeline"); ps.find(p => p.id === id).mes = mes; D.setProjs("pipeline", ps);
  };
  const publicarMes = (D, id, mes, quando) => {
    D.save("cron:entrada", {_gerado_em: quando, paineis: {pipeline: [{id: id, mes: mes}]}});
    D.mesclarEntrada();
  };

  /* (1) SEM BASE, DUAS VIAS — o caso real das pecas a04 a a12, cuja linha na
         base nunca conheceu o mes. O ponto de partida e O APARELHO DE HOJE, e
         nao a semente, que desde 30/10 ja traz a esteira nova: a peca que anda
         esta no mes antigo, e as duas novas ainda nao existem. */
  const A = criarAparelho("mac", srv);
  /* A semente ja tem outra esteira: o aparelho de 30/10 e montado
     com os meses de entao, de a01 a a12, todas vivas. */
  const MES_ANTIGO = {a01: "2026-08", a02: "2026-09", a03: "2026-10",
                      a04: "2026-11", a05: "2026-12", a06: "2027-01", a07: "2027-02", a08: "2027-03",
                      a09: "2027-04", a10: "2027-05", a11: "2027-06", a12: "2027-07"};
  const deHoje = A.getProjs("pipeline").filter(p => MES_ANTIGO[p.id]);
  deHoje.forEach(p => { p.mes = MES_ANTIGO[p.id]; p.vida = "ativo"; });
  deHoje.sort((a, b) => a.mes === b.mes ? (a.id < b.id ? -1 : 1) : (a.mes < b.mes ? -1 : 1));
  A.setProjs("pipeline", deHoje);
  ok(mesDe(A, "a04") === "2026-11", "1. o a04 comeca em novembro, como nos aparelhos de hoje", mesDe(A, "a04"));
  A.save("cron:entrada", {_gerado_em: "2026-10-30T12:00:00Z", paineis: {pipeline: [
    {id: "a04", mes: "2027-01"}, {id: "a05", mes: "2027-02"}, {id: "a06", mes: "2027-03"},
    {id: "a07", mes: "2027-04"}, {id: "a08", mes: "2027-05"}, {id: "a09", mes: "2027-06"},
    {id: "a10", mes: "2027-07"}, {id: "a11", mes: "2027-08"}, {id: "a12", mes: "2027-09"},
    {id: "a13", t: "Nov · Peca nova de novembro", mes: "2026-11", subs: [{id: "a13-1", t: "Brainstorm"}]},
    {id: "a14", t: "Dez · Peca nova de dezembro", mes: "2026-12", subs: [{id: "a14-1", t: "Brainstorm"}]}
  ]}});
  A.mesclarEntrada();
  ok(mesDe(A, "a04") === "2027-01" && mesDe(A, "a12") === "2027-09",
     "   sem base, o mes de peca existente entra", {a04: mesDe(A, "a04"), a12: mesDe(A, "a12")});
  const ordemA = A.getProjs("pipeline").map(p => p.id).join(" ");
  ok(ordemA === "a01 a02 a03 a13 a14 a04 a05 a06 a07 a08 a09 a10 a11 a12",
     "   e o painel se reordena pelo mes: as novas entram antes das que andaram", ordemA);

  /* (2) COM BASE, TRES VIAS. A base registra o mes que o pipeline publicou. */
  const B = criarAparelho("celular", srv, {storage: {
    "cron:estrutura-base": JSON.stringify({
      "pipeline/a05": {tipo: "projeto", valor: {mes: "2026-12"}, gerado_em: "2026-10-20T01:53:08Z"}
    })
  }});
  fixarMes(B, "a05", "2027-03");
  publicarMes(B, "a05", "2026-12", "2026-10-30T13:00:00Z");
  ok(mesDe(B, "a05") === "2027-03", "2. (a) so voce mexeu: a publicacao NAO desfaz o seu mes", mesDe(B, "a05"));

  fixarMes(B, "a05", "2026-12");
  publicarMes(B, "a05", "2027-02", "2026-10-30T13:00:01Z");
  ok(mesDe(B, "a05") === "2027-02", "   (b) so o pipeline mexeu: o mes novo entra", mesDe(B, "a05"));

  fixarMes(B, "a05", "2027-03");
  const confAntes = (B.LS("cron:estrutura-conflitos", []) || []).length;
  publicarMes(B, "a05", "2027-02", "2026-10-30T13:00:02Z");
  const conf = B.LS("cron:estrutura-conflitos", []) || [];
  ok(mesDe(B, "a05") === "2027-02" && conf.length === confAntes + 1,
     "   (c) os dois mexeram: vence a publicacao, e o conflito fica registrado",
     {mes: mesDe(B, "a05"), novos: conf.length - confAntes});
  const ult = conf[conf.length - 1] || {};
  ok(ult.campo === "mes" && ult.seu === "2027-03" && ult.pipeline === "2027-02" &&
     ult.chave === "pipeline/a05", "       com o campo, o que era seu e a peca", ult);

  /* (3) MES MALFORMADO NAO ENTRA, e nao vira conflito. O local diverge da base
         de proposito: se o formato so fosse conferido depois da terceira via,
         cada valor ruim abaixo seria registrado como conflito. */
  const C = criarAparelho("intacto", srv, {storage: {
    "cron:estrutura-base": JSON.stringify({
      "pipeline/a06": {tipo: "projeto", valor: {mes: "2026-12"}, gerado_em: "2026-10-20T01:53:08Z"}
    })
  }});
  fixarMes(C, "a06", "2027-03");
  const confC = (C.LS("cron:estrutura-conflitos", []) || []).length;
  ["2027-1", "jan/2027", "2027-01-15", " 2027-01", 202701].forEach((ruim, n) => {
    publicarMes(C, "a06", ruim, "2026-10-30T14:00:0" + n + "Z");
  });
  ok(mesDe(C, "a06") === "2027-03", "3. mes malformado nao entra", mesDe(C, "a06"));
  ok((C.LS("cron:estrutura-conflitos", []) || []).length === confC,
     "   nem vira conflito registrado");

  /* (4) ENTRADA SEM MES — como a de hoje, que so traz id e subs de a01 a a12 —
         nao mexe em mes nenhum: o codigo novo e inerte ate a publicacao. */
  const D = criarAparelho("hoje", srv);
  const antesD = D.getProjs("pipeline").map(p => p.id + ":" + p.mes).join(" ");
  D.save("cron:entrada", {_gerado_em: "2026-10-20T01:53:08Z", paineis: {pipeline: [
    {id: "a04", subs: [{id: "a04-1", t: "Brainstorm"}]}, {id: "a05", subs: [{id: "a05-1"}]}]}});
  D.mesclarEntrada();
  ok(D.getProjs("pipeline").map(p => p.id + ":" + p.mes).join(" ") === antesD,
     "4. entrada sem mes nao mexe em mes nenhum, nem na ordem", D.getProjs("pipeline").map(p => p.id + ":" + p.mes));
}

console.log("\n=== 76. A copia da base nunca fica a frente da entrada aplicada (30/10/2026) ===");
{
  /* A JANELA QUE A TRAVA FECHA. O --publicar-estrutura grava a base no ato; o
     entrada.json so chega depois do commit e do Pages. O aparelho que abrisse
     nessa janela copiava a base nova, e na carga seguinte a entrada nova
     encontrava a base IGUAL a ela: "o pipeline nao mexeu", e nada entrava. */
  const G1 = "2026-10-20T01:53:08Z", G2 = "2026-10-30T12:00:00Z";
  const entrada = (g, a04) => ({_gerado_em: g, paineis: {pipeline: [Object.assign({id: "a04", subs: []}, a04)]}});
  const NOVO = {t: "Jan · O método exegético em Lutero", n: "nota nova", mes: "2027-01"};
  const srv = criarServidor();
  /* A base do servidor ja e a da publicacao nova (G2), com o banco devolvendo o
     instante no formato do timestamptz. */
  srv.base.push({dono: "dono-1", chave: "pipeline/a04", tipo: "projeto",
                 valor: NOVO, gerado_em: "2026-10-30T12:00:00+00:00"});
  const copiaG1 = JSON.stringify({"pipeline/a04": {tipo: "projeto", valor: {}, gerado_em: "2026-10-20T01:53:08+00:00"}});
  const a04 = (X) => (X.getProjs("pipeline") || []).find(p => p.id === "a04") || {};
  /* O a04 COMO ELE ESTA NOS APARELHOS DE HOJE, e nao como a semente o traz:
     desde 30/10 a semente ja tem a esteira nova. */
  const ANTIGO = {t: "Nov · O método exegético em Lutero", mes: "2026-11", n: "nota antiga"};
  const comoHoje = (X) => {
    const ps = X.getProjs("pipeline"); Object.assign(ps.find(p => p.id === "a04"), ANTIGO);
    X.setProjs("pipeline", ps); return X;
  };

  /* O aparelho aplicou G1 (o boot grava a marca) e ainda nao viu o arquivo G2. */
  const E = comoHoje(criarAparelho("mac", srv, {storage: {
    "cron:entrada": JSON.stringify(entrada(G1, {})),
    "cron:estrutura-base": copiaG1
  }})).__conectar();
  ok(E.LS("cron:entrada-aplicada", null) === G1, "1. o aparelho aplicou a publicacao anterior",
     E.LS("cron:entrada-aplicada", null));
  let r = await E.SYNC.carregarBase();
  ok(r.lidas === 1 && r.guardada === false,
     "   a base do servidor esta a frente: a copia NAO e substituida", r);
  ok(JSON.stringify(E.LS("cron:estrutura-base", null)) === copiaG1,
     "   e a copia anterior continua la, intacta");

  /* Chega o arquivo G2, e a mesclagem acontece contra a base CERTA (G1). */
  E.save("cron:entrada", entrada(G2, NOVO));
  E.mesclarEntrada();
  ok(a04(E).t === NOVO.t && a04(E).n === NOVO.n && a04(E).mes === NOVO.mes,
     "2. a entrada nova entra inteira: titulo, nota e mes", {t: a04(E).t, n: a04(E).n, mes: a04(E).mes});

  /* Depois de aplicar G2, a copia passa a ser a de G2 — o estado de regime. */
  r = await E.SYNC.carregarBase();
  ok(r.guardada === true && E.estruturaBase()["pipeline/a04"].valor.mes === "2027-01",
     "3. aplicada a publicacao, a copia acompanha", r);

  /* A PROVA DE QUE A TRAVA E NECESSARIA: o aparelho cuja copia JA esta na
     publicacao nova — o que o codigo anterior gravava nessa janela — nao
     recebe nada da entrada nova. E a regra de tres vias fazendo o certo com a
     base errada. */
  const F = comoHoje(criarAparelho("celular", srv, {storage: {
    "cron:entrada": JSON.stringify(entrada(G1, {})),
    "cron:estrutura-base": JSON.stringify({"pipeline/a04": {tipo: "projeto", valor: NOVO, gerado_em: "2026-10-30T12:00:00+00:00"}})
  }}));
  F.save("cron:entrada", entrada(G2, NOVO));
  F.mesclarEntrada();
  ok(a04(F).t === ANTIGO.t && a04(F).n === ANTIGO.n && a04(F).mes === ANTIGO.mes,
     "4. com a copia a frente, nada entraria — e o que a trava evita", {t: a04(F).t, n: a04(F).n, mes: a04(F).mes});

  /* Aparelho que nunca aplicou entrada nao guarda base nenhuma: a primeira
     mesclagem dele tem de ser de duas vias. */
  const G = criarAparelho("novo", srv).__conectar();
  r = await G.SYNC.carregarBase();
  ok(r.guardada === false && G.LS("cron:estrutura-base", null) === null,
     "5. aparelho sem entrada aplicada nao guarda a base", r);
}

console.log("\n=== 77. As entregas do mes: troca, retira, preserva e nao ressuscita (19/11 e 27/12/2026) ===");
{
  /* A esteira mudou, e so tem entrega o mes de uma peca com data. Para o que JA foi
     semeado, o seed troca a entrega que ninguem tocou quando o mes ganhou outra no
     mesmo indice, e a RETIRA quando o indice ficou vazio. As duas coisas pelo
     caminho de uma edicao sua (setMetas + tocarMeta), para atravessar aparelhos. A
     editada, a concluida e a trazida ficam como estao. */
  const srv = criarServidor();
  const R = vm.runInContext("({novo: ROTEIRO, antigo: ROTEIRO_ANTERIOR, seed: METAS_SEED})",
                            criarAparelho("leitor", srv));
  const J = JSON.stringify;
  /* O aparelho de hoje: o seed de 19/11 aplicado, com o que voce pode ter feito. */
  const inicial = () => ({
    "cron:metas-seed": J("2030-12-esteira-profix"),
    "cron:metas:2026-10": J([
      {id: "art-2026-10-0", t: R.antigo["2026-10"][0], done: false},
      {id: "m9", t: "uma meta minha de outubro", done: false}]),
    "cron:metas:2027-03": J([
      {id: "art-2027-03-0", t: R.antigo["2027-03"][0], done: false},
      {id: "art-2027-03-1", t: "Entrega de março: o texto que eu escrevi", done: false}]),
    "cron:metas:2027-04": J([
      {id: "art-2027-04-1", t: R.antigo["2027-04"][1], done: false},
      {id: "m1", t: "uma meta minha de abril", done: false}]),
    "cron:metas:2027-06": J([
      {id: "art-2027-06-0", t: R.antigo["2027-06"][0], done: true},
      {id: "art-2027-06-1", t: R.antigo["2027-06"][1], done: false, de: "2027-05"}]),
    "cron:metas:2028-06": J([{id: "art-2028-06-0", t: R.antigo["2028-06"][0], done: false}])
  });
  const meta = (D, mes, id) => (D.getMetas(mes) || []).find(m => m.id === id) || null;
  const filaMeta = (D) => (D.LS("cron:sync-fila", []) || []).filter(x => x.dominio === "meta").map(x => x.chave).sort();

  ok(Object.keys(R.novo).join(" ") === "2027-03 2027-12" && R.novo["2027-03"].length === 2 &&
     R.novo["2027-12"].length === 1 && !/PROFIX|Berggruen/.test(J(R.novo)),
     "0. o roteiro novo: so marco e dezembro de 2027", R.novo);

  const A = criarAparelho("mac", srv, {storage: inicial()});
  ok(!meta(A, "2026-10", "art-2026-10-0") && !meta(A, "2028-06", "art-2028-06-0"),
     "1. a entrega semeada intocada de um mes que ficou sem meta e retirada",
     {out: A.getMetas("2026-10"), jun: A.getMetas("2028-06")});
  ok(!meta(A, "2027-04", "art-2027-04-1"), "   o ensaio de abril tambem");
  ok(meta(A, "2026-10", "m9").t === "uma meta minha de outubro" &&
     meta(A, "2027-04", "m1").t === "uma meta minha de abril" && A.getMetas("2027-04").length === 1,
     "   e as suas, dos mesmos meses, ficam", A.getMetas("2027-04"));
  ok(meta(A, "2027-03", "art-2027-03-0").t === R.novo["2027-03"][0],
     "2. a do mes que ganhou outra meta e trocada", meta(A, "2027-03", "art-2027-03-0"));
  ok(meta(A, "2027-03", "art-2027-03-1").t === "Entrega de março: o texto que eu escrevi",
     "3. a que voce editou fica como esta");
  ok(meta(A, "2027-06", "art-2027-06-0").done === true, "   a concluida tambem");
  ok(meta(A, "2027-06", "art-2027-06-1").t === R.antigo["2027-06"][1], "   e a trazida de outro mes tambem");
  ok((meta(A, "2027-12", "art-2027-12-0") || {}).t === R.novo["2027-12"][0],
     "4. o mes que ainda nao tinha a entrega nasce com ela", A.getMetas("2027-12"));
  const esperadas = ["2026-10/art-2026-10-0", "2027-03/art-2027-03-0", "2027-04/art-2027-04-1", "2028-06/art-2028-06-0"];
  ok(J(filaMeta(A)) === J(esperadas), "5. so as trocadas e as retiradas sobem, pelo SYNC", filaMeta(A));
  const fila = (A.LS("cron:sync-fila", []) || []).filter(x => x.dominio === "meta");
  ok(fila.filter(x => x.del).map(x => x.chave).sort().join(" ") ===
     "2026-10/art-2026-10-0 2027-04/art-2027-04-1 2028-06/art-2028-06-0",
     "   e as retiradas sobem como lapide", fila.map(x => [x.chave, x.del]));
  const rel = A.LS("cron:metas-seed-relatorio", null) || {};
  ok(J(rel.trocadas) === J(["2027-03/art-2027-03-0"]) &&
     J((rel.retiradas || []).slice().sort()) ===
       J(["2026-10/art-2026-10-0", "2027-04/art-2027-04-1", "2028-06/art-2028-06-0"]) &&
     (rel.intocadas || []).map(x => x.id).sort().join(" ") === "art-2027-03-1 art-2027-06-0 art-2027-06-1",
     "6. o relatorio diz o que trocou, o que retirou e o que nao tocou", rel);
  ok(A.LS("cron:metas-seed", null) === R.seed, "   e a marca do seed avancou");

  A.__conectar();
  await A.SYNC.drenarFila();
  const linha = (k) => srv.linhas.filter(l => l.dominio === "meta" && l.chave === k);
  ok(linha("2028-06/art-2028-06-0").length === 1 && linha("2028-06/art-2028-06-0")[0].del === true,
     "7. no estado compartilhado, a retirada e uma lapide", linha("2028-06/art-2028-06-0"));

  /* IDEMPOTENTE: rodar de novo, mesmo sem a marca do seed, nao sobe nada. */
  const arm = Object.assign({}, A.__armazem);
  delete arm["cron:metas-seed"]; delete arm["cron:sync-fila"];
  const A2 = criarAparelho("mac", srv, {storage: arm});
  ok(filaMeta(A2).length === 0, "8. rodar de novo nao sobe nada", filaMeta(A2));

  /* O OUTRO APARELHO, partindo do mesmo estado, chega as mesmas chaves. */
  const B = criarAparelho("iphone", srv, {storage: inicial()}).__conectar();
  await B.SYNC.drenarFila();
  ok(linha("2027-03/art-2027-03-0").length === 1 && linha("2027-03/art-2027-03-0")[0].valor.t === R.novo["2027-03"][0] &&
     linha("2028-06/art-2028-06-0").length === 1,
     "9. dois aparelhos: uma linha por meta, com o mesmo valor",
     [linha("2027-03/art-2027-03-0"), linha("2028-06/art-2028-06-0")]);

  /* A QUE VOCE APAGOU NAO VOLTA (27/12/2026). O seed so olhava se o id existia, e
     recriava a meta apagada a mao no primeiro roteiro novo. Aqui, a mesma entrega
     de hoje, com o seed de amanha: apagada, continua apagada. */
  const srvC = criarServidor();
  const C = criarAparelho("mac", srvC).__conectar();
  vm.runInContext('mesAtivo = "2027-12"', C);
  C.delMeta(C.getMetas("2027-12").findIndex(m => m.id === "art-2027-12-0"));
  await C.SYNC.drenarFila();
  const reabrir = (mexer) => { const a = Object.assign({}, C.__armazem); a["cron:metas-seed"] = J("outro-roteiro");
    if (mexer) mexer(a); return criarAparelho("mac", srvC, {storage: a}); };
  ok(!meta(C, "2027-12", "art-2027-12-0") && !meta(reabrir(), "2027-12", "art-2027-12-0"),
     "10. a entrega que voce apagou nao volta com um roteiro novo");
  /* Ja a lapide de OUTRA entrega, no mesmo mes e indice, nao segura a nova; e a nova
     sobe na hora, senao a lapide antiga a apagaria em quem baixasse tudo. */
  const D = reabrir(a => { a["cron:sync-cache"] = a["cron:sync-cache"].split(R.novo["2027-12"][0]).join("Entrega antiga"); });
  ok((meta(D, "2027-12", "art-2027-12-0") || {}).t === R.novo["2027-12"][0] &&
     filaMeta(D).join(" ") === "2027-12/art-2027-12-0",
     "    a lapide de outra entrega nao segura a nova, que sobe na hora", [D.getMetas("2027-12"), filaMeta(D)]);
  D.__conectar(); await D.SYNC.drenarFila();
  const E = criarAparelho("aparelho-novo", srvC).__conectar(); await E.SYNC.carregarEstado();
  ok((meta(E, "2027-12", "art-2027-12-0") || {}).t === R.novo["2027-12"][0],
     "    e o aparelho que baixa o estado inteiro fica com ela", E.getMetas("2027-12"));
}

console.log("\n=== 78. A semente da esteira e uma fila (27/12/2026) ===");
{
  /* Os dois ja escritos, os oito do projeto na ordem dele, o banco de ideias, e o que
     saiu. So tem mes a peca com data; e o entrada.json publicado diz o mesmo. */
  const X = criarAparelho("leitor", criarServidor());
  const P = vm.runInContext("PIPELINE_DEFAULT", X), porId = {}; P.forEach(p => { porId[p.id] = p; });
  const vivas = P.filter(p => p.vida !== "arquivado");
  ok(P.map(p => p.id).join(" ") ===
     "a01 a00 a13 a14 a08 a06 a16 a05 a15 a09 a17 a03 a04 a12 a10 a11 a02 a07",
     "1. a ordem da fila", P.map(p => p.id).join(" "));
  ok(vivas.filter(p => p.mes).map(p => p.id + ":" + p.mes).join(" ") === "a01:2027-03 a00:2027-03 a13:2027-12" &&
     vivas.every(p => typeof p.mes === "string"),
     "2. so tres pecas vivas tem mes; as outras dizem que nao tem", vivas.map(p => [p.id, p.mes]));
  const artigos = vivas.filter(p => /^PDR-10: artigo /.test(p.n)).map(p => p.id + ":" + /^PDR-10: artigo (\d)/.exec(p.n)[1]);
  ok(artigos.join(" ") === "a13:1 a14:2 a06:3 a16:4 a05:5 a15:6 a09:7 a17:8",
     "3. os oito do projeto, na ordem dele", artigos);
  ok(P.filter(X.ideiaGuardada).map(p => p.id).join(" ") === "a03 a04 a12 a10 a11",
     "4. o banco de ideias se reconhece pelo comeco da nota", P.filter(X.ideiaGuardada).map(p => p.id));
  const comMes = vivas.filter(p => /^(Jan|Fev|Mar|Abr|Mai|Jun|Jul|Ago|Set|Out|Nov|Dez) · /.test(p.t));
  ok(comMes.length === 0, "5. nenhum titulo vivo carrega o mes", comMes.map(p => p.id + " " + p.t));
  ok(new Set(P.map(p => p.id)).size === P.length, "6. sem id repetido");
  ok(P.filter(p => p.vida === "arquivado").map(p => p.id).join(" ") === "a02 a07", "7. so a a02 e a a07 nascem arquivadas");
  ok(porId.a08.mes === "" && /^Fora das metas do PDR-10\./.test(porId.a08.n) && /Pergunta 2 do parecer/.test(porId.a08.n) &&
     !/G\u00e1latas/.test(porId.a14.n), "   a a08 e artigo proprio, com a nota do parecer, e a a14 volta a ser so dela", [porId.a08.n.slice(0, 80), porId.a14.n.slice(-80)]);
  const ent = JSON.parse(fs.readFileSync(path.join(RAIZ, "Cronograma", "entrada.json"), "utf8"));
  const pub = {}; ent.paineis.pipeline.forEach(e => { pub[e.id] = e; });
  const st1 = (p) => p.subs.find(s => s.id === "a00-1").st;
  ok(st1(porId.a00) === 2 && st1(pub.a00) === 2,
     "8. a primeira etapa da a00 nasce concluida nos dois lugares", [st1(porId.a00), st1(pub.a00)]);
  const difere = ent.paineis.pipeline.filter(e => porId[e.id] && porId[e.id].vida !== "arquivado" &&
    (e.mes !== porId[e.id].mes || e.t !== porId[e.id].t || e.n !== porId[e.id].n));
  ok(difere.length === 0, "9. o entrada.json publicado diz o mesmo que a semente: titulo, nota e mes",
     difere.map(e => e.id));
  ok(ent.ordem.pipeline.join(" ") === P.map(p => p.id).join(" "), "   e a mesma ordem", ent.ordem);
  const semSemente = ent.paineis.pipeline.filter(e => !porId[e.id]).map(e => e.id);
  ok(semSemente.length === 0, "   e nao tem peca que a semente nao conheca", semSemente);
  ok(Object.keys(ent.paineis).join() === "pipeline", "   e a publicacao so fala da esteira", Object.keys(ent.paineis));
  ok(!/PROFIX|Berggruen/.test(JSON.stringify([P, ent.paineis, vm.runInContext("[POSDOC_DEFAULT, POSDOC_FORA_DEFAULT, CHAMADA_DE_FORA]", X)])),
     "10. nada disso fala mais do projeto antigo");
}

console.log("\n=== 79. O mes sai do titulo, e a peca concluida sai da esteira para Encerrados (18/11/2026) ===");
{
  /* A esteira e uma fila: o que esta pronto sai dela. "Concluida" e o mesmo
     projConcluido() do Hoje, calculado do andamento, e por isso nao ha campo
     novo nem toque novo — a peca sai em todo aparelho porque o andamento ja
     atravessa. O mes passa a ser lido do campo `mes`, e nao do titulo. */
  const X = criarAparelho("leitor", criarServidor());
  ok(X.tituloDaPeca({t: "Out · A genealogia", mes: "2026-10"}) === "A genealogia",
     "1. o titulo de uma peca com mes aparece sem o prefixo");
  ok(X.tituloDaPeca({t: "Mar · Outra coisa"}) === "Mar · Outra coisa",
     "   sem `mes`, nada e cortado: um titulo de outro painel nao e mes nenhum");
  ok(X.tituloDaPeca({t: "Como se Deus não existisse", mes: "2026-11"}) === "Como se Deus não existisse",
     "   e o titulo que ja chega sem o mes fica como esta");
  ok(X.mesAbrev("2026-11") === "nov/26" && X.mesAbrev("2027-01") === "jan/27" && X.mesAbrev("x") === "",
     "2. o mes curto e o do subtitulo de sempre (nov/26)");
  ok(X.dataCurta("2026-11-03T10:00:00.000Z") === "03/11/2026" && X.dataCurta("") === "",
     "   e a data, dd/mm/aaaa");

  /* Por id, e nao por posicao: a semente traz a02 e a07 arquivadas. A a00
     ganha o prefixo antigo de proposito, para provar que a tela o tira. */
  const projs = X.getProjs("pipeline");
  const pr = projs.find(p => p.id === "a13");
  pr.subs.forEach((x, i) => { x.st = 2; x.em = "2026-08-2" + i + "T12:00:00.000Z"; });
  projs.find(p => p.id === "a00").t = "Set · " + projs.find(p => p.id === "a00").t;
  X.setProjs("pipeline", projs);
  const vivasAntes = X.vivos(projs).length, arqAntes = X.arquivados().length;
  const alvo = {innerHTML: ""};
  X.document.querySelectorAll = (sel) =>
    (String(sel).indexOf('data-painel="pipeline"') >= 0 ? [alvo] : []);
  X.renderPainel("pipeline");
  ok(alvo.innerHTML.indexOf('data-proj="pipeline/' + pr.id + '"') < 0,
     "3. a peca concluida nao aparece na esteira", pr.id);
  ok(alvo.innerHTML.indexOf('data-proj="pipeline/a14"') >= 0,
     "   e as outras continuam la");
  const c = X.concluidas();
  ok(c.length === 1 && c[0].projId === pr.id && c[0].quando === "2026-08-25",
     "4. ela entra em Encerrados com a data da ULTIMA etapa concluida", c);
  const sub = X.subDoPainel(X.painelDef("pipeline"));
  const nIdeias = projs.filter(X.ideiaGuardada).length;
  ok(sub === (vivasAntes - 1 - nIdeias) + " peças · a próxima até mar/27 · " + nIdeias + " ideias",
     "5. o subtitulo da esteira conta a fila, a data mais proxima e as ideias", sub);
  const a00 = X.getProjs("pipeline").find(p => p.id === "a00");
  ok(alvo.innerHTML.indexOf('proj-mes">' + X.mesAbrev(a00.mes) + '<') >= 0,
     "6. o cartao mostra o mes lido do campo `mes`", X.mesAbrev(a00.mes));
  const cartao = (id) => { const h = alvo.innerHTML, i = h.indexOf('data-proj="pipeline/' + id + '"');
                           return h.slice(i, h.indexOf("</summary>", i)); };
  ok(cartao("a03").indexOf('proj-mes">ideia<') > 0 && cartao("a14").indexOf("proj-mes") < 0,
     "   a peca do banco de ideias diz o que e, e a da fila sem data nao mostra selo", [cartao("a03"), cartao("a14")]);
  ok(alvo.innerHTML.indexOf(">" + a00.t + "<") < 0 &&
     alvo.innerHTML.indexOf(">" + X.tituloDaPeca(a00) + "<") >= 0,
     "   e o titulo aparece sem o prefixo do mes", a00.t);

  const box = X.document.getElementById("arquivo");
  X.renderArquivo();
  ok(box.innerHTML.indexOf("concluída em 25/08/2026") >= 0,
     "7. Encerrados mostra a data em que a peca ficou pronta", box.innerHTML.slice(0, 160));
  ok(box.innerHTML.indexOf("submeter até dez/27<") >= 0 && box.innerHTML.indexOf("PROFIX") < 0,
     "   ate quando submeter, pelo mes da peca");
  ok(box.innerHTML.indexOf("cycleSub('pipeline','" + pr.id + "'") >= 0,
     "   e as etapas dela, com o ponto que reabre");
  const projs2 = X.getProjs("pipeline");
  const arq = projs2.find(p => p.id === "a06");
  arq.vida = "arquivado"; arq.vidaDesde = "2026-11-18";
  X.setProjs("pipeline", projs2);
  X.renderArquivo();
  const html = box.innerHTML;
  ok(html.indexOf("arquivado em 18/11/2026") >= 0,
     "8. e o arquivado, com a data em que foi arquivado", html.slice(0, 160));
  ok(html.indexOf("arquivado em 18/11/2026") < html.indexOf("concluída em 25/08/2026"),
     "   o mais recente primeiro");
  ok(X.resumoEncerrados() === "1 concluída, 1 não submetida · " + (arqAntes + 1) + " arquivados",
     "   e o cabecalho conta os dois", X.resumoEncerrados());

  X.cycleSub("pipeline", pr.id, pr.subs[pr.subs.length - 1].id);
  ok(X.concluidas().length === 0, "9. reabrir uma etapa tira a peca de Encerrados", X.concluidas());
  X.renderPainel("pipeline");
  ok(alvo.innerHTML.indexOf('data-proj="pipeline/' + pr.id + '"') >= 0,
     "   e ela volta para a esteira");

  const tA00 = () => X.getProjs("pipeline").find(p => p.id === "a00").t;
  const antes = tA00();
  X.editProj("pipeline", "a00", X.tituloDaPeca(X.getProjs("pipeline").find(p => p.id === "a00")));
  ok(tA00() === antes, "10. tocar no titulo e sair sem mudar nada nao grava a versao sem o mes", tA00());
  X.editProj("pipeline", "a00", "Um titulo novo");
  ok(tA00() === "Um titulo novo", "    e uma edicao de verdade continua gravando");

  const L = X.getProjs("leituras");
  L[0].subs.forEach(x => { x.st = 2; });
  X.setProjs("leituras", L);
  const alvoL = {innerHTML: ""};
  X.document.querySelectorAll = (sel) =>
    (String(sel).indexOf('data-painel="leituras"') >= 0 ? [alvoL] : []);
  X.renderPainel("leituras");
  ok(alvoL.innerHTML.indexOf('data-proj="leituras/' + L[0].id + '"') >= 0,
     "11. nos outros paineis o bloco concluido fica onde esta");
  ok(X.concluidas().every(x => x.pid === "pipeline"), "    e nao entra em Encerrados");
  const pc = X.pecaDoMes();
  ok(!!pc && !/^[A-Za-z]{3} · /.test(pc.curto), "12. o Hoje mostra o titulo da peca sem o mes", pc && pc.curto);
}

console.log("\n=== 80. A estrutura que voce decide atravessa aparelhos (19/11/2026) ===");
{
  /* O nome da peca e da etapa, o arquivamento da peca, a submissao e o item
     feito a mao: cada um numa linha propria do estrutura_proj/estrutura_sub,
     com o relogio de sempre e uma guarda a mais contra a publicacao. */
  const srv = criarServidor();
  const A = criarAparelho("mac", srv).__conectar();
  const B = criarAparelho("celular", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const proj = (X, id) => (X.getProjs("pipeline") || []).find(p => p.id === id);
  const sub = (X, pid, sid) => ((proj(X, pid) || {}).subs || []).find(x => x.id === sid);
  const linha = (dom, k) => srv.linhas.find(l => l.dominio === dom && l.chave === k);

  A.editProj("pipeline", "a13", "A politeia antes da queda (revista)");
  await A.SYNC.drenarFila();
  ok(proj(B, "a13").t === "A politeia antes da queda (revista)", "1. o nome dado no Mac chega ao celular",
     proj(B, "a13").t);
  const l1 = linha("estrutura_proj", "pipeline/a13");
  ok(!!l1 && l1.valor.t === "A politeia antes da queda (revista)" && !l1.valor.origem,
     "   numa linha do estrutura_proj, sem a marca de item manual", l1 && l1.valor);
  ok(proj(A, "a13").tEm === l1.em && proj(B, "a13").tEm === l1.em,
     "   e os dois aparelhos guardam o instante do nome", [proj(A, "a13").tEm, proj(B, "a13").tEm, l1.em]);

  A.editSub("pipeline", "a13", "a13-1", "Tese em 1 parágrafo, revista");
  await A.SYNC.drenarFila();
  ok(sub(B, "a13", "a13-1").t === "Tese em 1 parágrafo, revista", "2. o nome da etapa tambem",
     sub(B, "a13", "a13-1").t);

  B.delProj("pipeline", "a14");
  await B.SYNC.drenarFila();
  await A.SYNC.carregarEstado();
  ok(proj(A, "a14").vida === "arquivado", "3. arquivar a peca no celular arquiva no Mac", proj(A, "a14").vida);
  ok(!!linha("estrutura_proj", "pipeline/a14#vida"), "   pela linha `#vida`");
  B.restaurarProj("pipeline", "a14");
  await B.SYNC.drenarFila();
  await A.SYNC.carregarEstado();
  ok(proj(A, "a14").vida === "ativo", "   e restaurar tambem atravessa", proj(A, "a14").vida);

  A.marcarSubmetida("pipeline", "a01", true);
  await A.SYNC.drenarFila();
  ok(proj(B, "a01").submetida === A.ymd(A.now), "4. a submissao marcada no Mac chega ao celular",
     proj(B, "a01").submetida);
  A.marcarSubmetida("pipeline", "a01", false);
  await A.SYNC.drenarFila();
  ok(proj(B, "a01").submetida === "", "   e desfazer tambem", proj(B, "a01").submetida);
  ok(proj(B, "a13").t === "A politeia antes da queda (revista)" && proj(B, "a14").vida === "ativo",
     "   cada decisao na sua linha: uma nao apaga a outra");

  A.addProj("pipeline");
  const novo = A.getProjs("pipeline").filter(p => p.origem === "manual").pop();
  A.editProj("pipeline", novo.id, "Resenha para a Horizonte");
  A.addSub("pipeline", novo.id);
  const novoSub = proj(A, novo.id).subs[0];
  A.editSub("pipeline", novo.id, novoSub.id, "Ler o número inteiro");
  A.cycleSub("pipeline", novo.id, novoSub.id);
  await A.SYNC.drenarFila();
  ok(!!proj(B, novo.id) && proj(B, novo.id).t === "Resenha para a Horizonte" && proj(B, novo.id).origem === "manual",
     "5. o item feito a mao nasce no outro aparelho", proj(B, novo.id));
  ok(!!sub(B, novo.id, novoSub.id) && sub(B, novo.id, novoSub.id).t === "Ler o número inteiro",
     "   com a etapa feita a mao", sub(B, novo.id, novoSub.id));
  ok(sub(B, novo.id, novoSub.id).st === 1, "   e com o andamento dela", sub(B, novo.id, novoSub.id).st);

  /* A GUARDA CONTRA A PUBLICACAO: o nome que a publicacao escreveu nao e
     desfeito por uma linha mais velha que ela. */
  const C = criarAparelho("terceiro", srv);
  C.save("cron:entrada", {_gerado_em: "2026-11-19T12:29:26Z", paineis: {pipeline: [
    {id: "a03", t: "Nome da publicação", mes: "2027-09"}]}});
  C.mesclarEntrada();
  ok(proj(C, "a03").t === "Nome da publicação" && proj(C, "a03").tEm === "2026-11-19T12:29:26.000Z",
     "6. o nome escrito pela publicacao leva o instante dela", [proj(C, "a03").t, proj(C, "a03").tEm]);
  C.aplicarEstruturaProjOnline({chave: "pipeline/a03", em: "2026-11-10T09:00:00.000Z", valor: {t: "Nome velho"}});
  ok(proj(C, "a03").t === "Nome da publicação", "   e uma linha mais velha que ela nao o desfaz", proj(C, "a03").t);
  C.aplicarEstruturaProjOnline({chave: "pipeline/a03", em: "2026-11-20T09:00:00.000Z", valor: {t: "Nome novo"}});
  ok(proj(C, "a03").t === "Nome novo", "   enquanto uma edicao posterior vale", proj(C, "a03").t);

  /* A LINHA QUE CHEGA ANTES DA PECA nao cria peca da publicacao, e e
     reaplicada quando a publicacao a cria. */
  const r0 = C.aplicarEstruturaProjOnline({chave: "pipeline/a99", em: "2099-01-01T00:00:00.000Z", valor: {t: "Nome dado antes"}});
  ok(r0.length === 0 && !proj(C, "a99"), "7. linha de peca que o aparelho nao tem nao cria peca da publicacao");
  const cache = C.LS("cron:sync-cache", {}) || {};
  cache[C.SYNC.chave("estrutura_proj", "pipeline/a99")] = {valor: {t: "Nome dado antes"}, del: false,
                                                             em: "2099-01-01T00:00:00.000Z", aparelho: "x"};
  C.save("cron:sync-cache", cache);
  C.save("cron:entrada", {_gerado_em: "2026-11-21T00:00:00Z", paineis: {pipeline: [
    {id: "a99", t: "Nome da publicação", mes: "2031-05", subs: [{id: "a99-1", t: "Brainstorm"}]}]}});
  C.mesclarEntrada();
  ok(!!proj(C, "a99") && proj(C, "a99").t === "Nome dado antes",
     "   e e reaplicada quando a publicacao cria a peca", proj(C, "a99") && proj(C, "a99").t);
  ok(C.aplicarEstruturaProjOnline({chave: "pipeline/a03#qualquer", em: "2099-01-01T00:00:00.000Z", valor: {}}).length === 0,
     "   campo desconhecido e ignorado");

  /* A PUBLICACAO UNICA: o que so este aparelho sabia. */
  const D = criarAparelho("celular-de-hoje", srv);
  const psD = D.getProjs("pipeline");
  psD.push({id: "p123", t: "Item que fiz a mao", origem: "manual", subs: [{id: "s1", t: "uma etapa", st: 0, origem: "manual"}]});
  D.setProjs("pipeline", psD);
  const r = D.publicarEstruturaAntiga();
  const filaD = (D.LS("cron:sync-fila", []) || []).filter(x => x.dominio.indexOf("estrutura_") === 0);
  const kD = filaD.map(x => x.dominio + ":" + x.chave).sort();
  ok(r.correu && r.arquivadas === 2 && kD.indexOf("estrutura_proj:pipeline/a02#vida") > -1 &&
     kD.indexOf("estrutura_proj:pipeline/a07#vida") > -1,
     "8. a publicacao unica sobe as pecas arquivadas", [r, kD]);
  const a07 = filaD.find(x => x.chave === "pipeline/a07#vida");
  ok(a07.em === "2026-11-19T00:00:00.000Z",
     "   com o instante do dia do arquivamento: qualquer decisao posterior continua vencendo", a07.em);
  ok(kD.indexOf("estrutura_proj:pipeline/p123") > -1 && kD.indexOf("estrutura_sub:pipeline/p123/s1") > -1 &&
     filaD.find(x => x.chave === "pipeline/p123").valor.origem === "manual",
     "   e os itens feitos a mao, com a marca de manual", kD);
  ok(kD.every(k => !/pipeline\/a1[34]$/.test(k)), "   e nao sobe nome de peca da publicacao", kD);
  ok(D.publicarEstruturaAntiga().correu === false, "   uma vez so por aparelho");
}

console.log("\n=== 81. A publicacao tira o mes e diz a ordem (27/12/2026) ===");
{
  /* SO TEM MES A PECA COM DATA MARCADA. `mes: ""` e um valor da publicacao e
     passa pela mesma terceira via; o campo ausente continua sem dizer nada. */
  const srv = criarServidor();
  const peca = (X, id) => (X.getProjs("pipeline") || []).find(p => p.id === id) || {};
  const ordemDe = (X, pid) => X.getProjs(pid || "pipeline").map(p => p.id).join(" ");
  const base = (mes) => ({storage: {"cron:estrutura-base": JSON.stringify({
    "pipeline/a05": {tipo: "projeto", valor: {mes: mes}, gerado_em: "2026-11-19T12:29:26Z"}})}});
  const comMes = (X, mes) => { const ps = X.getProjs("pipeline"); ps.find(p => p.id === "a05").mes = mes; X.setProjs("pipeline", ps); };
  const publicar = (X, quando, resto) => { X.save("cron:entrada", Object.assign({_gerado_em: quando}, resto)); X.mesclarEntrada(); };
  const soA05 = (mes) => ({paineis: {pipeline: [Object.assign({id: "a05"}, mes === undefined ? {} : {mes: mes})]}});

  const A = criarAparelho("mac", srv, base("2027-11")); comMes(A, "2027-11");
  publicar(A, "2026-12-28T10:00:00Z", soA05(undefined));
  ok(peca(A, "a05").mes === "2027-11", "1. entrada que nao fala do mes nao mexe nele", peca(A, "a05").mes);
  publicar(A, "2026-12-28T10:00:01Z", soA05(""));
  ok(peca(A, "a05").mes === "", "   entrada com o mes vazio tira o mes", peca(A, "a05").mes);
  const B = criarAparelho("celular", srv, base("2027-11")); comMes(B, "2028-02");
  const antes = (B.LS("cron:estrutura-conflitos", []) || []).length;
  publicar(B, "2026-12-28T10:00:02Z", soA05(""));
  const conf = B.LS("cron:estrutura-conflitos", []) || [];
  ok(peca(B, "a05").mes === "" && conf.length === antes + 1 && conf[conf.length - 1].seu === "2028-02",
     "   se os dois mexeram, vence a publicacao e o conflito fica registrado", conf.slice(antes));
  const C = criarAparelho("terceiro", srv, base("")); comMes(C, "2028-02");
  publicar(C, "2026-12-28T10:00:03Z", soA05(""));
  ok(peca(C, "a05").mes === "2028-02", "   e o mes que so voce pos fica", peca(C, "a05").mes);

  /* A ORDEM. Com peca sem mes, o mes ja nao diz quem vem antes. */
  const D = criarAparelho("ordem", srv);
  const psD = D.getProjs("pipeline"); psD.push({id: "p777", t: "Item feito a mao", origem: "manual", subs: []});
  D.setProjs("pipeline", psD);
  const idsAntes = D.getProjs("pipeline").map(p => p.id), nLeit = ordemDe(D, "leituras");
  const citadas = ["a03", "a13", "a99", "a01"];
  publicar(D, "2026-12-28T11:00:00Z", {ordem: {pipeline: citadas}, paineis: {pipeline: [
    {id: "a13", mes: ""}, {id: "a99", t: "Peça nova, sem mês", mes: "", subs: [{id: "a99-1", t: "Brainstorm"}]}]}});
  const esperada = citadas.concat(idsAntes.filter(id => citadas.indexOf(id) < 0)).join(" ");
  ok(ordemDe(D) === esperada, "2. a ordem declarada manda; as nao citadas vem depois, como estavam", [ordemDe(D), esperada]);
  ok(peca(D, "a99").mes === "" && D.getProjs("pipeline").slice(-1)[0].id === "p777",
     "   a peca nova nasce sem mes, no lugar dela, e o item feito a mao continua na lista");
  ok(ordemDe(D, "leituras") === nLeit, "   e painel que nao declara ordem fica como estava");
  const gravado = D.localStorage.getItem("cron:pipeline");
  publicar(D, "2026-12-28T11:00:01Z", {ordem: {pipeline: citadas}, paineis: {pipeline: [{id: "a13", mes: ""}]}});
  ok(D.localStorage.getItem("cron:pipeline") === gravado, "   repetir a mesma publicacao nao muda nada");
  publicar(D, "2026-12-28T11:00:02Z", {ordem: {pipeline: ["a01", "a03"]}, paineis: {pipeline: [{id: "a13"}]}});
  ok(ordemDe(D).indexOf("a01 a03 a13 a99 ") === 0, "   e trocar so a ordem basta para reordenar", ordemDe(D));

  /* Sem ordem declarada, a regra do mes continua inteira (secao 75). */
  const E = criarAparelho("sem-ordem", srv);
  const mesesE = ["2027-03", "2027-01", "2027-02"];
  E.setProjs("pipeline", mesesE.map((m, i) => ({id: "x" + i, t: "Peca " + i, mes: "2031-0" + (i + 1), subs: []})));
  publicar(E, "2026-12-28T12:00:00Z", {paineis: {pipeline: mesesE.map((m, i) => ({id: "x" + i, mes: m}))}});
  ok(ordemDe(E) === "x1 x2 x0", "3. sem ordem declarada, vale a do mes, como antes", ordemDe(E));
}

console.log("\n=== 82. A marca que chegou antes da etapa nao se perde (27/12/2026) ===");
{
  /* O DEFEITO: a marca numa etapa que este aparelho ainda nao tem fica no cache,
     o relogio a da por lida, e delta nenhum a traz de volta. Dois casos: a etapa
     que vem pela publicacao, e o painel que nasce da semente com o codigo novo. */
  const srv = criarServidor();
  const sub = (X, pid, projId, subId) =>
    (((X.getProjs(pid) || []).find(p => p.id === projId) || {}).subs || []).find(x => x.id === subId) || {};
  const nova = {_gerado_em: "2026-12-28T10:00:00Z", paineis: {pipeline: [
    {id: "a98", t: "Peça da publicação nova", mes: "", subs: [{id: "a98-1", t: "Brainstorm"}, {id: "a98-2", t: "Corpus"}]}]}};

  const A = criarAparelho("mac", srv).__conectar();
  A.save("cron:entrada", nova); A.mesclarEntrada();
  const B = criarAparelho("celular", srv).__conectar();
  A.marcarSub("pipeline", "a98", "a98-1", 2);
  await A.SYNC.drenarFila(); await B.SYNC.carregarEstado();
  ok(!sub(B, "pipeline", "a98", "a98-1").id, "1. a marca chega ao aparelho que ainda nao tem a peca");
  B.save("cron:entrada", nova); B.mesclarEntrada();
  ok(sub(B, "pipeline", "a98", "a98-1").st === 2 && sub(B, "pipeline", "a98", "a98-2").st === 0,
     "   e entra sozinha quando a publicacao cria a peca", sub(B, "pipeline", "a98", "a98-1"));

  /* O PAINEL NOVO. O outro aparelho recebeu a marca com o codigo velho: o cache a
     tem, e o painel so existe na primeira abertura do codigo novo. */
  const linha = (st, em) => ({valor: {st: st, vida: "ativo", motivo: "", voltar_em: "", vidaDesde: ""}, del: false, em: em, aparelho: "mac"});
  const k = "item␟filosofia/a13/a13-l1";
  const versaoVelha = JSON.stringify("2026-12-07-textos-neutros");
  const C = criarAparelho("celular", srv, {storage: {
    "cron:sync-cache": JSON.stringify({[k]: linha(2, "2026-12-28T09:00:00.000Z")}),
    "cron:cache-reaplicado": versaoVelha}});
  ok(sub(C, "filosofia", "a13", "a13-l1").st === 2, "2. a leitura marcada no Mac aparece na primeira abertura",
     sub(C, "filosofia", "a13", "a13-l1"));
  ok((C.LS("cron:sync-fila", []) || []).length === 0, "   sem devolver nada ao servidor: receber nao e tocar");
  const versao = (FONTE.match(/const APP_VERSION = "([^"]+)"/) || [])[1];
  ok(!!versao && C.LS("cron:cache-reaplicado", "") === versao, "   uma vez por versao do codigo",
     [versao, C.LS("cron:cache-reaplicado", "")]);

  /* O QUE O REPASSE NAO PODE FAZER: desfazer decisao mais nova. */
  C.marcarSub("filosofia", "a13", "a13-l1", 0);
  const fila = (C.LS("cron:sync-fila", []) || []).length;
  C.reaplicarDoCache();
  ok(sub(C, "filosofia", "a13", "a13-l1").st === 0 && (C.LS("cron:sync-fila", []) || []).length === fila,
     "3. marca feita sem rede, ainda na fila, nao e desfeita pelo repasse", sub(C, "filosofia", "a13", "a13-l1"));
  const ps = C.getProjs("filosofia"); ps[0].subs[1].st = 2; ps[0].subs[1].em = "2027-01-10T09:00:00.000Z"; C.setProjs("filosofia", ps);
  const cache = C.LS("cron:sync-cache", {});
  cache["item␟filosofia/a13/a13-l2"] = linha(0, "2027-01-02T09:00:00.000Z");
  cache["item␟filosofia/a13/nao-existe"] = linha(2, "2027-01-02T09:00:00.000Z");
  cache["item␟linha/torta"] = {valor: null};
  C.save("cron:sync-cache", cache);
  C.reaplicarDoCache();
  ok(sub(C, "filosofia", "a13", "a13-l2").st === 2, "   nem a linha mais velha que a marca do aparelho");
  ok(C.getProjs("filosofia")[0].subs.length === 7, "   e linha de etapa desconhecida nao cria etapa");

  /* O item FEITO A MAO noutro aparelho entra com o andamento, na mesma passada:
     primeiro a estrutura, depois a marca. */
  const D = criarAparelho("terceiro", srv, {storage: {"cron:sync-cache": JSON.stringify({
    "item␟filosofia/p555/s1": linha(1, "2026-12-28T09:00:02.000Z"),
    "estrutura_sub␟filosofia/p555/s1": {valor: {t: "Ler a introdução", origem: "manual"}, del: false, em: "2026-12-28T09:00:01.000Z", aparelho: "mac"},
    "estrutura_proj␟filosofia/p555": {valor: {t: "Lista feita à mão", origem: "manual"}, del: false, em: "2026-12-28T09:00:00.000Z", aparelho: "mac"}
  })}});
  ok(sub(D, "filosofia", "p555", "s1").st === 1, "4. a lista feita a mao entra com a leitura e o andamento dela",
     D.getProjs("filosofia").map(p => p.id));
}

console.log("\n=== 83. A fila chega ao aparelho que tinha a esteira antiga (27/12/2026) ===");
{
  /* O entrada.json DE VERDADE sobre um aparelho como os do autor: todas as pecas com
     mes, na ordem do mes, com a nota do projeto antigo, a base da publicacao anterior,
     marcas, um nome dado por ele, uma peca feita a mao e um mes que ele tinha mudado. */
  const ENT = JSON.parse(fs.readFileSync(path.join(RAIZ, "Cronograma", "entrada.json"), "utf8"));
  const srv = criarServidor();
  const X = criarAparelho("antigo", srv);
  const peca = (id) => X.getProjs("pipeline").find(p => p.id === id);
  const base = {}, velhas = X.getProjs("pipeline");
  velhas.forEach((p, i) => {
    if (p.vida === "arquivado") return;
    p.mes = "20" + (27 + (i % 4)) + "-0" + (1 + (i * 5) % 9); p.n = "Projeto antigo: meta " + i + ".";
    base["pipeline/" + p.id] = {tipo: "projeto", valor: {t: p.t, n: p.n, mes: p.mes}, gerado_em: "2026-11-19T12:29:26Z"};
  });
  const daEsteira = (id) => velhas.find(p => p.id === id);
  daEsteira("a13").subs[0].st = 1; daEsteira("a13").subs[0].em = "2026-12-01T10:00:00.000Z";
  daEsteira("a06").subs[1].vida = "adiado"; daEsteira("a06").subs[1].voltar_em = "2027-05-01";
  daEsteira("a16").t = "O nome que eu dei"; daEsteira("a16").tEm = "2026-12-02T10:00:00.000Z";
  daEsteira("a09").mes = "2031-12";                                       /* o mes que ele mudou */
  velhas.push({id: "p900", t: "Resenha feita à mão", origem: "manual", mes: "2027-02", subs: []});
  velhas.sort((a, b) => (a.mes || "") < (b.mes || "") ? -1 : 1);
  X.setProjs("pipeline", velhas);
  X.save("cron:estrutura-base", base);

  X.save("cron:entrada", ENT);
  ok(X.mesclarEntrada() !== false && X.getProjs("pipeline").map(p => p.id).join(" ") === ENT.ordem.pipeline.join(" ") + " p900",
     "1. a ordem passa a ser a da fila, e a peca feita a mao vai para o fim", X.getProjs("pipeline").map(p => p.id).join(" "));
  ok(X.vivos(X.getProjs("pipeline")).filter(p => p.mes).map(p => p.id + ":" + p.mes).join(" ") ===
     "a01:2027-03 a00:2027-03 a13:2027-12 p900:2027-02", "2. o mes sai de toda peca sem data",
     X.getProjs("pipeline").map(p => [p.id, p.mes]));
  const conf = X.LS("cron:estrutura-conflitos", []) || [];
  ok(conf.length === 1 && conf[0].chave === "pipeline/a09" && conf[0].seu === "2031-12",
     "   e so o que ele tinha mudado fica registrado como conflito", conf);
  ok(X.getProjs("pipeline").every(p => !/Projeto antigo/.test(p.n || "")) && X.getProjs("pipeline").filter(X.ideiaGuardada).length === 5,
     "3. as notas sao as novas, e as cinco ideias se reconhecem");
  ok(peca("a16").t === "O nome que eu dei", "4. o nome que ele deu fica", peca("a16").t);
  ok(peca("a13").subs.find(x => x.id === "a13-1").st === 1 && peca("a06").subs[1].vida === "adiado" &&
     peca("a06").subs[1].voltar_em === "2027-05-01", "   e as marcas tambem", [peca("a13").subs[0], peca("a06").subs[1]]);
  const guardado = X.localStorage.getItem("cron:pipeline");
  X.mesclarEntrada();
  ok(X.localStorage.getItem("cron:pipeline") === guardado, "5. aplicar de novo nao muda nada");

  /* A PRIMEIRA ETAPA DA a00. Quem guardou a semente de 19/11 a tem por fazer, sem data;
     as outras chegaram prontas pela sincronia. */
  const esteira = (st, em) => {
    const ps = JSON.parse(JSON.stringify(X.getProjs("pipeline")));
    ps.forEach(p => { if (p.id !== "a00" && p.id !== "a01") return;
      p.subs.forEach(x => { x.st = 2; x.em = "2026-10-11T12:00:00.000Z"; }); });
    Object.assign(ps.find(p => p.id === "a00").subs[0], {st: st, em: em});
    return {storage: {"cron:pipeline": JSON.stringify(ps)}};
  };
  const W = criarAparelho("widget", srv, esteira(0, ""));
  const filaDeItens = (W.LS("cron:sync-fila", []) || []).filter(x => x.dominio === "item");
  ok(W.getProjs("pipeline").find(p => p.id === "a00").subs[0].st === 2 && W.pecaDoMes().id === "a13",
     "6. a copia que a tinha por fazer deixa de dar o artigo pronto como o proximo", W.pecaDoMes());
  ok(filaDeItens.length === 0, "   sem mandar marca nenhuma ao servidor", filaDeItens);
  const R = criarAparelho("reaberta", srv, esteira(0, "2026-12-20T10:00:00.000Z"));
  ok(R.getProjs("pipeline").find(p => p.id === "a00").subs[0].st === 0, "   e a etapa que ele reabriu continua aberta");
}


console.log("\n=== 84. O aparelho fora da conta (27/12/2026) ===");
{
  const LIGADO = "cron:sync-ligado";
  const dominios = (X) => (X.LS("cron:sync-fila", []) || []).map(x => x.tabela || x.dominio);

  /* 1. O QUE SE DECIDE FORA DA CONTA ESPERA NA FILA, em todos os dominios. */
  const srv = criarServidor();
  const F = criarAparelho("mac", srv, {ligado: false});
  ok(dominios(F).length === 0, "1. abrir o app fora da conta nao poe nada na fila", dominios(F));
  F.prompt = () => "Escrita fora da conta";
  F.addPrioridadeLivre();
  F.tocarRotina(F.dateKey, "seg-min", true);
  F.tocarDispensa(F.dateKey, "seg-min");
  F.addMeta(); F.editMeta(F.getMetas().length - 1, "Meta fora da conta");
  F.addEv(); const evF = F.getEventos().slice(-1)[0]; F.editEv(evF.id, "Data fora da conta");
  F.vgMarcar("vaga-1", 1);
  F.marcarGuia(F.TOEFL_GUIA[F.TOEFL_FASES[0]].itens[0].id, true);
  F.adiarRetomada("pipeline", "a13");
  F.cycleSub("pipeline", "a13", "a13-1");
  F.escreverEstruturaOnline("estrutura_proj", "pipeline/a13", {t: "Outro nome"}, F.instanteISO());
  F.escreverEstruturaOnline("estrutura_sub", "pipeline/a13/a13-1", {t: "Outra etapa"}, F.instanteISO());
  const faltam = F.SINCRONIA.DOMINIOS.concat("registro").filter(d => dominios(F).indexOf(d) < 0);
  ok(faltam.length === 0, "   os onze dominios e o registro entram na fila", faltam);
  ok(srv.escritas === 0, "   e nada sobe sem conta");
  const fonteDosEscritores = ["20-regras.js", "30-render.js"].map(n =>
    fs.readFileSync(path.join(RAIZ, "Cronograma", "js", n), "utf8")).join("\n");
  ok(!/SYNC\.ligado\(\)/.test(fonteDosEscritores), "   nenhum escritor volta a perguntar so pela conta ligada");

  /* 2. E SOBE QUANDO ENTRA, com a hora de cada decisao. */
  srv.upsert({dono: "dono-1", dominio: "rotina", chave: F.dateKey + "/seg-min", valor: {feito: false},
              del: false, em: "2026-01-01T00:00:00.000Z", aparelho: "cel"});
  srv.upsert({dono: "dono-1", dominio: "triagem", chave: "vaga-1", valor: {st: 3},
              del: false, em: "2099-01-01T00:00:00.000Z", aparelho: "cel"});
  F.save(LIGADO, true); F.__conectar();
  await F.SYNC.carregarEstado(); await F.SYNC.drenarFila();
  ok(dominios(F).length === 0, "2. ao entrar, a fila esvazia", dominios(F));
  const linha = (d, k) => srv.linhas.find(l => l.dominio === d && l.chave === k) || {valor: {}};
  ok(linha("rotina", F.dateKey + "/seg-min").valor.feito === true, "   o que se decidiu fora vence o que era mais antigo");
  ok(linha("triagem", "vaga-1").valor.st === 3 && F.vgTriagem()["vaga-1"].st === 3, "   e perde para o que e mais novo");
  const outro = criarAparelho("cel", srv).__conectar(); await outro.SYNC.carregarEstado();
  ok(outro.getPrio().some(p => p.t === "Escrita fora da conta") && outro.getEventos().some(e => e.t === "Data fora da conta"),
     "   e chega ao outro aparelho");

  /* 3. O QUE O APP GRAVA SOZINHO AO ABRIR FICA DE FORA. A semente de metas troca o texto que
     ninguem tocou: na fila, com a hora de agora, venceria uma marca feita no outro aparelho. */
  const mesT = Object.keys(F.ROTEIRO).find(k => (F.ROTEIRO_ANTERIOR[k] || [])[0] && F.ROTEIRO[k][0] &&
                                                F.ROTEIRO[k][0] !== F.ROTEIRO_ANTERIOR[k][0]);
  const velha = {}; velha["cron:metas-seed"] = JSON.stringify("antiga");
  velha["cron:metas:" + mesT] = JSON.stringify([{id: "art-" + mesT + "-0", t: F.ROTEIRO_ANTERIOR[mesT][0], done: false}]);
  const metaT = (X) => (X.LS("cron:metas:" + mesT, []) || []).find(m => m.id === "art-" + mesT + "-0");
  const S1 = criarAparelho("fora", srv, {ligado: false, storage: Object.assign({}, velha)});
  ok(metaT(S1).t === F.ROTEIRO[mesT][0] && dominios(S1).length === 0 && !metaT(S1).em,
     "3. fora da conta, a troca automatica fica no aparelho, sem fila e sem hora", [metaT(S1), dominios(S1)]);
  srv.upsert({dono: "dono-1", dominio: "meta", chave: mesT + "/art-" + mesT + "-0",
              valor: {t: F.ROTEIRO[mesT][0], done: true}, del: false, em: "2026-12-01T00:00:00.000Z", aparelho: "cel"});
  S1.save(LIGADO, true); S1.__conectar(); await S1.SYNC.carregarEstado();
  ok(metaT(S1).done === true, "   e a meta concluida antes no outro aparelho chega concluida", metaT(S1));
  const S2 = criarAparelho("dentro", srv, {storage: Object.assign({}, velha)});
  ok(dominios(S2).indexOf("meta") > -1, "   na conta, a troca sobe como sempre", dominios(S2));

  /* 4. SAIR E SO DESTE APARELHO. */
  const srvS = criarServidor(), D = criarAparelho("mac", srvS).__conectar();
  D.SYNC.salvarAlteracao("rotina", "2026-12-27/x", {feito: true});
  await D.SYNC.sair();
  ok((srvS.saidas || []).join() === "local", "4. Sair encerra so a sessao deste aparelho", srvS.saidas);
  ok(D.SYNC.foraDaConta() === "sessao" && D.SYNC.ligado() === false && D.SYNC.pronto() === false, "   e o aparelho se sabe fora");
  ok(dominios(D).length === 1, "   a fila fica guardada");
  const D2 = criarAparelho("mac", srvS, {storage: {"sync:sessao": '{"refresh_token":"x"}'}});
  await D2.SYNC.sair();
  ok(D2.localStorage.getItem("sync:sessao") === null, "   sem o SDK, a sessao guardada tambem sai");

  /* 5. SEM REDE NAO E FORA DA CONTA. */
  const srvR = criarServidor(), E = criarAparelho("cel", srvR).__conectar();
  const sessaoBoa = E.SYNC_CLI.auth.getSession;
  E.SYNC_DONO = null;
  E.SYNC_CLI.auth.getSession = () => Promise.resolve({data: {session: null}, error: {name: "AuthRetryableFetchError", message: "Failed to fetch"}});
  let r = await E.SYNC.retomarSessao();
  ok(r.semRede === true && E.SYNC.foraDaConta() === "" && E.SYNC_SITUACAO === "offline",
     "5. renovar a sessao sem rede: sem conexao, e nao fora da conta", [r, E.SYNC_SITUACAO]);
  E.SYNC_CLI.auth.getSession = sessaoBoa; srvR.falhar = true;
  r = await E.SYNC.retomarSessao();
  ok(r.semRede === true && E.SYNC.foraDaConta() === "" && E.SYNC_SITUACAO !== "sem-dono",
     "   nao conseguir perguntar quem e o dono tambem nao vira 'conta errada'", [r, E.SYNC_SITUACAO]);
  srvR.falhar = false;
  E.SYNC_CLI.auth.getSession = () => Promise.resolve({data: {session: null}, error: null});
  await E.SYNC.retomarSessao();
  ok(E.SYNC.foraDaConta() === "sessao", "   sem sessao guardada: fora da conta");
  E.SYNC_CLI.auth.getSession = sessaoBoa; r = await E.SYNC.retomarSessao();
  ok(r.dono === "dono-1" && E.SYNC.foraDaConta() === "", "   e com a sessao de volta, dentro");

  /* 6. O APP QUE ABRIU SEM REDE TENTA DE NOVO, e quem esta fora nao. */
  let tentativas = 0;
  E.SYNC_DONO = null; E.SYNC_INICIANDO = 0; E.SYNC.iniciar = () => { tentativas++; return Promise.resolve({ligado: true}); };
  await E.SYNC.reconectar(true);
  ok(tentativas === 1, "6. a volta da rede recomeca quem nao tinha conseguido", tentativas);
  E.SYNC_INICIANDO = Date.now(); await E.SYNC.reconectar(true);
  ok(tentativas === 1, "   sem duas tentativas ao mesmo tempo", tentativas);
  E.SYNC_INICIANDO = Date.now() - 61000; await E.SYNC.reconectar(true); E.SYNC_INICIANDO = 0;
  ok(tentativas === 2, "   e a que travou nao impede a seguinte", tentativas);
  E.save(LIGADO, false); await E.SYNC.reconectar(true);
  ok(tentativas === 2, "   nem insiste num aparelho que saiu da conta", tentativas);

  /* 7. A SESSAO ENCERRADA EM OUTRO LUGAR, com o app aberto. */
  const H = criarAparelho("cel", criarServidor()).__conectar();
  H.SYNC.sessaoAcabou();
  ok(H.SYNC.foraDaConta() === "sessao" && !H.SYNC.pronto() && H.SYNC.ligado(), "7. o fim da sessao poe o aparelho fora da conta");
  ok("renderConta" in H.SYNC_PEDIDOS, "   e pede o aviso na tela", Object.keys(H.SYNC_PEDIDOS));
  H.tocarRotina(H.dateKey, "seg-min", true);
  ok(dominios(H).length === 1, "   o que se marca depois fica na fila");

  /* 8. SO O CANAL DE AGORA FALA. O fechamento do canal trocado agendava outra troca, de 5 em
     5 segundos, enquanto o app estivesse aberto. */
  const C = criarAparelho("cel", criarServidor()).__conectar(), vozes = [];
  C.SYNC_CLI.channel = () => { const c = {on: () => c, subscribe: (cb) => { vozes.push(cb); return c; }}; return c; };
  let agendou = 0; C.SYNC.agendarReconexao = () => { agendou++; };
  await C.SYNC.assinarMudancas(); await C.SYNC.assinarMudancas();
  C.SYNC_SITUACAO = "pronto"; vozes[0]("CLOSED");
  ok(agendou === 0 && C.SYNC_SITUACAO === "pronto", "8. o canal trocado fecha sem alarme", [agendou, C.SYNC_SITUACAO]);
  vozes[1]("CLOSED");
  ok(agendou === 1 && C.SYNC_SITUACAO === "offline", "   e a queda do canal de agora continua reconectando", [agendou, C.SYNC_SITUACAO]);

  /* 9. O DESENHO QUE ESPERAVA A SUBIDA SAI QUANDO ELA ACABA. */
  const K = criarAparelho("mac", criarServidor()).__conectar(), relogios = [];
  K.setTimeout = (f) => { relogios.push(f); return relogios.length; };
  let desenhos = 0; K.renderTesteZ = () => { desenhos++; };
  K.SYNC.salvarAlteracao("rotina", "2026-12-27/z", {feito: true}); relogios.length = 0;
  const subida = K.SYNC.drenarFila();
  K.SYNC.pedirRender(["renderTesteZ"]); relogios.splice(0).forEach(f => f());
  ok(desenhos === 0, "9. durante a subida, o desenho espera", desenhos);
  await subida; relogios.splice(0).forEach(f => f());
  ok(desenhos === 1, "   e sai sozinho quando ela acaba, sem precisar tocar em nada", desenhos);

  /* 10. A TELA. */
  const T = criarAparelho("mac", criarServidor(), {ligado: false});
  T.renderConta();
  const cartao = T.document.getElementById("fora-da-conta");
  ok(cartao.hidden === false && /fora da conta/.test(cartao.innerHTML) && /abrirEntrada\(\)/.test(cartao.innerHTML), "10. fora da conta, o aviso aparece com o botao de entrar");
  ok(T.document.getElementById("sync-campos").hidden === false && T.document.getElementById("sync-sair").hidden === true, "   o rodape mostra os campos e esconde o Sair");
  T.save(LIGADO, true); T.SYNC_FORA = "dono"; T.renderConta();
  ok(/n\u00e3o \u00e9 a do Cronograma/.test(cartao.innerHTML), "   com a conta errada, diz qual e o problema", cartao.innerHTML);
  T.SYNC_FORA = ""; T.renderConta();
  ok(cartao.hidden === true && T.document.getElementById("sync-campos").hidden === true && T.document.getElementById("sync-sair").hidden === false, "   na conta, some, e o rodape troca os campos pelo Sair");
  ok(/n\u00e3o conferem/.test(T.erroDaEntrada("Invalid login credentials")) && /servidor da conta/.test(T.erroDaEntrada("Failed to fetch")) && /servidor da conta/.test(T.erroDaEntrada("Load failed")) &&
     /recarregue/.test(T.erroDaEntrada("n\u00e3o foi poss\u00edvel carregar o SDK")), "   e os erros de entrada saem em portugues");
  const pagina = fs.readFileSync(path.join(RAIZ, "Cronograma", "index.html"), "utf8");
  ok(pagina.indexOf('id="fora-da-conta"') > pagina.indexOf('id="tab-vagas"') && pagina.indexOf('id="fora-da-conta"') < pagina.indexOf('id="view-hoje"'), "   o aviso fica acima das abas todas, e nao so do Hoje");
  const semCom = fonteDosEscritores.replace(/\/\*[\s\S]*?\*\//g, "");
  /* 12. A BIBLIOTECA VEM DO PROPRIO SITE. De fora, um bloqueador ou a rede impedia de entrar. */
  const caminhoSDK = F.SINCRONIA.SDK, arquivoSDK = path.join(RAIZ, "Cronograma", caminhoSDK);
  ok(!/^(https?:)?\/\//.test(caminhoSDK) && fs.existsSync(arquivoSDK), "12. o SDK e um arquivo do site, e ele existe", caminhoSDK);
  const caixa = {}; vm.createContext(caixa); let erroSDK = null;
  try { vm.runInContext(fs.readFileSync(arquivoSDK, "utf8"), caixa); } catch (e) { erroSDK = String(e).slice(0, 120); }
  ok(typeof (caixa.supabase || {}).createClient === "function", "   e entrega o createClient que o app usa", erroSDK);
  ok(!/<script[^>]+js\/lib/.test(pagina), "   sem tag no HTML: o widget baixa e executa tudo o que o HTML declara");
  ok(!/reposit\u00f3rio, que \u00e9 p\u00fablico|sobe para o reposit|viajando pelos toques/.test(semCom) && !/reposit\\u00f3rio/.test(semCom), "11. nenhum texto da tela fala mais em repositorio publico nem em toques");
}
console.log("\n=== 85. O pos-doc em dois paineis, e a ficha de cada chamada (27/12/2026) ===");
{
  const srv = criarServidor();
  const ids = (X, pid) => X.getProjs(pid).map(p => p.id).join(" ");
  const N = criarAparelho("novo", srv).__conectar();
  ok(ids(N, "posdoc") === "pd1 pd2 pd4" && ids(N, "posdocfora") === "pf1 pf2 pf3", "1. Brasil de um lado, exterior do outro",
     [ids(N, "posdoc"), ids(N, "posdocfora")]);
  const P = N.painelDef("posdocfora");
  ok(P.peso === "alto" && P.modelo.passos.length === 7 && !N.painelDef("posdoc").modelo, "   e so o de fora tem o modelo da chamada");
  const todos = N.getProjs("posdoc").concat(N.getProjs("posdocfora"));
  const deTodos = [].concat.apply([], todos.map(p => [p.id].concat(p.subs.map(x => x.id))));
  ok(new Set(deTodos).size === deTodos.length, "   sem id repetido entre os dois", deTodos);

  /* 2. O PAINEL GUARDADO, COM O BLOCO QUE SAIU. A copia intocada da lugar a semente. */
  const antigo = (mexe) => {
    const ps = JSON.parse(JSON.stringify(N.getProjs("posdoc")));
    ps.splice(2, 0, {id: "pd3", t: "P\u00f3s-doc no exterior", n: "x", subs: [{id: "pd3-1", t: "Texto de uma publica\u00e7\u00e3o antiga", st: 0, tEm: "2026-12-27T20:00:00.000Z"}]});
    ps[3].subs.push({id: "pd4-2", t: "Curr\u00edculo em ingl\u00eas", st: 0});
    if (mexe) mexe(ps);
    return {"cron:posdoc": JSON.stringify(ps)};
  };
  const abre = (mexe, mais) => criarAparelho("cel", srv, {storage: Object.assign(antigo(mexe), mais || {})});
  const ENTRADA_VELHA = {_gerado_em: "2026-12-27T20:00:00Z", paineis: {posdoc: [{id: "pd3", n: "nota nova", subs: [{id: "pd3-1", t: "Outro texto"}]}]}};
  let C = abre();
  ok(ids(C, "posdoc") === "pd1 pd2 pd4" && C.getProjs("posdoc")[2].subs.length === 3, "2. a copia em que ninguem mexeu se renova", ids(C, "posdoc"));
  C = abre(null, {"cron:entrada": JSON.stringify(ENTRADA_VELHA)});
  ok(ids(C, "posdoc") === "pd1 pd2 pd4", "   e a publicacao antiga, ainda guardada, nao traz o bloco de volta", ids(C, "posdoc"));
  /* 3. BASTA UM SINAL PARA O BLOCO FICAR, e so ele: os outros se renovam. O que saiu da
     semente vai para o fim. */
  const pd = (ps, id) => ps.find(p => p.id === id);
  const mexidas = {
    "etapa marcada": ps => { pd(ps, "pd3").subs[0].st = 1; },
    "etapa adiada": ps => { pd(ps, "pd3").subs[0].vida = "adiado"; },
    "bloco arquivado": ps => { pd(ps, "pd3").vida = "arquivado"; },
    "etapa sua": ps => { pd(ps, "pd3").subs.push({id: "s9", t: "Minha", st: 0, origem: "manual"}); },
    "submetido": ps => { pd(ps, "pd3").submetida = "2026-12-01"; }
  };
  const perdeu = Object.keys(mexidas).filter(k => { const X = abre(mexidas[k]);
    return ids(X, "posdoc") !== "pd1 pd2 pd4 pd3" || pd(X.getProjs("posdoc"), "pd4").subs.length !== 3; });
  ok(perdeu.length === 0, "3. o bloco com um sinal seu fica, no fim, e os outros se renovam", perdeu);
  C = abre(ps => { ps[0].t = "FAPERJ"; ps[1].subs[0].t = "Do meu jeito"; ps.push({id: "p9", t: "Meu", origem: "manual", subs: []}); });
  ok(ids(C, "posdoc") === "pd1 pd2 pd4 p9" && C.getProjs("posdoc")[0].t === "FAPERJ" && C.getProjs("posdoc")[1].subs[0].t === "Do meu jeito",
     "   o nome que voce trocou e o item que voce criou tambem", ids(C, "posdoc"));
  ok(ids(abre(ps => { pd(ps, "pd3").subs[0].em = "2026-12-27T21:00:00.000Z"; }), "posdoc") === "pd1 pd2 pd4", "   a marca desfeita, que so deixou a data, nao segura o bloco");
  const noCache = v => { const c = {}; c[N.SYNC.chave("item", "posdoc/pd3/pd3-1")] = {valor: v, del: false, em: "2026-12-27T21:00:00.000Z", aparelho: "mac"}; return {"cron:sync-cache": JSON.stringify(c)}; };
  ok(ids(abre(null, noCache({st: 1, vida: "ativo"})), "posdoc") === "pd1 pd2 pd4 pd3" && ids(abre(null, noCache({st: 0, vida: "adiado"})), "posdoc") === "pd1 pd2 pd4 pd3" &&
     ids(abre(null, noCache({st: 0, vida: "ativo"})), "posdoc") === "pd1 pd2 pd4",
     "   e o mesmo vale para a marca recebida do outro aparelho");
  C = abre(null, {"cron:cache-reaplicado": JSON.stringify(vm.runInContext("APP_VERSION", N))});
  ok(ids(C, "posdoc") === "pd1 pd2 pd3 pd4", "   e so na primeira abertura de cada versao", ids(C, "posdoc"));

  /* 4. A FICHA. Item feito a mao, com os passos do modelo, que sobe inteiro. */
  const A = criarAparelho("cel", srv).__conectar(), B = criarAparelho("mac", srv).__conectar();
  A.irAoTrilho = () => {}; B.irAoTrilho = () => {};
  A.abrirFicha("posdocfora", "vg-x-1", "  Bolsa X, Instituto Y  ");
  const fila = (A.LS("cron:sync-fila", []) || []).filter(x => /^posdocfora\/vg-x-1/.test(x.chave));
  ok(fila.length === 8 && fila[0].dominio === "estrutura_proj" && fila[0].valor.t === "Bolsa X, Instituto Y" && fila[0].valor.origem === "manual" &&
     fila.slice(1).every((x, k) => x.dominio === "estrutura_sub" && x.chave === "posdocfora/vg-x-1/vg-x-1-" + (k + 1) && x.valor.origem === "manual" && x.em > fila[k].em),
     "4. a ficha sobe com os sete passos, o nome antes", fila.map(x => x.chave));
  A.abrirFicha("posdocfora", "vg-x-1", "Outro nome"); A.abrirFicha("posdocfora", "p1", "   "); A.abrirFicha("posdoc", "p2", "Nome"); A.abrirFicha("nada", "p3", "Nome");
  ok(A.getProjs("posdocfora").length === 4 && A.getProjs("posdoc").length === 3 && A.getProjs("posdocfora")[3].t === "Bolsa X, Instituto Y",
     "   abrir de novo nao duplica nem renomeia; sem nome, ou em painel sem modelo, nada nasce", ids(A, "posdocfora"));
  const passo = (X, k) => ((X.getProjs("posdocfora").find(p => p.id === "vg-x-1") || {subs: []}).subs[k] || {});
  A.cycleSub("posdocfora", "vg-x-1", "vg-x-1-1"); A.cycleSub("posdocfora", "vg-x-1", "vg-x-1-1");
  A.editProj("posdocfora", "vg-x-1", "Bolsa X, at\u00e9 31/10");
  await A.SYNC.drenarFila();

  /* 5. QUEM CHEGA DEPOIS LE AS LINHAS NA ORDEM EM QUE SUBIRAM. A do nome, trocado, e a
     ultima: sem a guarda do aplicador, os passos ficariam so no cache. */
  const daFicha = srv.linhas.filter(l => /^posdocfora\/vg-x-1/.test(l.chave)).sort((x, y) => x.servidor_em < y.servidor_em ? -1 : 1);
  daFicha.forEach(l => B.SYNC.aplicarRemoto(JSON.parse(JSON.stringify(l))));
  const b = B.getProjs("posdocfora").find(p => p.id === "vg-x-1") || {subs: []}, linhas = daFicha.map(l => l.dominio);
  ok(linhas[0] === "estrutura_sub" && linhas.lastIndexOf("estrutura_proj") > linhas.lastIndexOf("estrutura_sub"), "5. no servidor, a linha do nome ficou depois das dos passos", linhas);
  ok(b.t === "Bolsa X, at\u00e9 31/10" && b.subs.map(x => x.id).join() === "1234567".split("").map(k => "vg-x-1-" + k).join() && passo(B, 0).st === 2,
     "   e mesmo assim a ficha chega inteira, na ordem, com o passo feito", [b.t, b.subs.map(x => x.id + ":" + x.st)]);
  B.delProj("posdocfora", "vg-x-1");
  ok(B.vivos(B.getProjs("posdocfora")).length === 3, "6. arquivada, sai do painel");
  B.abrirFicha("posdocfora", "vg-x-1", "x");
  ok(B.vivos(B.getProjs("posdocfora")).length === 4 && passo(B, 0).st === 2, "   e abrir de novo a traz de volta, com o que estava feito");

  /* 7. A TELA: o modelo aparece, mas nao e peca. */
  const alvo = {innerHTML: ""};
  A.document.querySelectorAll = (sel) => (String(sel).indexOf('data-painel="posdocfora"') >= 0 ? [alvo] : []);
  A.renderPainel("posdocfora");
  const modelo = alvo.innerHTML.slice(alvo.innerHTML.indexOf('class="proj modelo"'));
  ok((modelo.match(/<li>/g) || []).length === 7 && !/cycleSub|contenteditable/.test(modelo) && /novaChamada\('posdocfora'\)/.test(modelo) && !/addProj/.test(alvo.innerHTML),
     "7. o modelo mostra os sete passos, sem ponto para marcar, e o botao e de nova chamada");
  A.__prompt = "Instituto Z, 31/10"; A.novaChamada("posdocfora");
  ok(A.getProjs("posdocfora").length === 5 && A.getProjs("posdocfora")[4].subs.length === 7, "   e o botao cria a ficha com o nome escrito");
  A.__prompt = null; A.novaChamada("posdocfora"); A.__prompt = "  "; A.novaChamada("posdocfora");
  ok(A.getProjs("posdocfora").length === 5, "   cancelar, ou deixar em branco, nao cria nada");
  A.document.querySelectorAll = (sel) => (String(sel).indexOf('data-painel="concursos"') >= 0 ? [alvo] : []);
  A.renderPainel("concursos");
  ok(/addProj\('concursos'\)/.test(alvo.innerHTML) && !/proj modelo|novaChamada/.test(alvo.innerHTML), "   os outros paineis seguem com o item novo de sempre");

  /* 8. A ABA VAGAS. So o pos-doc de fora, marcado e em aberto, abre ficha. */
  const V = criarAparelho("cel", criarServidor()); V.irAoTrilho = () => {};
  const vaga = (mais) => Object.assign({id: "fonte-1", tipo: "pos-doc", pais: "United States", titulo: "Fellow", instituicao: "Universidade W", prazo: "2027-10-31"}, mais);
  const botao = (mais, st) => { const h = V.vgFicha(vaga(mais), st === undefined ? 1 : st); return !h ? "-" : /Ver a ficha/.test(h) ? "ver" : "abrir"; };
  ok(botao() === "abrir" && [botao({}, 0), botao({}, 2), botao({}, 4), botao({pais: "Brasil"}), botao({pais: ""}), botao({tipo: "tenure-track"}), botao({vencida: true}), botao({_hist: true})].join("") === "--------",
     "8. o botao aparece so no pos-doc de fora, marcado e em aberto");
  V.VG_VAGAS = {itens: [vaga({id: "fonte/1'2"})]}; V.vgAbrirFicha("fonte/1'2"); V.vgAbrirFicha("outra");
  const nasceu = V.getProjs("posdocfora").slice(3);
  ok(nasceu.length === 1 && nasceu[0].id === "vg-fonte-1-2" && nasceu[0].t === "Fellow, Universidade W \u00b7 at\u00e9 31/10/2027",
     "   a ficha leva o nome, a instituicao e o prazo, e um id que cabe na chave", nasceu.map(p => [p.id, p.t]));
  ok(botao({id: "fonte/1'2"}) === "ver", "   e o botao passa a leva-lo a ela");
}

console.log("\n=== 86. As listas de religious studies atravessam aparelhos (28/12/2026) ===");
{
  const srv = criarServidor(), pid = "leituras";
  const abertas = X => X.vivos(X.getProjs(pid)).map(p => p.id).join(" ");
  /* O aparelho de antes: seis blocos, um deles marcado e desmarcado. */
  const SEIS = "123456".split("").map(k => ({id: "l" + k, t: "Bloco " + k, n: "x", subs: [{id: "l" + k + "-1", t: "Leitura", st: 0}, {id: "l" + k + "-2", t: "Outra", st: 0}]}));
  const antes = (mexe, mais) => { const ps = JSON.parse(JSON.stringify(SEIS)); ps[0].subs[0].em = "2026-09-01T12:00:00.000Z"; if (mexe) mexe(ps);
    return {storage: Object.assign({"cron:leituras": JSON.stringify(ps)}, mais || {})}; };
  const linha = (chave, valor) => { const c = {}; c["item\u241f" + chave] = {valor: valor, del: false, em: "2026-09-01T12:00:00.000Z", aparelho: "cel"}; return {"cron:sync-cache": JSON.stringify(c)}; };
  const A = criarAparelho("cel", srv, antes(null, linha("leituras/l1/l1-1", {st: 0, vida: "ativo"}))).__conectar();
  ok(A.getProjs(pid).map(p => p.id).join(" ") === "rs2 rs3 rs4 rs5 rs1" && abertas(A) === "rs1", "1. os seis blocos sem leitura feita dao lugar as listas novas", A.getProjs(pid).map(p => p.id));
  const M = criarAparelho("cel2", srv, antes(ps => { ps[1].subs[0].st = 2; }));
  ok(abertas(M) === "rs1 l2" && M.getProjs(pid).find(p => p.id === "l2").subs[0].st === 2, "   e o que tivesse uma leitura feita ficaria, no fim", abertas(M));

  /* 2. A reserva nasce fechada, e isso nao e decisao: nada sobe. */
  const sobe = X => (X.LS("cron:sync-fila", []) || []).filter(x => /^leituras\/rs/.test(x.chave)).map(x => x.dominio + " " + x.chave + " " + JSON.stringify(x.valor));
  A.publicarEstruturaAntiga();
  ok(sobe(A).length === 0, "2. a lista que nasceu em reserva nao vai para o banco", sobe(A));
  A.restaurarProj(pid, "rs4"); A.cycleSub(pid, "rs4", "rs4-1"); A.cycleSub(pid, "rs4", "rs4-1");
  await A.SYNC.drenarFila();
  const B = criarAparelho("mac", srv).__conectar(); await B.SYNC.buscarDelta();
  ok(abertas(B) === "rs4 rs1" && B.getProjs(pid).find(p => p.id === "rs4").subs[0].st === 2, "3. aberta num aparelho, abre no outro, com a leitura feita", abertas(B));
  B.arquivarProj(pid, "rs4"); await B.SYNC.drenarFila();
  srv.linhas.filter(l => /^leituras\/rs4/.test(l.chave)).forEach(l => A.SYNC.aplicarRemoto(JSON.parse(JSON.stringify(l))));
  ok(abertas(A) === "rs1" && A.getProjs(pid).find(p => p.id === "rs4").subs[0].st === 2, "   guardada la, volta a reserva aqui, sem perder a leitura", abertas(A));

  /* 4. O aparelho na versao anterior recebeu a decisao sobre uma lista que nao conhecia. */
  const cache = {}; srv.linhas.filter(l => /^leituras\/rs4/.test(l.chave)).forEach(l => { cache[l.dominio + "\u241f" + l.chave] = {valor: /#vida/.test(l.chave) ? {vida: "ativo", vidaDesde: ""} : l.valor, del: false, em: l.em, aparelho: "cel"}; });
  const V = criarAparelho("velho", srv, antes(null, {"cron:sync-cache": JSON.stringify(cache)}));
  ok(abertas(V) === "rs4 rs1" && V.getProjs(pid).find(p => p.id === "rs4").subs[0].st === 2, "4. quem estava na versao anterior a encontra aberta, com a leitura feita", abertas(V));
  /* 5. E a versao seguinte nao fecha a que voce abriu, nem renova a que voce guardou. */
  const depois = X => criarAparelho("depois", srv, {storage: {"cron:leituras": JSON.stringify(X.getProjs(pid)), "cron:cache-reaplicado": JSON.stringify("outra-versao")}});
  const F = criarAparelho("fora-da-conta", srv); F.restaurarProj(pid, "rs2"); F.localStorage.removeItem("cron:sync-cache");
  ok(abertas(depois(F)) === "rs2 rs1", "5. na versao seguinte, a lista que voce abriu continua aberta", abertas(depois(F)));
}

console.log("\n=== 87. A rotina que voce cria atravessa aparelhos (28/12/2026) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("cel", srv).__conectar(), B = criarAparelho("mac", srv).__conectar();
  await A.SYNC.assinarMudancas(); await B.SYNC.assinarMudancas();
  const escrever = (X, t, dias, id) => { X.abrirRotina(id); X.nomeDaRotina(t); X.ROTINA_FORM.dias = []; dias.forEach(X.diaDaRotina); X.salvarRotina(); };
  const semana = X => [1, 2, 3, 4, 5, 6, 0].map(d => X.DIAS[d].tasks.filter(t => t.minha).map(t => t.t).join("+")).join("|");
  const fixas = X => Object.keys(X.DIAS).map(d => X.DIAS[d].tasks.filter(t => !t.minha).map(t => t.id).join()).join("|");
  const linha = id => srv.linhas.find(l => l.dominio === "rotina" && l.chave === "def/" + id);
  const antes = fixas(B);

  /* 1. CRIAR. */
  escrever(A, "  Caminhada   leve ", [3, 1]);
  await A.SYNC.drenarFila();
  const id = A.getRotinas()[0].id;
  ok(semana(A) === "Caminhada leve||Caminhada leve||||" && semana(B) === semana(A) && B.getRotinas()[0].id === id,
     "1. criada no celular, aparece no Mac, nos mesmos dias", [semana(A), semana(B)]);
  ok(fixas(B) === antes && B.DIAS[1].tasks[B.DIAS[1].tasks.length - 1].id === id, "   depois das fixas, que seguem as mesmas");
  const l = linha(id);
  ok(/^rot-[a-z0-9-]+$/.test(id) && l && JSON.stringify(l.valor) === JSON.stringify({t: "Caminhada leve", dias: [1, 3], desde: A.dateKey}) && l.del === false && !l.expira_em,
     "   na chave def/<id>, com nome, dias e a data, e sem validade", l);
  ok(A.getRotinas()[0].em === l.em && B.getRotinas()[0].em === l.em, "   e o instante guardado nos dois e o que subiu");
  ok(B.SYNC.situacao().fila === 0, "   receber nao enfileira de volta", B.SYNC.situacao().fila);
  ok(JSON.stringify(B.aplicarRotinaOnline(Object.assign({}, l, {em: "2099-01-01T00:00:00.000Z", valor: Object.assign({}, l.valor, {t: "Outra"})}))) ===
     '["renderHoje","renderSemana","renderVistaRevisao"]' && B.aplicarRotinaOnline(Object.assign({}, l, {em: "2099-01-01T00:00:00.000Z"})).length === 0,
     "   a mudanca pede as tres telas que a mostram, e a repetida nenhuma");
  B.setRotinas(A.getRotinas());

  /* 2. A MARCA segue o caminho de sempre. */
  B.tocarRotina("2026-09-07", id, true); await B.SYNC.drenarFila();
  ok(A.LS("cron:checks:2026-09-07", {})[id] === true, "2. marcada no Mac, fica marcada no celular");

  /* 3. MUDAR. So o nome nao mexe na data; os dias, sim. */
  const recua = X => X.setRotinas(X.getRotinas().map(r => Object.assign(r, {desde: "2026-01-05"})));
  recua(A); recua(B);
  escrever(B, "Caminhada longa", [1, 3], id); await B.SYNC.drenarFila();
  ok(semana(A) === "Caminhada longa||Caminhada longa||||" && A.getRotinas()[0].desde === "2026-01-05", "3. o nome trocado chega, e a data de comeco fica", A.getRotinas()[0]);
  escrever(B, "Caminhada longa", [2], id); await B.SYNC.drenarFila();
  ok(semana(A) === "|Caminhada longa|||||" && A.getRotinas()[0].desde === A.dateKey, "   mudar os dias recomeca a contagem hoje", [semana(A), A.getRotinas()[0].desde]);
  const n = srv.linhas.filter(x => /^def\//.test(x.chave)).length, escritas = srv.escritas;
  escrever(B, "Caminhada longa", [2], id); await B.SYNC.drenarFila();
  ok(n === 1 && srv.escritas === escritas, "   e uma linha so, e salvar sem mudar nada nao sobe nada", [n, srv.escritas - escritas]);

  /* 4. REMOVER e lapide, sem o nome, e uma linha velha nao a desfaz. */
  A.removerRotina(id); await A.SYNC.drenarFila();
  ok(semana(A) === "||||||" && semana(B) === "||||||" && fixas(B) === antes, "4. removida no celular, some no Mac", [semana(A), semana(B)]);
  ok(linha(id).del === true && JSON.stringify(linha(id).valor) === "{}" && !linha(id).expira_em, "   como lapide, sem o nome", linha(id));
  ok(B.SYNC.aplicarRemoto({dono: "dono-1", dominio: "rotina", chave: "def/" + id, valor: l.valor, del: false, em: "2026-01-01T00:00:00.000Z", aparelho: "x"}).aplicou === false && semana(B) === "||||||",
     "   e a linha antiga nao a traz de volta");
  ok(B.LS("cron:checks:2026-09-07", {})[id] === true, "   sem apagar o que ja foi marcado");

  /* 5. O QUE NAO SERVE NAO ENTRA. */
  const tenta = (chave, valor) => B.aplicarRotinaOnline({chave: "def/" + chave, valor: valor, em: "2098-01-01T00:00:00.000Z"}).length;
  ok([["rot-x');alert(1)//", {t: "a", dias: [1]}], ["seg-min", {t: "a", dias: [1]}], ["rot-a", {t: "  ", dias: [1]}], ["rot-a", {t: "a", dias: []}], ["rot-a", {t: "a", dias: [9, "1"]}], ["rot-a", {t: "a", dias: "123"}], ["rot-a", {}]]
       .every(([k, v]) => tenta(k, v) === 0) && B.getRotinas().length === 0, "5. id estranho, sem nome ou sem dia valido: ignorada", B.getRotinas());
  B.save("cron:rotinas", {}); ok(B.getRotinas().length === 0, "   e a gaveta estragada vale como vazia");
  B.save("cron:rotinas", []);

  /* 6. DUAS CRIADAS SEM REDE, uma em cada aparelho: ficam as duas. */
  escrever(A, "Do celular", [5]); escrever(B, "Do Mac", [5]);
  await A.SYNC.drenarFila(); await B.SYNC.drenarFila();
  ok(A.getRotinas().length === 2 && semana(A) === semana(B), "6. uma em cada aparelho ao mesmo tempo: ficam as duas, na mesma ordem", [semana(A), semana(B)]);

  /* O INSTANTE E UM SO, aqui e la, mesmo com o relogio do aparelho atras do ultimo toque. */
  const srvC = criarServidor(), C = criarAparelho("cel", srvC).__conectar(), depois = Date.now() + 60000;
  C.save("cron:relogio", depois); escrever(C, "Com o relogio atras", [1]); await C.SYNC.drenarFila();
  ok(C.getRotinas()[0].em === srvC.linhas[0].em && new Date(C.getRotinas()[0].em).getTime() === depois + 1, "   e o instante daqui e o de la, mesmo com o relogio atras", [C.getRotinas()[0].em, srvC.linhas[0].em]);

  /* 7. FORA DA CONTA, espera na fila e sobe ao entrar. */
  const F = criarAparelho("fora", srv, {ligado: false});
  escrever(F, "Criada fora", [6]);
  ok(semana(F) === "|||||Criada fora|" && !srv.linhas.some(x => x.valor && x.valor.t === "Criada fora"), "7. fora da conta, vale no aparelho e espera");
  F.save("cron:sync-ligado", true); F.__conectar(); await F.SYNC.carregarEstado(); await F.SYNC.drenarFila();
  ok(/Criada fora/.test(semana(A)) && /Do celular/.test(semana(F)), "   ao entrar, ela sobe, e as outras descem", [semana(A), semana(F)]);

  /* 8. QUEM RECEBEU NA VERSAO ANTERIOR guardou a linha sem entende-la. So a definicao e
     repassada: a marca do dia, nao, porque a daqui pode ter sido desfeita fora da conta. */
  const cache = {}, G = "\u241f";
  cache["rotina" + G + "def/rot-antes"] = {valor: {t: "Recebida antes", dias: [4], desde: "2026-12-28"}, del: false, em: "2026-12-28T10:00:00.000Z", aparelho: "cel"};
  cache["rotina" + G + "def/rot-saiu"] = {valor: {}, del: true, em: "2026-12-28T10:00:00.000Z", aparelho: "cel"};
  cache["rotina" + G + "2026-12-28/seg-min"] = {valor: {feito: true}, del: false, em: "2026-12-28T10:00:00.000Z", aparelho: "cel"};
  const V = criarAparelho("velho", criarServidor(), {storage: {"cron:sync-cache": JSON.stringify(cache), "cron:checks:2026-12-28": '{"seg-min":false}'}});
  ok(semana(V) === "|||Recebida antes|||" && V.LS("cron:checks:2026-12-28", {})["seg-min"] === false, "8. a versao nova a encontra no cache, e nao mexe na marca do dia", [semana(V), V.LS("cron:checks:2026-12-28", {})]);
  const V2 = criarAparelho("velho", criarServidor(), {storage: Object.assign({}, V.__armazem)});
  ok(semana(V2) === "|||Recebida antes|||", "   e abrir de novo a mantem", semana(V2));
}

console.log("\n=== 88. O aviso de metas fechado num aparelho some no outro (28/12/2026) ===");
{
  const srv = criarServidor();
  const A = criarAparelho("cel", srv).__conectar(), B = criarAparelho("mac", srv).__conectar();
  await B.SYNC.assinarMudancas();
  const p = A.monthKey.split("-").map(Number), ant = p[1] === 1 ? (p[0] - 1) + "-12" : p[0] + "-" + String(p[1] - 1).padStart(2, "0");
  [A, B].forEach(X => X.setMetas([{id: "m-velha", t: "Meta de antes", done: false}], ant));
  const aviso = X => /Meta de antes/.test(X.renderPendencias());
  ok(aviso(A) && aviso(B), "1. com meta em aberto de antes, os dois mostram o aviso");
  A.dispensarAviso(); await A.SYNC.drenarFila();
  ok(!aviso(A) && !aviso(B), "2. fechado no celular, some no Mac", [aviso(A), aviso(B)]);
  const l = srv.linhas.find(x => x.dominio === "dispensa");
  ok(l && l.chave === "meta-aviso/" + A.monthKey && JSON.stringify(l.valor) === "{}" && l.del === false &&
     (new Date(l.expira_em) - new Date(A.monthKey + "-01T00:00:00.000Z")) / 86400000 === 90, "   pela chave do mes, com validade de 90 dias", l);
  ok(B.SYNC.situacao().fila === 0 && B.aplicarDispensaOnline(l).length === 0, "   sem voltar a subir, e a repetida nao pede tela");
  const O = criarAparelho("outro", srv).__conectar(); O.setMetas(A.getMetas(ant), ant);
  ok(JSON.stringify(O.aplicarDispensaOnline(l)) === '["renderMetas"]' && !aviso(O), "   e a que chega redesenha so as metas");
  ok(O.getMetas(ant).length === 1, "3. as metas continuam la: fechar o aviso nao mexe nelas");
  /* Recebido na versao anterior, que nao conhecia a forma. */
  const cache = {}; cache["dispensa\u241f" + l.chave] = {valor: {}, del: false, em: l.em, aparelho: "cel"};
  cache["dispensa\u241frotina/2026-09-08/ter-art"] = {valor: {}, del: false, em: l.em, aparelho: "cel"};
  const V = criarAparelho("velho", criarServidor(), {storage: {"cron:sync-cache": JSON.stringify(cache)}}); V.setMetas(A.getMetas(ant), ant);
  ok(!aviso(V) && Object.keys(V.LS("cron:hoje-dispensados", {})).length === 0, "4. quem recebeu na versao anterior tambem o encontra fechado");
}

console.log("\n=== 89. A abertura do dia, que apaga a contagem da tela bloqueada (28/12/2026) ===");
{
  const srv = criarServidor();
  const fila = X => X.LS("cron:sync-fila", []) || [];
  const abertas = X => fila(X).filter(x => /^abriu\//.test(x.chave)).map(x => x.chave.slice(6));
  const noBanco = s => s.linhas.filter(l => l.dominio === "dispensa" && /^abriu\//.test(l.chave)).map(l => l.chave.slice(6)).sort();
  /* O dia seguinte ao do teste, um minuto depois da meia-noite do aparelho. */
  const amanha = X => { const d = new Date(X.now.getFullYear(), X.now.getMonth(), X.now.getDate() + 1, 0, 1); return {ms: d.getTime(), dia: X.ymd(d)}; };

  /* 1. NO CELULAR, abrir ja e abrir. */
  const A = criarAparelho("cel", srv, {toque: true});
  const item = fila(A)[0] || {};
  ok(fila(A).length === 1 && item.dominio === "dispensa" && item.chave === "abriu/" + A.dateKey, "1. no celular, o app aberto na tela marca o dia", fila(A));
  ok(JSON.stringify(item.valor) === "{}" && item.del === false, "   sem dizer nada alem do dia", item);
  ok((new Date(item.expira_em) - new Date(A.dateKey + "T00:00:00.000Z")) / 86400000 === 400, "   e dura 400 dias, porque os dias seguidos sao contados com ela", item.expira_em);
  A.__conectar();
  ok(A.SYNC.situacao().fila === 0, "   ela nao aparece como alteracao sua esperando envio", A.SYNC.situacao().fila);

  /* 2. SOBE ANTES DA LEITURA: quem abre so para apagar o cartao fecha em segundos. */
  const ordem = [], sobe = srv.upsert; srv.upsert = l => { ordem.push("grava " + l.chave.split("/")[0]); return sobe(l); };
  const de = A.SYNC_CLI.from; A.SYNC_CLI.from = t => { if (t !== "cron_dono") ordem.push("usa " + t); return de(t); };
  A.SYNC.salvarAlteracao("toefl", "x1", {feito: true});
  await A.SYNC.iniciar();
  ok(ordem.slice(0, 3).join(", ") === "usa cron_estado, grava abriu, usa cron_estado" && ordem.indexOf("grava x1") > ordem.indexOf("usa cron_estrutura_base"),
     "2. na abertura ela vai na frente, e a decisao espera a leitura, como sempre", ordem);
  ok(noBanco(srv).join() === A.dateKey && fila(A).length === 0 && A.SYNC.situacao().situacao === "pronto", "   e o ciclo termina igual", [noBanco(srv), A.SYNC.situacao().situacao]);
  srv.upsert = sobe; A.SYNC_CLI.from = de;
  ok(srv.linhas.every(l => !("fato" in l)), "   sem levar ao banco coluna que ele nao tem");

  /* 3. UMA VEZ POR DIA, e a do outro aparelho vale. */
  const n = srv.escritas;
  A.__evento("visibilitychange").__evento("pointerdown").__evento("wheel");
  ok(srv.escritas === n && fila(A).length === 0, "3. voltar ao app e tocar nele nao marca de novo");
  const A2 = criarAparelho("cel", srv, {toque: true, storage: Object.assign({}, A.__armazem)});
  ok(fila(A2).length === 0, "   nem fechar e abrir");
  const B = criarAparelho("mac", srv).__conectar(); await B.SYNC.carregarEstado(); B.__evento("pointerdown");
  ok(fila(B).length === 0 && srv.escritas === n, "   nem usar o Mac no mesmo dia, se a marca ja chegou la", fila(B));
  ok(B.aplicarDispensaOnline(srv.linhas.find(l => /^abriu/.test(l.chave))).length === 0 && Object.keys(B.LS("cron:hoje-dispensados", {})).length === 0,
     "   e quem a recebe nao redesenha nada nem a guarda como dispensa de rotina");

  /* 4. NO COMPUTADOR, a janela aberta nao e voce. */
  const M = criarAparelho("mac", srv);
  M.__evento("visibilitychange").__evento("pageshow").__evento("focus");
  ok(fila(M).length === 0, "4. no computador, a pagina na tela nao marca", fila(M));
  ok(["pointerdown", "keydown", "wheel"].every(g => abertas(criarAparelho("mac", srv).__evento(g)).join() === M.dateKey),
     "   o primeiro clique, tecla ou rolagem, sim");

  /* 5. A MEIA-NOITE. */
  const v = amanha(M); M.__evento("keydown");
  M.__congelar(v.ms); M.__evento("visibilitychange");
  ok(abertas(M).join() === M.dateKey, "5. o Mac que passou a noite aberto nao marca o dia novo", abertas(M));
  M.__evento("keydown");
  ok(abertas(M).join() === M.dateKey + "," + v.dia, "   ate voce mexer nele", abertas(M));
  const C = criarAparelho("cel", srv, {toque: true}); C.__congelar(v.ms); C.__evento("visibilitychange");
  ok(abertas(C).join() === C.dateKey + "," + v.dia, "   e o celular marca o dia novo quando o app volta a tela", abertas(C));

  /* 5b. DE NOVO AS 20H E AS 23H DE BRASILIA (30/12/2026): o cartao vem mesmo para quem ja abriu, e
     e a hora da marca que diz ao banco se voce respondeu a ele. 23h e 02h UTC. */
  const fuso = process.env.TZ; process.env.TZ = "America/Sao_Paulo";     /* o dia da marca e o do aparelho */
  const srvH = criarServidor(), T = criarAparelho("cel", srvH, {toque: true, storage: {}}).__conectar();
  const z = new Date(T.now.getFullYear(), T.now.getMonth(), T.now.getDate() + 2);
  const br = (h, m) => Date.UTC(z.getFullYear(), z.getMonth(), z.getDate(), h + 3, m || 0);
  const quando = () => { const l = srvH.linhas.filter(l => l.chave === "abriu/" + T.ymd(z))[0]; return l ? Date.parse(l.em) : 0; };
  const abre = async (X, ms) => { X.__congelar(ms); X.__evento("visibilitychange").__evento("pointerdown");
    /* a marca ja pediu a subida: aqui se espera ela acabar */
    for (let i = 0; i < 50 && fila(X).length; i++) await new Promise(r => setTimeout(r, 5)); };
  await abre(T, br(10)); const cedo = quando();
  ok(cedo >= br(10), "5b. as 10h, a marca do dia", new Date(cedo));
  await abre(T, br(19, 59)); ok(quando() === cedo, "   as 19h59, a mesma");
  await abre(T, br(20)); const vinte = quando();
  ok(vinte >= br(20), "   as 20h, a hora nova por cima", new Date(vinte));
  await abre(T, br(22, 59)); ok(quando() === vinte, "   uma vez so ate as 23h");
  const T2 = criarAparelho("mac", srvH).__conectar(); T2.__congelar(br(22)); await T2.SYNC.carregarEstado(); T2.__evento("pointerdown");
  ok(abertas(T2).length === 0, "   e a do outro aparelho vale", fila(T2));
  await abre(T, br(23)); ok(quando() >= br(23), "   as 23h, mais uma", new Date(quando()));
  ok(srvH.linhas.filter(l => l.chave === "abriu/" + T.ymd(z)).length === 1, "   tudo na mesma linha do banco");
  if (fuso === undefined) delete process.env.TZ; else process.env.TZ = fuso;

  /* 6. A TELA ESCONDIDA nao marca, nem no celular. */
  const H = criarAparelho("cel", srv, {toque: true, escondido: true});
  H.__evento("visibilitychange"); ok(fila(H).length === 0, "6. o app carregado fora da tela nao marca");
  H.document.visibilityState = "visible"; H.__evento("visibilitychange"); ok(abertas(H).join() === H.dateKey, "   marca quando aparece");

  /* 7. FORA DA CONTA, o dia espera e conta quando voce entrar. */
  const srvF = criarServidor(), F = criarAparelho("fora", srvF, {ligado: false, toque: true});
  ok(abertas(F).join() === F.dateKey && F.SYNC.situacao().fila === 0 && srvF.escritas === 0, "7. fora da conta, a marca espera, sem aviso de alteracao pendente");
  F.save("cron:sync-ligado", true); F.__conectar(); await F.SYNC.carregarEstado(); await F.SYNC.drenarFila();
  ok(noBanco(srvF).join() === F.dateKey, "   e sobe ao entrar");

  /* 8. SEM REDE. */
  const srvR = criarServidor(), R = criarAparelho("cel", srvR, {toque: true}).__conectar();
  R.SYNC.salvarAlteracao("toefl", "x2", {feito: true}); srvR.falhar = true;
  await R.SYNC.drenarFila(true);
  ok(fila(R).length === 2 && R.SYNC.situacao().fila === 1, "8. sem rede, as duas ficam na fila, e so a decisao e contada", fila(R).map(x => x.chave));
  srvR.falhar = false; await R.SYNC.reconectar(true);
  ok(fila(R).length === 0 && noBanco(srvR).join() === R.dateKey && srvR.linhas.length === 2, "   e sobem as duas na volta", srvR.linhas.map(l => l.chave));

  /* 9. SE O SERVIDOR A RECUSASSE, ela nao poderia prender o que voce decidiu: e a primeira
     da fila todo dia, e a drenagem para na primeira falha. */
  const srvN = criarServidor(), N = criarAparelho("cel", srvN, {toque: true}).__conectar(), grava = srvN.upsert;
  srvN.upsert = l => { if (/^abriu/.test(l.chave)) throw new Error("recusado"); return grava(l); };
  N.SYNC.salvarAlteracao("toefl", "x3", {feito: true}); N.SYNC.salvarAlteracao("toefl", "x4", {feito: true});
  await N.SYNC.iniciar();
  ok(srvN.linhas.map(l => l.chave).join() === "x3,x4" && N.SYNC.situacao().fila === 0, "9. a marca recusada nao segura as decisoes que vieram depois dela", srvN.linhas.map(l => l.chave));
  ok(fila(N).length === 1 && N.SYNC.situacao().situacao === "pronto", "   fica na fila para a proxima vez, e o app nao diz que esta sem conexao", [fila(N).length, N.SYNC.situacao().situacao]);
  srvN.upsert = grava; await N.SYNC.reconectar(true);
  ok(noBanco(srvN).join() === N.dateKey, "   e sobe quando o servidor aceitar");
}

console.log("\n==============================================================");
console.log(falhas.length ? "FALHAS: " + falhas.length : "TUDO PASSA");
falhas.forEach(f => console.log("  - " + f));
process.exit(falhas.length ? 1 : 0);
}
/* A PROVA DA 9F REUSA ESTE HARNESS, e nao uma copia dele. Um segundo Supabase
   de mentira seria um segundo servidor a manter de acordo com o Postgres — e o
   dia em que os dois divergissem, a prova estaria medindo o falso. Rodar
   `node scripts/teste_sync.js` continua exatamente igual; `require()` daqui nao
   executa os testes. */
module.exports = {criarServidor, criarCliente, criarAparelho, RAIZ, FONTE};

if (require.main === module) {
  principal().catch(e => { console.error(e); process.exit(1); });
}
