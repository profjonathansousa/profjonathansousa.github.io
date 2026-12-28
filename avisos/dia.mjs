/* Cronograma — o resumo do dia por Web Push.

   DOIS MOMENTOS, e cada um diz uma coisa diferente (eram quatro até 27/12/2026):
     12h  o dia: prioridades e rotinas em aberto; na segunda, a decisão
     18h  o que ainda dá para fazer hoje; no domingo, a revisão

   O AVISO NÃO TEM REGRA PRÓPRIA. Ele carrega o código do aplicativo — os
   mesmos arquivos, na mesma ordem do index.html — num contexto do `vm`, e
   pergunta a ele: `prioridadesDoDia()`, `estagioDoTrilho()`,
   `acaoDoDiaDoProcesso()`. É a técnica do scripts/teste_hoje.js. Uma segunda
   implementação das regras do Hoje divergiria no primeiro ajuste do motor, e o
   telefone passaria a dizer uma coisa e a tela outra.

   AS LINHAS DO cron_estado ENTRAM PELA PORTA DO APLICATIVO: `SYNC.aplicarRemoto`,
   a mesma que o iPhone usa ao receber. Relógio, lápide e aplicadores são os
   dele. Nada aqui interpreta o formato de um domínio. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export const MOMENTOS = [
  { id: '12h', hora: '12:00' },
  { id: '18h', hora: '18:00' }
];
/* A JANELA DE CADA MOMENTO. O pg_cron dispara dois minutos antes, e o job
   leva perto de um minuto para subir; a folga de 15 minutos antes cobre isso.
   Os 90 minutos depois cobrem um atraso do GitHub, e nada além: o resumo do
   meio-dia chegando no fim da tarde é pior do que não chegar. */
export const ANTES_MIN = 15;
export const DEPOIS_MIN = 90;
/* O resumo do meio-dia não serve às 15h. O push service descarta depois disto. */
export const TTL_DIA = 2 * 3600;

/* Os domínios que o Hoje lê. Triagem, meta e evento ficam de fora: o resumo
   do dia não fala deles, e as datas têm o aviso próprio. */
export const DOMINIOS_DO_DIA = ['item', 'toefl', 'retomada', 'dispensa', 'rotina', 'prioridade'];

function minutos(hhmm) { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; }

/* Qual momento está na hora, pelo relógio LOCAL do processo — que o
   notificador fixa em America/Sao_Paulo antes de qualquer Date. */
export function momentoDaHora(agora) {
  const m = agora.getHours() * 60 + agora.getMinutes();
  for (const mo of MOMENTOS) {
    const alvo = minutos(mo.hora);
    if (m >= alvo - ANTES_MIN && m < alvo + DEPOIS_MIN) return mo.id;
  }
  return null;
}

/* ---------- o aplicativo, sem navegador ---------- */
function noFalso() {
  return {
    innerHTML: '', hidden: false, value: '', open: false, textContent: '',
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    appendChild() {}, removeAttribute() {}, setAttribute() {},
    addEventListener() {}, querySelector() { return null; },
    querySelectorAll() { return []; }, focus() {}, blur() {}, remove() {}
  };
}

/* O RELÓGIO DO CONTEXTO. O aplicativo lê `new Date()` uma vez, no topo do
   10-nucleo.js, e tudo o que é "hoje" sai dali. Para montar o resumo de amanhã
   basta outro contexto com outro instante. */
function relogio(instante) {
  const Real = Date;
  return class extends Real {
    constructor(...a) { if (a.length === 0) super(instante); else super(...a); }
    static now() { return instante; }
  };
}

export function fonteDoApp(raiz) {
  const html = fs.readFileSync(path.join(raiz, 'Cronograma', 'index.html'), 'utf8');
  const srcs = (html.match(/<script[^>]*\ssrc="[^"]+"[^>]*><\/script>/g) || [])
    .map((t) => t.match(/src="([^"]+)"/)[1].split('?')[0]);
  if (!srcs.length) throw new Error('index.html sem <script src>: o aplicativo mudou de forma');
  const codigo = srcs.map((s) => fs.readFileSync(path.join(raiz, 'Cronograma', s), 'utf8')).join('\n');
  /* `const` no topo de um script do vm não vira propriedade do contexto. */
  return codigo + '\n;globalThis.__const = {DIAS, now, todayIdx, dateKey, ymd};';
}

/* `linhas` são as do cron_estado, na ordem de servidor_em, como o delta do
   aplicativo as entrega. `entrada` é o texto do Cronograma/entrada.json. */
export function carregarApp({ fonte, entrada, linhas, instante }) {
  const armazem = { 'cron:aparelho': JSON.stringify('avisos') };
  if (entrada) armazem['cron:entrada'] = entrada;
  const localStorage = {
    getItem: (k) => (k in armazem ? armazem[k] : null),
    setItem: (k, v) => { armazem[k] = String(v); },
    removeItem: (k) => { delete armazem[k]; },
    clear: () => { for (const k of Object.keys(armazem)) delete armazem[k]; }
  };
  const nos = {};
  const document = {
    getElementById: (id) => (nos[id] = nos[id] || noFalso()),
    querySelector: () => null, querySelectorAll: () => [],
    addEventListener() {}, createElement: () => noFalso(),
    body: noFalso(), documentElement: noFalso(), visibilityState: 'hidden'
  };
  const ctx = {
    localStorage, document, console: { log() {}, warn() {}, error() {}, info() {} },
    window: { addEventListener() {}, location: { href: '', pathname: '/', reload() {} } },
    navigator: { userAgent: 'avisos', onLine: false },
    location: { href: '', pathname: '/', reload() {}, replace() {} },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    /* SEM REDE. O boot do aplicativo pede entrada.json e versão, e as duas
       caem no catch dele. A estrutura já veio pelo armazem, acima. */
    fetch: () => Promise.reject(new Error('sem rede no notificador')),
    alert() {}, confirm: () => false, prompt: () => null,
    Date: relogio(instante)
  };
  ctx.window.localStorage = localStorage;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fonte, ctx, { filename: 'Cronograma/js (avisos)' });
  Object.assign(ctx, ctx.__const || {});
  (linhas || []).forEach((l) => { ctx.SYNC.aplicarRemoto(l); });
  return ctx;
}

/* ---------- o que o Hoje mostra, em dado ---------- */
export function resumoDoDia(app) {
  const d = app.DIAS[app.todayIdx];
  const checks = app.LS('cron:checks:' + app.dateKey, {}) || {};
  const pr = app.prioridadesDoDia();

  const prioridades = pr.manuais.map((p) => {
    if (p.tipo === 'trilho') {
      const et = app.estagioDoTrilho(p.painel, p.projId);
      const nome = p.t || (et && et.projT) || p.projId;
      if (!et) return { nome, etapa: '', aberta: false };
      if (et.concluido) return { nome, etapa: 'trilho concluído', aberta: false };
      return { nome, etapa: et.subT, aberta: true, estrela: et.prova === 'estrela' };
    }
    const feita = !!p.feito_em && p.feito_em === app.dateKey;
    return { nome: p.t || '', etapa: '', aberta: !feita, feita };
  }).filter((p) => p.nome);

  const sugeridas = pr.sugeridas.map((sg) => {
    const et = app.estagioDoTrilho(sg.painel, sg.projId);
    if (!et || et.concluido) return null;
    return { nome: sg.projT || sg.projId, etapa: et.subT, motivo: sg.motivo };
  }).filter(Boolean);

  const rotinas = [];
  d.tasks.forEach((t) => {
    let titulo = t.t;
    if (t.processo) {
      const ac = app.acaoDoDiaDoProcesso(t.processo);
      if (!ac) return;                  /* o processo não pede nada neste dia */
      titulo = ac.t;
    }
    rotinas.push({ id: t.id, titulo, feita: !!checks[t.id] });
  });

  return {
    data: app.dateKey, dia: app.todayIdx, nome: d.nome, eixo: d.eixo,
    ancoras: (d.anchors || []).map((a) => a.t + ' · ' + a.n),
    prioridades, sugeridas, rotinas
  };
}

/* ---------- o texto ---------- */
function lista(itens, max) {
  const n = itens.length;
  const vis = itens.slice(0, max || 3);
  return vis.join('; ') + (n > vis.length ? ' e mais ' + (n - vis.length) : '');
}
function rotuloPrioridade(p) {
  return p.etapa ? p.nome + ' → ' + p.etapa : p.nome;
}
function linhaPrioridades(r) {
  const abertas = r.prioridades.filter((p) => p.aberta);
  if (abertas.length) return 'Prioridades: ' + lista(abertas.map(rotuloPrioridade));
  return '';
}
/* SEGUNDA É DECISÃO. A semana nova começa sem prioridade nenhuma, e é aí que o
   aviso lembra de elegê-las — com a sugestão do motor, se houver. */
function linhaSemPrioridade(r) {
  if (r.prioridades.length) return '';
  const sug = r.sugeridas.length ? ' Sugestão: ' + rotuloPrioridade(r.sugeridas[0]) + '.' : '';
  if (r.dia === 1) return 'Segunda é decisão: eleja as prioridades da semana.' + sug;
  return sug ? 'Sem prioridades na semana.' + sug : '';
}

export function textoDoMomento(momento, hoje, amanha) {
  const abertas = hoje.rotinas.filter((x) => !x.feita);
  const feitas = hoje.rotinas.length - abertas.length;
  const rotinas = !abertas.length ? ''
    : 'Rotinas' + (feitas ? ' (' + feitas + ' de ' + hoje.rotinas.length + ' feitas)' : '') +
      /* SEIS, e não quatro (28/12/2026): as rotinas que você cria vêm depois das fixas,
         e no sábado as fixas já são quatro. */
      ': ' + lista(abertas.map((x) => x.titulo), 6);
  /* `linhas` faz o telefone tocar; `carona` só acompanha. A sugestão do motor é
     carona porque se repete a semana inteira enquanto nada é eleito, e na segunda
     ela é a notícia. A hora marcada de hoje não entra: às 12h ela já passou. */
  let titulo = '', linhas = [], carona = [];

  if (momento === '12h') {
    const semPrioridade = linhaSemPrioridade(hoje);
    titulo = hoje.nome + ' · ' + hoje.eixo;
    linhas = [linhaPrioridades(hoje), hoje.dia === 1 ? semPrioridade : '', rotinas];
    carona = [hoje.dia > 1 ? semPrioridade : ''];      /* domingo é de descanso */
  } else if (momento === '18h') {
    titulo = 'O que ainda dá para fazer hoje';
    linhas = [rotinas, linhaPrioridades(hoje),
              hoje.dia === 0 ? 'A revisão da semana está no Hoje.' : ''];
    carona = amanha ? amanha.ancoras.map((a) => 'Amanhã, ' + a) : [];
  } else {
    throw new Error('momento desconhecido: ' + momento);
  }
  linhas = linhas.filter(Boolean);
  /* NADA ABERTO, NADA A DIZER. O telefone só toca quando há o que dizer. */
  if (!linhas.length) return null;
  return { titulo, corpo: linhas.concat(carona.filter(Boolean)).join('\n') };
}

export function montarAvisoDoDia(momento, hoje, amanha) {
  const t = textoDoMomento(momento, hoje, amanha);
  if (!t) return null;
  /* UMA TAG PARA OS DOIS: o aviso das 18h substitui o das 12h na central de
     notificações, em vez de empilhar. */
  return { ...t, tag: 'dia', url: './index.html', ttl: TTL_DIA, urgencia: 'high',
           ids: ['dia:' + hoje.data + ':' + momento] };
}

/* O dia seguinte, ao meio-dia LOCAL: longe de qualquer virada, sem depender de
   quantas horas faltam para a meia-noite. */
export function instanteDeAmanha(agora) {
  const a = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1, 12, 0, 0);
  return a.getTime();
}
