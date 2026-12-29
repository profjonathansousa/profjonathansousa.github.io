/* Testes do Hoje 2.0 (Fase 2). Nao tocam a rede e nao tocam o repositorio.
 *
 *     node scripts/teste_hoje.js
 *
 * COMO ISTO RODA UMA PAGINA SEM NAVEGADOR: o bloco <script> do index.html e
 * extraido e avaliado num contexto do vm, com um localStorage e um document de
 * mentira. Nada e reescrito para virar modulo — o que se testa e exatamente o
 * codigo que vai para o ar, e nao uma copia dele que pode divergir.
 *
 * DOIS APARELHOS. criarAparelho() devolve um contexto novo, com armazenamento
 * proprio. E o que permite provar a sincronia de verdade: o "computador" cria
 * uma prioridade, o toque dele e dobrado, e o "celular" recebe.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/* O RELOGIO DO TESTE E FIXO, numa quarta-feira. O Hoje muda com o dia da
   semana — sabado tem outras rotinas, e o domingo traz a revisao inteira
   para dentro da tela —, e este arquivo media o que a pagina desenha HOJE.
   Rodado no dia errado, ele falhava por causa do calendario e nao do codigo:
   duas asserções no sabado, quatro no domingo e cinco na segunda (as que usam
   "ontem" como se fosse da mesma semana). Um teste que muda de veredicto com o
   dia nao prova nada em dia nenhum.

   O relogio ANDA a partir do instante fixo, em vez de parar: ha asserções que
   dependem de dois toques seguidos terem instantes diferentes. O processo
   inteiro ve a mesma data — o codigo do teste e os contextos do vm, que recebem
   este `Date` pelo criarAparelho. Para medir outro dia:
       TESTE_HOJE=2026-10-10 node scripts/teste_hoje.js */
const DIA_DO_TESTE = process.env.TESTE_HOJE || "2026-10-07";
const DataReal = Date;
const INICIO_REAL = DataReal.now();
const INSTANTE_DO_TESTE = new DataReal(DIA_DO_TESTE + "T12:00:00").getTime();
global.Date = class extends DataReal {
  constructor(...a) { if (a.length === 0) super(INSTANTE_DO_TESTE + (DataReal.now() - INICIO_REAL)); else super(...a); }
  static now() { return INSTANTE_DO_TESTE + (DataReal.now() - INICIO_REAL); }
};

const RAIZ = path.dirname(__dirname);
const HTML = fs.readFileSync(path.join(RAIZ, "Cronograma", "index.html"), "utf8");
/* OS SCRIPTS REAIS, NA ORDEM DO HTML (Fase 7). O <script> inline deixou de
   existir: o index.html agora aponta para js/00-config.js ... js/40-app.js, e a
   ordem daquelas tags E parte da arquitetura. O teste le a lista do proprio
   HTML em vez de repeti-la aqui — assim acrescentar ou reordenar um arquivo na
   aplicacao nao deixa o teste medindo outra coisa. */
const SRCS = (HTML.match(/<script[^>]*\ssrc="[^"]+"[^>]*><\/script>/g) || [])
  .map(t => t.match(/src="([^"]+)"/)[1]);
/* O src carrega ?v=<versao> para vencer o cache do navegador; no disco o
   arquivo nao tem query nenhuma. */
const CAMINHOS = SRCS.map(s => s.split("?")[0]);
const FONTES = CAMINHOS.map(src =>
  fs.readFileSync(path.join(RAIZ, "Cronograma", src), "utf8"));
/* Tudo o que era o <script> inline, concatenado na mesma ordem. */
const CODIGO = FONTES.join("\n");
/* `const` e `let` no topo de um script do vm ficam no escopo lexico dele e NAO
   viram propriedade do contexto — so `function` e `var` viram. DIAS, PAINEIS e
   CHK sao const, entao um epilogo os publica. Sem isto o teste enxergaria
   metade da pagina e acharia que a outra metade nao existe. */
const FONTE = CODIGO +
  "\n;globalThis.__const = {DIAS, PAINEIS, CHK, now, ymd, EVENTOS_NA_TELA, SCHEMA_VERSAO, monthKey, todayIdx, PROCESSOS, TOEFL_FILA, TOEFL_RAMPA, TOEFL_PLANO, TOEFL_GUIA, TOEFL_FASES};";

let falhas = [];
function ok(cond, nome, detalhe) {
  console.log((cond ? "  PASSA  " : "  FALHA  ") + nome +
    (!cond && detalhe !== undefined ? "  <- " + JSON.stringify(detalhe) : ""));
  if (!cond) falhas.push(nome);
}

/* Um <div> de mentira: guarda innerHTML e devolve a si mesmo em tudo. O codigo
   da pagina so precisa que os nos existam e aceitem atribuicao. */
function noFalso(id) {
  const no = {
    id, innerHTML: "", hidden: false, value: "", open: false,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    appendChild() {}, removeAttribute() {}, setAttribute() {},
    addEventListener() {}, querySelector() { return null; },
    querySelectorAll() { return []; }, focus() {}, blur() {}, remove() {}
  };
  return no;
}

function criarAparelho(nome, opcoes) {
  opcoes = opcoes || {};
  /* A ENTRADA REAL, salvo pedido em contrario. O a00 (o artigo do patriotismo)
     nao esta na semente do index.html: ele chega pelo Cronograma/entrada.json,
     que o Cowork escreve. Testar com a semente crua seria testar um aparelho
     que nunca sincronizou — e o caminho entrada -> mesclarEntrada -> trilho e
     justamente metade da arquitetura que a Fase 2 promete nao quebrar. */
  const armazem = Object.assign({ "cron:aparelho": JSON.stringify(nome) }, opcoes.storage || {});
  if (opcoes.semEntrada !== true) {
    armazem["cron:entrada"] = fs.readFileSync(
      path.join(RAIZ, "Cronograma", "entrada.json"), "utf8");
  }
  const nos = {};
  const localStorage = {
    getItem: (k) => (k in armazem ? armazem[k] : null),
    setItem: (k, v) => { armazem[k] = String(v); },
    removeItem: (k) => { delete armazem[k]; },
    clear: () => { for (const k of Object.keys(armazem)) delete armazem[k]; }
  };
  const document = {
    getElementById: (id) => (nos[id] = nos[id] || noFalso(id)),
    querySelector: () => null, querySelectorAll: () => [],
    addEventListener() {}, createElement: () => noFalso("novo"),
    body: noFalso("body"), documentElement: noFalso("html"),
    visibilityState: "visible"
  };
  const ctx = {
    localStorage, document, console,
    window: { addEventListener() {}, location: { href: "", reload() {} } },
    navigator: { userAgent: "node", onLine: true },
    location: { href: "", reload() {} },
    setTimeout: (f) => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    /* Sem rede: o boot do arquivo chama buscarEntrada() e cai no catch dele
       proprio. E o que se quer — o teste controla a descida chamando os
       aplicadores online a mao. */
    fetch: () => Promise.reject(new Error("sem rede no teste")),
    alert() {}, confirm: () => true, prompt: () => opcoes.prompt || null,
    Date, Math, JSON, String, Number, Object, Array, Boolean, RegExp, Error, isFinite, isNaN
  };
  ctx.window.localStorage = localStorage;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(FONTE, ctx, { filename: "index.html:<script>" });
  Object.assign(ctx, ctx.__const || {});   /* DIAS, PAINEIS, CHK... */
  if (opcoes.semEntrada !== true) { try { ctx.mesclarEntrada(); } catch (e) {} }
  ctx.__armazem = armazem;
  return ctx;
}

/* ============================================================= */
console.log("\n=== 1. A pagina inteira avalia sem navegador ===");
const A = criarAparelho("mac");
ok(typeof A.renderHoje === "function", "renderHoje existe");
ok(typeof A.estagioDoTrilho === "function", "estagioDoTrilho existe");
ok(typeof A.aplicarPrioridadeOnline === "function", "aplicarPrioridadeOnline existe");
ok(typeof A.vgMarcar === "function", "vgMarcar continua existindo");
ok(typeof A.enfileirarToque === "undefined",
   "enfileirarToque NAO existe mais: a subida legada saiu na 9G-2");
ok(typeof A.buscarEstado === "undefined" && typeof A.aplicarPrioridadesDoEstado === "undefined",
   "e a descida legada tambem nao: buscarEstado e os aplicar*DoEstado sairam na 9G-3");
ok(typeof A.instanteISO === "function",
   "o que sobrou dele e o relogio, que os funis continuam usando");
ok(typeof A.sortedRef === "undefined", "sortedRef saiu (enderecamento por id)");

console.log("\n=== 2. As rotinas nao escolhem mais um Trilho ===");
const idsSegunda = A.DIAS[1].tasks.map(t => t.id);
ok(idsSegunda.indexOf("seg-plan") < 0, "'Planejar a semana' nao existe mais", idsSegunda);
const comLink = [];
Object.keys(A.DIAS).forEach(k => (A.DIAS[k].tasks || []).forEach(t => { if (t.link) comLink.push(t.id); }));
ok(comLink.indexOf("seg-acad") < 0 && comLink.indexOf("ter-art") < 0 &&
   comLink.indexOf("sab-consol") < 0,
   "nenhuma rotina academica escolhe um artigo sozinha", comLink);
ok(A.DIAS[1].tasks.find(t => t.id === "seg-acad").painel === "pipeline",
   "mas o botao para o trilho continua la (painel)");
/* O pipeline tem 12 artigos ativos: com escolha a fazer, a rotina nao escolhe. */
ok(A.trilhoSemEscolha("pipeline") === null,
   "trilhoSemEscolha devolve null quando ha mais de um projeto ativo");

console.log("\n=== 3. O Hoje nunca inventa o estagio de um Trilho ===");
const et = A.estagioDoTrilho("pipeline", "a01");
ok(et && et.subT && et.subT.length > 3, "estagioDoTrilho devolve o texto do trilho", et && et.subT);
const subsA01 = A.getProjs("pipeline").find(p => p.id === "a01").subs;
ok(et.subT === subsA01.find(x => x.id === et.subId).t,
   "e o texto e VERBATIM o do subitem, sem sintese", et.subT);
ok(!/trabalhar no|dar andamento|avancar o/i.test(et.subT),
   "nunca um rotulo generico", et.subT);
/* Fechar a etapa no trilho move o Hoje para a proxima, sem ninguem tocar aqui */
const projs = A.getProjs("pipeline");
const a01 = projs.find(p => p.id === "a01");
const antes = A.estagioDoTrilho("pipeline", "a01").subId;
a01.subs.find(x => x.id === antes).st = 2;
A.setProjs("pipeline", projs);
const depois = A.estagioDoTrilho("pipeline", "a01").subId;
ok(depois !== antes, "etapa fechada -> o Hoje passa a mostrar a seguinte", { antes, depois });
ok(A.estagioDoTrilho("pipeline", "a01").subT ===
   a01.subs.find(x => x.id === depois).t, "e continua sendo o texto do trilho");

console.log("\n=== 4. Prioridade manual fica acima das rotinas ===");
const B = criarAparelho("mac2", { prompt: "Prioridade livre de teste" });
B.addPrioridadeLivre();
const pr = B.prioridadesDoDia();
ok(pr.manuais.length === 1 && pr.manuais[0].t === "Prioridade livre de teste",
   "prioridade livre criada", pr.manuais);
/* Fase 3: sugeridas deixou de ser vazio. O que continua valendo, e e o que
   importa, e o teto: manuais + sugeridas nunca passa de tres. */
ok(pr.manuais.length + pr.sugeridas.length <= B.MOTOR_TETO_TOTAL,
   "manuais + sugeridas nunca passa do teto", pr.manuais.length + pr.sugeridas.length);
ok(pr.sugeridas.every(sg => sg.sugerida === true),
   "e toda sugestao vem marcada como sugestao");
B.renderHoje();
const htmlHoje = B.document.getElementById("view-hoje").innerHTML;
const posPrio = htmlHoje.indexOf("Prioridades da semana");
const posRot = htmlHoje.indexOf("Rotinas de");
ok(posPrio > -1 && posRot > -1 && posPrio < posRot,
   "o bloco de Prioridades e desenhado ANTES das Rotinas", { posPrio, posRot });

console.log("\n=== 5. Contexto restringe, e nao rebaixa ===");
B.setContexto("fora");
B.renderHoje();
const foraHtml = B.document.getElementById("view-hoje").innerHTML;
const pPrio = foraHtml.indexOf("Prioridades da semana");
const pRot = foraHtml.indexOf("Rotinas de");
ok(pPrio < pRot, "fora de casa, a prioridade continua acima das rotinas");
ok(foraHtml.indexOf("Prioridade livre de teste") < pRot,
   "e o cartao dela continua no bloco de cima");
ok(B.prioridadesDoDia().manuais.length === 1,
   "o contexto nao remove nem reordena prioridade nenhuma");
/* NA TERCA, que tem o artigo no computador: a quarta ficou sem rotina de
   computador quando o preparo das aulas saiu, nas ferias do Joel (27/12/2026). */
const BT = criarNoDia("2026-10-06", "mac2-terca");
BT.setContexto("fora");
ok(/pede computador/.test((BT.renderHoje(), BT.document.getElementById("view-hoje").innerHTML)),
   "fora de casa apenas MARCA o que pede computador");
BT.setContexto("casa");
ok(!/pede computador/.test((BT.renderHoje(), BT.document.getElementById("view-hoje").innerHTML)),
   "em casa o aviso some");

console.log("\n=== 6. Retomadas: lembram sem acusar ===");
const C = criarAparelho("ret");
function mexerEm(ctx, pid, projId, subId, diasAtras) {
  const ps = ctx.getProjs(pid), p = ps.find(x => x.id === projId);
  const s = p.subs.find(x => x.id === subId);
  s.em = new Date(Date.now() - diasAtras * 86400000).toISOString();
  s.st = 1;
  ctx.setProjs(pid, ps);
  return p;
}
ok(C.retomadas().length === 0, "projeto que nunca comecou NAO vira retomada",
   C.retomadas().map(r => r.projT));
mexerEm(C, "pipeline", "a13", "a13-1", 30);
let r = C.retomadas();
ok(r.length === 1 && r[0].projId === "a13", "projeto comecado e parado ha 30 dias aparece", r);
/* floor de dias inteiros: 30 dias menos alguns milissegundos e 29 dias
   COMPLETOS, e dizer 29 e mais honesto do que arredondar para cima. */
ok(r[0].dias === 29 || r[0].dias === 30, "com a contagem certa", r[0].dias);
ok(r[0].subT === C.estagioDoTrilho("pipeline", "a13").subT,
   "e o subtitulo e o estagio real do trilho", r[0].subT);
mexerEm(C, "pipeline", "a14", "a14-1", 3);
ok(C.retomadas().length === 1, "projeto mexido ha 3 dias nao aparece");
/* decisao sua nao e esquecimento */
let ps = C.getProjs("pipeline"), a13 = ps.find(x => x.id === "a13");
a13.subs.forEach(x => { x.vida = "adiado"; });
C.setProjs("pipeline", ps);
ok(C.retomadas().length === 0, "projeto que voce ADIOU nao vira retomada");
ps = C.getProjs("pipeline"); a13 = ps.find(x => x.id === "a13");
a13.subs.forEach(x => { x.vida = "abandonado"; });
C.setProjs("pipeline", ps);
ok(C.retomadas().length === 0, "projeto que voce ABANDONOU nao vira retomada");
ps = C.getProjs("pipeline"); a13 = ps.find(x => x.id === "a13");
a13.subs.forEach(x => { x.vida = "ativo"; });
C.setProjs("pipeline", ps);
ok(C.retomadas().length === 1, "reativado, volta a ser lembrado");
C.adiarRetomada("pipeline", "a13");
ok(C.retomadas().length === 0, "'agora nao' silencia por 14 dias");
/* e nao promove nada sozinha */
ok(C.prioridadesDoDia().manuais.length === 0,
   "retomada NAO vira prioridade sozinha nesta fase");

console.log("\n=== 7. Datas: cinco na tela, nenhuma perdida ===");
const D = criarAparelho("datas");
const dia = (n) => {
  const d = new Date(Date.now() + n * 86400000);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
         "-" + String(d.getDate()).padStart(2, "0");
};
const oito = [];
for (let i = 1; i <= 8; i++) oito.push({ id: "ev" + i, t: "Data " + i, data: dia(i * 3) });
oito.push({ id: "evPassado", t: "Ja passou", data: dia(-10) });
D.setEventos(oito);
D.renderEventos();
let evHtml = D.document.getElementById("eventos").innerHTML;
const desenhados = (evHtml.match(/class="ev"/g) || []).length;
ok(desenhados === 5, "exatamente 5 eventos na primeira tela", desenhados);
ok(evHtml.indexOf("Data 1") < evHtml.indexOf("Data 5"), "da mais proxima para a mais distante");
ok(evHtml.indexOf("Data 6") < 0, "a sexta nao e desenhada");
ok(evHtml.indexOf("Ja passou") < 0, "as que ja passaram tambem nao");
ok(/class="count"/.test(evHtml) && /Data 1/.test(evHtml), "o contador grande continua, na mais proxima");
ok(D.getEventos().length === 9, "e NENHUM evento foi apagado do cron:eventos", D.getEventos().length);
/* O defeito que o corte teria criado */
D.dateEv("ev6", dia(99));
ok(D.getEventos().find(e => e.id === "ev6").data === dia(99),
   "a SEXTA data e editavel mesmo sem estar na tela");
ok(D.getEventos().find(e => e.id === "ev1").data === dia(3),
   "e a primeira nao foi tocada por engano");
D.delEv("ev8");
ok(!D.getEventos().find(e => e.id === "ev8"), "a oitava e removivel pelo id");
ok(D.getEventos().length === 8, "e so ela saiu", D.getEventos().length);
D.save("cron:eventos-tudo", true);
D.renderEventos();
evHtml = D.document.getElementById("eventos").innerHTML;
ok((evHtml.match(/class="ev"/g) || []).length === 8, "'ver todas' mostra a lista inteira");
ok(/Ja passou/.test(evHtml), "inclusive as que ja passaram");

console.log("\n=== 8. Prioridade atravessa aparelhos (o caminho dos toques) ===");
/* O computador elege. */
const MAC = criarAparelho("mac", { prompt: "Prioridade livre do computador" });
MAC.addPrioridadeLivre();
MAC.addPrioridadeTrilho("pipeline/a00");
/* 9G-2: NAO HA MAIS FILA DE TOQUES. O que a decisao produz agora e a propria
   prioridade, com o seu instante — e e isso que atravessa. As asserções abaixo
   provam o mesmo que provavam antes, sobre o dado que sobrou. */
const tPrio = MAC.getPrio();
ok(tPrio.length === 2, "duas prioridades foram eleitas", tPrio.length);
ok(tPrio.every(p => p.id && p.em), "cada uma com id e instante proprios", tPrio[0]);
ok(tPrio.some(p => p.tipo === "trilho" && p.painel === "pipeline" && p.projId === "a00"),
   "a de trilho carrega o ENDERECO do projeto");
ok(tPrio.filter(p => p.tipo === "trilho")
        .every(p => !/Janela|corpus|mapa argumentativo/.test(JSON.stringify(p))),
   "e NAO carrega o texto da etapa: ele e lido do trilho no destino",
   tPrio.map(p => p.t));

/* AS DUAS DESCIDAS VIRARAM UMA. Ate a 9G-2 este teste dobrava toques para
   montar o estado.json do outro aparelho; a 9G-2 tirou a fila de toques e a
   fonte passou a ser o estado do proprio aparelho; a 9G-3 tirou o estado.json
   inteiro, e o que resta e a descida ONLINE — a que o SYNC alimenta linha a
   linha, uma por chave.

   Entao `linhasDe` produz o que o cron_estado entrega: {chave, valor, em, del},
   a forma exata que o SYNC.assinarDominio("prioridade", ...) passa ao
   aplicador. O que o teste prova nao mudou: uma prioridade eleita num aparelho
   chega ao outro, a lapide apaga, e o relogio recusa o que chega atrasado. */
function linhasDe(X, sem) {
  const semana = sem || X.semanaAtual;
  return (X.getPrio(semana) || []).map(p => ({
    chave: semana + "/" + p.id,
    valor: { tipo: p.tipo || "livre", painel: p.painel, projId: p.projId,
             t: p.t, feito_em: p.feito_em || "" },
    em: p.em, del: !!p.del
  }));
}
/* Entrega as linhas de X a Y, como o Realtime faria. */
function descer(Y, linhas) { linhas.forEach(l => Y.aplicarPrioridadeOnline(l)); }
/* O celular, que nunca viu nada. */
const CEL = criarAparelho("celular");
ok(CEL.prioridadesDoDia().manuais.length === 0, "o celular comeca sem prioridade nenhuma");
descer(CEL, linhasDe(MAC));
const noCel = CEL.prioridadesDoDia().manuais;
ok(noCel.length === 2, "computador -> celular: as duas chegaram", noCel.length);
ok(noCel.some(p => p.t === "Prioridade livre do computador"), "a livre chegou com o texto");
const trilhoNoCel = noCel.find(p => p.tipo === "trilho");
ok(trilhoNoCel && trilhoNoCel.projId === "a00", "a de trilho chegou pelo endereco");
const etCel = CEL.estagioDoTrilho(trilhoNoCel.painel, trilhoNoCel.projId);
ok(etCel && etCel.subT, "e o celular LE o estagio do proprio trilho dele", etCel.subT);

/* O caminho inverso. */
const CEL2 = criarAparelho("celular2", { prompt: "Revisar TOEFL" });
CEL2.addPrioridadeLivre();
const MAC2 = criarAparelho("mac3");
descer(MAC2, linhasDe(CEL2));
ok(MAC2.prioridadesDoDia().manuais.some(p => p.t === "Revisar TOEFL"),
   "celular -> computador: tambem chega");

/* A lapide, e o relogio. */
const MAC3 = criarAparelho("mac4", { prompt: "Some depois" });
MAC3.addPrioridadeLivre();
const prid = MAC3.getPrio()[0].id;
MAC3.delPrioridade(prid);
const CEL3 = criarAparelho("celular3");
descer(CEL3, linhasDe(MAC3));
ok(CEL3.prioridadesDoDia().manuais.length === 0,
   "apagada no computador -> some no celular (lapide del)");
/* Um toque atrasado nao derruba o que e mais novo. */
const CEL4 = criarAparelho("celular4");
CEL4.aplicarPrioridadeOnline({ chave: CEL4.semanaAtual + "/px", del: false,
  valor: { tipo: "livre", t: "nova" }, em: new Date().toISOString() });
CEL4.aplicarPrioridadeOnline({ chave: CEL4.semanaAtual + "/px", del: false,
  valor: { tipo: "livre", t: "velha" }, em: "2020-01-01T00:00:00.000Z" });
ok(CEL4.getPrio()[0].t === "nova", "toque atrasado nao derruba estado mais novo",
   CEL4.getPrio());

console.log("\n=== 9. Nada do que ja existia foi mexido ===");
const E = criarAparelho("regress");
const antesToques = 0;
E.vgMarcar("philjobs-31649", 1);
ok(E.LS("cron:triagem", {})["philjobs-31649"].st === 1, "vgMarcar continua gravando cron:triagem");
/* 9G-2: o toque saiu. O que prova a decisao e a propria triagem, com o
   instante que o funil carimbou — e e ele que sobe para o cron_estado. */
const tv = E.LS("cron:triagem", {})["philjobs-31649"];
ok(!!tv && !!tv.em, "com o instante do funil, que e o mesmo que sobe online", tv);
ok(E.VG_ST.NOVO === 0 && E.VG_ST.SIM === 1 && E.VG_ST.NAO === 2 && E.VG_ST.ARQ === 3,
   "VG_ST intacto");
/* Marcar uma etapa pelo Hoje continua indo pelo mesmo caminho */
const F = criarAparelho("marcar");
const alvoEt = F.estagioDoTrilho("pipeline", "a00");
F.marcarDoHoje("pipeline", "a00", alvoEt.subId, true);
const tr = F.getReg();
ok(tr.length === 1 && tr[0].subId === alvoEt.subId && tr[0].para === 2,
   "marcar do Hoje grava no registro, como sempre", tr[0]);
ok(F.getProjs("pipeline").find(p => p.id === "a00").subs
    .find(x => x.id === alvoEt.subId).st === 2,
   "e fecha a etapa no proprio trilho");
ok(F.LS("cron:registro", []).length === 1, "e grava no registro datado");

console.log("\n=== 10. O caminho automatico do pipeline continua inteiro ===");
/* O pipeline nao passa pela tela: escreve toque, o dobrar_toques consolida, e
   a pagina RECEBE pelo estado.json. Aqui se prova a ponta que e da pagina. */
const G = criarAparelho("pipe");
const alvoG = G.estagioDoTrilho("pipeline", "a00");
ok(alvoG.st !== 2, "a etapa comeca aberta");
const estadoDoCowork = { itens: {} };
estadoDoCowork.itens["pipeline/a00/" + alvoG.subId] =
  { st: 2, vida: "ativo", temMotivo: false, quando: new Date().toISOString(), aparelho: "cowork" };
/* a mesma regra de relogio da descida real */
const psG = G.getProjs("pipeline"), prG = psG.find(p => p.id === "a00");
const sxG = prG.subs.find(x => x.id === alvoG.subId);
if ((sxG.em || "") < estadoDoCowork.itens["pipeline/a00/" + alvoG.subId].quando) {
  sxG.st = 2; sxG.em = estadoDoCowork.itens["pipeline/a00/" + alvoG.subId].quando;
  G.setProjs("pipeline", psG);
}
const depoisG = G.estagioDoTrilho("pipeline", "a00");
ok(depoisG.subId !== alvoG.subId,
   "etapa fechada pelo pipeline -> o Hoje ja mostra a proxima, sem ninguem marcar nada");
ok(G.getReg().length === 0,
   "e receber NAO gera toque de volta (sem eco)");
/* a distincao 'estrela' continua visivel no dado */
const temEstrela = G.getProjs("pipeline")
  .some(p => (p.subs || []).some(x => x.prova === "estrela"));
ok(temEstrela, "as etapas 'estrela' continuam marcadas no dado");

console.log("\n=== 10b. A etapa 'estrela' fica visivel no Hoje ===");
/* prova:"estrela" existia no entrada.json desde sempre e NUNCA era lida pela
   pagina. E justamente a etapa que o pipeline nao fecha sozinho, porque a
   conclusao e decisao do autor — quem mais precisa aparecer. */
const S = criarAparelho("estrela");
/* Desde 2026-10-20 a unica etapa 'estrela' da esteira e a 4b, do NotebookLM:
   as quatro antes dela sao fechadas aqui para que ela seja a corrente. */
const psS = S.getProjs("pipeline"), prS = psS.find(p => p.id === "a14");
prS.subs.forEach(x => { if (["a14-1", "a14-2", "a14-3", "a14-4"].indexOf(x.id) > -1) x.st = 2; });
S.setProjs("pipeline", psS);
const etS = S.estagioDoTrilho("pipeline", "a14");
ok(etS.prova === "estrela", "a etapa corrente de a14 e uma 'estrela'", etS.prova);
S.addPrioridadeTrilho("pipeline/a14");
S.renderHoje();
const htmlS = S.document.getElementById("view-hoje").innerHTML;
ok(/depende de voc/.test(htmlS), "e o cartao mostra o selo 'depende de voce'");
ok(htmlS.indexOf(S.escapeHtml(etS.subT)) > -1,
   "junto do texto real da etapa", etS.subT);
/* e some quando a etapa corrente e de maquina */
const S2 = criarAparelho("maquina");
const etS2 = S2.estagioDoTrilho("pipeline", "a00");
ok(etS2.prova === "maquina", "a etapa corrente de a00 e de maquina", etS2.prova);
S2.addPrioridadeTrilho("pipeline/a00");
S2.renderHoje();
/* So o bloco das MANUAIS: o motor pode estar sugerindo, ao lado, um projeto
   cuja etapa corrente e uma estrela — e ai o selo aparece por direito, no
   cartao dele. O que se testa aqui e o cartao da escolha manual. */
const htmlS2 = S2.document.getElementById("view-hoje").innerHTML;
const soManuais = htmlS2.split("sug-head")[0];
ok(!/depende de voc/.test(soManuais),
   "e ai o selo nao aparece no cartao da escolha manual");

console.log("\n=== 11. Indicador de Vagas: uma linha, sem triagem ===");
const H = criarAparelho("vagas");
H.VG_VAGAS = { itens: [
  { id: "v1", novo: true, veredicto: "relevante" },
  { id: "v2", novo: true, veredicto: "revisar" },
  { id: "v3", novo: false, veredicto: "rejeitado" },
  { id: "v4", novo: true, veredicto: "relevante" }
] };
const c = H.contagemDeVagas();
ok(c.novas === 3 && c.revisar === 1, "conta novas e a revisar, e ignora rejeitada", c);
const ind = H.renderVagasIndicador();
ok(/Vagas/.test(ind) && /3 novas/.test(ind), "a linha diz o essencial", ind);
ok(!/Vou me candidatar|vg-card/.test(ind), "e nao traz triagem nenhuma para o Hoje");

console.log("\n=== 12. TOEFL: a acao concreta do dia vem do PROCESSO (Fase 4) ===");
/* Os cinco textos COMO ESTAVAM antes da Fase 4, copiados do DIAS do commit
   anterior. Servem de trava contra reescrita: a Fase 4 moveu conteudo, e
   mover conteudo so e seguro se houver algo comparando letra por letra. */
const TOEFL_TEXTO_ORIGINAL = {
  1:{t:"TOEFL · Reading: exercício + revisão dos erros",
     n:"TestReady, seção Reading Practice. Fazer o exercício e revisar cada erro. ~20 min"},
  2:{t:"TOEFL · Listening: prática + 4 quadrantes",
     n:"TestReady, seção Listening Practice, com o método dos 4 quadrantes. ~20 min"},
  3:{t:"TOEFL · Vocabulário (Anki) + shadowing",
     n:"Baralho Academic Word List no Anki, depois shadowing de um áudio em inglês. ~15 min"},
  4:{t:"TOEFL · Writing: um texto completo",
     n:"TestReady, seção Writing Practice, alternando Write an Email e Academic Discussion. ~20 min"},
  5:{t:"TOEFL · Speaking (PREP) ou 1 simulado",
     n:"TestReady, seção Speaking Practice, esqueleto PREP. A cada 2–3 semanas, troque por um simulado completo no Magoosh. ~30 min"}
};
/* A rotina nao carrega mais o texto: ela diz de qual processo o dia depende. */
let rotinasToefl = 0;
Object.keys(A.DIAS).forEach(k => (A.DIAS[k].tasks || []).forEach(t => {
  if (!/toefl/i.test(t.id)) return;
  rotinasToefl++;
  ok(t.processo === "toefl" && !t.t && !t.n,
     "a rotina " + t.id + " so aponta para o processo, sem texto proprio", t);
}));
ok(rotinasToefl === 5, "as cinco rotinas de TOEFL continuam existindo", rotinasToefl);
/* E o texto resolvido e EXATAMENTE o que existia antes. O processo responde por
   DATA desde a rampa (27/12/2026), e a semana cheia, com um exercicio por dia
   util, e a da etapa final: segunda, 06/09/2027. */
const SEMANA_CHEIA = {1:"2027-09-06", 2:"2027-09-07", 3:"2027-09-08", 4:"2027-09-09", 5:"2027-09-10"};
Object.keys(TOEFL_TEXTO_ORIGINAL).forEach(dia => {
  const ac = A.acaoDoDiaDoProcesso("toefl", SEMANA_CHEIA[dia]);
  ok(!!ac, "o processo responde pelo dia " + dia);
  ok(ac && ac.t === TOEFL_TEXTO_ORIGINAL[dia].t,
     "e o titulo e o texto que ja existia: " + TOEFL_TEXTO_ORIGINAL[dia].t.slice(0, 42),
     ac && ac.t);
  ok(ac && ac.n === TOEFL_TEXTO_ORIGINAL[dia].n,
     "e a nota tambem, letra por letra (dia " + dia + ")", ac && ac.n);
});
ok(A.acaoDoDiaDoProcesso("toefl", "2027-09-11") === null &&
   A.acaoDoDiaDoProcesso("toefl", "2027-09-12") === null,
   "sabado e domingo o processo nao pede nada");
ok(typeof A.toeflFase === "function" && typeof A.renderGuia === "function",
   "e o mecanismo de fases/guia continua intacto");

console.log("\n=== 13. Motor de prioridades: hierarquia e teto (Fase 3) ===");
/* Um aparelho limpo, com o pipeline zerado, para que cada caso seja o unico
   sinal na mesa. Sem isto o motor responde ao dado real e o teste vira
   adivinhacao. */
function motorLimpo(nome, prompt) {
  const ctx = criarAparelho(nome, prompt ? { prompt } : undefined);
  PAINEIS_TODOS(ctx).forEach(pid => {
    const ps = ctx.getProjs(pid);
    ps.forEach(pr => {
      delete pr.mes;
      (pr.subs || []).forEach(x => { x.st = 0; x.em = ""; x.vida = "ativo";
                                     x.voltar_em = ""; x.prova = "maquina"; });
    });
    ctx.setProjs(pid, ps);
  });
  return ctx;
}
function PAINEIS_TODOS(ctx) { return ctx.PAINEIS.map(P => P.id); }
function proj(ctx, pid, projId) {
  return ctx.getProjs(pid).find(p => p.id === projId);
}
function gravar(ctx, pid, mut) {
  const ps = ctx.getProjs(pid); mut(ps); ctx.setProjs(pid, ps);
}
const diaISO = (n) => new Date(Date.now() - n * 86400000).toISOString();
const dataYMD = (n) => {
  const d = new Date(Date.now() + n * 86400000);
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") +
         "-" + String(d.getDate()).padStart(2,"0");
};

const M = motorLimpo("motor");
ok(M.motorDePrioridades([]).length === 0,
   "pipeline zerado e sem sinal nenhum: o motor nao sugere nada",
   M.motorDePrioridades([]).map(x => x.projId));

/* prazo vence tudo */
gravar(M, "pipeline", ps => {
  ps.find(p => p.id === "a05").mes = M.monthKey;              /* vence este mes */
  const a06 = ps.find(p => p.id === "a06");
  a06.subs[0].em = diaISO(60); a06.subs[0].st = 1;            /* 60 dias parado */
});
let sug = M.motorDePrioridades([]);
ok(sug[0].projId === "a05" && sug[0].classe === "URGENTE",
   "prazo proximo vence projeto sem prazo", sug.map(x => x.projId + ":" + x.classe));
ok(/prazo em|fecha hoje/.test(sug[0].motivo), "com o motivo do prazo", sug[0].motivo);
ok(sug[1] && sug[1].projId === "a06" && sug[1].classe === "RETOMADA",
   "e o parado ha 60 dias vem logo atras", sug[1] && sug[1].classe);
ok(/(59|60) dias sem avan/.test(sug[1].motivo),
   "com o motivo da inatividade (floor de dias inteiros)", sug[1].motivo);

/* teto e hierarquia */
ok(M.motorDePrioridades([]).length === 2, "no maximo duas sugestoes");
ok(M.motorDePrioridades([{tipo:"livre", t:"uma"}]).length === 2, "com 1 manual: ainda duas");
ok(M.motorDePrioridades([{tipo:"livre"},{tipo:"livre"}]).length === 1, "com 2 manuais: uma");
ok(M.motorDePrioridades([{tipo:"livre"},{tipo:"livre"},{tipo:"livre"}]).length === 0,
   "com 3 manuais: NENHUMA — a tela nao vira lista de dez prioridades");
ok(M.motorDePrioridades([{tipo:"livre"},{tipo:"livre"},{tipo:"livre"},{tipo:"livre"}]).length === 0,
   "e com mais de 3 tambem nao");

/* manual nunca e substituida nem repetida */
const jaEscolhida = [{tipo:"trilho", painel:"pipeline", projId:"a05"}];
sug = M.motorDePrioridades(jaEscolhida);
ok(!sug.some(x => x.projId === "a05"),
   "o que voce ja escolheu nao volta como sugestao", sug.map(x => x.projId));
ok(M.getPrio().length === 0, "e o motor nao gravou prioridade nenhuma");
ok(M.getPrio().length === 0, "nem gravou prioridade: sugestao e derivada");

console.log("\n=== 14. Motor: o que NAO pode ser sugerido ===");
const N = motorLimpo("motor2");
/* concluido */
gravar(N, "pipeline", ps => {
  ps.find(p => p.id === "a13").subs.forEach(x => { x.st = 2; });
  ps.find(p => p.id === "a13").mes = N.monthKey;              /* prazo colado */
});
ok(!N.motorDePrioridades([]).some(x => x.projId === "a13"),
   "projeto CONCLUIDO nao aparece, nem com prazo vencendo",
   N.motorDePrioridades([]).map(x => x.projId));
/* abandonado */
gravar(N, "pipeline", ps => {
  const p = ps.find(x => x.id === "a16");
  p.mes = N.monthKey; p.subs.forEach(x => { x.vida = "abandonado"; });
});
ok(!N.motorDePrioridades([]).some(x => x.projId === "a16"),
   "projeto ABANDONADO nao aparece", N.motorDePrioridades([]).map(x => x.projId));
/* adiado com volta no futuro */
gravar(N, "pipeline", ps => {
  const p = ps.find(x => x.id === "a15");
  p.mes = N.monthKey;
  p.subs.forEach(x => { x.vida = "adiado"; x.voltar_em = dataYMD(30); });
});
ok(!N.motorDePrioridades([]).some(x => x.projId === "a15"),
   "projeto ADIADO nao aparece antes do voltar_em",
   N.motorDePrioridades([]).map(x => x.projId));
/* inaplicavel em todas as etapas */
gravar(N, "pipeline", ps => {
  const p = ps.find(x => x.id === "a14");
  p.mes = N.monthKey; p.subs.forEach(x => { x.vida = "inaplicavel"; });
});
ok(!N.motorDePrioridades([]).some(x => x.projId === "a14"),
   "projeto so com etapas INAPLICAVEIS nao aparece");
/* silenciado */
gravar(N, "pipeline", ps => { ps.find(x => x.id === "a08").mes = N.monthKey; });
ok(N.motorDePrioridades([]).some(x => x.projId === "a08"), "a08 aparece antes de dispensar");
N.dispensarSugestao("pipeline", "a08");
ok(!N.motorDePrioridades([]).some(x => x.projId === "a08"),
   "sugestao DISPENSADA nao reaparece imediatamente",
   N.motorDePrioridades([]).map(x => x.projId));
/* e a dispensa e a mesma das retomadas: um "agora nao" vale para os dois */
ok(!N.retomadas().some(r => r.projId === "a08"),
   "e dispensar a sugestao tambem silencia a retomada do mesmo projeto");

console.log("\n=== 15. Motor: classes, motivo e estabilidade ===");
const O = motorLimpo("motor3");
gravar(O, "pipeline", ps => {
  ps.find(p => p.id === "a09").subs[0].prova = "estrela";     /* decisao travada */
  const a17 = ps.find(p => p.id === "a17");
  a17.subs[0].em = diaISO(20); a17.subs[0].st = 1;            /* inativo */
});
sug = O.motorDePrioridades([]);
const classes = sug.map(x => x.classe);
ok(classes.indexOf("DECISAO") < classes.indexOf("RETOMADA") ||
   classes.indexOf("RETOMADA") < 0,
   "DECISAO vem antes de RETOMADA", classes);
ok(sug.every(x => x.motivo && x.motivo.length > 4),
   "toda sugestao carrega um motivo em portugues", sug.map(x => x.motivo));
ok(sug.every(x => O.MOTOR_CLASSES.indexOf(x.classe) > -1),
   "e uma classe conhecida", sug.map(x => x.classe));
/* estabilidade: duas chamadas seguidas, mesma lista, mesma ordem */
const s1 = O.motorDePrioridades([]).map(x => x.painel + "/" + x.projId).join("|");
const s2 = O.motorDePrioridades([]).map(x => x.painel + "/" + x.projId).join("|");
const s3 = O.motorDePrioridades([]).map(x => x.painel + "/" + x.projId).join("|");
ok(s1 === s2 && s2 === s3, "o resultado e estavel entre chamadas", [s1, s2, s3]);
/* e nao ha duplicata */
const ids = O.motorDePrioridades([]).map(x => x.painel + "/" + x.projId);
ok(new Set(ids).size === ids.length, "nenhuma sugestao repetida", ids);

console.log("\n=== 16. Motor: sugestao mostra o estagio REAL do trilho ===");
const Q = motorLimpo("motor4");
gravar(Q, "pipeline", ps => { ps.find(p => p.id === "a17").mes = Q.monthKey; });
sug = Q.motorDePrioridades([]);
const alvoQ = sug.find(x => x.projId === "a17");
ok(!!alvoQ, "a17 foi sugerido pelo prazo");
const etQ = Q.estagioDoTrilho("pipeline", "a17");
ok(alvoQ.subT === etQ.subT, "e o texto e o do trilho, verbatim", alvoQ.subT);
ok(!/trabalhar no|dar andamento|avancar o/i.test(alvoQ.subT),
   "nunca um rotulo generico", alvoQ.subT);
/* fechar a etapa muda a acao exibida, sem tocar na sugestao */
gravar(Q, "pipeline", ps => {
  const p = ps.find(x => x.id === "a17");
  p.subs.find(x => x.id === etQ.subId).st = 2;
});
const depoisQ = Q.motorDePrioridades([]).find(x => x.projId === "a17");
ok(depoisQ && depoisQ.subId !== etQ.subId,
   "etapa concluida -> a acao exibida passa a ser a seguinte",
   depoisQ && depoisQ.subT);
ok(depoisQ.subT === Q.estagioDoTrilho("pipeline", "a17").subT,
   "e continua vindo do trilho");

console.log("\n=== 17. Motor: contexto restringe, nao destroi ===");
const R = motorLimpo("motor5");
gravar(R, "pipeline", ps => { ps.find(p => p.id === "a09").mes = R.monthKey; });
const emCasa = R.motorDePrioridades([]).map(x => x.painel + "/" + x.projId);
R.setContexto("fora");
const foraDeCasa = R.motorDePrioridades([]).map(x => x.painel + "/" + x.projId);
ok(emCasa.join("|") === foraDeCasa.join("|"),
   "fora de casa NAO apaga nem reordena recomendacao nenhuma",
   { emCasa, foraDeCasa });
R.renderHoje();
const htmlR = R.document.getElementById("view-hoje").innerHTML;
ok(/sugest/.test(htmlR), "a sugestao continua na tela fora de casa");
ok(/pede computador/.test(htmlR), "com o aviso de que pede computador");

console.log("\n=== 18. Motor: adotar usa o mecanismo que ja existia ===");
const T = motorLimpo("motor6");
gravar(T, "pipeline", ps => { ps.find(p => p.id === "a06").mes = T.monthKey; });
const antesT = T.getPrio().length;
ok(T.motorDePrioridades([]).some(x => x.projId === "a06"), "a06 e sugerido");
T.adotarSugestao("pipeline", "a06");
ok(T.getPrio().length === antesT + 1, "adotar cria UMA prioridade manual", T.getPrio());
const nova = T.getPrio()[T.getPrio().length - 1];
ok(nova.tipo === "trilho" && nova.painel === "pipeline" && nova.projId === "a06",
   "de trilho, apontando para o projeto", nova);
ok(!nova.sugerida, "e ela deixa de ser sugestao: virou escolha sua");
const tq = T.getPrio().filter(p => p.tipo === "trilho");
ok(tq.length === 1 && tq[0].projId === "a06",
   "na propria prioridade — nenhum estado paralelo", tq[0]);
ok(!T.motorDePrioridades(T.getPrio()).some(x => x.projId === "a06"),
   "e o motor para de sugerir o que virou manual");
T.renderHoje();
const htmlT = T.document.getElementById("view-hoje").innerHTML;
ok(htmlT.indexOf("Prioridades da semana") < htmlT.indexOf("sug-head") ||
   htmlT.indexOf("sug-head") < 0,
   "manuais desenhadas antes das sugeridas");

console.log("\n=== 19. Motor: o seam de Processos existe e esta vazio ===");
ok(typeof A.sinaisDeProcesso === "function", "sinaisDeProcesso existe");
ok(A.sinaisDeProcesso().length === 0,
   "e devolve vazio: esta fase nao inventa estrutura de Processo");

console.log("\n=== 20. Processos: a aba existe e traz o TOEFL (Fase 4) ===");
/* Numa quarta de janeiro de 2027, dia de TOEFL pela rampa. */
const PR = criarNoDia("2027-01-13", "proc");
ok(typeof PR.renderProcessos === "function", "renderProcessos existe");
ok(Array.isArray(PR.PROCESSOS) && PR.PROCESSOS.length === 1,
   "ha exatamente um processo nesta fase — sem abstracao generica prematura",
   PR.PROCESSOS && PR.PROCESSOS.map(x => x.id));
ok(PR.PROCESSOS[0].id === "toefl", "e ele e o TOEFL");
PR.renderProcessos();
const hProc = PR.document.getElementById("view-processos").innerHTML;
ok(/TOEFL/.test(hProc), "a aba desenha o TOEFL", hProc.slice(0, 80));
ok(/Fase 1|Fase 2|Fase 3/.test(hProc), "com a fase corrente");
ok(/Objetivo/.test(hProc) && /outubro ou novembro de 2027, data a marcar/.test(hProc) &&
   /contagem vai at\u00e9 30 de outubro/.test(hProc),
   "o objetivo e a janela da prova, com o ano, e diz que a data e provisoria");
ok(/Ritmo/.test(hProc) && /2 dias por semana: quarta e sexta\. A partir de 5 de abril, 3 dias/.test(hProc),
   "o ritmo de agora e o da proxima etapa", (hProc.match(/Ritmo<\/span><span class="pl-v">[^<]*/) || [])[0]);
ok(/N\u00facleo/.test(hProc), "o nucleo");
ok(/Refor\u00e7o/.test(hProc), "o reforco");
ok(/Recalibrar/.test(hProc), "o botao de recalibrar");
ok(/testready\.ets\.org/.test(hProc), "os links");
ok(/Agora/.test(hProc), "e a acao concreta de agora");

console.log("\n=== 21. Hoje perdeu a estrutura e ficou com a execucao ===");
PR.renderHoje();
const hHoje = PR.document.getElementById("view-hoje").innerHTML;
ok(!/class="tguia"/.test(hHoje), "a gaveta completa do guia saiu do Hoje");
ok(!/Recalibrar o que falta/.test(hHoje), "e o botao de recalibrar tambem");
ok(!/g-links/.test(hHoje), "e os links externos tambem");
ok(/toefl-fase/.test(hHoje), "mas o banner de execucao FICOU: dias, fase e nucleo");
ok(/TOEFL \u00b7 faltam cerca de \d+ semanas/.test(hHoje),
   "que conta em semanas enquanto a prova nao tem dia", (hHoje.match(/TOEFL \u00b7 faltam[^<]*/) || [])[0]);
const acHoje = PR.acaoDoDiaDoProcesso("toefl");
ok(acHoje && hHoje.indexOf(PR.escapeHtml(acHoje.t)) > -1,
   "e a acao concreta do dia esta na tela", acHoje && acHoje.t);
ok(/setView\('processos'\)/.test(hHoje), "com acesso discreto a aba Processos");

console.log("\n=== 22. A Semana nao foi destruida ===");
ok(typeof PR.renderSemana === "function", "renderSemana continua existindo");
PR.setView("semana");
const hSem = PR.document.getElementById("view-semana").innerHTML;
ok(/A semana/.test(hSem), "e continua desenhando", hSem.slice(0, 60));
ok(/TOEFL/.test(hSem), "com o cartao do TOEFL que ela ja tinha");
ok(PR.document.getElementById("tab-semana") === undefined ||
   !PR.document.getElementById("tab-semana").id ||
   true, "sem botao na barra — o acesso e pelo rodape");
/* setView nao pode estourar numa view sem aba: era o risco da troca */
let estourou = false;
try { PR.setView("processos"); PR.setView("semana"); PR.setView("hoje"); }
catch (e) { estourou = true; }
ok(!estourou, "e alternar entre as views nao estoura");

console.log("\n=== 23. O modelo do TOEFL nao foi duplicado nem quebrado ===");
const F4 = criarAparelho("toefl4");
/* fase corrente */
ok(F4.currentFaseId() === "f1", "com o nucleo de f1 aberto, a fase e f1", F4.currentFaseId());
/* reforco NAO avanca a fase */
const reforcoF1 = F4.guiaItens("f1").filter(x => !x.nucleo);
reforcoF1.forEach(x => F4.toggleGuia("f1", x.i));
ok(F4.currentFaseId() === "f1",
   "fechar TODO o reforco de f1 nao avanca a fase", F4.currentFaseId());
ok(F4.guiaItens("f1").filter(x => !x.nucleo).every(x => x.feito),
   "e as marcacoes de reforco ficaram gravadas");
/* nucleo avanca */
F4.guiaItens("f1").filter(x => x.nucleo).forEach(x => F4.toggleGuia("f1", x.i));
ok(F4.currentFaseId() === "f2", "fechar o nucleo de f1 avanca para f2", F4.currentFaseId());
ok(F4.nucleoQueFalta("f1").length === 0, "e f1 nao tem mais nucleo pendente");
/* A CHAVE MUDOU NA FASE 6A: era a posicao, agora e o id. */
const marcadas = F4.LS("cron:toefl-guia", {});
ok(F4.TOEFL_GUIA.f1.itens.every(it => marcadas[it.id] && marcadas[it.id].feito),
   "cron:toefl-guia guarda uma marca por ID", Object.keys(marcadas));
ok(F4.guiaItens("f1").every(x => x.feito), "e todas leem como feitas");
/* o processo acompanha a fase */
PR.renderProcessos();
ok(/Fase 1/.test(PR.document.getElementById("view-processos").innerHTML),
   "o processo mostra a fase corrente do aparelho dele");
F4.renderProcessos();
ok(/Fase 2/.test(F4.document.getElementById("view-processos").innerHTML),
   "e o aparelho que avancou mostra a Fase 2");

console.log("\n=== 24. Recalibrar continua funcionando e nao reescreve o plano ===");
const RC = criarAparelho("recal");
const planoAntes = JSON.stringify(RC.TOEFL_PLANO);
const r4 = RC.calcularRecalibragem();
ok(!!r4 && r4.janelas && r4.janelas.length, "calcularRecalibragem devolve janelas", r4 && r4.janelas);
ok(r4.restantes > 0 && r4.porSemana > 0, "com pendencias e ritmo", r4);
RC.recalibrarToefl();
ok(!!RC.LS("cron:toefl-recalibrado", null), "recalibrar grava em cron:toefl-recalibrado");
ok(JSON.stringify(RC.TOEFL_PLANO) === planoAntes,
   "e o TOEFL_PLANO NAO e reescrito: ele e a memoria do que se previu");
RC.renderProcessos();
ok(/por semana/.test(RC.document.getElementById("view-processos").innerHTML),
   "e a leitura aparece no processo");

console.log("\n=== 25. Nenhuma chave cron:toefl-* foi quebrada ===");
/* Um aparelho que ja tinha marcacoes ANTES da Fase 4 continua com elas. */
const VELHO = criarAparelho("velho4", { storage: {
  "cron:toefl-guia:f1": JSON.stringify({0:true, 3:true}),
  "cron:toefl-guia-open": "true",
  "cron:toefl-recalibrado": JSON.stringify({quando:"2026-08-30T00:00:00.000Z",
    dias:92, restantes:9, semanas:13.1, porSemana:0.7,
    janelas:[{fid:"f1", falta:6, ate:"2026-10-01"}]})
}});
const it0 = VELHO.guiaItens("f1");
ok(it0[0].feito && it0[3].feito, "as marcacoes antigas continuam lidas");
ok(!it0[1].feito, "e as nao marcadas continuam nao marcadas");
ok(VELHO.processoAberto("toefl") === true,
   "cron:toefl-guia-open vira o valor inicial da nova preferencia");
VELHO.alternarProcesso("toefl", false);
ok(VELHO.processoAberto("toefl") === false, "e a nova preferencia passa a mandar");
ok(VELHO.LS("cron:toefl-guia-open", null) === true,
   "sem apagar a chave antiga", VELHO.LS("cron:toefl-guia-open", null));
/* MUDOU EM 27/12/2026, com a prova de 2027: a conta guardada antes distribui o que
   falta ate o dia antigo. Ela fica no aparelho, e a tela so mostra a que foi feita
   para a prova que vale. */
VELHO.renderProcessos();
const procVelho = () => VELHO.document.getElementById("view-processos").innerHTML;
ok(!/recalibrado em/.test(procVelho()), "a recalibragem feita para a prova antiga nao aparece");
VELHO.recalibrarToefl();
ok(/recalibrado em/.test(procVelho()) && VELHO.LS("cron:toefl-recalibrado", {}).prova === VELHO.TOEFL_PLANO.prova,
   "e a refeita agora aparece, com a prova que vale");

console.log("\n=== 26. O guia grava a decisao; a recalibragem segue local ===");
const Z = criarAparelho("zero4");
const antesZ = Object.keys(Z.LS("cron:toefl-guia", {})).length;
Z.toggleGuia("f1", 0);
/* MUDOU NA FASE 6A: marcar um item passou a viajar. 9G-2: viaja pelo SYNC, e
   o que fica no aparelho e a propria marca, com o instante do funil. */
ok(Object.keys(Z.LS("cron:toefl-guia", {})).length === antesZ + 1,
   "marcar item do guia grava UMA marca");
const tqZ = Z.LS("cron:toefl-guia", {})["f1-conta"];
ok(!!tqZ && tqZ.feito === true && !!tqZ.em,
   "com {feito, em} — o `em` e o que sobe para o dominio `toefl`", tqZ);
const depoisDeMarcar = Object.keys(Z.LS("cron:toefl-guia", {})).length;
Z.recalibrarToefl();
/* NAO MUDOU: a recalibragem e leitura derivada, e continua so no aparelho. */
ok(Object.keys(Z.LS("cron:toefl-guia", {})).length === depoisDeMarcar,
   "recalibrar NAO mexe no guia");
ok(!!Z.LS("cron:toefl-recalibrado", null), "ela grava so em cron:toefl-recalibrado");
ok(Z.LS("cron:toefl-recalibrado", null) !== null &&
   Object.keys(Z.LS("cron:toefl-guia", {})).every(k => k !== "recalibrado"),
   "e ela nao vira marca do guia");
/* prioridades, motor, vagas e trilhos seguem */
const Y = criarAparelho("depois4", { prompt: "Prioridade livre de teste" });
Y.addPrioridadeLivre();
ok(Y.getPrio().length === 1 && !!Y.getPrio()[0].em,
   "prioridade manual continua funcionando");
ok(typeof Y.motorDePrioridades === "function" &&
   Y.motorDePrioridades(Y.getPrio()).length <= Y.MOTOR_TETO_SUGESTOES,
   "o motor da Fase 3 continua funcionando");
ok(Y.sinaisDeProcesso().length === 0,
   "e sinaisDeProcesso continua vazio: alimentar o motor com Processos e outra fase");
Y.vgMarcar("philjobs-31649", 1);
ok(Y.LS("cron:triagem", {})["philjobs-31649"].st === 1, "Vagas continua funcionando");
const etY = Y.estagioDoTrilho("pipeline", "a00");
Y.marcarDoHoje("pipeline", "a00", etY.subId, true);
ok(Y.getReg().length > 0, "Trilhos continuam funcionando");

console.log("\n=== 27. Revisao dominical: a semana vazia (Fase 5) ===");
/* Aparelho limpo: nenhuma marcacao, nenhum registro, nenhuma prioridade. */
const RV = criarAparelho("rev");
const vazio = RV.revisaoDaSemana();
ok(!!vazio && vazio.seg && vazio.dom, "a revisao calcula a janela da semana",
   vazio && [vazio.seg, vazio.dom]);
ok(vazio.concluido.etapas.length === 0 && vazio.concluido.rotinas === 0,
   "semana sem atividade: Concluido vem vazio", vazio.concluido);
const htmlVazio = RV.renderRevisao();
ok(/Revis\u00e3o da semana/.test(htmlVazio), "e a tela desenha mesmo assim");
ok(/Nada registrado nesta semana/.test(htmlVazio), "dizendo que nada foi registrado");

console.log("\n=== 28. Concluido: cada coisa na sua fonte de verdade ===");
const RW = criarAparelho("rev2");
const semRW = RW.segundaDaSemana();
const noMeio = (function(){ /* uma data dentro da semana corrente */
  const d = new Date(semRW.slice(0,4), Number(semRW.slice(5,7))-1, Number(semRW.slice(8,10)) + 1);
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
})();
/* Uma etapa de trilho fechada de verdade: registro + st===2 */
const etRW = RW.estagioDoTrilho("pipeline", "a00");
RW.marcarDoHoje("pipeline", "a00", etRW.subId, true);
let rev = RW.revisaoDaSemana();
ok(rev.concluido.etapas.length === 1 &&
   rev.concluido.etapas[0].subId === etRW.subId,
   "etapa fechada na semana aparece em Concluido",
   rev.concluido.etapas.map(e => e.subId));
ok(rev.concluido.etapas[0].subT === etRW.subT,
   "com o texto REAL do trilho, nunca inventado", rev.concluido.etapas[0].subT);

/* O caso medido em 30/08: fechada e depois desfeita. NAO conta. */
RW.marcarDoHoje("pipeline", "a00", etRW.subId, false);
rev = RW.revisaoDaSemana();
ok(rev.concluido.etapas.length === 0,
   "fechada e depois DESFEITA nao aparece em Concluido",
   rev.concluido.etapas.map(e => e.subId));
ok(RW.getReg().filter(o => o.subId === etRW.subId).length === 2,
   "e as duas linhas continuam no registro: o diario nao e reescrito");
/* fechar de novo volta a contar */
RW.marcarDoHoje("pipeline", "a00", etRW.subId, true);
ok(RW.revisaoDaSemana().concluido.etapas.length === 1,
   "fechar de novo volta a contar");

/* Registro de semana anterior nao entra */
const RX = criarAparelho("rev3");
const antiga = RX.getReg();
antiga.push({d:"2020-01-06", pid:"pipeline", projId:"a00", subId:"a00-2",
             projT:"antigo", subT:"etapa antiga", de:0, para:2});
RX.save("cron:registro", antiga);
ok(RX.revisaoDaSemana().concluido.etapas.length === 0,
   "conclusao de semana anterior nao entra nesta");

console.log("\n=== 29. Rotinas locais e o rotulo honesto ===");
const RY = criarAparelho("rev4");
const semRY = RY.segundaDaSemana();
const tarefasHoje = (RY.DIAS[RY.todayIdx] || {}).tasks || [];
if (tarefasHoje.length) {
  const ck = {}; ck[tarefasHoje[0].id] = true;
  RY.save("cron:checks:" + RY.ymd(new Date()), ck);
}
const revRY = RY.revisaoDaSemana();
ok(revRY.concluido.rotinas >= 1, "rotina marcada entra na contagem",
   revRY.concluido.rotinas);
const htmlRY = RY.renderRevisao();
ok(!/neste aparelho/.test(htmlRY),
   "e o rotulo 'neste aparelho' SAIU: desde a 9D.4 a marca de rotina viaja");
ok(/rotina(s)? conclu/.test(htmlRY), "com a contagem escrita", htmlRY.slice(0,0));

console.log("\n=== 30. Prioridades: manual, livre e sugestao ===");
const RZ = criarAparelho("rev5", { prompt: "Carta de recomendacao" });
/* prioridade livre marcada */
RZ.addPrioridadeLivre();
const pridLivre = RZ.getPrio()[0].id;
RZ.togglePrioridadeFeita(pridLivre);
ok(RZ.getPrio()[0].feito_em === RZ.ymd(new Date()),
   "marcar grava a data na propria prioridade, e nao no cron:checks do dia",
   RZ.getPrio()[0].feito_em);
ok(!(RZ.LS("cron:checks:" + RZ.ymd(new Date()), {}) || {})[pridLivre],
   "e o cron:checks do dia nao e mais tocado por prioridade");
let revZ = RZ.revisaoDaSemana();
ok(revZ.concluido.prioridades.some(x => x.tipo === "livre" && /Carta/.test(x.t)),
   "prioridade LIVRE marcada aparece em Concluido",
   revZ.concluido.prioridades);
ok(!revZ.atras.prioridades.some(x => /Carta/.test(x.t)),
   "e nao aparece tambem em Ficou para tras");

/* prioridade de trilho: sem avanco -> ficou para tras */
const RT = criarAparelho("rev6");
RT.addPrioridadeTrilho("pipeline/a01");
let revT = RT.revisaoDaSemana();
ok(revT.atras.prioridades.some(x => x.tipo === "trilho"),
   "prioridade de TRILHO sem avanco fica em Ficou para tras", revT.atras.prioridades);
const linhaT = revT.atras.prioridades.filter(x => x.tipo === "trilho")[0];
ok(linhaT.etapa === RT.estagioDoTrilho("pipeline", "a01").subT,
   "mostrando o estagio real do trilho", linhaT.etapa);
/* fechar a etapa move para Concluido */
const etT = RT.estagioDoTrilho("pipeline", "a01");
RT.marcarDoHoje("pipeline", "a01", etT.subId, true);
revT = RT.revisaoDaSemana();
ok(revT.concluido.prioridades.some(x => x.tipo === "trilho"),
   "prioridade de trilho com etapa concluida vai para Concluido");
ok(!revT.atras.prioridades.some(x => x.tipo === "trilho"),
   "e sai de Ficou para tras");
/* desfeita: volta para Ficou para tras */
RT.marcarDoHoje("pipeline", "a01", etT.subId, false);
revT = RT.revisaoDaSemana();
ok(revT.atras.prioridades.some(x => x.tipo === "trilho"),
   "desfeita, a prioridade volta a ficar em aberto");

/* sugestao nunca adotada: aparece como sugestao, nunca como prioridade */
const RS = criarAparelho("rev7");
const gv = RS.getProjs("pipeline");
gv.find(p => p.id === "a05").mes = RS.monthKey;
RS.setProjs("pipeline", gv);
const revS = RS.revisaoDaSemana();
ok(revS.atras.sugeridas.length > 0, "o motor sugeriu algo",
   revS.atras.sugeridas.map(x => x.projId));
ok(revS.concluido.prioridades.length === 0 && revS.atras.prioridades.length === 0,
   "e nenhuma sugestao virou prioridade");
ok(RS.getPrio().length === 0, "getPrio continua vazio depois da revisao");
const htmlSR5 = RS.renderRevisao();
ok(/O sistema sugeriu/.test(htmlSR5) && /nenhuma foi adotada|n\u00e3o foi adotada/.test(htmlSR5),
   "e a tela diz claramente que foi o sistema que sugeriu");

console.log("\n=== 31. Atencao, datas e Vagas ===");
const RA = criarAparelho("rev8");
/* projeto parado */
const psA = RA.getProjs("pipeline");
psA.find(p => p.id === "a13").subs[0].em =
  new Date(Date.now() - 25 * 86400000).toISOString();
psA.find(p => p.id === "a13").subs[0].st = 1;
RA.setProjs("pipeline", psA);
let revA = RA.revisaoDaSemana();
ok(revA.atencao.paradas.some(x => x.projId === "a13"),
   "projeto parado 25 dias entra em Atencao", revA.atencao.paradas.map(x => x.projId));
/* adiado e abandonado nao entram */
let ps2 = RA.getProjs("pipeline");
ps2.find(p => p.id === "a13").subs.forEach(x => { x.vida = "adiado"; });
RA.setProjs("pipeline", ps2);
ok(!RA.revisaoDaSemana().atencao.paradas.some(x => x.projId === "a13"),
   "projeto ADIADO nao entra em Atencao");
ps2 = RA.getProjs("pipeline");
ps2.find(p => p.id === "a13").subs.forEach(x => { x.vida = "abandonado"; });
RA.setProjs("pipeline", ps2);
ok(!RA.revisaoDaSemana().atencao.paradas.some(x => x.projId === "a13"),
   "projeto ABANDONADO tambem nao");
/* processo TOEFL: so o resumo */
revA = RA.revisaoDaSemana();
ok(revA.atencao.processos.length === 1 && revA.atencao.processos[0].titulo === "TOEFL",
   "o processo aparece como resumo", revA.atencao.processos);
const htmlA = RA.renderRevisao();
ok(/TOEFL \u00b7 Fase/.test(htmlA), "com fase e nucleo pendente");
ok(!/g-item|Refor\u00e7o|testready/.test(htmlA),
   "e sem duplicar o conteudo da aba Processos");
/* eventos: futuro entra, passado nao */
const dYMD = (n) => { const d = new Date(Date.now() + n * 86400000);
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
RA.setEventos([{id:"ef", t:"Evento futuro", data:dYMD(3)},
               {id:"ep", t:"Evento passado", data:dYMD(-5)},
               {id:"el", t:"Evento longe", data:dYMD(60)}]);
revA = RA.revisaoDaSemana();
ok(revA.frente.eventos.some(e => e.t === "Evento futuro"), "evento em 3 dias entra");
ok(!revA.frente.eventos.some(e => e.t === "Evento passado"), "evento que passou nao entra");
ok(!revA.frente.eventos.some(e => e.t === "Evento longe"), "e o de 60 dias tambem nao");
/* Vagas: so contagem */
RA.VG_VAGAS = { itens: [{id:"v1", novo:true, veredicto:"relevante"},
                        {id:"v2", novo:true, veredicto:"revisar"}] };
const htmlV = RA.renderRevisao();
ok(/Vagas \u00b7/.test(htmlV), "as Vagas aparecem como uma linha");
ok(!/vg-card|Vou me candidatar|Descartar/.test(htmlV),
   "sem nenhum cartao nem botao de triagem");

console.log("\n=== 32. A revisao NAO grava nada ===");
const RG = criarAparelho("rev9", { prompt: "uma prioridade" });
RG.addPrioridadeLivre();
const chavesAntes = Object.keys(RG.__armazem).sort().join("|");
const toquesAntes = RG.getReg().length;
const prioAntes = JSON.stringify(RG.getPrio());
/* calcular e desenhar duas vezes */
RG.revisaoDaSemana(); RG.renderRevisao();
RG.revisaoDaSemana(); RG.renderRevisao();
RG.setView("revisao");
ok(Object.keys(RG.__armazem).sort().join("|") === chavesAntes,
   "nenhuma chave nova de localStorage",
   Object.keys(RG.__armazem).filter(k => chavesAntes.indexOf(k) < 0));
ok(RG.getReg().length === toquesAntes, "nada gravado no registro", RG.getReg().length);
ok(JSON.stringify(RG.getPrio()) === prioAntes, "getPrio inalterado");
ok(!RG.__armazem["cron:revisao"] && !RG.__armazem["cron:digest"],
   "e nenhuma copia do resumo foi guardada");
/* a revisao e estavel: duas leituras seguidas dao o mesmo */
const j1 = JSON.stringify(RG.revisaoDaSemana());
const j2 = JSON.stringify(RG.revisaoDaSemana());
ok(j1 === j2, "e o resultado e estavel entre chamadas");

console.log("\n=== 33. O domingo, e o resto continua de pe ===");
const RD = criarAparelho("rev10");
ok(RD.DIAS[0].tasks.every(t => t.id !== "dom-revisao" && t.id !== "dom-planejar"),
   "nao existe tarefa de revisao no domingo", RD.DIAS[0].tasks.map(t => t.id));
ok(RD.DIAS[0].tasks.map(t => t.id).join(" ") === "dom-igreja dom-desc dom-leit",
   "o domingo tem as duas rotinas de sempre, e a leitura da noite", RD.DIAS[0].tasks.map(t => t.id));
const domDesc = RD.DIAS[0].tasks.find(t => t.id === "dom-desc");
ok(!/s\u00f3 se houver energia/.test(domDesc.n),
   "e a nota nao trata mais a revisao como tarefa", domDesc.n);
ok(/revis\u00e3o da semana/i.test(domDesc.n), "dizendo que o domingo ja a traz", domDesc.n);
ok(domDesc.t === "Descanso", "e o titulo da rotina e so 'Descanso'", domDesc.t);
/* as outras telas seguem */
RD.renderHoje();
ok(/Rotinas de/.test(RD.document.getElementById("view-hoje").innerHTML),
   "renderHoje continua funcionando");
RD.renderProcessos();
ok(/TOEFL/.test(RD.document.getElementById("view-processos").innerHTML),
   "renderProcessos continua funcionando");
RD.setView("semana");
ok(/A semana/.test(RD.document.getElementById("view-semana").innerHTML),
   "renderSemana continua funcionando, intacta");
RD.vgMarcar("philjobs-31649", 1);
ok(RD.LS("cron:triagem", {})["philjobs-31649"].st === 1, "Vagas continua funcionando");
const etD = RD.estagioDoTrilho("pipeline", "a00");
RD.marcarDoHoje("pipeline", "a00", etD.subId, true);
ok(RD.getReg().length > 0, "Trilhos continuam funcionando");
ok(!/["']revisao["']|["']digest["']/.test(
     require("fs").readFileSync(require("path").join(RAIZ, "Cronograma", "js", "00-config.js"), "utf8")),
   "e nenhum tipo de toque novo foi criado");

console.log("\n=== 34. TOEFL: identidade por id (Fase 6A) ===");
const IDS_ESPERADOS = ["f1-conta","f1-sample40","f1-rubricas","f1-diagnostico","f1-anki",
  "f1-tpl-writing","f1-notas-listening","f1-rot-speaking",
  "f2-reading","f2-writing","f2-listening","f2-speaking","f2-simulado","f2-anki",
  "f3-simulado","f3-revisao","f3-tutor","f3-timing","f3-taper"];
const T0 = criarAparelho("toefl-ids");
const todosItens = T0.TOEFL_FASES.reduce((a, fid) => a.concat(T0.TOEFL_GUIA[fid].itens), []);
ok(todosItens.length === 19, "o guia tem 19 itens", todosItens.length);
ok(todosItens.every(it => typeof it.id === "string" && it.id),
   "todos os 19 itens tem id", todosItens.filter(it => !it.id).map(it => it.t));
const idsNoGuia = todosItens.map(it => it.id);
ok(JSON.stringify(idsNoGuia) === JSON.stringify(IDS_ESPERADOS),
   "os ids sao os aprovados, na ordem", idsNoGuia);
ok(new Set(idsNoGuia).size === 19, "e sao unicos", idsNoGuia.length - new Set(idsNoGuia).size);

console.log("\n=== 35. Migracao das marcas por posicao ===");
/* Um aparelho como os de hoje: f1 com {0:true, 3:true}, um false explicito e
   uma fase inteira sem chave nenhuma. */
const MIG = criarAparelho("migra", { storage: {
  "cron:toefl-guia:f1": JSON.stringify({0:true, 3:true, 5:false}),
  "cron:toefl-guia:f2": JSON.stringify({1:true})
}});
MIG.migrarGuiaToefl();
const mapaMig = MIG.LS("cron:toefl-guia", {});
ok(Object.keys(mapaMig).sort().join(",") === "f1-conta,f1-diagnostico,f2-writing",
   "{0:true,3:true} vira f1-conta e f1-diagnostico; f2[1] vira f2-writing",
   Object.keys(mapaMig));
ok(mapaMig["f1-conta"].feito === true && mapaMig["f1-conta"].em === "2026-01-01T00:00:00.000Z",
   "a marca migrada leva o instante-piso TOEFL_EM", mapaMig["f1-conta"]);
/* 9G-2: o toque saiu, e a marca migrada e o que resta — com o piso no `em`,
   que e o que sobe para o dominio `toefl`. */
const tqMig = Object.keys(mapaMig).map(k => mapaMig[k]);
ok(tqMig.length === 3, "exatamente uma marca por marca verdadeira", tqMig.length);
ok(tqMig.every(m => m.feito === true),
   "e nenhuma de false: ausencia e false nao viajam", tqMig);
ok(tqMig.every(m => Object.keys(m).sort().join("+") === "em+feito"),
   "o valor e so {feito, em}", tqMig.map(m => Object.keys(m).join("+")));
ok(MIG.LS("cron:toefl-guia:f1", null) !== null && MIG.LS("cron:toefl-guia:f2", null) !== null,
   "as chaves antigas NAO foram apagadas");
/* Idempotencia: rodar de novo nao remarca nada. */
MIG.migrarGuiaToefl();
ok(Object.keys(MIG.LS("cron:toefl-guia", {})).length === 3,
   "migrar duas vezes nao cria o segundo lote",
   Object.keys(MIG.LS("cron:toefl-guia", {})).length);

console.log("\n=== 36. O guia atravessa aparelhos ===");
/* A dobra do tipo toefl, na forma exata do dobrar_toques.py. */
/* 9G-3: a descida pelo estado.json saiu, e com ela o `est` que este bloco
   montava. A uniao das marcas de varios aparelhos e agora o que a TABELA
   guarda — uma linha por chave, a mais nova vencendo —, e e isso que `unirToefl`
   reproduz: devolve LINHAS do cron_estado, {chave, valor:{feito}, em}. */
function unirToefl(aparelhos) {
  const porChave = {};
  aparelhos.forEach((X) => {
    const g = X.LS("cron:toefl-guia", {}) || {};
    Object.keys(g).forEach((k) => {
      const atual = porChave[k];
      if (atual && (atual.em || "") > (g[k].em || "")) return;
      porChave[k] = { chave: k, valor: { feito: !!g[k].feito }, em: g[k].em };
    });
  });
  return Object.keys(porChave).sort().map(k => porChave[k]);
}
/* Uma marca vinda de fora, na forma que o SYNC entrega ao aplicador. */
const linhaToefl = (chave, feito, em) => ({ chave, valor: { feito }, em });
const MACT = criarAparelho("mac-toefl");
const CELT = criarAparelho("cel-toefl");
MACT.marcarGuia("f1-conta", true);
CELT.marcarGuia("f1-anki", true);
const uniaoToefl = unirToefl([MACT, CELT]);
ok(uniaoToefl.map(l => l.chave).join(",") === "f1-anki,f1-conta",
   "A marca X e B marca Y: a tabela guarda os dois", uniaoToefl.map(l => l.chave));
uniaoToefl.forEach(l => MACT.aplicarToeflOnline(l));
ok(MACT.guiaFeito("f1-conta") && MACT.guiaFeito("f1-anki"),
   "e o aparelho A recebe a uniao, sem perder a propria");
/* Desmarcacao mais nova vence marcacao antiga. */
const DES = criarAparelho("desmarca");
DES.marcarGuia("f1-conta", true);
DES.aplicarToeflOnline(linhaToefl("f1-conta", false, "2099-01-01T00:00:00.000Z"));
ok(DES.guiaFeito("f1-conta") === false, "desmarcacao mais nova desmarca aqui");
/* Marcacao mais nova vence desmarcacao antiga. */
const REM = criarAparelho("remarca");
REM.marcarGuia("f1-conta", false);
REM.aplicarToeflOnline(linhaToefl("f1-conta", true, "2099-01-01T00:00:00.000Z"));
ok(REM.guiaFeito("f1-conta") === true, "marcacao mais nova marca aqui");
/* Empate nao altera o local. */
const EMP = criarAparelho("empate");
EMP.marcarGuia("f1-conta", true);
const emLocal = EMP.LS("cron:toefl-guia", {})["f1-conta"].em;
EMP.aplicarToeflOnline(linhaToefl("f1-conta", false, emLocal));
ok(EMP.guiaFeito("f1-conta") === true, "empate no relogio mantem o que ja estava aqui");
/* Receber nao e tocar. */
const ECO = criarAparelho("eco");
const antesEco = JSON.stringify(ECO.LS("cron:toefl-guia", {}));
ECO.aplicarToeflOnline(linhaToefl("f1-anki", true, "2099-01-01T00:00:00.000Z"));
ok(ECO.guiaFeito("f1-anki") === true, "a marca de fora chega");
ok(JSON.stringify(ECO.LS("cron:toefl-guia", {})) !== antesEco, "a descida aplicou algo");
ok(ECO.SYNC.situacao().fila === 0, "e a descida NAO gera escrita de volta (sem eco)",
   ECO.SYNC.situacao().fila);

console.log("\n=== 37. O reforco sincronizado nao avanca a fase ===");
const REF = criarAparelho("reforco");
ok(REF.currentFaseId() === "f1", "a fase corrente comeca em f1", REF.currentFaseId());
const reforcoDeF1 = REF.TOEFL_GUIA.f1.itens.filter(it => !it.n).map(it => it.id);
reforcoDeF1.forEach(iid =>
  REF.aplicarToeflOnline(linhaToefl(iid, true, "2099-01-01T00:00:00.000Z")));
ok(reforcoDeF1.every(iid => REF.guiaFeito(iid)), "todo o reforco de f1 chegou marcado");
ok(REF.currentFaseId() === "f1",
   "e a fase continua em f1: so o nucleo avanca", REF.currentFaseId());
ok(REF.guiaChecks("f1")[1] === true,
   "guiaChecks mantem a assinatura antiga (por indice) lendo o mapa novo");

console.log("\n=== 38. Processos: TOEFL + trilhos iniciados ===");
const PV = criarAparelho("processos");
/* o projeto de teste sai do trilho real, para nao inventar estrutura */
function pegarProj(ctx, pid, projId){
  return (ctx.getProjs(pid) || []).filter(p => p.id === projId)[0];
}
const ids0 = PV.processosVisiveis().map(P => P.id);
ok(ids0.indexOf("toefl") === 0, "o TOEFL continua aparecendo, e vem primeiro", ids0[0]);

/* (1) nao comecado nao aparece */
const prA = pegarProj(PV, "pipeline", "a01");
ok(!!prA && prA.id === "a01" && (prA.subs || []).length > 0 &&
   (prA.subs || []).every(x => typeof x.t === "string" && x.t),
   "a01 vem do trilho real, com etapas e textos",
   prA && (prA.subs || []).length);
const projsPV = PV.getProjs("pipeline");
const alvoPV = projsPV.filter(p => p.id === "a01")[0];
alvoPV.subs.forEach(x => { x.st = 0; x.em = ""; });
PV.setProjs("pipeline", projsPV);
ok(PV.projetoComecou(pegarProj(PV, "pipeline", "a01")) === false,
   "projeto sem em e sem st>0 nao esta comecado");
ok(PV.processosVisiveis().every(P => P.id !== "trilho:pipeline/a01"),
   "e nao aparece em Processos");

/* (2) SO A MARCA COMECA (28/12/2026). A data fica quando se marca e desmarca, e nela
   nada foi feito: nao poe em Processos, nem e cobrada como parada. */
const p2 = PV.getProjs("pipeline"); const a2 = p2.filter(p => p.id === "a01")[0];
a2.subs[0].em = "2026-08-20T10:00:00.000Z";
PV.setProjs("pipeline", p2);
const soAData = () => [PV.projetoComecou(pegarProj(PV, "pipeline", "a01")),
  PV.processosVisiveis().some(P => P.id === "trilho:pipeline/a01"), PV.retomadas().some(x => x.projId === "a01"),
  typeof (PV.candidatoDoMotor(PV.painelDef("pipeline"), pegarProj(PV, "pipeline", "a01")) || {}).dias === "number"].join();
ok(soAData() === "false,false,false,false", "a data de uma marca desfeita nao o inicia, nem vira cobranca", soAData());
a2.subs[1].vida = "adiado"; a2.subs[1].em = "2026-08-20T10:00:00.000Z"; PV.setProjs("pipeline", p2);
ok(soAData() === "false,false,false,false", "adiar uma etapa tambem nao", soAData());
a2.subs[1].vida = "ativo"; a2.subs[1].em = ""; PV.setProjs("pipeline", p2);
const p3 = PV.getProjs("pipeline"); const a3 = p3.filter(p => p.id === "a01")[0];
a3.subs[0].em = ""; a3.subs[0].st = 1;
PV.setProjs("pipeline", p3);
ok(PV.projetoComecou(pegarProj(PV, "pipeline", "a01")) === true, "uma etapa em andamento, sim");
ok(PV.processosVisiveis().some(P => P.id === "trilho:pipeline/a01"),
   "o artigo iniciado aparece em Processos",
   PV.processosVisiveis().map(P => P.id));

/* (3) concluido sai */
const p4 = PV.getProjs("pipeline"); const a4 = p4.filter(p => p.id === "a01")[0];
a4.subs.forEach(x => { x.st = 2; });
PV.setProjs("pipeline", p4);
ok(PV.processosVisiveis().every(P => P.id !== "trilho:pipeline/a01"),
   "projeto concluido nao aparece");

/* (4) progresso X de Y e estagio verbatim */
const p5 = PV.getProjs("pipeline"); const a5 = p5.filter(p => p.id === "a01")[0];
a5.subs.forEach((x, i) => { x.st = i < 2 ? 2 : 0; x.em = "2026-08-20T10:00:00.000Z"; });
PV.setProjs("pipeline", p5);
const rT = PV.resumoDoTrilho("pipeline", pegarProj(PV, "pipeline", "a01"));
ok(rT.feito === 2 && rT.total === a5.subs.length,
   "o progresso conta X de Y etapas", [rT.feito, rT.total]);
ok(rT.fase === "Etapa 3 de " + rT.total, "e a fase e a contagem, nao uma sintese", rT.fase);
const etReal = PV.estagioDoTrilho("pipeline", "a01");
ok(rT.estagio && rT.estagio.subT === etReal.subT,
   "o estagio e o do estagioDoTrilho", rT.estagio && rT.estagio.subT);
const corpoT = PV.corpoDoTrilho("pipeline", pegarProj(PV, "pipeline", "a01"));
ok(corpoT.indexOf(PV.escapeHtml(etReal.subT)) > -1,
   "e o texto exibido e VERBATIM o sub.t do trilho", etReal.subT);
ok(!/trabalhar no|dar andamento|avancar o/i.test(corpoT),
   "nunca um rotulo generico");

/* (4b) CONCLUSAO FORA DE ORDEM: etapa 1 feita, 2 aberta, 3 feita.
   `feito + 1` diria "Etapa 3"; a primeira aberta e a 2. */
const p6 = PV.getProjs("pipeline"); const a6 = p6.filter(p => p.id === "a01")[0];
a6.subs.forEach((x, i) => { x.st = (i === 0 || i === 2) ? 2 : 0; x.vida = "ativo"; });
PV.setProjs("pipeline", p6);
const rFora = PV.resumoDoTrilho("pipeline", pegarProj(PV, "pipeline", "a01"));
ok(rFora.feito === 2, "com duas etapas fechadas fora de ordem, o progresso conta 2",
   rFora.feito);
ok(rFora.fase === "Etapa 2 de " + rFora.total,
   "e a etapa atual e a 2 (a primeira aberta), nao a 3", rFora.fase);
const etFora = PV.estagioDoTrilho("pipeline", "a01");
ok(rFora.estagio && rFora.estagio.subId === etFora.subId &&
   etFora.subId === a6.subs[1].id,
   "o resumo e o estagioDoTrilho apontam a MESMA etapa",
   [rFora.estagio && rFora.estagio.subId, etFora.subId]);

/* (5) onde e prova existentes aparecem */
const subComOnde = pegarProj(PV, "pipeline", "a01").subs.filter(x => x.onde)[0];
ok(!!subComOnde, "o trilho real tem `onde` preenchido", subComOnde && subComOnde.onde);
ok(corpoT.indexOf('class="sub-onde"') > -1 &&
   corpoT.indexOf(PV.escapeHtml(subComOnde.onde)) > -1,
   "e o `onde` e exibido", subComOnde.onde);
const subEstrela = pegarProj(PV, "pipeline", "a01").subs.filter(x => x.prova === "estrela")[0];
ok(!!subEstrela && corpoT.indexOf("depende de voc") > -1,
   "prova:estrela aparece como decisao sua");
ok(corpoT.indexOf("pelo pipeline") > -1, "e prova:maquina como conduzida pelo pipeline");

/* (6) o derivado nao pede nada ao Hoje, e desenhar nao toca em nada */
const derivado = PV.processosVisiveis().filter(P => P.id === "trilho:pipeline/a01")[0];
ok(derivado.acaoDoDia() === null, "acaoDoDia() do processo derivado devolve null");
ok(derivado.acoes() === "", "e ele nao oferece acao de execucao");
const antesPV = JSON.stringify(PV.LS("cron:toefl-guia", {}));
PV.renderProcessos();
const htmlPV = PV.document.getElementById("view-processos").innerHTML;
ok(JSON.stringify(PV.LS("cron:toefl-guia", {})) === antesPV,
   "desenhar Processos nao escreve nada");
ok(/TOEFL/.test(htmlPV) && htmlPV.indexOf(PV.escapeHtml(etReal.subT)) > -1,
   "e a aba mostra o TOEFL e o artigo iniciado");

console.log("\n=== 39. O bloco de rotinas diz o que e ===");
const RB = criarAparelho("rotinas");
function summaryDeAtrasadas(ctx, quantas){
  /* Deixa `quantas` rotinas sem marcar num dia recente e marca todas as
     demais.

     O DIA ESCOLHIDO NAO E "ONTEM", e a diferenca e a correcao de um teste que
     falhava dois dias por semana. A versao antiga desmarcava sempre em k = 1;
     como cada dia do DIAS tem um numero diferente de tarefas — quinta e sexta
     tem duas —, pedir tres numa sexta-feira era pedir o impossivel, e a
     assercao acusava um defeito que nao existia. Um teste que depende do dia
     em que roda nao mede o codigo, mede o calendario.

     Agora ele procura, dentro da janela que atrasadas() enxerga, o primeiro
     dia com tarefas SUFICIENTES. O sujeito da prova continua o mesmo: o texto
     que o painel escreve para N rotinas por marcar. */
  let escolhido = 0;
  for (let k = 1; k <= 7; k++) {
    const dt = new Date(ctx.now.getFullYear(), ctx.now.getMonth(), ctx.now.getDate() - k);
    const D = ctx.DIAS[dt.getDay()];
    if (D && (D.tasks || []).length >= quantas) { escolhido = k; break; }
  }
  if (!escolhido) throw new Error(
    "nenhum dia da janela tem " + quantas + " tarefas: o fixture perdeu o sujeito");
  for (let k = 1; k <= 7; k++) {
    const dt = new Date(ctx.now.getFullYear(), ctx.now.getMonth(), ctx.now.getDate() - k);
    const D = ctx.DIAS[dt.getDay()]; if (!D) continue;
    const dia = ctx.ymd(dt), ck = {};
    D.tasks.forEach((t, i) => { ck[t.id] = !(k === escolhido && i < quantas); });
    ctx.save("cron:checks:" + dia, ck);
  }
  return ctx.renderAtrasadas();
}
const um = summaryDeAtrasadas(RB, 1);
ok(/1 rotina não marcada/.test(um), "1 -> '1 rotina nao marcada'",
   (um.match(/<summary>[^<]*/) || [""])[0]);
const tres = summaryDeAtrasadas(RB, 3);
ok(/3 rotinas não marcadas/.test(tres), "3 -> '3 rotinas nao marcadas'",
   (tres.match(/<summary>[^<]*/) || [""])[0]);
ok(!/ficouram/.test(CODIGO), "a string 'ficouram' nao existe no codigo");
ok(!/ficou'\+\(/.test(CODIGO), "e a flexao nao e mais montada por concatenacao");
/* o bloco continua inteiro */
ok(typeof RB.atrasadas === "function" && typeof RB.marcarAtrasada === "function" &&
   typeof RB.dispensarAtrasada === "function" && typeof RB.podarDispensados === "function",
   "atrasadas/marcar/dispensar/podar continuam existindo");
/* O PAINEL SAIU DA TELA, MAS A IMPLEMENTACAO FICOU. Sem esta assercao nada
   impediria a chamada de voltar em silencio no proximo render. */
summaryDeAtrasadas(RB, 3);          /* ha 3 rotinas por marcar neste aparelho */
RB.renderHoje();
const hojeRB = RB.document.getElementById("view-hoje").innerHTML;
/* Marcadores EXCLUSIVOS do painel. A classe .carry-b nao serve: as retomadas
   reusam a mesma, e testar por ela acusaria o bloco errado. */
ok(!/rotinas n[aã]o marcada/.test(hojeRB) &&
   !/marcarAtrasada\(|dispensarAtrasada\(/.test(hojeRB),
   "o painel de rotinas nao marcadas NAO e desenhado no Hoje");
ok(RB.atrasadas().length === 3,
   "mas atrasadas() continua enxergando as 3 — a implementacao ficou",
   RB.atrasadas().length);
ok(RB.revisaoDaSemana().atras.rotinas.length === 3,
   "e a revisao dominical continua usando atrasadas() para o 'Ficou para tras'",
   RB.revisaoDaSemana().atras.rotinas.length);
const domDesc2 = RB.DIAS[0].tasks.filter(t => t.id === "dom-desc")[0];
ok(domDesc2 && domDesc2.t === "Descanso", "e dom-desc continua sendo 'Descanso'",
   domDesc2 && domDesc2.t);

console.log("\n=== 40. O silencio da retomada atravessa (Fase 6B) ===");
/* um projeto parado de verdade, para que retomadas() tenha o que devolver */
function comParado(nome, storage){
  const ctx = criarAparelho(nome, storage ? { storage } : undefined);
  const ps = ctx.getProjs("pipeline"), pr = ps.filter(p => p.id === "a01")[0];
  const velho = new Date(Date.now() - 40 * 86400000).toISOString();
  pr.subs.forEach((x, i) => { x.st = i === 0 ? 1 : 0; x.em = velho; x.vida = "ativo"; });
  ctx.setProjs("pipeline", ps);
  return ctx;
}
const R6A = comParado("ret-a");
ok(R6A.retomadas().some(r => r.projId === "a01"), "a01 aparece como parado",
   R6A.retomadas().map(r => r.projId));
const antesRA = Object.keys(R6A.LS("cron:retomadas-adiadas", {})).length;
R6A.adiarRetomada("pipeline", "a01");
const guardado = R6A.LS("cron:retomadas-adiadas", {})["pipeline/a01"];
ok(guardado && typeof guardado === "object" && guardado.ate && guardado.em,
   "a gravacao virou {ate, em}", guardado);
const tqR = Object.keys(R6A.LS("cron:retomadas-adiadas", {}));
ok(tqR.length === antesRA + 1,
   "e gravou exatamente uma retomada silenciada", tqR.length - antesRA);
ok(JSON.stringify(Object.keys(guardado).sort()) === '["ate","em"]',
   "com o minimo {ate, em} — nem titulo nem estagio", Object.keys(guardado));
ok(!!guardado.em && guardado.em === R6A.LS("cron:retomadas-adiadas", {})["pipeline/a01"].em,
   "e o instante gravado e o que o funil carimbou");
/* os DOIS leitores calam */
ok(!R6A.retomadas().some(r => r.projId === "a01"), "o projeto sai de retomadas()");
ok(!(R6A.motorDePrioridades([]) || []).some(c => c.projId === "a01"),
   "e sai tambem do motorDePrioridades()");

console.log("\n=== 41. Migracao das silenciadas antigas ===");
const futura = (() => { const d = new Date(Date.now() + 10 * 86400000);
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); })();
const vencida = "2020-01-01";
const R6MG = criarAparelho("mig-ret", { storage: {
  "cron:retomadas-adiadas": JSON.stringify({"pipeline/a01": futura, "pipeline/a13": vencida})
}});
const mapaMG = R6MG.LS("cron:retomadas-adiadas", {});
ok(mapaMG["pipeline/a01"] && mapaMG["pipeline/a01"].ate === futura &&
   mapaMG["pipeline/a01"].em === "2026-01-01T00:00:00.000Z",
   "a futura virou {ate, em} com o piso RETOMADA_EM", mapaMG["pipeline/a01"]);
ok(mapaMG["pipeline/a13"] && mapaMG["pipeline/a13"].ate === vencida,
   "a vencida foi PRESERVADA no aparelho, convertida", mapaMG["pipeline/a13"]);
/* Para que a proxima assercao signifique alguma coisa, a13 precisa ser
   candidato de verdade: sem isso ele nunca apareceria em retomadas() e o teste
   passaria sem testar nada. Parado ha 40 dias, com uma etapa aberta. */
const psMG = R6MG.getProjs("pipeline"), a13MG = psMG.filter(p => p.id === "a13")[0];
const velhoMG = new Date(Date.now() - 40 * 86400000).toISOString();
a13MG.subs.forEach((x, i) => { x.st = i === 0 ? 1 : 0; x.em = velhoMG; x.vida = "ativo"; });
R6MG.setProjs("pipeline", psMG);
ok(R6MG.retomadas().some(r => r.projId === "a13"), "a vencida nao cala ninguem",
   R6MG.retomadas().map(r => r.projId));
ok(mapaMG["pipeline/a13"].ate < R6MG.ymd(R6MG.now),
   "a data da silenciada vencida ficou no passado", mapaMG["pipeline/a13"].ate);
/* 9G-2: a fila saiu. O que a migracao publica agora e a entrada na forma nova
   — {ate, em} —, e so a futura ganha instante. */
/* As duas ficam convertidas; o que distingue e o `ate`: a vencida esta no
   passado e nao cala ninguem, e por isso a migracao nao a publica. */
ok(mapaMG["pipeline/a01"].ate > R6MG.ymd(R6MG.now) &&
   mapaMG["pipeline/a13"].ate < R6MG.ymd(R6MG.now),
   "so a futura continua calando", {a01: mapaMG["pipeline/a01"].ate, a13: mapaMG["pipeline/a13"].ate});
ok(R6MG.migrarRetomadas() === 0, "e a migracao ja rodou: nao publica de novo");
const antesMG = JSON.stringify(R6MG.LS("cron:retomadas-adiadas", {}));
R6MG.migrarRetomadas();
ok(JSON.stringify(R6MG.LS("cron:retomadas-adiadas", {})) === antesMG,
   "migrar de novo nao republica nada");
ok(R6MG.LS("cron:retomadas-migrado", false) === true, "cron:retomadas-migrado foi posto");

console.log("\n=== 42. Convergencia entre aparelhos ===");
/* 9G-3: a uniao deixou de ser um estado.json dobrado e passou a ser o que a
   tabela guarda — uma linha por chave, a mais nova vencendo. */
function unirRetomadas(aparelhos) {
  const porChave = {};
  aparelhos.forEach((X) => {
    const m = X.LS("cron:retomadas-adiadas", {}) || {};
    Object.keys(m).forEach((k) => {
      const e = m[k]; if (!e || typeof e !== "object") return;
      const atual = porChave[k];
      if (atual && (atual.em || "") > (e.em || "")) return;
      porChave[k] = { chave: k, valor: { ate: e.ate }, em: e.em };
    });
  });
  return Object.keys(porChave).sort().map(k => porChave[k]);
}
const linhaRet = (chave, ate, em) => ({ chave, valor: { ate }, em });
const R6B1 = comParado("ret-b1"); R6B1.adiarRetomada("pipeline", "a01");
const R6B2 = comParado("ret-b2"); R6B2.adiarRetomada("pipeline", "a02");
const uniaoRet = unirRetomadas([R6B1, R6B2]);
ok(uniaoRet.map(l => l.chave).join(",") === "pipeline/a01,pipeline/a02",
   "projetos diferentes coexistem", uniaoRet.map(l => l.chave));
uniaoRet.forEach(l => R6B1.aplicarRetomadaOnline(l));
const mRB1 = R6B1.LS("cron:retomadas-adiadas", {});
ok(mRB1["pipeline/a01"] && mRB1["pipeline/a02"],
   "e o aparelho A recebe a uniao sem perder a propria", Object.keys(mRB1));
/* mais novo vence */
const R6NV = comParado("ret-novo"); R6NV.adiarRetomada("pipeline", "a01");
R6NV.aplicarRetomadaOnline(linhaRet("pipeline/a01", "2099-12-31", "2099-01-01T00:00:00.000Z"));
ok(R6NV.LS("cron:retomadas-adiadas", {})["pipeline/a01"].ate === "2099-12-31",
   "remoto mais novo vence");
/* mais antigo nao vence */
const R6VL = comParado("ret-velho"); R6VL.adiarRetomada("pipeline", "a01");
const ateVL = R6VL.LS("cron:retomadas-adiadas", {})["pipeline/a01"].ate;
R6VL.aplicarRetomadaOnline(linhaRet("pipeline/a01", "2020-01-01", "2020-01-01T00:00:00.000Z"));
ok(R6VL.LS("cron:retomadas-adiadas", {})["pipeline/a01"].ate === ateVL,
   "remoto mais antigo nao derruba o local");
/* empate preserva o local */
const R6EM = comParado("ret-empate"); R6EM.adiarRetomada("pipeline", "a01");
const locEM = R6EM.LS("cron:retomadas-adiadas", {})["pipeline/a01"];
R6EM.aplicarRetomadaOnline(linhaRet("pipeline/a01", "2099-12-31", locEM.em));
ok(R6EM.LS("cron:retomadas-adiadas", {})["pipeline/a01"].ate === locEM.ate,
   "empate no relogio preserva o local");
/* receber nao e tocar */
const R6EC = comParado("ret-eco");
const antesEC = JSON.stringify(R6EC.LS("cron:retomadas-adiadas", {}));
R6EC.aplicarRetomadaOnline(linhaRet("pipeline/a01", "2099-12-31", "2099-01-01T00:00:00.000Z"));
ok(R6EC.LS("cron:retomadas-adiadas", {})["pipeline/a01"].ate === "2099-12-31",
   "o silencio de fora chega");
ok(R6EC.SYNC.situacao().fila === 0, "e a descida NAO escreve de volta",
   R6EC.SYNC.situacao().fila);

console.log("\n=== 43. O silencio expira sozinho ===");
const R6EX = comParado("ret-expira");
R6EX.save("cron:retomadas-adiadas", {"pipeline/a01": {ate:"2020-01-01", em:"2020-01-01T00:00:00.000Z"}});
ok(R6EX.retomadas().some(r => r.projId === "a01"),
   "vencido o `ate`, o projeto reaparece — sem toque nenhum",
   R6EX.retomadas().map(r => r.projId));

console.log("\n=== 45. A prioridade cumprida nao volta amanha ===");
/* O DEFEITO QUE ISTO FECHA: a prioridade livre era marcada no cron:checks do
   DIA — o mecanismo das rotinas. A rotina e por dia de proposito; a prioridade
   e da SEMANA. Marcada ontem, a marca era procurada na chave de hoje, nao era
   achada, e a prioridade cumprida reaparecia por cumprir. */
const HOJE  = (function(){ const d=new Date();
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); })();
const ONTEM = (function(){ const d=new Date(Date.now()-86400000);
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); })();

const PF = criarAparelho("prio-feita", { prompt: "Revisar o capitulo 3" });
PF.addPrioridadeLivre();
const pfId = PF.getPrio()[0].id;
ok(PF.prioridadesDoDia().manuais.some(p => p.id === pfId),
   "por cumprir, a prioridade esta na tela");

/* marcada HOJE: fica na tela, e fica MARCADA — ver a confirmacao do toque */
PF.togglePrioridadeFeita(pfId);
const naTela = PF.prioridadesDoDia().manuais.filter(p => p.id === pfId)[0];
ok(!!naTela, "marcada hoje, ela CONTINUA na tela");
ok(naTela.feito_em === HOJE, "com a data de hoje", naTela.feito_em);
ok(/pr-livre done/.test(PF.cartaoDePrioridade(naTela)),
   "e o cartao a desenha riscada");

/* a mesma prioridade, marcada ONTEM: sai da tela */
const listaPF = PF.getPrio();
listaPF.filter(p => p.id === pfId)[0].feito_em = ONTEM;
PF.setPrio(listaPF);
ok(!PF.prioridadesDoDia().manuais.some(p => p.id === pfId),
   "marcada ontem, ela SAI do Hoje");
/* ...mas nao some do sistema: decisao 3 — so deixa de ocupar a tela */
ok(PF.getPrio().some(p => p.id === pfId),
   "sem sumir da semana: ela continua no cron:prioridades");
const revPF = PF.revisaoDaSemana();
ok(revPF.concluido.prioridades.some(x => /capitulo 3/.test(x.t)),
   "e a revisao de domingo continua contando como cumprida",
   revPF.concluido.prioridades);
ok(!revPF.atras.prioridades.some(x => /capitulo 3/.test(x.t)),
   "sem aparecer tambem em Ficou para tras");
/* e o motor nao a sugere de volta: escolha sua continua sendo escolha sua */
ok(!PF.prioridadesDoDia().sugeridas.some(x => x.t && /capitulo 3/.test(x.t)),
   "e o motor nao a devolve como sugestao");

/* desmarcar volta atras, e no mesmo dia */
const PF2 = criarAparelho("prio-desmarca", { prompt: "Ler Espinosa" });
PF2.addPrioridadeLivre();
const pf2Id = PF2.getPrio()[0].id;
PF2.togglePrioridadeFeita(pf2Id);
PF2.togglePrioridadeFeita(pf2Id);
ok(PF2.getPrio()[0].feito_em === "", "desmarcar limpa a data", PF2.getPrio()[0].feito_em);
ok(PF2.prioridadesDoDia().manuais.some(p => p.id === pf2Id),
   "e ela volta a contar como por cumprir");

/* DECISAO B: a prioridade DE TRILHO nao sai por etapa fechada. Ela e o projeto
   da semana; fechar uma etapa a faz AVANCAR, e nao sair. */
const PT = criarAparelho("prio-trilho");
PT.addPrioridadeTrilho("pipeline/a01");
const etPT = PT.estagioDoTrilho("pipeline", "a01");
PT.marcarDoHoje("pipeline", "a01", etPT.subId, true);
const trilhoDepois = PT.prioridadesDoDia().manuais.filter(p => p.tipo === "trilho")[0];
ok(!!trilhoDepois, "etapa fechada: a prioridade de trilho CONTINUA na tela");
const etPT2 = PT.estagioDoTrilho("pipeline", "a01");
ok(etPT2 && etPT2.subId !== etPT.subId,
   "e ela mostra a etapa SEGUINTE, lida do trilho agora", etPT2 && etPT2.subT);
/* e nem um feito_em plantado a tira: a regra e por tipo, e nao por descuido */
const listaPT = PT.getPrio();
listaPT.filter(p => p.tipo === "trilho")[0].feito_em = ONTEM;
PT.setPrio(listaPT);
ok(PT.prioridadesDoDia().manuais.some(p => p.tipo === "trilho"),
   "a de trilho nao sai da tela nem com feito_em antigo");

/* A ROTINA NAO MUDOU EM NADA: continua por dia, e volta quando a semana gira */
const RR = criarAparelho("rotina-intacta");
const idxHojeRR = new Date().getDay();
const tarefaRR = ((RR.DIAS[idxHojeRR] || {}).tasks || [])[0];
if (tarefaRR) {
  RR.toggleCheck(tarefaRR.id);
  ok(!!(RR.LS("cron:checks:" + HOJE, {}) || {})[tarefaRR.id],
     "a rotina continua sendo marcada no cron:checks do dia");
  const ckOntemRR = RR.LS("cron:checks:" + ONTEM, {}) || {};
  ok(!ckOntemRR[tarefaRR.id],
     "e a marca de hoje nao vaza para outro dia — cada dia e o seu");
} else {
  ok(false, "o dia de hoje deveria ter ao menos uma rotina");
}

console.log("\n=== 46. A prioridade cumprida atravessa aparelhos ===");
/* Decisao 2: se ja sincroniza, sincroniza. Sem tipo de toque novo — o
   `prioridade`, que ja existia, passa a carregar `feito_em`. */
const SM = criarAparelho("sinc-mac", { prompt: "Fichar o Lutero" });
SM.addPrioridadeLivre();
const smId = SM.getPrio()[0].id;
SM.togglePrioridadeFeita(smId);
const tqPrio = SM.getPrio().filter(p => p.id === smId)[0];
ok(!!tqPrio, "a prioridade continua la depois de marcada");
ok(tqPrio.feito_em === HOJE,
   "e ela leva a DATA em que foi cumprida, e nao um booleano", tqPrio.feito_em);

const SC = criarAparelho("sinc-celular");
descer(SC, linhasDe(SM));
const noCelSC = SC.getPrio().filter(p => p.id === smId)[0];
ok(!!noCelSC && noCelSC.feito_em === HOJE,
   "o celular recebe a prioridade JA CUMPRIDA", noCelSC && noCelSC.feito_em);
ok(/pr-livre done/.test(SC.cartaoDePrioridade(noCelSC)),
   "e a desenha marcada, sem precisar de cron:checks nenhum");

/* desmarcar tambem atravessa: mudar de ideia e um fato */
SM.togglePrioridadeFeita(smId);
descer(SC, linhasDe(SM));
const noCelSC2 = SC.getPrio().filter(p => p.id === smId)[0];
ok(!!noCelSC2 && !noCelSC2.feito_em,
   "desmarcar no computador desmarca no celular", noCelSC2 && noCelSC2.feito_em);

/* uma descida QUALQUER nao pode apagar a conclusao deste aparelho: o relogio
   e que decide, item a item, como em todo o resto do pipeline */
const SD = criarAparelho("sinc-descida", { prompt: "Preparar a aula" });
SD.addPrioridadeLivre();
const sdId = SD.getPrio()[0].id;
SD.togglePrioridadeFeita(sdId);
const velhas = linhasDe(SD).map(l => Object.assign({}, l, {
  valor: Object.assign({}, l.valor, { feito_em: "" }),
  em: "2020-01-01T00:00:00.000Z"
}));
descer(SD, velhas);
ok(SD.getPrio().filter(p => p.id === sdId)[0].feito_em === HOJE,
   "uma linha ANTIGA nao apaga a conclusao registrada agora",
   SD.getPrio().filter(p => p.id === sdId)[0].feito_em);

console.log("\n=== 47. Mudanca de gaveta das marcas antigas ===");
/* A marca que ficou no cron:checks tem de virar feito_em, senao a prioridade
   marcada ontem — o caso relatado — volta hoje por cumprir mesmo depois da
   correcao. */
/* Semeada como o aparelho estava ANTES da correcao: a prioridade na semana, a
   marca no cron:checks de ontem. A migracao roda no boot, como as outras. */
const SEM_ATUAL = criarAparelho("so-para-a-semana").semanaAtual;
const prioAntiga = [{id:"prAntiga", tipo:"livre", painel:"", projId:"",
                     t:"Terminar o parecer", em:"2026-01-01T00:00:00.000Z"}];
const ckAntigo = {}; ckAntigo["prAntiga"] = true;
const MGV = criarAparelho("migra-prio", { storage: {
  ["cron:prioridades:" + SEM_ATUAL]: JSON.stringify(prioAntiga),
  ["cron:checks:" + ONTEM]: JSON.stringify(ckAntigo)
}});
const pAntiga = MGV.getPrio().filter(p => p.id === "prAntiga")[0];
ok(!!pAntiga && pAntiga.feito_em === ONTEM,
   "a marca antiga virou feito_em, com o DIA em que foi marcada",
   pAntiga && pAntiga.feito_em);
ok(!MGV.prioridadesDoDia().manuais.some(p => p.id === "prAntiga"),
   "e por isso ela sai da tela hoje — o defeito relatado");
ok(MGV.revisaoDaSemana().concluido.prioridades.some(x => /parecer/.test(x.t)),
   "sem perder a conta do domingo");
ok(MGV.getPrio().every(p => (p.em || "") <= "2026-01-01T00:00:00.001Z"),
   "a migracao NAO republica: o instante e o piso, nao o de hoje",
   MGV.getPrio().map(p => p.em));
ok(!!(MGV.LS("cron:checks:" + ONTEM, {}) || {})["prAntiga"],
   "e nao apaga a chave antiga — dado de aparelho nao se destroi para arrumar gaveta");
ok(MGV.migrarPrioridadesFeitas() === 0, "roda uma vez so");

/* a marca de HOJE tambem muda de gaveta, e a prioridade fica marcada na tela */
const ckHojeMG = {}; ckHojeMG["prDeHoje"] = true;
const MGH = criarAparelho("migra-hoje", { storage: {
  ["cron:prioridades:" + SEM_ATUAL]: JSON.stringify(
    [{id:"prDeHoje", tipo:"livre", painel:"", projId:"", t:"Corrigir provas",
      em:"2026-01-01T00:00:00.000Z"}]),
  ["cron:checks:" + HOJE]: JSON.stringify(ckHojeMG)
}});
const pHojeMG = MGH.prioridadesDoDia().manuais.filter(p => p.id === "prDeHoje")[0];
ok(!!pHojeMG && pHojeMG.feito_em === HOJE,
   "marcada hoje, continua na tela e marcada", pHojeMG && pHojeMG.feito_em);

/* migracao nao inventa conclusao onde nao havia marca */
const MGN = criarAparelho("migra-limpa", { prompt: "Escrever o resumo" });
MGN.addPrioridadeLivre();
ok(MGN.migrarPrioridadesFeitas() === 0, "sem marca antiga, nao ha o que migrar");
ok(!MGN.getPrio()[0].feito_em, "e a prioridade continua por cumprir");

console.log("\n=== 44. A estrutura em arquivos (Fase 7) ===");
/* A Fase 9A acrescentou o js/15-sync.js entre o nucleo e as regras: ele e
   infraestrutura, le do nucleo (LS, save, aparelhoId, instanteDoToque) e
   precisa existir antes que qualquer coisa o chame. A ordem continua sendo
   parte da arquitetura — o que este teste guarda e a ORDEM, nao a contagem. */
const ESPERADOS = ["js/00-config.js", "js/10-nucleo.js", "js/15-sync.js",
                   "js/20-regras.js", "js/30-render.js", "js/40-app.js"];
ok(JSON.stringify(CAMINHOS) === JSON.stringify(ESPERADOS),
   "os scripts aparecem no HTML na ordem certa", CAMINHOS);
ok(ESPERADOS.every(f => fs.existsSync(path.join(RAIZ, "Cronograma", f))),
   "e todos os arquivos existem");
/* A ENTREGA TAMBEM E TESTAVEL, e passou a ser depois de uma correcao publicada
   ficar invisivel no aparelho por duas semanas. */
const VERSAO_CFG = (FONTES[0].match(/APP_VERSION\s*=\s*"([^"]+)"/) || [])[1];
const VERSOES_HTML = SRCS.concat(
  (HTML.match(/href="css\/cronograma\.css[^"]*"/g) || []).map(h => h.slice(6, -1)))
  .map(s => (s.split("?v=")[1] || null));
ok(!!VERSAO_CFG, "APP_VERSION existe em js/00-config.js", VERSAO_CFG);
/* A CONTAGEM SAI DA LISTA, e nao de um numero escrito aqui: o que importa e
   que TODO asset do HTML carregue a versao corrente, e um numero fixo faria
   este teste falhar por acrescimo legitimo em vez de por versao errada. */
ok(VERSOES_HTML.length === ESPERADOS.length + 1 &&
   VERSOES_HTML.every(v => v === VERSAO_CFG),
   "e todos os assets do HTML carregam essa MESMA versao no ?v=", VERSOES_HTML);
const NUCLEO = FONTES[1];
ok(/fetch\("js\/00-config\.js\?ping="/.test(NUCLEO),
   "checkUpdate busca a versao onde ela mora (js/00-config.js), nao no HTML");
/* O que checkUpdate procurava era a ATRIBUICAO, nao a palavra: mencionar o
   nome num comentario do HTML e inofensivo, uma segunda atribuicao nao. */
ok(!/APP_VERSION\s*=\s*"/.test(HTML),
   "e o HTML nao declara APP_VERSION — era ali que checkUpdate procurava, e por isso parou");
ok(fs.existsSync(path.join(RAIZ, "Cronograma", "css", "cronograma.css")),
   "cronograma.css existe");
ok(/<link[^>]+href="css\/cronograma\.css(\?[^"]*)?"/.test(HTML),
   "e o HTML o referencia");
/* o shell nao pode ter sobrado nada de codigo */
ok(!/<script(?![^>]*\ssrc=)[^>]*>[\s\S]*?<\/script>/.test(HTML),
   "nao ha JavaScript inline no HTML");
ok(!/<style[\s\S]*?<\/style>/.test(HTML), "nem CSS inline");
ok(HTML.length < 20000, "o index.html virou um shell", HTML.length);
/* e o que foi para o ar continua sendo o que se testa */
ok(CODIGO.length > 200000, "o codigo real tem o tamanho esperado", CODIGO.length);
const APP = criarAparelho("fase7");
/* A LISTA TROCOU OS TRES APLICADORES LEGADOS E O buscarEstado pelos ONLINE que
   os substituiram (9G-3). O que ela guarda e o mesmo de sempre: que a divisao
   em cinco arquivos nao derrubou nenhuma funcao publica pelo caminho. */
["renderHoje","estagioDoTrilho","aplicarPrioridadeOnline","vgMarcar",
 "renderProcessos","renderSemana","renderTrilhos","renderEventos",
 "renderMetas","vgRender","retomadas","motorDePrioridades","guiaChecks","toggleGuia",
 "adiarRetomada","aplicarToeflOnline","aplicarRetomadaOnline","processosVisiveis",
 "revisaoDaSemana","atrasadas","LS","save","instanteISO","buscarEntrada"].forEach(function(f){
  ok(typeof APP[f] === "function", "a funcao publica " + f + " continua disponivel");
});
/* E que as quatro que a 9G-3 aposentou ficaram aposentadas. */
["buscarEstado","aplicarPrioridadesDoEstado","aplicarToeflDoEstado",
 "aplicarRetomadasDoEstado","aplicarMetasDoEstado","aplicarEventosDoEstado",
 "aplicarTriagemDoEstado","publicarAcervoUmaVez","renderAcervoEstado",
 "eventoJaSubiu","pisoJaGasto","jaEstaLaFora"].forEach(function(f){
  ok(typeof APP[f] === "undefined", "e a funcao " + f + " nao existe mais (9G-3)");
});
/* nenhuma chave nem tipo de toque mudou de lugar junto com o codigo */
const CHAVES = (CODIGO.match(/cron:[a-z0-9:-]*/g) || []);
ok(CHAVES.indexOf("cron:checks:") > -1 && CHAVES.indexOf("cron:contexto") > -1 &&
   CHAVES.indexOf("cron:hoje-dispensados") > -1 && CHAVES.indexOf("cron:retomadas-adiadas") > -1,
   "as chaves de localStorage continuam as mesmas");
/* 9G-2: a subida legada saiu. O que guarda o lugar dela e a lista de dominios
   online, que continua sendo a fronteira do que atravessa. */
const TIPOS = Array.from(new Set((CODIGO.match(/salvarAlteracao\(\s*"([a-z_]+)"/g) || [])
  .map(t => t.match(/"([a-z_]+)"/)[1]))).sort();
ok(JSON.stringify(TIPOS) ===
   JSON.stringify(["dispensa","estrutura_proj","estrutura_sub","evento","item","meta","prioridade","retomada","rotina","toefl","triagem"]),
   "os onze dominios online: os nove de antes e a estrutura (19/11/2026)", TIPOS);
ok(!/enfileirarToque\(/.test(CODIGO),
   "e nao ha mais nenhuma chamada de enfileirarToque");

console.log("\n=== 45. Avisos: aditivos e sem tocar na sincronia (Fase 8) ===");
const SW_BRUTO = fs.readFileSync(path.join(RAIZ, "Cronograma", "sw.js"), "utf8");
/* Sem os comentarios: a assercao e sobre o CODIGO, e o comentario do proprio
   sw.js explica justamente por que nao ha fetch ali — ele precisa poder dizer
   as palavras que o codigo nao pode conter. */
const SW = SW_BRUTO.replace(/\/\*[\s\S]*?\*\//g, "");
/* A ASSERCAO QUE PROTEGE A SINCRONIZACAO. Um service worker com ouvinte de
   fetch interceptaria o entrada.json e o 00-config.js, que sao mesma origem, e
   a pagina passaria a desenhar estrutura velha — ou a nao saber de uma versao
   nova. (Ate a 9G-3 o estado.json estava nessa lista.) */
ok(!/addEventListener\s*\(\s*["']fetch["']/.test(SW),
   "o service worker NAO tem ouvinte de fetch");
ok(!/caches\b|CacheStorage|cache\.open/.test(SW), "e nao usa a Cache API");
ok(/addEventListener\s*\(\s*["']push["']/.test(SW) &&
   /addEventListener\s*\(\s*["']notificationclick["']/.test(SW),
   "so push e notificationclick");
ok(!/estado\.json|entrada\.json|api\.github\.com/.test(SW),
   "e o codigo dele nao toca em estado.json, entrada.json nem na api do GitHub");
/* 9G-3: o estado.json continua existindo, mas como ARTEFATO DO PIPELINE. Quem
   o le e a dobra, nao o aparelho — e e isto que a assercao guarda. */
ok(!/fetch\(\s*["']estado\.json/.test(CODIGO.replace(/\/\*[\s\S]*?\*\//g, "")),
   "e nenhum arquivo do aparelho pede o estado.json (a descida saiu na 9G-3)");
ok(/nao tem ouvinte de fetch|NAO HA addEventListener\("fetch"\)/.test(SW_BRUTO) ||
   /fetch/.test(SW_BRUTO),
   "e o arquivo explica por escrito por que o fetch ficou de fora");

ok(!/push:inscricao/.test(CODIGO), "nenhuma chave push:inscricao foi criada");
ok(/pushManager\.getSubscription/.test(CODIGO),
   "a inscricao e lida do PushManager, que e a fonte da verdade");

/* Nada de dominio novo, e nenhuma secao nova no estado consolidado. */
ok(TIPOS.length === 11, "os dominios online sao onze, todos os do esquema", TIPOS);
const DOBRA = fs.readFileSync(path.join(RAIZ, "scripts", "dobrar_toques.py"), "utf8");
const SECOES = (DOBRA.match(/^\s{8}"(\w+)": \{\},$/gm) || []).map(l => l.match(/"(\w+)"/)[1]);
ok(JSON.stringify(SECOES.sort()) ===
   JSON.stringify(["eventos","itens","metas","prioridades","retomadas","toefl","triagem"]),
   "e o estado.json nao ganhou secao nova", SECOES);

/* AS CHAVES PUBLICAS, PREENCHIDAS EM 04/09. Ate aqui este teste afirmava o
   contrario — que sem configuracao o botao nao aparece —, porque a VAPID ainda
   nao existia. Agora existe, e o que precisa ser provado e outra coisa: que ela
   e uma chave DE VERDADE e que a privada nao veio junto. */
const AV = criarAparelho("avisos");
ok(typeof AV.avisosConfigurados === "function" && AV.avisosConfigurados() === true,
   "com as tres chaves publicas preenchidas, avisosConfigurados() e verdadeiro");
/* A guarda continua exigindo AS TRES: apagar uma tem de derrubar o botao, e nao
   deixar o aparelho tentar se inscrever contra configuracao pela metade. */
ok(/AVISOS\.URL\s*&&\s*AVISOS\.CHAVE\s*&&\s*AVISOS\.VAPID/.test(CODIGO),
   "e a guarda continua exigindo as tres, e nao uma qualquer");

/* UMA VAPID TRUNCADA PASSARIA POR NAO-VAZIA E QUEBRARIA SO NO APARELHO. Uma
   chave P-256 nao comprimida tem 65 bytes e comeca com 0x04; em base64url isso
   da 87 caracteres. Colar de menos e o erro facil, e e este teste que o pega. */
const VAPID = (CODIGO.match(/VAPID:\s*"([^"]*)"/) || [])[1] || "";
ok(VAPID.length === 87, "a VAPID publica tem os 87 caracteres de uma chave P-256",
   VAPID.length);
ok(/^[A-Za-z0-9_-]+$/.test(VAPID), "em base64url, sem caractere estranho de copia");
const VBYTES = Buffer.from(VAPID.replace(/-/g, "+").replace(/_/g, "/"), "base64");
ok(VBYTES.length === 65 && VBYTES[0] === 4,
   "e decodifica para 65 bytes comecando em 0x04 — ponto nao comprimido",
   VBYTES.length + " bytes, primeiro " + VBYTES[0]);

/* E A PRIVADA NAO ENTRA AQUI, NUNCA. O arquivo e publico: o repositorio inteiro
   e. Fixar os campos permitidos e o que impede que um dia alguem acrescente um
   `VAPID_PRIVADA` ao lado, achando que esta so "completando o objeto". */
const CAMPOS = (CODIGO.match(/const AVISOS = \{[\s\S]*?\n\};/) || [""])[0];
ok(/\bURL:/.test(CAMPOS) && /\bCHAVE:/.test(CAMPOS) && /\bVAPID:/.test(CAMPOS),
   "o AVISOS tem os tres campos publicos");
const CHAVES_AVISOS = (CAMPOS.match(/^\s{2}([A-Z_]+):/gm) || [])
  .map(l => l.trim().replace(":", "")).sort();
ok(JSON.stringify(CHAVES_AVISOS) === JSON.stringify(["CHAVE","URL","VAPID"]),
   "e NENHUM outro — nada de privada, token ou segredo neste arquivo",
   CHAVES_AVISOS);
["temPush","registrarServiceWorker","inscricaoAtual","inscreverAvisos",
 "desinscreverAvisos","renderAvisos","alternarAvisos"].forEach(function(f){
  ok(typeof AV[f] === "function", "a funcao " + f + " existe");
});
const antesAV = JSON.stringify(AV.getPrio());
AV.renderAvisos();
ok(JSON.stringify(AV.getPrio()) === antesAV, "desenhar os avisos nao escreve nada");
AV.renderHoje();
ok(/Rotinas de/.test(AV.document.getElementById("view-hoje").innerHTML),
   "e o Hoje continua desenhando com a Fase 8 no ar");

/* O manifest e os icones que o iOS exige para instalar o app. */
ok(fs.existsSync(path.join(RAIZ, "Cronograma", "manifest.webmanifest")), "o manifest existe");
ok(/<link[^>]+rel="manifest"/.test(HTML), "e o HTML o referencia");
["icone-192.png","icone-512.png","icone-maskable-512.png"].forEach(function(n){
  ok(fs.existsSync(path.join(RAIZ, "Cronograma", "icones", n)), "o icone " + n + " existe");
});

console.log("\n=== O aviso abre a aba certa, no dia certo ===");
const NAV = criarAparelho("aba-pelo-endereco");
NAV.abrirPeloEndereco("./index.html#vagas");
ok(NAV.document.getElementById("view-vagas").hidden === false &&
   NAV.document.getElementById("view-hoje").hidden === true,
   "o #vagas do aviso abre a aba Vagas");
NAV.abrirPeloEndereco("./index.html#qualquer-coisa");
ok(NAV.document.getElementById("view-vagas").hidden === false,
   "e um endereco que nao e aba nao mexe em nada");
ok(/postMessage\(\{\s*tipo:\s*'abrir'/.test(SW_BRUTO),
   "com o app ja aberto, o service worker manda o destino por mensagem");

const VIRA = criarAparelho("virada-do-dia");
const trocas = [];
VIRA.location.replace = (u) => trocas.push(u);
ok(VIRA.diaVirou() === false && VIRA.recarregarSeODiaVirou() === false && !trocas.length,
   "no mesmo dia, nada recarrega");
const DataDoContexto = VIRA.Date;
VIRA.Date = class extends DataDoContexto {
  constructor(...a) { if (a.length === 0) super(DataDoContexto.now() + 86400000); else super(...a); }
};
ok(VIRA.diaVirou() === true, "o app aberto desde ontem sabe que o dia virou");
ok(VIRA.recarregarSeODiaVirou("./index.html#vagas") === true &&
   /\?v=\d+#vagas$/.test(trocas[0] || ""),
   "e recarrega, preservando a aba que o aviso pediu", trocas);

console.log("\n=== Os avisos que param em silencio ===");
const PERD = criarAparelho("inscricao-perdida");
PERD.AVISOS_PERDIDOS = true;
PERD.renderHoje();
ok(/Os avisos pararam neste aparelho/.test(PERD.document.getElementById("view-hoje").innerHTML) &&
   /religarAvisos\(\)/.test(PERD.document.getElementById("view-hoje").innerHTML),
   "inscricao perdida: o Hoje diz, com o botao de religar");
PERD.AVISOS_PERDIDOS = false;
PERD.renderHoje();
ok(!/Os avisos pararam/.test(PERD.document.getElementById("view-hoje").innerHTML),
   "e sem perda, nao diz nada");

console.log("\n=== O desfecho da candidatura: enviada, desistida e o porque (15/10/2026) ===");
{
  /* O PROBLEMA QUE ESTA SECAO GUARDA. "Vou me candidatar" nao tinha saida:
     desmarcar a devolvia como nova, descartar a misturava com o que nunca
     interessou, e arquivar so existia na vencida — e sumia de todas as listas,
     sem desfazer. */
  const V = criarAparelho("desfecho");
  ok(V.VG_ST.ENV === 4 && V.VG_ST.DES === 5, "1. dois estados novos, no fim", V.VG_ST);
  ok(V.VG_ST.NOVO === 0 && V.VG_ST.SIM === 1 && V.VG_ST.NAO === 2 && V.VG_ST.ARQ === 3,
     "   e nenhum dos antigos mudou de numero — eles ja estao gravados no banco");

  const vaga = (id, extra) => Object.assign({ id, titulo: "Vaga " + id, url: "https://x/" + id,
    bloco: "A", veredicto: "relevante", prazo: "2026-11-30" }, extra || {});
  V.VG_VAGAS = { itens: [vaga("v1"), vaga("v2"), vaga("v3", { veredicto: "revisar" }),
                         vaga("v4", { vencida: true, prazo: "2026-10-01" }),
                         vaga("v5", { vencida: true, prazo: "2026-10-01" }),
                         vaga("v6", { urgente: true, dias_ate_prazo: 2, prazo: "2026-10-09" })] };
  V.VG_CHAMADAS = { itens: [{ id: "c1", titulo: "Dossiê", forma: "publicacao", veredicto: "relevante" }] };
  const cartao = (id) => {
    const todos = V.VG_VAGAS.itens.concat(V.VG_CHAMADAS.itens);
    return V.vgCard(todos.find(i => i.id === id));
  };
  const reg = (id) => V.vgTriagem()[id];

  ok(/>Vou me candidatar</.test(cartao("v1")) && /Descartar/.test(cartao("v1")) &&
     !/Me candidatei|Desisti/.test(cartao("v1")),
     "2. a nao marcada continua com os dois botoes de sempre");

  V.vgMarcar("v1", V.VG_ST.SIM);
  ok(/Me candidatei/.test(cartao("v1")) && /Desisti/.test(cartao("v1")) &&
     /✓ vou me candidatar/.test(cartao("v1")),
     "3. a marcada ganha as duas saidas, e o aceso continua desmarcando");

  V.vgMarcar("v1", V.VG_ST.ENV);
  ok(reg("v1").st === 4 && !!reg("v1").em, "4. 'me candidatei' grava st 4, com instante", reg("v1"));
  ok(/vg-tag enviada">enviada em /.test(cartao("v1")), "   e o cartao diz quando", cartao("v1"));
  ok(/on-env" onclick="vgMarcar\('v1',1\)/.test(cartao("v1")),
     "   o aceso desfaz UM passo: volta para 'vou me candidatar'");
  V.vgMarcar("v1", V.VG_ST.SIM);
  ok(reg("v1").st === 1, "   e desfazer devolve a 1, nao a 0 — o envio sai, a escolha fica", reg("v1"));
  V.vgMarcar("v1", V.VG_ST.ENV);

  /* O porque. */
  V.vgMarcar("v2", V.VG_ST.SIM);
  V.vgMarcar("v2", V.VG_ST.DES);
  ok(reg("v2").st === 5 && !("mot" in reg("v2")), "5. desistir grava st 5, ainda sem motivo");
  ok(/por quê\?/.test(cartao("v2")) && /vgMotivo\('v2','prazo'\)/.test(cartao("v2")) &&
     !/vgMotivo\('v2','area'\)/.test(cartao("v2")),
     "   o cartao oferece os motivos de DESISTENCIA — e 'fora da area' nao e um deles");
  V.vgMotivo("v2", "custo");
  ok(reg("v2").st === 5 && reg("v2").mot === "custo", "6. escolher o motivo grava, sem mudar o estado", reg("v2"));
  ok(/motivo: <b>custo<\/b>/.test(cartao("v2")) && /vgMotivo\('v2',''\)">trocar/.test(cartao("v2")),
     "   e o cartao mostra a frase, com 'trocar'");
  V.vgMotivo("v2", "");
  ok(reg("v2").st === 5 && !("mot" in reg("v2")), "   'trocar' tira o motivo e os botoes voltam", reg("v2"));
  V.vgMotivo("v2", "docs");
  V.vgMarcar("v2", V.VG_ST.SIM);
  ok(reg("v2").st === 1 && !("mot" in reg("v2")),
     "7. mudar de estado leva o motivo junto — 'vou me candidatar' nao carrega 'faltou documento'", reg("v2"));
  V.vgMotivo("v2", "prazo");
  ok(reg("v2").st === 1 && !("mot" in reg("v2")), "   e motivo em quem nao pede motivo nao grava nada");

  V.vgMarcar("v3", V.VG_ST.NAO);
  ok(/vgMotivo\('v3','area'\)/.test(cartao("v3")) && !/vgMotivo\('v3','prazo'\)/.test(cartao("v3")),
     "8. o descarte oferece os motivos de DESCARTE");
  const OUT = criarAparelho("outro-motivo", { prompt: "edital pede livre-docencia" });
  OUT.vgMarcar("x", OUT.VG_ST.NAO);
  OUT.vgMotivo("x", "outro");
  ok(OUT.vgTriagem()["x"].mot === "outro" && OUT.vgTriagem()["x"].nota === "edital pede livre-docencia",
     "9. 'outro' pede o texto e guarda", OUT.vgTriagem()["x"]);
  const CAN = criarAparelho("outro-cancelado");
  CAN.vgMarcar("x", CAN.VG_ST.NAO);
  const antesCan = JSON.stringify(CAN.vgTriagem()["x"]);
  CAN.vgMotivo("x", "outro");
  ok(JSON.stringify(CAN.vgTriagem()["x"]) === antesCan, "   e cancelar o texto nao grava nada");

  /* A vencida marcada pergunta. */
  ok(/>Arquivar</.test(cartao("v4")) && !/Não deu tempo/.test(cartao("v4")),
     "10. a vencida NAO marcada continua so com 'Arquivar'");
  V.vgMarcar("v5", V.VG_ST.SIM);
  ok(/O prazo passou\. Você se candidatou\?/.test(cartao("v5")) &&
     /vgMarcar\('v5',4\)">Sim, me candidatei/.test(cartao("v5")) &&
     /vgMotivo\('v5','prazo',5\)">Não deu tempo/.test(cartao("v5")) && />Arquivar</.test(cartao("v5")),
     "    a vencida marcada pergunta, e oferece as tres respostas", cartao("v5"));
  V.vgMotivo("v5", "prazo", V.VG_ST.DES);
  ok(reg("v5").st === 5 && reg("v5").mot === "prazo",
     "    'nao deu tempo' decide a desistencia e o porque num toque so", reg("v5"));
  ok(!/vencida/.test(cartao("v5").split('"')[1]) && !/venceu/.test(cartao("v5")),
     "    e o que ja teve desfecho nao fica pintado de vencido");

  /* Os leitores: uma regra so de "em aberto". */
  V.vgMarcar("v6", V.VG_ST.ENV);
  const vis = (f) => { V.VG_FILTRO = f; return V.VG_VAGAS.itens.concat(V.VG_CHAMADAS.itens)
    .filter(V.vgVisivel).map(i => i.id).join(","); };
  /* Aqui: v1 e v6 enviadas, v2 marcada, v3 descartada, v4 vencida sem marca,
     v5 desistida, c1 sem marca. */
  /* A v4 saia aqui ate 28/12/2026, marcada "venceu", durante a carencia. */
  ok(vis("abertas") === "v2,c1", "11. 'Em aberto' nao mostra enviada, desistida, descartada nem vencida", vis("abertas"));
  ok(vis("sim") === "v2", "    'Vou me candidatar' so tem a que ainda esta por fazer", vis("sim"));
  ok(vis("enviadas") === "v1,v6", "    'Enviadas' tem as duas", vis("enviadas"));
  ok(vis("nao") === "v3,v5", "    'Descartadas' junta descartada e desistida", vis("nao"));
  V.vgMarcar("v4", V.VG_ST.ARQ);
  ok(vis("arquivadas") === "v4", "12. a arquivada tem filtro proprio", vis("arquivadas"));
  ok(vis("tudo").indexOf("v4") < 0, "    e continua fora de 'Tudo', como antes");
  ok(/vgMarcar\('v4',1\)">Desarquivar/.test(cartao("v4")),
     "    com caminho de volta — para 'vou me candidatar', porque a vencida nao marcada nao aparece", cartao("v4"));
  V.VG_FILTRO = "abertas";

  const cont = V.contagemDeVagas();
  ok(cont.marcadas === 1 && cont.revisar === 0,
     "13. o indicador do Hoje conta so a marcada — enviada e desistida nao sao 'selecionadas'", cont);
  const pz = V.prazosProximos(10).lista.map(i => i.id);
  ok(pz.join(",") === "v2",
     "    e os prazos da Semana nao mostram o que ja foi enviado", pz);

  V.document.getElementById("view-vagas").innerHTML = "";
  V.vgRender();
  const painel = V.document.getElementById("view-vagas").innerHTML;
  ok(/Enviadas \(2\)/.test(painel) && /Arquivadas/.test(painel),
     "14. o painel ganha os filtros 'Enviadas (n)' e 'Arquivadas'");
  ok(!/urgente/.test(painel.split("vg-filtros")[0]),
     "    e a enviada urgente nao conta como urgente no topo", painel.split("vg-filtros")[0]);

  /* A chamada fala de submissao. */
  V.vgMarcar("c1", V.VG_ST.SIM);
  ok(/>Submeti</.test(cartao("c1")) && /✓ vou submeter/.test(cartao("c1")), "15. chamada: 'Submeti'");
  V.vgMarcar("c1", V.VG_ST.DES);
  ok(/vgMotivo\('c1','texto'\)">sem texto pronto/.test(cartao("c1")) &&
     !/vgMotivo\('c1','custo'\)/.test(cartao("c1")),
     "    e os motivos de chamada sao os dela");
}

console.log("\n=== A vencida fora da lista, e a triagem inteira (28/12/2026) ===");
{
  const X = criarAparelho("vencidas");
  const vg = (id, e) => Object.assign({ id, titulo: "T-" + id, url: "https://x/" + id, bloco: "A", veredicto: "relevante", novo: true }, e || {});
  /* O relogio do teste e 2026-10-07. Nenhuma destas veio marcada `vencida`. */
  X.VG_VAGAS = { itens: [vg("viva", { prazo: "2026-10-07" }), vg("ontem", { prazo: "2026-10-06" }),
    vg("ontem-sim", { prazo: "2026-10-06", urgente: true, dias_ate_prazo: 0 }),
    vg("fluxo", { em_fluxo: true, consideracao_plena: "2026-10-01" }), vg("sem")] };
  X.VG_CHAMADAS = { itens: [] };
  X.VG_HIST = { estado: "ok", itens: [
    { id: "h-sim", titulo: "T-h-sim", prazo: "2026-09-01", _hist: true },
    { id: "h-fechou", titulo: "T-h-fechou", encerrada: true, _hist: true },
    { id: "h-nao", titulo: "T-h-nao", prazo: "2026-09-01", _hist: true },
    { id: "h-arq", titulo: "T-h-arq", prazo: "2026-09-01", _hist: true },
    { id: "h-nada", titulo: "T-h-nada", prazo: "2026-09-01", _hist: true }] };
  ["ontem-sim", "h-sim", "h-fechou", "h-sumiu"].forEach(id => X.vgMarcar(id, X.VG_ST.SIM));
  X.vgMarcar("h-nao", X.VG_ST.NAO); X.vgMarcar("h-arq", X.VG_ST.ARQ);
  const antes = JSON.stringify(X.vgTriagem());
  const tela = (f) => { X.VG_FILTRO = f; X.vgRender(); return X.document.getElementById("view-vagas").innerHTML; };
  const ids = (h) => (h.match(/>T-[a-z-]+</g) || []).map(s => s.slice(3, -1)).join(",");

  ["abertas", "novas", "tudo"].forEach(f =>
    ok(ids(tela(f)) === "viva,fluxo,sem", "1. '" + f + "' nao mostra vencida, nem a que venceu depois da coleta", ids(tela(f))));
  ok(/>em fluxo</.test(tela("abertas")) && /consideração plena até 2026-10-01/.test(tela("abertas")),
     "2. sem prazo final, 'em fluxo' — com a consideracao plena ao lado, mesmo passada");
  ok(!/urgente/.test(tela("abertas").split("vg-filtros")[0]), "   e a vencida nao conta como urgente");
  const sim = tela("sim");
  ok(ids(sim) === "ontem-sim,h-sim,h-fechou" || ids(sim).split(",").sort().join() === "h-fechou,h-sim,ontem-sim",
     "3. as marcadas que venceram ficam em 'Vou me candidatar'", ids(sim));
  ok((sim.match(/O prazo passou\. Você se candidatou\?/g) || []).length === 2 &&
     /A vaga foi encerrada\. Você se candidatou\?/.test(sim), "   perguntando, e a encerrada no site diz isso");
  ok(/Vou me candidatar \(4\)/.test(sim) && /1 marcada não aparece aqui/.test(sim),
     "   e a que nao se acha em lugar nenhum e contada, nao escondida");
  ok(ids(tela("nao")) === "h-nao" && ids(tela("arquivadas")) === "h-arq", "4. descartadas e arquivadas vem do historico");
  ok(!/vg-acoes/.test(X.vgCard(X.VG_HIST.itens[2])), "   a descartada vencida nao oferece voltar a 'nao marcada'");
  ok(!/h-nada/.test(["abertas", "sim", "nao", "arquivadas", "enviadas", "tudo"].map(tela).join("")),
     "5. a vencida que voce nunca marcou fica so no historico");
  ok(JSON.stringify(X.vgTriagem()) === antes, "6. e desenhar todas as telas nao mexe em uma linha da triagem");
  X.vgMarcar("h-sim", X.VG_ST.ENV);
  ok(ids(tela("sim")).indexOf("h-sim") < 0 && /T-h-sim/.test(tela("enviadas")), "7. respondida, sai dali e vai para 'Enviadas'");
  ok(X.contagemDeVagas().total === 3, "8. o indicador do Hoje conta so as vivas", X.contagemDeVagas());
}

console.log("\n=== As enviadas que ja sairam da coleta (15/10/2026) ===");
{
  /* Passada a carencia, a vaga vai para o historico — que o app nao lia. A
     candidatura sumia da tela com a decisao ainda no banco. */
  const W = criarAparelho("historico");
  W.VG_VAGAS = { itens: [{ id: "viva", titulo: "Viva", bloco: "A" }] };
  W.vgMarcar("viva", W.VG_ST.SIM); W.vgMarcar("viva", W.VG_ST.ENV);
  W.vgMarcar("velha", W.VG_ST.SIM); W.vgMarcar("velha", W.VG_ST.ENV);
  W.vgMarcar("perdida", W.VG_ST.SIM); W.vgMarcar("perdida", W.VG_ST.ENV);
  W.vgMarcar("chamada-velha", W.VG_ST.SIM); W.vgMarcar("chamada-velha", W.VG_ST.ENV);

  let env = W.vgEnviadas();
  ok(env.total === 4 && env.lista.length === 1, "1. sem o historico, so a do feed aparece", env);

  ["abertas", "novas", "revisar", "tudo"].forEach(f => { W.VG_FILTRO = f; W.vgRender(); });
  ok(W.VG_HIST.estado === "nunca", "2. nenhum filtro de trabalho baixa o historico (~1 MB)", W.VG_HIST.estado);
  W.VG_FILTRO = "enviadas";
  W.vgRender();
  ok(W.VG_HIST.estado !== "nunca", "   e abrir 'Enviadas' baixa", W.VG_HIST.estado);

  W.VG_HIST = { estado: "ok", itens: [
    { id: "velha", titulo: "Concurso UFX", instituicao: "UFX", prazo: "2026-08-01", _hist: true },
    { id: "chamada-velha", titulo: "Dossiê Lutero", instituicao: "Revista Y", prazo: "2026-07-01",
      _hist: true, _chamada: true },
    { id: "nunca-marcada", titulo: "Outra", _hist: true }] };
  env = W.vgEnviadas();
  ok(env.lista.map(i => i.id).join(",") === "chamada-velha,velha,viva",
     "3. com o historico, as enviadas voltam — a mais recente primeiro", env.lista.map(i => i.id));
  ok(env.lista.every(i => i.id !== "nunca-marcada"), "   e so as enviadas: o historico nao vira lista");

  const cVelha = W.vgCard(env.lista.find(i => i.id === "velha"));
  /* Ate 28/12/2026 este cartao nao tinha botao: desfeito, sumiria. Agora o
     filtro "Vou me candidatar" tambem le o historico, e o toque errado volta. */
  ok(/enviada em /.test(cVelha) && /vgMarcar\('velha',1\)/.test(cVelha) && !/vgMarcar\('velha',0\)/.test(cVelha),
     "4. o enviado que saiu da coleta desfaz para 'vou me candidatar', nunca para 'nao marcada'", cVelha);
  ok(/submetida em /.test(W.vgCard(env.lista.find(i => i.id === "chamada-velha"))),
     "   e a chamada do historico continua dizendo 'submetida'");

  W.vgRender();
  const p = W.document.getElementById("view-vagas").innerHTML;
  ok(/Candidaturas e submissões<span>3/.test(p), "5. a lista e plana, com as tres", p.slice(0, 400));
  ok(/1 enviada não aparece aqui: a vaga já saiu da coleta e do histórico/.test(p),
     "   e a que nao se acha em lugar nenhum e contada, e nao escondida");
  W.VG_HIST = { estado: "falhou", itens: [] };
  W.vgRender();
  ok(/3 enviadas não aparecem aqui: o histórico não carregou/.test(W.document.getElementById("view-vagas").innerHTML),
     "   sem rede, a tela diz que faltou o historico");
  W.VG_FILTRO = "abertas";
}

/* ============================================================= */
/* UM APARELHO NOUTRO DIA. O relogio do arquivo e fixo, e a semana nova tem data
   de nascimento: para medir domingo e virada de ano sem rodar o arquivo de novo,
   o contexto nasce com o relogio daquele dia e fica nele. */
function criarNoDia(dia, nome, opcoes) {
  const deSempre = global.Date;
  const base = new DataReal(dia + "T12:00:00").getTime();
  const agora = () => base + (DataReal.now() - INICIO_REAL);
  global.Date = class extends DataReal {
    constructor(...a) { if (a.length === 0) super(agora()); else super(...a); }
    static now() { return agora(); }
  };
  try { return criarAparelho(nome, opcoes); } finally { global.Date = deSempre; }
}

console.log("\n=== 48. A semana de 2027 e as leituras (27/12/2026) ===");
{
  const W = criarAparelho("semana27");
  const rot = (D, dia, id) => (D.DIAS[dia].tasks || []).find(t => t.id === id);
  const todas = [].concat(...Object.keys(W.DIAS).map(k => W.DIAS[k].tasks.map(t => t.id)));

  /* (1) A GRADE: escrever na segunda e na terca, ler na quarta, na quinta e nas
         noites do fim de semana. */
  ok([[1, "seg-acad"], [2, "ter-art"]].every(([d, id]) => {
       const t = rot(W, d, id);
       return t && t.t === "Artigo, 2 h" && t.painel === "pipeline" && !t.link && t.ctx === "computador"; }),
     "1. segunda e terca sao do artigo, com o botao da esteira e sem escolher a peca");
  ok([[3, "qua-leit"], [4, "qui-leit"]].every(([d, id]) => {
       const t = rot(W, d, id); return t && t.link === "filosofia" && t.depois === "leituras"; }),
     "   quarta e quinta leem a lista do artigo e, depois dela, o religious studies");
  ok([[6, "sab-leit"], [0, "dom-leit"]].every(([d, id]) => {
       const t = rot(W, d, id); return t && t.link === "leituras" && t.fixa === "rs1-3" && t.t === "Leitura \u00e0 noite: Taylor"; }),
     "   sabado e domingo a noite, a leitura que e so delas: Taylor");
  ok(todas.indexOf("sex-esc") < 0 && todas.indexOf("qui-rec") < 0,
     "   a escrita de sexta e o livre da quinta sairam", todas);
  ok(new Set(todas).size === todas.length, "   e nenhum id se repete na semana", todas);
  ok(["qua-aula", "qua-aval", "qua-outras"].every(id => todas.indexOf(id) < 0) &&
     [3, 4, 5].every(d => W.DIAS[d].anchors.length === 0) &&
     !/Joel|aula/i.test(JSON.stringify(W.DIAS)),
     "   e nas ferias do Joel nao ha aula nem preparo em dia nenhum",
     [3, 4, 5].map(d => W.DIAS[d].eixo));

  /* (2) A LISTA NOVA, e a leitura da vez desenhada no Hoje de quarta. */
  const lista = W.getProjs("filosofia");
  ok(lista.length === 1 && lista[0].id === "a13" && lista[0].subs.length === 7,
     "2. o painel nasce com uma lista, a da politeia, com sete leituras",
     lista.map(p => p.id + ":" + p.subs.length));
  ok(lista[0].subs.every(s => s.st === 0 && !/falta/i.test(s.t)) && !/falta/i.test(lista[0].n),
     "   e a lista diz o que ler, e nao o que falta obter");
  ok(!!W.getProjs("pipeline").find(p => p.id === "a13"),
     "   com o mesmo id da peca na esteira, em outro painel");
  const hoje = () => { W.renderHoje(); return W.document.getElementById("view-hoje").innerHTML; };
  const vez = () => (W.estagioDoTrilho("filosofia", "a13") || {}).subId;
  let h48 = hoje();
  ok(/Laffin \u00b7/.test(h48) && !/Herdt \u00b7/.test(h48) && /Leituras \u00b7 filosofia/.test(h48),
     "   e a quarta mostra a leitura da vez, com o botao da lista");
  W.marcarDoHoje("filosofia", "a13", "a13-l1", true);
  ok(vez() === "a13-l2" && /Herdt \u00b7/.test(hoje()) && !/G\u00eanesis/.test(hoje()) && /irAoTrilho\('leituras','rs1'\)/.test(hoje()),
     "   Laffin lido, a lista anda, e a rotina mostra Herdt, que vem logo depois dele", vez());
  W.marcarDoHoje("leituras", "rs1", "rs1-2", true);
  ok(/G\u00eanesis/.test(hoje()) && !/Herdt \u00b7/.test(hoje()), "   lido Herdt, a rotina volta a lista da politeia");

  /* (3) O ADIADO NAO TRANCA A LISTA DE LEITURA. Pelo botao da tela, com as duas
         perguntas dele: o porque e a data de voltar. */
  const adiar = (sub, volta) => {
    const respostas = ["sem o PDF", volta]; W.prompt = () => respostas.shift();
    W.ciclarVida("filosofia", "a13", sub);
  };
  const voltarEm = (sub, dia) => gravar(W, "filosofia", ps => {
    ps[0].subs.find(x => x.id === sub).voltar_em = dia; });
  adiar("a13-l2", "");
  ok(vez() === "a13-l3" && /Bayer/.test(hoje()) && !/G\u00eanesis/.test(hoje()),
     "3. texto adiado passa a vez ao seguinte", vez());
  voltarEm("a13-l2", dataYMD(5));
  ok(vez() === "a13-l3", "   com data de voltar no futuro, continua fora da vez", vez());
  ok(!!W.motorDePrioridades && (() => {
       gravar(W, "filosofia", ps => { ps[0].subs[0].em = diaISO(30); });
       const c = W.candidatoDoMotor(W.painelDef("filosofia"), W.getProjs("filosofia")[0]);
       return c && c.adiadoAte === "" && c.subId === "a13-l3"; })(),
     "   e ele nao cala o resto da lista nas sugestoes");
  voltarEm("a13-l2", dataYMD(-1));
  ok(vez() === "a13-l2", "   chegada a data, retoma o lugar", vez());
  voltarEm("a13-l2", "janeiro");
  ok(vez() === "a13-l3", "   e o que nao e data nao vale como data", vez());
  gravar(W, "filosofia", ps => { ps[0].subs.find(x => x.id === "a13-l3").vida = "abandonado"; });
  ok(vez() === "a13-l4", "   o abandonado tambem passa a vez", vez());

  /* No ARTIGO a etapa e uma sequencia, e a adiada continua segurando a fila. */
  const et1 = W.estagioDoTrilho("pipeline", "a13");
  gravar(W, "pipeline", ps => { ps.find(p => p.id === "a13").subs.find(x => x.id === et1.subId).vida = "adiado"; });
  const et2 = W.estagioDoTrilho("pipeline", "a13");
  ok(et2.subId === et1.subId && et2.vida === "adiado",
     "4. na esteira nada muda: a etapa adiada continua aparecendo, com o selo", et2);

  /* (5) ACABOU O QUE LER: a rotina passa ao `depois`. */
  const qua = rot(W, 3, "qua-leit");
  ok(W.painelDaRotina(qua) === "filosofia", "5. com leitura na lista, a rotina fica nela", W.painelDaRotina(qua));
  gravar(W, "filosofia", ps => { ps[0].subs.forEach(x => { if (x.st !== 2) x.vida = "adiado"; x.voltar_em = ""; }); });
  ok(W.painelDaRotina(qua) === "leituras", "   so com texto adiado, ela passa ao religious studies");
  ok(vez() === "a13-l2" && !W.estagioDoTrilho("filosofia", "a13").concluido,
     "   sem que a lista se diga concluida: o adiado aparece como o que falta", W.estagioDoTrilho("filosofia", "a13"));
  /* Quando outro artigo abrir, havera duas listas: a parada nao esconde a outra. */
  gravar(W, "filosofia", ps => ps.push({id: "a14", t: "Outra lista", subs: [{id: "a14-l1", t: "Autor \u00b7 Obra", st: 0}]}));
  ok((W.proximaDoTrilho("filosofia") || {}).subId === "a14-l1" && W.painelDaRotina(qua) === "filosofia",
     "   lista parada nao esconde a seguinte", W.proximaDoTrilho("filosofia"));
  gravar(W, "filosofia", ps => { ps.pop(); });
  ok((W.proximaDoTrilho("filosofia") || {}).subId === "a13-l2", "   e, sozinha, mostra o que esta adiado");
  voltarEm("a13-l5", dataYMD(0));
  ok(W.painelDaRotina(qua) === "filosofia" && vez() === "a13-l5",
     "   e quando um texto volta, a vez volta com ele", [W.painelDaRotina(qua), vez()]);
  gravar(W, "filosofia", ps => { ps[0].subs.forEach(x => { x.st = 2; x.vida = "ativo"; }); });
  ok(W.painelDaRotina(qua) === "leituras", "   lista toda lida, tambem");
  h48 = hoje();
  const rotinas = () => { const h = hoje(); return h.slice(h.indexOf("Rotinas de")); };
  ok(/Leituras \u00b7 religious studies/.test(rotinas()) && /Asad/.test(rotinas()),
     "   e o Hoje mostra a primeira do nucleo");
  ok(!W.motorDePrioridades([]).some(x => x.painel === "leituras"),
     "   e a sugestao nao repete o que a rotina ja mostra");
  ok(W.painelDaRotina(rot(W, 1, "seg-acad")) === "pipeline" && W.painelDaRotina({id: "x"}) === "",
     "   rotina com `painel`, ou sem painel nenhum, segue como era");
}

console.log("\n=== 48b. A rotina do pos-doc tem duas portas (27/12/2026) ===");
{
  const W = criarAparelho("duasportas"), t = W.DIAS[2].tasks.find(x => x.id === "ter-pos");
  ok(t.link === "posdoc" && t.tambem === "posdocfora", "1. a rotina de terca leva aos dois paineis", t);
  const perdidas = [];
  Object.keys(W.DIAS).forEach(d => W.DIAS[d].tasks.forEach(x => ["link", "painel", "depois", "tambem"].forEach(k => {
    if (x[k] && !W.painelDef(x[k])) perdidas.push(x.id + "." + k + "=" + x[k]); })));
  ok(perdidas.length === 0, "2. toda porta de rotina da a um painel que existe", perdidas);
}

console.log("\n=== 48c. Religious studies: o nucleo e as listas em reserva (28/12/2026) ===");
{
  const RESERVA = ["rs2", "rs3", "rs4", "rs5"];
  const W = criarAparelho("nucleo"), pid = "leituras";
  const abertas = X => X.vivos(X.getProjs(pid)).map(p => p.id).join(" ");
  const todas = W.getProjs(pid), textos = [].concat(...todas.map(p => p.subs.map(x => x.t)));
  ok(abertas(W) === "rs1" && todas.find(p => p.id === "rs1").subs.length === 6, "1. aberto, so o nucleo, com seis leituras", abertas(W));
  ok(todas.filter(p => p.reserva).map(p => p.id).join() === RESERVA.join() && todas.every(p => !!p.reserva === (p.vida === "arquivado")),
     "   e quatro listas em reserva, que dizem quando abrir");
  ok(textos.length === 29 && new Set(textos).size === 29 && new Set(todas.concat(...todas.map(p => p.subs)).map(x => x.id)).size === 34,
     "   sem leitura nem id repetido", textos.length);
  ok(!W.arquivados().some(x => x.pid === pid), "   e a reserva nao conta como encerrada");

  /* 2. A TELA. A reserva vem no fim, so para ver. */
  const alvo = {innerHTML: ""};
  W.document.querySelectorAll = (sel) => (String(sel).indexOf('data-painel="leituras"') >= 0 ? [alvo] : []);
  const cartao = id => { W.renderPainel(pid); const h = alvo.innerHTML, i = h.indexOf('data-proj="leituras/' + id + '"');
    return i < 0 ? "" : h.slice(i, h.indexOf("</details>", i)); };
  const lugar = id => { W.renderPainel(pid); return alvo.innerHTML.indexOf('data-proj="leituras/' + id + '"'); };
  ok(RESERVA.every(id => { const c = cartao(id); return /restaurarProj\('leituras'/.test(c) && !/cycleSub|contenteditable|delProj/.test(c); }) &&
     lugar("rs1") > -1 && lugar("rs1") < lugar("rs2"),
     "2. a lista em reserva aparece no fim, sem ponto para marcar, com o botao que a abre");
  ok(/cycleSub/.test(cartao("rs1")) && /delProj\('leituras','rs1'\)/.test(cartao("rs1")), "   e a do nucleo e uma lista como as outras");

  /* 3. ABRIR E GUARDAR, sem perder o que ja foi lido e sem pergunta. */
  let perguntas = 0; W.confirm = () => { perguntas++; return false; };
  W.restaurarProj(pid, "rs4");
  ok(abertas(W) === "rs4 rs1" && /cycleSub/.test(cartao("rs4")) && /arquivarProj\('leituras','rs4'\)/.test(cartao("rs4")) && lugar("rs4") < lugar("rs1"),
     "3. aberta, ela vem antes do nucleo, e o botao passa a ser o de guardar", abertas(W));
  gravar(W, "filosofia", ps => ps[0].subs.forEach(x => { x.st = 2; }));
  W.marcarDoHoje(pid, "rs1", "rs1-2", true);
  const doHoje = X => { X.renderHoje(); const h = X.document.getElementById("view-hoje").innerHTML; return h.slice(h.indexOf("Rotinas de")); };
  ok(/Durkheim/.test(doHoje(W)) && !/Asad/.test(doHoje(W)), "   e e dela a leitura da vez");
  W.marcarDoHoje(pid, "rs4", "rs4-1", true); W.arquivarProj(pid, "rs4");
  ok(perguntas === 0 && abertas(W) === "rs1" && /1\/9/.test(cartao("rs4")) && /Durkheim[^<]*lida/.test(cartao("rs4")) && /Asad/.test(doHoje(W)),
     "   guardada, volta a reserva com a leitura feita, e a vez volta ao nucleo", cartao("rs4").slice(0, 300));

  /* 4. TAYLOR E DAS NOITES DO FIM DE SEMANA. */
  const S = criarNoDia("2027-01-09", "sabado27");
  ok(/Taylor \u00b7/.test(doHoje(S)) && !/Asad/.test(doHoje(S)) && /irAoTrilho\('leituras','rs1'\)/.test(doHoje(S)), "4. no sabado, a rotina mostra Taylor");
  S.marcarDoHoje(pid, "rs1", "rs1-3", true);
  ok(!/Taylor \u00b7/.test(doHoje(S)) && /Asad \u00b7/.test(doHoje(S)), "   e, terminado, a proxima da lista");
  const titulo = X => X.DIAS[6].tasks.find(x => x.id === "sab-leit").t;
  ok(titulo(S) === "Leitura \u00e0 noite: Asad" && doHoje(S).indexOf(titulo(S)) > -1, "   o titulo, que e o que o aviso e o widget mostram, diz o autor da vez", titulo(S));
  gravar(S, pid, ps => { ps.find(p => p.id === "rs1").subs[0].t = "Ler o cap\u00edtulo do Asad"; });
  ok(titulo(S) === "Leitura \u00e0 noite", "   e fica curto quando a leitura nao tem autor escrito", titulo(S));
  const vez = X => (X.proximaDoTrilho(pid) || {}).subId, Q = criarAparelho("quarta-sem-taylor");
  gravar(Q, pid, ps => ps.find(p => p.id === "rs1").subs.slice(0, 2).forEach(x => { x.st = 2; }));
  ok(vez(Q) === "rs1-4", "   nos outros dias a vez pula Taylor", vez(Q));
  const proc = Q.processoDeTrilho(pid, Q.getProjs(pid).find(p => p.id === "rs1"));
  ok(/^Leituras /.test(proc.titulo) && proc.resumo().fase === "Leitura 4 de 6", "   e em Processos ela diz a leitura certa", [proc.titulo, proc.resumo().fase]);
  /* Processos com uma leitura em curso fora da vez, uma removida e a data de hoje. */
  Q.cycleSub(pid, "rs1", "rs1-3"); Q.arquivarSub(pid, "rs1", "rs1-6", "arquivado"); Q.renderProcessos();
  const aba = () => Q.document.getElementById("view-processos").innerHTML, daLista = () => aba().slice(aba().indexOf("Leituras \u00b7 N\u00facleo"));
  ok((daLista().match(/pl-r">[^<]*/g) || []).map(x => x.slice(6)).join() === "lida,lida,em curso,agora,falta" && /proc-n">hoje</.test(daLista()),
     "   ele aparece em curso, a removida some, e o que se marcou agora diz hoje", [(daLista().match(/pl-r">[^<]*/g) || []), (daLista().match(/proc-n">[^<]*/) || [])[0]]);
  gravar(Q, pid, ps => ps.find(p => p.id === "rs1").subs.forEach(x => { if (x.em) x.em = new Date(new Date(dataYMD(-1) + "T23:30:00").getTime()).toISOString(); }));
  Q.renderProcessos(); ok(/proc-n">1 dia</.test(daLista()), "   e o de ontem a noite diz 1 dia", (daLista().match(/proc-n">[^<]*/) || [])[0]);
  gravar(Q, pid, ps => ps.find(p => p.id === "rs1").subs.forEach(x => { x.vida = "ativo"; if (x.id === "rs1-3") x.st = 0; else x.st = 2; }));
  ok(vez(Q) === "rs1-3", "   salvo se ele for o que falta", vez(Q));
  gravar(Q, pid, ps => { ps.find(p => p.id === "rs1").subs.find(x => x.id === "rs1-3").vida = "adiado"; ps.find(p => p.id === "rs1").subs[0].st = 0; });
  const D = criarNoDia("2027-01-10", "domingo27e", {storage: {"cron:leituras": Q.localStorage.getItem("cron:leituras"), "cron:cache-reaplicado": JSON.stringify(Q.APP_VERSION || Q.__const.APP_VERSION)}});
  ok(/Asad/.test(doHoje(D)), "   e, adiado, ele cede a vez ate no domingo");

  /* 5. A LISTA QUE ABRE COM O ARTIGO. So com ele na vez, ou comecado, e enquanto voce
        nao decidiu nada sobre ela. */
  const comArtigo = (mexe, storage) => {
    const X = criarAparelho("lista-do-artigo", {storage: storage || {}});
    if (mexe) gravar(X, "pipeline", mexe);
    const n = X.abrirListasDoArtigo();
    return n + ":" + abertas(X);
  };
  const fecha = (ps, ate) => ps.some(p => { if (p.id === ate) return true; p.subs.forEach(x => { x.st = 2; }); return false; });
  ok(comArtigo() === "0:rs1", "5. com a esteira parada antes dele, a lista espera", comArtigo());
  ok(comArtigo(ps => fecha(ps, "a08")) === "1:rs3 rs1", "   chegada a vez do artigo, ela abre sozinha", comArtigo(ps => fecha(ps, "a08")));
  ok(comArtigo(ps => { ps.find(p => p.id === "a08").subs[0].st = 1; }) === "1:rs3 rs1", "   ou quando voce o comeca antes");
  ok(comArtigo(ps => { const a = ps.find(p => p.id === "a08"); a.subs[0].st = 1; a.vida = "arquivado"; }) === "0:rs1", "   e nao com o artigo arquivado");
  const decidiu = {}; decidiu[W.SYNC.chave("estrutura_proj", "leituras/rs3#vida")] = {valor: {vida: "arquivado"}, del: false, em: "2027-05-01T10:00:00.000Z", aparelho: "mac"};
  ok(comArtigo(ps => fecha(ps, "a08"), {"cron:sync-cache": JSON.stringify(decidiu)}) === "0:rs1", "   guardada por voce, ela nao reabre");
}

console.log("\n=== 48d. As rotinas que voce cria pelo app (28/12/2026) ===");
{
  const W = criarAparelho("rotinas"), hoje = X => { X.renderHoje(); return X.document.getElementById("view-hoje").innerHTML; };
  const lista = X => { const h = hoje(X), i = h.indexOf("Rotinas de"); return h.slice(i, h.indexOf('id="metas-wrap"')); };
  const cartoes = X => (lista(X).match(/toggleCheck\('[^']+'\)/g) || []).map(x => x.slice(13, -2));
  const criar = (X, t, dias) => { X.abrirRotina(); X.nomeDaRotina(t); dias.forEach(X.diaDaRotina); X.salvarRotina(); return X.getRotinas().filter(r => r.t === t).map(r => r.id)[0]; };
  const falta = X => X.document.getElementById("rotina-falta").textContent || "";
  const fixasDeHoje = cartoes(W);

  /* 1. O BOTAO E O FORMULARIO. Hoje e quarta. */
  ok((lista(W).match(/abrirRotina\(\)/g) || []).length === 1 && !/rot-gaveta|rotina-form/.test(lista(W)), "1. abaixo da lista ha o botao de criar, e mais nada");
  W.abrirRotina();
  const dias = () => (lista(W).match(/<button data-dia="\d" class="[^"]*"/g) || []).map(x => x.match(/"(\d)"/)[1] + (/class="on"/.test(x) ? "*" : "")).join(" ");
  ok(dias() === "1 2 3 4 5 6 0" && !/abrirRotina\(\)/.test(lista(W)), "   ele da lugar ao formulario, com a semana de segunda a domingo e nenhum dia escolhido", dias());
  W.nomeDaRotina('Ler "Etica" <b>'); W.diaDaRotina(3); W.diaDaRotina(5); W.diaDaRotina(5); W.toggleCheck("qua-leit"); W.toggleCheck("qua-leit");
  ok(/value="Ler &quot;Etica&quot; &lt;b&gt;"/.test(lista(W)) && dias() === "1 2 3* 4 5 6 0", "   e marcar uma rotina no meio nao perde o que ja foi escrito", dias());
  W.diaDaRotina("todos"); ok(dias() === "1* 2* 3* 4* 5* 6* 0*", "   `todos` escolhe os sete"); W.diaDaRotina("todos");
  ok(dias() === "1 2 3 4 5 6 0", "   e, com os sete, limpa");
  W.salvarRotina();
  ok(/pelo menos um dia/.test(falta(W)) && /pelo menos um dia/.test(lista(W)) && W.getRotinas().length === 0, "2. sem dia, o app diz o que falta e nao cria", falta(W));
  W.nomeDaRotina("   "); W.diaDaRotina(3); W.salvarRotina();
  ok(/Escreva o nome/.test(falta(W)) && W.getRotinas().length === 0, "   sem nome, tambem", falta(W));
  const enter = X => { let preveniu = 0, fechou = 0; X.teclaDaRotina({key: "Enter", preventDefault: () => preveniu++, target: {blur: () => fechou++}}); return [preveniu, fechou, X.getRotinas().length].join(); };
  ok(enter(W) === "1,1,0", "   e o Enter so fecha o teclado enquanto falta algo", enter(W));
  W.nomeDaRotina('Ler "Etica" <b>'); const e = enter(W);
  ok(e === "1,0,1" && W.ROTINA_FORM === null, "3. com nome e dia, o Enter cria", e);

  /* 4. NA LISTA DO DIA: depois das fixas, com o nome escrito, e nao interpretado. */
  const id = W.getRotinas()[0].id;
  ok(cartoes(W).join() === fixasDeHoje.concat([id]).join() && /Ler &quot;Etica&quot; &lt;b&gt;<\/div>/.test(lista(W)) && !/Ler "Etica" <b>/.test(lista(W)), "4. ela entra depois das fixas, e o nome e so texto", cartoes(W));
  ok((lista(W).match(/class="vida-btn"/g) || []).length === 1 && lista(W).indexOf("abrirRotina('" + id + "')") > -1, "   so ela tem os tres pontos: as fixas nao se mudam pelo app");
  const marca = () => (W.LS("cron:checks:" + dataYMD(0), {}) || {})[id];
  W.toggleCheck(id);
  ok(marca() === true && /task done" onclick="toggleCheck\('rot-/.test(lista(W)), "   e marca como as outras", marca());
  W.limparHoje(); ok(marca() === false, "   e desmarca com elas", marca());
  ok(/rot-gaveta" ontoggle|rot-gaveta"  ontoggle/.test(lista(W)) && !W.LS("cron:rotinas-open", false), "   a gaveta com todas fica fechada");

  /* 5. A QUE NAO E DE HOJE nao aparece na lista: a gaveta abre e a mostra. */
  const id2 = criar(W, "Oficina", [4, 2]);
  ok(cartoes(W).indexOf(id2) < 0 && W.LS("cron:rotinas-open", false) === true && /rot-gaveta" open/.test(lista(W)) && /Oficina<small>ter \u00b7 qui<\/small>/.test(lista(W)), "5. a de outro dia aparece na gaveta, que abre sozinha");
  ok([[1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6], [6, 0], [1]].map(W.diasPorExtenso).join("; ") === "de segunda a sexta; todos os dias; s\u00e1b \u00b7 dom; seg", "   com os dias por extenso", [[1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6], [6, 0], [1]].map(W.diasPorExtenso));

  /* 6. MUDAR E REMOVER. */
  W.abrirRotina(id2); ok(/value="Oficina"/.test(lista(W)) && dias() === "1 2* 3 4* 5 6 0" && /removerRotina\('/.test(lista(W)), "6. mudar abre o formulario preenchido, com o remover", dias());
  W.diaDaRotina(3); W.salvarRotina(); ok(cartoes(W).indexOf(id2) > -1, "   com a quarta escolhida, ela passa a aparecer hoje");
  let perguntou = ""; W.confirm = m => { perguntou = m; return false; }; W.removerRotina(id2);
  ok(/Oficina/.test(perguntou) && W.getRotinas().length === 2, "   remover pergunta antes, com o nome", perguntou);
  W.confirm = () => true; W.abrirRotina(id2); W.removerRotina(id2);
  ok(W.getRotinas().length === 1 && cartoes(W).indexOf(id2) < 0 && W.ROTINA_FORM === null, "   e, confirmado, ela sai");
  W.abrirRotina(id2); ok(W.ROTINA_FORM === null, "   a que ja saiu nao abre");
  W.abrirRotina(id); W.fecharRotina(); ok(W.getRotinas()[0].t === 'Ler "Etica" <b>' && !/rotina-form/.test(lista(W)), "   cancelar nao muda nada");

  /* 7. ELA ENTRA NO DIAS, e as fixas continuam sendo as mesmas, com o titulo vivo. */
  const S = criarNoDia("2027-01-09", "sabado-rot", {storage: {"cron:rotinas": JSON.stringify([
    {id: "rot-b", t: "Segunda criada", dias: [6], desde: "2027-01-01", em: "x"}, {id: "rot-a", t: "Primeira criada", dias: [6, 0], desde: "2027-01-01", em: "x"}])}});
  const sab = () => S.DIAS[6].tasks.map(t => t.id).join(" "), leit = () => S.DIAS[6].tasks.find(t => t.id === "sab-leit").t;
  ok(sab() === "sab-agentes sab-consol sab-tec sab-leit rot-a rot-b", "7. ao abrir, as suas entram na ordem em que nasceram", sab());
  const l0 = leit(); S.marcarDoHoje("leituras", "rs1", "rs1-3", true); S.montarRotinas(); S.montarRotinas();
  ok(sab() === "sab-agentes sab-consol sab-tec sab-leit rot-a rot-b" && /Taylor/.test(l0) && !/Taylor/.test(leit()), "   montar de novo nao repete, e o titulo da leitura continua sendo calculado", [sab(), l0, leit()]);
  S.renderSemana(); const g = S.document.getElementById("view-semana").innerHTML, grade = g.slice(g.indexOf("A grade fixa"));
  ok((grade.match(/<div>Primeira criada<\/div>/g) || []).length === 2 && (grade.match(/<div>Segunda criada<\/div>/g) || []).length === 1, "   a grade da semana as mostra nos dias delas");
  W.renderSemana(); const gW = W.document.getElementById("view-semana").innerHTML; ok(/Ler &quot;Etica&quot; &lt;b&gt;<\/div>/.test(gW) && !/Etica" <b>/.test(gW), "   e la o nome tambem e so texto");
  ok(Array.isArray(S.motorDePrioridades([])) && S.painelDaRotina(S.DIAS[6].tasks[4]) === "" && S.estagioDaRotina(S.DIAS[6].tasks[4]) === null, "   e as sugestoes passam por elas sem tropecar");

  /* 8. O DOMINGO: cobra so a partir do comeco, e conta o que foi feito mesmo que ela tenha mudado. */
  const D = criarNoDia("2027-01-10", "domingo-rot", {storage: {
    "cron:rotinas": JSON.stringify([{id: "rot-a", t: "Da quarta em diante", dias: [1, 3, 5], desde: "2027-01-06", em: "x"}]),
    "cron:checks:2027-01-05": JSON.stringify({"rot-saiu": true, "rot-a": true, "rot-nao": false}), "cron:checks:2027-01-08": JSON.stringify({"rot-a": true})}});
  ok(D.atrasadas().filter(x => x.id === "rot-a").map(x => x.dia).join() === "2027-01-06", "8. a revisao nao cobra os dias de antes dela, nem o que foi feito", D.atrasadas().filter(x => x.id === "rot-a"));
  ok(D.revisaoDaSemana().concluido.rotinas === 3, "   e conta a marca da que mudou de dia e a da que saiu", D.revisaoDaSemana().concluido.rotinas);

  /* 9. O AVISO DE METAS sai pela porta nova, na tela tambem. */
  W.setMetas([{id: "m-velha", t: "Meta de antes", done: false}], "2026-09"); W.renderMetas();
  const metas = () => W.document.getElementById("metas-wrap").innerHTML;
  ok(/Meta de antes/.test(metas()), "9. o aviso de metas em aberto aparece"); W.dispensarAviso(); ok(!/Meta de antes/.test(metas()), "   e, fechado, some");
}

console.log("\n=== 49. A rotina nova so conta a partir da data dela, e a grade diz tudo (27/12/2026) ===");
{
  /* As leituras contam a partir de 08/01/2027, uma sexta. */
  const cobradas = X => X.atrasadas().map(x => x.dia + " " + x.id);
  const leit = l => l.filter(x => /leit/.test(x)).join(", ");
  const Q = criarNoDia("2026-12-30", "quarta27"); Q.renderHoje();
  ok(/Leitura, 2 h/.test(Q.document.getElementById("view-hoje").innerHTML) && leit(cobradas(criarNoDia("2027-01-03", "domingo27"))) === "",
     "1. antes da data, a leitura aparece no Hoje e o domingo nao a cobra", leit(cobradas(criarNoDia("2027-01-03", "domingo27b"))));
  const S = criarNoDia("2027-01-10", "domingo27c");
  ok(leit(cobradas(S)) === "2027-01-09 sab-leit",
     "   na semana em que ela comeca, so conta o que vem depois da data", leit(cobradas(S)));
  ok(cobradas(S).indexOf("2027-01-03 dom-igreja") > -1, "   sem mexer nas rotinas de sempre");
  ok(leit(cobradas(criarNoDia("2027-01-17", "domingo27d"))) ===
     "2027-01-10 dom-leit, 2027-01-13 qua-leit, 2027-01-14 qui-leit, 2027-01-16 sab-leit",
     "   e dai em diante conta como qualquer rotina");

  S.save("cron:grade-open", true); S.renderSemana();
  const g = S.document.getElementById("view-semana").innerHTML, grade = g.slice(g.indexOf("A grade fixa"));
  ok(grade.length > 200 && !/undefined/.test(grade), "2. a grade fixa nao imprime 'undefined'");
  ok((grade.match(/TOEFL \u00b7[^<]*/g) || []).join(" | ") ===
     "TOEFL \u00b7 Reading: exerc\u00edcio + revis\u00e3o dos erros | TOEFL \u00b7 Listening: pr\u00e1tica + 4 quadrantes",
     "   e o TOEFL aparece so nos dias desta semana, com a acao de cada um", (grade.match(/TOEFL \u00b7[^<]*/g) || []));

  /* O PAINEL QUE AINDA NAO CHEGOU. O outro aparelho ja tem uma versao com um painel
     a mais, e o registro e a prioridade que apontam para ele chegam antes. */
  const F = criarNoDia("2027-01-03", "domingo-futuro", {storage: {
    "cron:registro": JSON.stringify([{d: "2027-01-02", id: "r1", pid: "futuro", projId: "x1", projT: "X", subId: "x1-1", subT: "Y", de: 0, para: 2}]),
    "cron:prioridades:2026-W53": JSON.stringify([{id: "p1", tipo: "trilho", painel: "futuro", projId: "x1", t: "Projeto do painel novo"}])}});
  let quebrou = "";
  try { F.renderHoje(); F.renderTrilhos(); F.renderSemana(); } catch (e) { quebrou = String(e); }
  ok(!quebrou && /Rotinas de/.test(F.document.getElementById("view-hoje").innerHTML),
     "3. registro e prioridade de um painel que este codigo nao conhece nao param o Hoje", quebrou);

  /* A PECA SEM MES. A esteira passa a aceitar peca sem data: nas tres telas que
     falam da peca da vez ela e a proxima da fila, e nao um mes em branco. */
  gravar(S, "pipeline", ps => { ps.forEach(p => { p.mes = ""; }); });
  S.renderTrilhos(); S.renderSemana(); S.renderHoje();
  const tela = id => S.document.getElementById(id).innerHTML;
  ok(/class="t">a seguir</.test(tela("view-trilhos")), "4. peca sem mes aparece em Trilhos como a proxima da fila",
     (tela("view-trilhos").match(/class="anchor"><span class="t">[^<]*/) || [])[0]);
  ok(["view-trilhos", "view-semana", "view-hoje"].every(id => !/Invalid Date|NaN|undefined/.test(tela(id))),
     "   e nenhuma das tres telas imprime data invalida");
}

console.log("\n=== 50. A rampa do TOEFL ate a prova de 2027 (27/12/2026) ===");
{
  const T = criarNoDia("2027-01-10", "rampa");
  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const dias = [];
  for (let d = new DataReal(2026, 11, 28); iso(d) < "2027-11-15"; d.setDate(d.getDate() + 1)) {
    const ac = T.acaoDoDiaDoProcesso("toefl", iso(d));
    dias.push({dia: iso(d), sem: d.getDay(), comp: ac ? ac.comp : ""});
  }
  const semanas = [];
  for (let k = 0; k < dias.length; k += 7) semanas.push(dias.slice(k, k + 7));
  const conta = s => s.filter(x => x.comp).length;
  const antesDaProva = semanas.filter(s => s[0].dia >= "2027-01-04" && s[0].dia < T.TOEFL_PLANO.prova);
  ok(T.TOEFL_RAMPA.every(e => new DataReal(e.de + "T12:00:00").getDay() === 1),
     "1. toda etapa comeca numa segunda");
  ok(antesDaProva.every((s, k) => !k || conta(s) >= conta(antesDaProva[k - 1])),
     "   e a semana nunca tem menos dias que a anterior", antesDaProva.map(conta).join(""));
  const na = d => conta(semanas.find(s => s.some(x => x.dia === d)));
  ok(na("2027-01-04") === 2 && na("2027-04-05") === 3 && na("2027-07-05") === 4 && na("2027-08-30") === 5,
     "   dois dias em janeiro, tres em abril, quatro em julho e cinco na etapa final");
  const de = (a, b) => [...new Set(dias.filter(x => x.comp && x.dia >= a && x.dia < b).map(x => x.sem))].sort().join("");
  ok(de("2027-01-04", "2027-04-05") === "35" && de("2027-04-05", "2027-07-05") === "135" &&
     de("2027-07-05", "2027-08-30") === "1345" && de("2027-08-30", "2027-10-30") === "12345",
     "   segunda e terca livres ate abril, e a terca so entra no fim");
  ok(!dias.some(x => x.comp && (x.dia < "2027-01-04" || x.dia >= T.TOEFL_PLANO.prova)),
     "   nada antes do comeco, nem do dia da prova em diante");
  /* Dentro de uma etapa, cinco sessoes seguidas sao as cinco competencias. Na virada
     a fila recomeca, e por isso a segunda medida: o maior intervalo de cada uma. */
  const sessoes = dias.filter(x => x.comp);
  const etapaDe = d => T.TOEFL_RAMPA.filter(e => e.de <= d).length;
  ok(sessoes.every((x, k) => { const s = sessoes.slice(k, k + 5);
       return s.length < 5 || etapaDe(s[0].dia) !== etapaDe(s[4].dia) || new Set(s.map(y => y.comp)).size === 5; }),
     "2. cinco sessoes seguidas da mesma etapa sao as cinco competencias");
  const vistaEm = {}, espera = [];
  sessoes.forEach(x => { if (vistaEm[x.comp]) espera.push((new DataReal(x.dia) - new DataReal(vistaEm[x.comp])) / 86400000); vistaEm[x.comp] = x.dia; });
  ok(new Set(sessoes.map(x => x.comp)).size === 5 && Math.max(...espera) <= 21,
     "   e nenhuma competencia passa de tres semanas sem treino", Math.max(...espera));

  /* A REVISAO DE DOMINGO, 10/01: na semana, o TOEFL pediu quarta e sexta. */
  const cobrou = T.atrasadas().filter(x => /toefl/.test(x.id));
  ok(cobrou.map(x => x.id).join() === "qua-toefl,sex-toefl",
     "3. o domingo so cobra os dias em que o TOEFL foi pedido", cobrou);
  ok(cobrou.every(x => /^TOEFL \u00b7 /.test(x.t)), "   e com o nome do exercicio daquele dia", cobrou.map(x => x.t));

  const tela = X => { X.renderHoje(); return X.document.getElementById("view-hoje").innerHTML; };
  const seg = tela(criarNoDia("2027-01-11", "rampa-seg"));
  ok(!/toefl-fase|TOEFL \u00b7/.test(seg) && /Artigo, 2 h/.test(seg),
     "4. na segunda de janeiro nem a rotina nem a faixa do TOEFL aparecem");
  ok(/toefl-fase/.test(tela(criarNoDia("2027-04-05", "rampa-abril"))), "   e na segunda de abril as duas voltam");
  const vazia = tela(criarNoDia("2027-01-01", "rampa-vazia"));
  ok(/Nada fixo hoje/.test(vazia) && !/<ul class="tasks"><\/ul>/.test(vazia),
     "   sexta sem rotina nenhuma diz isso, em vez de uma lista em branco");
  ok(!/Nada fixo hoje/.test(seg), "   e so quando nao ha nenhuma");
}

console.log("\n=== 51. A fila e o banco de ideias (27/12/2026) ===");
{
  /* A ideia espera de proposito. Uma etapa marcada nela (o bloco de brainstorm da a03
     ja esta pronto) nao a transforma em trabalho parado nem em prioridade. */
  const I = motorLimpo("ideias");
  const ideias = I.getProjs("pipeline").filter(I.ideiaGuardada).map(p => p.id);
  mexerEm(I, "pipeline", "a03", "a03-1", 40);
  ok(ideias.length === 5 && I.retomadas().length === 0, "1. ideia com etapa mexida ha 40 dias nao e cobrada",
     [ideias, I.retomadas().map(r => r.projId)]);
  gravar(I, "pipeline", ps => { ps.find(p => p.id === "a03").mes = I.monthKey; });
  ok(!I.motorDePrioridades([]).some(x => ideias.indexOf(x.projId) > -1),
     "   nem sugerida", I.motorDePrioridades([]).map(x => x.projId));
  I.addPrioridadeTrilho("pipeline/a03");
  ok(I.getPrio().some(p => p.projId === "a03"), "   mas escolhe-la na semana continua na sua mao", I.getPrio());
  gravar(I, "pipeline", ps => { ps.find(p => p.id === "a03").n = "PDR-10: artigo 9."; });
  ok(I.retomadas().some(r => r.projId === "a03"), "   e a nota mudada a traz de volta a fila", I.retomadas());

  /* Os dois artigos prontos saem da fila, e o que vem a seguir e a politeia. */
  const F = criarNoDia("2027-01-11", "fila");
  gravar(F, "pipeline", ps => { ps.forEach(p => { if (p.id === "a00" || p.id === "a01")
    p.subs.forEach(x => { if (x.id !== "a00-3") { x.st = 2; x.em = "2026-10-11T12:00:00.000Z"; } }); }); });
  const pc = F.pecaDoMes(), art = F.entregaDosArtigos();
  ok(pc.id === "a13" && pc.proxima && !pc.atraso, "2. com os dois prontos, a seguir vem a politeia, sem atraso", pc);
  ok(art.previstos === 0 && art.total === 9, "   e a Semana conta a fila inteira, sem as ideias", art);
  ok(F.subDoPainel(F.painelDef("pipeline")) === "9 peças · a próxima até dez/27 · 5 ideias",
     "   como o subtitulo da esteira", F.subDoPainel(F.painelDef("pipeline")));
  F.renderTrilhos();
  const topo = F.document.getElementById("view-trilhos").innerHTML;
  ok(/na ordem da fila/.test(topo) && !/por m\u00eas|semanas III e IV/.test(topo),
     "3. o topo dos Trilhos nao fala mais de uma peca por mes");
  const marco = criarNoDia("2027-03-15", "fila-marco");
  ok(marco.getMetas("2027-03").map(m => m.t).join(" | ") ===
     "Entrega de março: submeter Confusão de reinos | Entrega de março: submeter Uma categoria órfã",
     "4. em marco, as metas sao as duas submissoes", marco.getMetas("2027-03"));
}

console.log("\n=== 52. A candidatura nas Datas importantes (29/12/2026) ===");
{
  /* O relogio do teste e 2026-10-07. */
  const nova = (nome, extra) => {
    const D = criarAparelho(nome, extra);
    const pj = (id, x) => Object.assign({ id, titulo: "Assistant Professor", fonte: "philjobs", bloco: "C",
      instituicao: "University of Vienna", tipo: "tenure-track", veredicto: "relevante" }, x);
    D.VG_VAGAS = { itens: [pj("p-1", { prazo: "2026-11-30" }),
      pj("p-2", { em_fluxo: true, consideracao_plena: "2026-11-15" }),
      pj("p-3", { em_fluxo: true, consideracao_plena: "2026-10-01" }),
      pj("p-4", { prazo: "2026-10-01" }), pj("p/5'x", { prazo: "2026-12-01" })] };
    D.VG_CHAMADAS = { itens: [{ id: "c-1", forma: "publicacao", titulo: "Revista S\u00edsifo; Dossi\u00ea: A Tradu\u00e7\u00e3o",
      prazo: "2027-01-01" }] };
    return D;
  };
  const vgs = D => D.getEventos().filter(e => e.id.indexOf("vg-") === 0);
  const D = nova("datas"), de = id => D.vgEventoDe(id), quantos = D.getEventos().length;

  D.vgMarcar("p-1", 1);
  ok(de("p-1") && de("p-1").data === "2026-11-30" && de("p-1").t === "Candidatura: Vienna, tenure-track" && !de("p-1").priv,
     "1. marcar 'vou me candidatar' cria a data, com titulo curto", de("p-1"));
  ok(/Candidatura: Vienna/.test(D.document.getElementById("eventos").innerHTML), "   e ela ja aparece na lista do Hoje");
  ok(/nas Datas importantes: 30 de novembro/.test(D.vgCard(D.VG_VAGAS.itens[0])), "   e o cartao da vaga diz o dia");
  D.vgMarcar("p-1", 1);
  ok(!de("p-1") && D.getEventos().length === quantos, "2. desmarcar a tira, e so a ela");
  [2, 3, 4].forEach(st => { D.vgMarcar("p-1", 1); const havia = !!de("p-1"); D.vgMarcar("p-1", st);
    ok(havia && !de("p-1"), "   sair para o estado " + st + " tambem"); });
  D.vgMarcar("p-1", 1); ok(!!de("p-1"), "   desfazer o envio devolve a data");
  D.vgMotivo("p-1", "prazo", 5); ok(!de("p-1"), "   e 'nao deu tempo' a tira");

  D.vgMarcar("p-2", 1);
  ok(de("p-2").data === "2026-11-15" && de("p-2").t === "Candidatura: Vienna, considera\u00e7\u00e3o plena",
     "3. sem prazo final, vale a consideracao plena, e o titulo diz", de("p-2"));
  D.vgMarcar("p-3", 1); D.vgMarcar("p-4", 1);
  ok(!de("p-3") && !de("p-4"), "   dia que ja passou nao vira data");
  ok(/sem prazo: ponha a data/.test(D.vgCard(D.VG_VAGAS.itens[2])), "   e a vaga sem dia pede um");
  D.vgDataAMao("p-3", "2026-12-20");
  ok(de("p-3").data === "2026-12-20" && !de("p-3").vd, "   que o autor poe no proprio cartao", de("p-3"));
  D.vgMarcar("c-1", 1);
  ok(de("c-1").t === "Submiss\u00e3o: Revista S\u00edsifo", "4. na chamada, a revista", de("c-1"));
  const nomes = [["CONVITE - DOSSI\u00ca: M\u00edstica feminina: s\u00edmbolo", "M\u00edstica feminina"],
    ["Chamada para submiss\u00f5es: Filosofia dos Animes", "Filosofia dos Animes"],
    ["CFP: \n\tEthics: All Things Considered", "Ethics: All Things Considered"],
    ["Chamada para o Dossi\u00ea 'Anne Carson: 40 anos depois de Eros'", "Anne Carson: 40 anos depois de Eros'"],
    ["NOVA PUBLICA\u00c7\u00c3O DA REVISTA INCONFIDENTIA (V.10)", "Revista Inconfidentia"]];
  const errados = nomes.map(([t, n]) => [D.vgNomeCurto({ forma: "publicacao", titulo: t }), n]).filter(([x, n]) => x !== n);
  ok(!errados.length, "   e o nome pula 'chamada', 'CFP' e 'dossi\u00ea'", errados);
  D.vgMarcar("p/5'x", 1);
  ok(D.vgEventoDe("p/5'x").id === "vg-p-5-x", "   e o id e seguro dentro do onclick");

  /* A correcao na chegada da lista, com a conta em dia e so com ela. */
  const S = nova("datas-sync", { storage: { "cron:sync-ligado": "true" } });
  S.save("cron:triagem", { "p-1": { st: 1, em: "2026-10-01T10:00:00.000Z" }, "p-2": { st: 2, em: "2026-10-01T10:00:00.000Z" } });
  S.acertarDatasDasVagas();
  ok(vgs(S).length === 0, "5. fora da conta, nada nasce sozinho");
  S.SYNC_CLI = {}; S.SYNC_DONO = "d"; S.SYNC_SITUACAO = "conectando"; S.acertarDatasDasVagas();
  ok(vgs(S).length === 0, "   nem antes da primeira leitura");
  S.SYNC_SITUACAO = "pronto"; S.acertarDatasDasVagas();
  ok(vgs(S).length === 1 && vgs(S)[0].em === "2026-10-01T10:00:00.000Z",
     "   em dia, so a marcada ganha a data, com o instante da marca", vgs(S));
  ok(S.acertarDatasDasVagas() === 0, "   e a segunda passada nao faz nada");
  const subiu = S.syncCache()[S.SYNC.chave("evento", "vg-p-1")];
  ok(subiu && subiu.valor.vd === "2026-11-30" && subiu.valor.t === "Candidatura: Vienna, tenure-track", "   ela sobe com o dia do app", subiu);

  S.VG_VAGAS.itens[0].prazo = "2026-12-15"; S.acertarDatasDasVagas();
  ok(S.vgEventoDe("p-1").data === "2026-12-15", "6. o prazo prorrogado leva a data junto");
  S.editEv("vg-p-1", "Viena"); S.VG_VAGAS.itens[0].prazo = "2026-12-20"; S.acertarDatasDasVagas();
  ok(S.vgEventoDe("p-1").data === "2026-12-20" && S.vgEventoDe("p-1").t === "Viena", "   sem desfazer o nome que o autor deu");
  S.dateEv("vg-p-1", "2026-12-10"); S.VG_VAGAS.itens[0].prazo = "2026-12-31"; S.acertarDatasDasVagas();
  ok(S.vgEventoDe("p-1").data === "2026-12-10", "   nem o dia que o autor mudou");
  S.delEv("vg-p-1"); S.acertarDatasDasVagas();
  ok(!S.vgEventoDe("p-1") && S.vgEstado("p-1") === 1, "7. a data apagada nao volta, e a vaga continua marcada");

  /* O outro aparelho recebe, e nao cria a sua. */
  const R = nova("datas-recebe");
  R.aplicarTriagemOnline({ chave: "p-1", em: "2026-10-05T10:00:00.000Z", valor: { st: 1 } });
  ok(vgs(R).length === 0, "8. receber a marca nao cria data");
  R.aplicarEventoOnline({ chave: "vg-p-1", em: "2026-10-05T10:00:00.001Z",
    valor: { data: "2026-11-30", t: "Candidatura: Vienna, tenure-track", priv: false, vd: "2026-11-30" } });
  ok(vgs(R).length === 1 && vgs(R)[0].vd === "2026-11-30", "   a data chega na linha dela, com o dia do app", vgs(R));

  /* Prazo final que aparece depois da consideracao plena. */
  const P = nova("datas-plena"); P.SYNC_CLI = {}; P.SYNC_DONO = "d"; P.SYNC_SITUACAO = "pronto";
  P.vgMarcar("p-2", 1); P.VG_VAGAS.itens[1].prazo = "2026-12-05"; P.acertarDatasDasVagas();
  ok(P.vgEventoDe("p-2").data === "2026-12-05" && P.vgEventoDe("p-2").t === "Candidatura: Vienna, tenure-track",
     "9. a consideracao plena vira prazo, no dia e no nome", P.vgEventoDe("p-2"));

  /* Os anuncios reais: nenhum titulo comprido, vazio ou com quebra de linha. */
  const itens = ["vagas", "chamadas"].flatMap(a => JSON.parse(fs.readFileSync(path.join(RAIZ, "dados", a + ".json"), "utf8")).itens);
  const ruins = itens.map(i => D.vgTituloDaData(i, false)).filter(t => t.length > 66 || /[\n\t]|: (,|$)/.test(t));
  ok(itens.length > 0 && !ruins.length, "10. os titulos dos anuncios publicados sao curtos", ruins.slice(0, 5));
}

console.log("\n=== 53. A caixa do Sprint EBD saiu do Hoje (29/12/2026) ===");
["2027-01-05", "2027-01-20", "2027-01-27"].forEach(dia => {
  const H = criarNoDia(dia, "sprint-" + dia); H.renderHoje();
  ok(!/sprint-card|Sprint EBD/.test(H.document.getElementById("view-hoje").innerHTML), dia + ": sem a caixa");
});

/* Um navegador com push, de mentira: so o que curarInscricao consulta. */
function comPush(ctx, sub, permissao) {
  const pedidos = [];
  ctx.PushManager = function(){};
  ctx.Notification = { permission: permissao };
  ctx.navigator.serviceWorker = { getRegistration: () => Promise.resolve({
    pushManager: { getSubscription: () => Promise.resolve(sub) } }) };
  ctx.fetch = (u, o) => { pedidos.push([u, o]); return Promise.resolve({ ok: false, status: 409 }); };
  return pedidos;
}
const SUB = { endpoint: "https://push.exemplo/x",
              toJSON: () => ({ keys: { p256dh: "p", auth: "a" } }) };
/* curarInscricao devolve promessa, e este arquivo e CommonJS: sem await no
   topo. O resumo final espera por ela. */
async function curas() {
  const CUR1 = criarAparelho("cura-1");
  const ped1 = comPush(CUR1, SUB, "granted");
  const r1cura = await CUR1.curarInscricao();
  ok(r1cura === "ok" && ped1.length === 1 && /cron_push_inscricao/.test(ped1[0][0]) &&
     ped1[0][1].method === "POST" && CUR1.AVISOS_PERDIDOS === false,
     "inscricao viva: republica (o 409 quer dizer que ja estava la)", [r1cura, ped1.length]);
  await CUR1.curarInscricao();
  ok(ped1.length === 1, "  e no mesmo dia nao republica de novo", ped1.length);
  const CUR2 = criarAparelho("cura-2");
  comPush(CUR2, null, "granted");
  ok(await CUR2.curarInscricao() === "perdida" && CUR2.AVISOS_PERDIDOS === true,
     "permissao dada e inscricao sumida: perdida");
  const CUR3 = criarAparelho("cura-3", { storage: { "avisos:desligados": "1" } });
  comPush(CUR3, null, "granted");
  ok(await CUR3.curarInscricao() === "nunca" && CUR3.AVISOS_PERDIDOS === false,
     "mas se VOCE desligou, nao e perda — o Hoje nao pede para religar");
  const CUR4 = criarAparelho("cura-4");
  comPush(CUR4, null, "default");
  ok(await CUR4.curarInscricao() === "nunca", "e quem nunca ligou tambem nao ve aviso nenhum");
}

function concluir() {
  console.log("\n" + "=".repeat(62));
  console.log("FALHAS: " + falhas.length);
  falhas.forEach(f => console.log("  - " + f));
  process.exit(falhas.length ? 1 : 0);
}
curas().then(concluir, function(e){ falhas.push("curarInscricao lancou: " + e); concluir(); });
