/* Testes do notificador (Fase 8). Não tocam a rede e não tocam o repositório.
 *
 *     node scripts/teste_avisos.mjs
 *
 * O `enviar.mjs` separa o que decide do que envia justamente para isto: a
 * decisão é pura e se testa com dado na mão, e o envio recebe o webpush e a api
 * por parâmetro, então dá para provar o tratamento de 404/410 sem servidor.
 */
import * as N from '../avisos/enviar.mjs';
import fsAvisos from 'node:fs';
import fs from 'node:fs';
import path from 'node:path';

let falhas = [];
function ok(cond, nome, detalhe) {
  console.log((cond ? '  PASSA  ' : '  FALHA  ') + nome +
    (!cond && detalhe !== undefined ? '  <- ' + JSON.stringify(detalhe) : ''));
  if (!cond) falhas.push(nome);
}
const HOJE = '2026-09-02';
const LOTE = '2026-08-31';
const vaga = (id, veredicto, visto, titulo) => ({ id, veredicto, visto_em: visto, titulo });
const INSCR = [{ id: 'i1', endpoint: 'https://push.exemplo/abc', p256dh: 'p', auth: 'a', falhas: 0 }];

function espiao(resultados) {
  const chamadas = [];
  let n = 0;
  return {
    chamadas,
    webpush: { sendNotification: async () => {
      const r = resultados[n++];
      if (r && r.erro) { const e = new Error(r.msg || 'falhou'); e.statusCode = r.erro; throw e; }
      return {};
    } },
    api: async (caminho, opcoes) => { chamadas.push((opcoes && opcoes.method || 'GET') + ' ' + caminho +
      ' ' + ((opcoes && opcoes.body) || '')); return null; },
    log: () => {},
    seco: false
  };
}

console.log('\n=== 1. Vagas ===');
const semRelevante = { vagas: [vaga('a', 'revisar', LOTE, 'X'), vaga('b', 'rejeitado', LOTE, 'Y')],
                       lote: LOTE, eventos: {} };
ok(N.decidir(semRelevante, { enviados: {} }, HOJE).length === 0,
   '(1) nenhuma vaga relevante nova -> zero notificacoes');

const semVeredicto = { vagas: [vaga('a', undefined, LOTE, 'X'), vaga('b', null, LOTE, 'Y')],
                       lote: LOTE, eventos: {} };
ok(N.decidir(semVeredicto, { enviados: {} }, HOJE).length === 0,
   '(2) veredicto ausente -> zero notificacoes (nunca "notifica tudo")');

const loteNovo = { vagas: [vaga('a', 'relevante', LOTE, 'Chamada A'),
                           vaga('b', 'relevante', LOTE, 'Chamada B'),
                           vaga('c', 'relevante', '2026-01-01', 'Velha')],
                   lote: LOTE, eventos: {} };
const d3 = N.decidir(loteNovo, { enviados: {} }, HOJE);
ok(d3.length === 1, '(3) lote novo com relevantes -> UMA notificacao agregada', d3.length);
ok(/2 vagas relevantes/.test(d3[0].titulo), '    e o titulo agrega as duas', d3[0].titulo);
ok(d3[0].id === 'vagas:' + LOTE, '    com identidade vagas:<data-do-lote>', d3[0].id);
ok(!/Velha/.test(d3[0].corpo), '    e a vaga de outro lote nao entra', d3[0].corpo);

ok(N.decidir(loteNovo, { enviados: { ['vagas:' + LOTE]: HOJE } }, HOJE).length === 0,
   '(4) mesmo lote de novo -> zero');

const muitas = { vagas: Array.from({ length: 9 }, (_, k) => vaga('v' + k, 'relevante', LOTE, 'T' + k)),
                 lote: LOTE, eventos: {} };
const d10 = N.decidir(muitas, { enviados: {} }, HOJE);
ok(d10.length === 1 && /9 vagas relevantes/.test(d10[0].titulo),
   '(10) nove vagas -> UMA notificacao agregada', [d10.length, d10[0] && d10[0].titulo]);

console.log('\n=== 2. Eventos ===');
const EV = {
  dentro:  { data: '2026-09-10', t: 'Prazo do edital', priv: false },
  hoje:    { data: HOJE,         t: 'Entrega',         priv: false },
  fora:    { data: '2026-12-01', t: 'Distante',        priv: false },
  passado: { data: '2026-08-01', t: 'Ja foi',          priv: false },
  privado: { data: '2026-09-05', t: 'Consulta medica', priv: true  },
  morto:   { data: '2026-09-06', t: 'Apagado', priv: false, del: true }
};
const naJanela = N.eventosNaJanela(EV, HOJE);
const ids = naJanela.map((e) => e.id);
ok(ids.indexOf('dentro') > -1 && ids.indexOf('hoje') > -1, '(7) evento dentro da janela entra', ids);
ok(ids.indexOf('fora') < 0 && ids.indexOf('passado') < 0, '(8) fora da janela nao entra', ids);
ok(ids.indexOf('privado') < 0, '(9) priv:true fica de fora');
ok(ids.indexOf('morto') < 0, '    e evento com lapide tambem');
const dEv = N.decidir({ vagas: [], lote: null, eventos: EV }, { enviados: {} }, HOJE);
const textoEv = JSON.stringify(dEv);
ok(!/Consulta medica/.test(textoEv), '(9) o titulo do privado NAO vaza');
ok(!/2026-09-05/.test(textoEv), '    a data do privado tambem nao');
ok(!/privado/.test(textoEv), '    nem a existencia dele');
ok(dEv.length === 1 && /2 datas se aproximando/.test(dEv[0].titulo),
   '(11) dois eventos -> UMA notificacao agregada', dEv[0] && dEv[0].titulo);
ok(dEv[0].ids.length === 2 && dEv[0].ids.every((i) => /^evento:[^:]+:\d{4}-\d{2}-\d{2}$/.test(i)),
   '    com identidade evento:<id>:<data>', dEv[0].ids);
ok(N.decidir({ vagas: [], lote: null, eventos: EV },
   { enviados: { 'evento:dentro:2026-09-10': HOJE, ['evento:hoje:' + HOJE]: HOJE } }, HOJE).length === 0,
   '    e evento ja avisado nao repete');

console.log('\n=== 3. Envio, dedup e endpoints mortos ===');
const dados = { vagas: [vaga('a', 'relevante', LOTE, 'Chamada A')], lote: LOTE, eventos: {} };
const bom = espiao([{}]);
const r1 = await N.rodar(dados, { enviados: {} }, INSCR, HOJE, bom);
ok(r1.entregues === 1 && r1.estado.enviados['vagas:' + LOTE] === HOJE,
   '    envio bem-sucedido grava a identidade', r1.estado.enviados);
ok(bom.chamadas.some((c) => c.startsWith('PATCH') && /ultimo_envio/.test(c)),
   '    e registra o sucesso na inscricao');

const ruim = espiao([{ erro: 500, msg: 'servidor fora' }]);
const r2 = await N.rodar(dados, { enviados: {} }, INSCR, HOJE, ruim);
ok(r2.falhos === 1 && !r2.estado.enviados['vagas:' + LOTE],
   '(5) falha de envio -> identidade NAO gravada', r2.estado.enviados);
ok(ruim.chamadas.some((c) => c.startsWith('PATCH') && /ultimo_erro/.test(c)),
   '(13) outro erro -> registro de falha na inscricao');

const retry = espiao([{}]);
const r3 = await N.rodar(dados, r2.estado, INSCR, HOJE, retry);
ok(r3.entregues === 1 && r3.estado.enviados['vagas:' + LOTE] === HOJE,
   '(6) execucao posterior tenta de novo e agora grava');

for (const codigo of [404, 410]) {
  const morto = espiao([{ erro: codigo }]);
  const rm = await N.rodar(dados, { enviados: {} }, INSCR, HOJE, morto);
  ok(rm.mortos === 1 && morto.chamadas.some((c) => c.startsWith('DELETE /cron_push_inscricao')),
     '(12) endpoint ' + codigo + ' -> inscricao removida', morto.chamadas);
  ok(!rm.estado.enviados['vagas:' + LOTE],
     '     e sem entrega nenhuma a identidade nao e gravada');
}

console.log('\n=== 4. Nenhum segredo no repositorio ===');
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
function versionados(dir, acc = []) {
  for (const n of fs.readdirSync(dir)) {
    if (n === '.git' || n === 'node_modules') continue;
    const p = path.join(dir, n);
    const st = fs.statSync(p);
    if (st.isDirectory()) versionados(p, acc);
    else if (/\.(js|mjs|json|html|css|yml|sql|md|webmanifest)$/.test(n)) acc.push(p);
  }
  return acc;
}
const arquivos = versionados(RAIZ);
const suspeitos = [];
for (const p of arquivos) {
  const t = fs.readFileSync(p, 'utf8');
  /* endpoints reais dos serviços de push, e a forma de uma chave privada */
  if (/fcm\.googleapis\.com\/fcm\/send\/|web\.push\.apple\.com\/|updates\.push\.services\.mozilla\.com\/|wns\d*\.notify\.windows\.com\//.test(t)) suspeitos.push(p + ' (endpoint de push)');
  if (/BEGIN (RSA |EC )?PRIVATE KEY/.test(t)) suspeitos.push(p + ' (chave privada)');
  /* CREDENCIAL SE RECONHECE PELO CONTEUDO, NAO PELA VIZINHANCA. A versao
     anterior acusava "contem a palavra service_role E contem um JWT", e isso e
     proximidade: a chave publishable/anon tambem e credencial de leitura
     publica, e um comentario em prosa que mencione service_role bastava para
     um falso positivo.

     Agora o payload do JWT e decodificado e o veredicto sai do claim `role`.
     Fica MAIS estrito, e nao menos: pega uma chave service_role em qualquer
     arquivo, com ou sem palavra nenhuma por perto. */
  for (const m of t.matchAll(/eyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g)) {
    let carga = null;
    try { carga = JSON.parse(Buffer.from(m[1], "base64url").toString("utf8")); } catch (e) { carga = null; }
    if (carga && carga.role && carga.role !== "anon") suspeitos.push(p + ' (JWT role=' + carga.role + ')');
  }
  /* O modelo atual de chaves do Supabase nao usa JWT: a secreta e um literal
     sb_secret_..., e nenhum decodificador a pegaria. */
  if (/\bsb_secret_[A-Za-z0-9_-]+/.test(t)) suspeitos.push(p + ' (sb_secret)');
}
ok(suspeitos.length === 0, '(14) nenhum endpoint ou credencial em arquivo versionado', suspeitos);
const estadoNot = JSON.parse(fs.readFileSync(path.join(RAIZ, 'scripts', 'estado_notificador.json'), 'utf8'));
ok(Object.keys(estadoNot).join(',') === 'enviados',
   '     estado_notificador.json guarda so `enviados`', Object.keys(estadoNot));
ok(!/endpoint|p256dh|"auth"/.test(JSON.stringify(estadoNot)),
   '     e nenhum endpoint entra nele');

/* ================= Fase 9G-1: a fonte dos eventos ================= */
console.log('\n=== 9G-1. Os eventos vêm do cron_estado, e não do estado.json ===');

/* A tradução da linha do banco para a forma que o `decidir` já consome. */
const LINHAS = [
  { chave: 'e1', valor: { t: 'Defesa na UFRJ', data: '2026-09-12', priv: false }, del: false },
  { chave: 'e2', valor: { t: 'Retiro', data: '2026-09-13', priv: true },  del: false },
  { chave: 'e3', valor: { t: 'Apagado',  data: '2026-09-14', priv: false }, del: true  },
  { chave: 'e4', valor: { data: '2026-09-15' },                             del: false }
];
const conv = N.eventosDeLinhas(LINHAS);
ok(Object.keys(conv).length === 4, '(9G-1) a chave da linha vira o id do evento', Object.keys(conv));
ok(conv.e1.t === 'Defesa na UFRJ' && conv.e1.data === '2026-09-12',
   '   com título e data do `valor`', conv.e1);
ok(conv.e2.priv === true, '   `priv` atravessa', conv.e2);
ok(conv.e3.del === true, '   e a LÁPIDE vem da coluna `del`', conv.e3);
ok(conv.e4.t === '' && conv.e4.priv === false,
   '   linha sem título nem priv não inventa nada', conv.e4);

/* EQUIVALÊNCIA: o mesmo conjunto de eventos decide o mesmo aviso, venha da
   forma do estado.json ou da forma do banco. É o que prova que a migração
   trocou a FONTE e não a regra. */
const COMO_ARQUIVO = {
  e1: { t: 'Defesa na UFRJ', data: '2026-09-12', priv: false },
  e2: { t: 'Retiro',         data: '2026-09-13', priv: true  },
  e3: { t: 'Apagado',        data: '2026-09-14', del: true   },
  e4: { t: '',               data: '2026-09-15' }
};
const HOJE_9G = '2026-09-11';
const janelaArquivo = N.eventosNaJanela(COMO_ARQUIVO, HOJE_9G);
const janelaBanco   = N.eventosNaJanela(conv,          HOJE_9G);
ok(JSON.stringify(janelaBanco) === JSON.stringify(janelaArquivo),
   '(9G-1) a janela é a MESMA pelas duas formas', { banco: janelaBanco, arquivo: janelaArquivo });
ok(janelaBanco.length === 2 && janelaBanco.every((e) => e.id !== 'e2' && e.id !== 'e3'),
   '   privado e apagado continuam fora', janelaBanco.map((e) => e.id));

const avisoBanco   = N.decidir({ vagas: [], lote: null, eventos: conv },          { enviados: {} }, HOJE_9G);
const avisoArquivo = N.decidir({ vagas: [], lote: null, eventos: COMO_ARQUIVO },  { enviados: {} }, HOJE_9G);
ok(JSON.stringify(avisoBanco) === JSON.stringify(avisoArquivo),
   '(9G-1) e o aviso montado é idêntico', avisoBanco);

/* DEDUPLICAÇÃO preservada, agora sobre a fonte online. */
const jaVisto = { enviados: {} };
avisoBanco[0].ids.forEach((id) => { jaVisto.enviados[id] = true; });
ok(N.decidir({ vagas: [], lote: null, eventos: conv }, jaVisto, HOJE_9G).length === 0,
   '(9G-1) e o que já foi enviado não volta');

/* A BUSCA: um dono, e a consulta é ao domínio `evento`. */
const chamadas = [];
const apiFalsa = async (caminho) => {
  chamadas.push(caminho);
  if (caminho.indexOf('/cron_dono') === 0) return [{ uid: 'dono-1' }];
  return LINHAS;
};
const buscados = await N.buscarEventos(apiFalsa);
ok(chamadas.some((c) => c.indexOf('dominio=eq.evento') > 0),
   '(9G-1) a consulta filtra pelo domínio `evento`', chamadas);
ok(chamadas.some((c) => c.indexOf('dono=eq.dono-1') > 0),
   '   e pelo dono da allowlist', chamadas);
ok(JSON.stringify(buscados) === JSON.stringify(conv), '   devolvendo a forma já traduzida');

let parou = null;
try { await N.buscarEventos(async (c) => (c.indexOf('/cron_dono') === 0 ? [{uid:'a'},{uid:'b'}] : [])); }
catch (e) { parou = e.message; }
ok(!!parou && /esperava exatamente 1/.test(parou),
   '   com dois donos, o notificador PARA em vez de escolher', parou);

/* O `estado.json` NÃO é mais consultado para eventos — nem como fallback. */
const fonte = fsAvisos.readFileSync(new URL('../avisos/enviar.mjs', import.meta.url), 'utf8');
/* Tira os comentários DE VERDADE: os blocos deste arquivo continuam em linhas
   que não começam com `*`, então filtrar por linha deixaria passar a menção e
   reprovaria o código correto. Mencionar não é usar. */
const codigo = fonte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
ok(codigo.indexOf('estado.json') < 0,
   '(9G-1) `estado.json` não aparece no código do notificador');
ok(!/lerDados[\s\S]{0,400}eventos:/.test(codigo),
   '   e o lerDados não devolve mais `eventos`');
let semEventos = null;
try { N.decidir({ vagas: [], lote: null }, { enviados: {} }, HOJE_9G); }
catch (e) { semEventos = e.message; }
ok(!!semEventos && /faltam os eventos/.test(semEventos),
   '   sem eventos o decidir LANÇA, em vez de emudecer', semEventos);

/* E nada do corte 9G-2/9G-3 foi antecipado. */
const nucleo = fsAvisos.readFileSync(new URL('../Cronograma/js/10-nucleo.js', import.meta.url), 'utf8');
/* A 9G cortou o caminho do GitHub dos dois lados — subida na 9G-2, descida na
   9G-3 — e o notificador não dependia de nenhum deles. É o que estas duas
   asserções guardam: o corte aconteceu, e o notificador seguiu inteiro (as
   asserções acima, sobre o cron_estado, é que provam de onde ele lê agora). */
ok(!/function enviarToques/.test(nucleo) && !/function gravarNoGitHub/.test(nucleo) &&
   !/function enfileirarToque/.test(nucleo),
   '(9G-2) a subida para o GitHub saiu, sem levar o notificador junto');
ok(!/function buscarEstado/.test(nucleo) && !/function aplicar\w+DoEstado/.test(nucleo),
   '(9G-3) e a descida também: buscarEstado e os aplicar*DoEstado não existem mais');

/* ================= O resumo do dia ================= */
console.log('\n=== Dia. Os dois momentos ===');
const D = await import('../avisos/dia.mjs');
const RAIZ_D = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const em = (h, m) => new Date(2027, 0, 13, h, m);          /* quarta, 13/01 */
ok(D.MOMENTOS.map((m) => m.id + ' ' + m.hora).join(', ') === '12h 12:00, 18h 18:00', '(dia) são dois: 12h e 18h', D.MOMENTOS);
ok(D.momentoDaHora(em(12, 0)) === '12h' && D.momentoDaHora(em(18, 0)) === '18h', '    cada um na sua hora');
ok(D.momentoDaHora(em(11, 58)) === '12h' && D.momentoDaHora(em(17, 58)) === '18h',
   '    e nos disparos do pg_cron, dois minutos antes (folga de 15 min)');
ok(D.momentoDaHora(em(11, 44)) === null, '    mas 11:44 ainda não é nada');
ok(D.momentoDaHora(em(13, 29)) === '12h' && D.momentoDaHora(em(13, 30)) === null,
   '    e o das 12h fecha 90 min depois: atrasado demais não sai');
ok([[6, 28], [6, 30], [10, 17], [22, 58], [23, 0]].every(([h, m]) => D.momentoDaHora(em(h, m)) === null),
   '    de manhã cedo e no fim da noite não há resumo');

/* O HORÁRIO MORA EM DOIS LUGARES, o MOMENTOS e o pg_cron. Eles têm de concordar, e a
   rede de segurança do GitHub não pode tocar antes do primeiro. Brasília é UTC-3. */
const minutosDe = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const emBrasilia = (cron) => { const [m, h] = cron.split(' ').map(Number); return ((h * 60 + m) - 180 + 1440) % 1440; };
const sqlAvisos = fs.readFileSync(path.join(RAIZ_D, 'sql', 'cron_avisos.sql'), 'utf8').replace(/^\s*--.*$/gm, '');
const disparos = [...sqlAvisos.matchAll(/cron\.schedule\('cronograma-avisos-(\w+)', '([^']+)', \$\$select cron_interno\.disparar_avisos/g)]
  .map((m) => m[1] + ' ' + emBrasilia(m[2]));
ok(JSON.stringify(disparos) === JSON.stringify(D.MOMENTOS.map((m) => m.id + ' ' + (minutosDe(m.hora) - 2))),
   '(relógio) o pg_cron dispara dois minutos antes de cada momento, e só deles', disparos);
ok(['manha', 'tarde', 'noite', 'fim'].every((n) => new RegExp("unschedule[\\s\\S]*'cronograma-avisos-" + n + "'").test(sqlAvisos)),
   '    e o SQL tira os quatro horários de antes');
const ymlRelogio = fs.readFileSync(path.join(RAIZ_D, '.github', 'workflows', 'avisos.yml'), 'utf8');
const rede = (ymlRelogio.match(/- cron: '([^']+)'/) || [])[1];
ok(emBrasilia(rede) > minutosDe(D.MOMENTOS[0].hora), '    e a rede de segurança só toca depois do primeiro', rede);

console.log('\n=== Dia. A leitura do banco, página a página ===');
{
  /* O SUPABASE CORTA EM MIL LINHAS, e não avisa (28/12/2026). O falso faz o mesmo. */
  const banco = (n) => {
    const pedidos = [], linhas = Array.from({ length: n }, (_, i) => ({ chave: 'k' + i }));
    return { pedidos, api: async (c) => {
      pedidos.push(c); const p = new URLSearchParams(c.split('?')[1]), de = Number(p.get('offset') || 0);
      return linhas.slice(de, de + Math.min(1000, Number(p.get('limit') || 1e9)));
    } };
  };
  const ler = async (n) => { const b = banco(n), l = await N.buscarLinhas(b.api, 'u1', ['item', 'rotina']); return { b, l }; };
  const muitas = await ler(2345);
  ok(muitas.l.length === 2345 && muitas.l.every((x, i) => x.chave === 'k' + i), '(leitura) passando de mil linhas, chegam todas, na ordem', muitas.l.length);
  ok(muitas.b.pedidos.every((c) => /order=servidor_em\.asc,dominio\.asc,chave\.asc/.test(c)), '    numa ordem sem empate: senão uma linha some na virada da página');
  const pontas = [await ler(0), await ler(500), await ler(499)].map((x) => x.l.length + ' em ' + x.b.pedidos.length);
  ok(pontas.join('; ') === '0 em 1; 500 em 2; 499 em 1', '    e as pontas: nenhuma, uma página cheia, quase cheia', pontas);
}

console.log('\n=== Dia. O aplicativo carregado, com linhas do cron_estado ===');
const FONTE_APP = D.fonteDoApp(RAIZ_D);
const ENTRADA = fs.readFileSync(path.join(RAIZ_D, 'Cronograma', 'entrada.json'), 'utf8');
const L = (dominio, chave, valor, extra) => Object.assign(
  { dominio, chave, valor, del: false, em: '2027-01-12T12:00:00.000Z', aparelho: 'outro',
    servidor_em: '2027-01-12T12:00:01.000000Z' }, extra || {});
const LINHAS_DIA = [
  L('prioridade', '2027-W02/p1', { tipo: 'livre', t: 'Pagar a conta', feito_em: '' }),
  L('prioridade', '2027-W02/p2', { tipo: 'livre', t: 'Feita ontem', feito_em: '2027-01-12' }),
  L('prioridade', '2027-W02/p3', { tipo: 'livre', t: 'Apagada', feito_em: '' }, { del: true }),
  L('prioridade', '2027-W02/p4', { tipo: 'trilho', painel: 'pipeline', projId: 'a01', t: 'Lutero e Spinoza', feito_em: '' }),
  L('rotina', '2027-01-13/qua-leit', { feito: true }),
  L('rotina', '2027-01-12/ter-art', { feito: true })
];
const resumo = (d, h, linhas) => D.resumoDoDia(D.carregarApp({ fonte: FONTE_APP, entrada: ENTRADA,
  linhas: linhas || LINHAS_DIA, instante: new Date(2027, 0, d, h || 12, 0).getTime() }));
const appQua = D.carregarApp({ fonte: FONTE_APP, entrada: ENTRADA, linhas: LINHAS_DIA, instante: em(12, 0).getTime() });
const rQua = D.resumoDoDia(appQua);
ok(rQua.data === '2027-01-13' && rQua.nome === 'Quarta', '(dia) o contexto vive na data pedida', [rQua.data, rQua.nome]);
const nomesPr = rQua.prioridades.map((p) => p.nome);
ok(nomesPr.indexOf('Pagar a conta') > -1, '    a prioridade da semana chegou pelo SYNC.aplicarRemoto', nomesPr);
ok(nomesPr.indexOf('Feita ontem') < 0, '    a livre cumprida ontem sai, como no Hoje', nomesPr);
ok(nomesPr.indexOf('Apagada') < 0, '    e a lápide vale', nomesPr);
const trilho = rQua.prioridades.find((p) => p.nome === 'Lutero e Spinoza');
ok(trilho && trilho.aberta && trilho.etapa === appQua.estagioDoTrilho('pipeline', 'a01').subT,
   '    a de trilho traz o ESTÁGIO REAL, lido do trilho', trilho);
const rotQua = rQua.rotinas.find((x) => x.id === 'qua-leit');
ok(rotQua && rotQua.feita, '    a rotina marcada em outro aparelho vem marcada', rQua.rotinas);
ok(rQua.rotinas.some((x) => /^TOEFL · Vocabulário/.test(x.titulo)),
   '    e a rotina de processo vira a ação do dia', rQua.rotinas.map((x) => x.titulo));
const rQui = resumo(14), rSex = resumo(15), rSab = resumo(16), rDom = resumo(17), rSeg = resumo(18);
ok(!rQui.rotinas.some((x) => /TOEFL/.test(x.titulo)) && rSex.rotinas.some((x) => /^TOEFL · Writing/.test(x.titulo)),
   '    o aviso segue a rampa: em janeiro, quarta e sexta', [rQui, rSex].map((r) => r.rotinas.map((x) => x.titulo)));
// O Joel está de férias até o planejamento de fevereiro de 2027: a quarta não tem
// hora de aula. A âncora continua chegando, e quem prova é o domingo.
ok(rQua.ancoras.length === 0, '    e sem hora de aula: o Joel está de férias', rQua.ancoras);
ok(rDom.nome === 'Domingo' && rDom.ancoras.length === 1 && /^9h00 · Escola Bíblica/.test(rDom.ancoras[0]),
   '    a âncora do domingo chega ao resumo', rDom.ancoras);

// A LEITURA DA NOITE diz o autor da vez, e segue o que foi decidido em outro aparelho.
const aNoite = (linhas) => (resumo(16, 12, LINHAS_DIA.concat(linhas || [])).rotinas.find((x) => x.id === 'sab-leit') || {}).titulo;
const TAYLOR_LIDO = L('item', 'leituras/rs1/rs1-3', { st: 2, vida: 'ativo' }), ABRIU = L('estrutura_proj', 'leituras/rs4#vida', { vida: 'ativo', vidaDesde: '2027-01-12' });
ok(aNoite() === 'Leitura à noite: Taylor' && aNoite([TAYLOR_LIDO]) === 'Leitura à noite: Asad' &&
   aNoite([TAYLOR_LIDO, ABRIU]) === 'Leitura à noite: Durkheim' && aNoite([ABRIU]) === 'Leitura à noite: Taylor',
   '    a leitura da noite diz o autor da vez: Taylor até terminar, e depois a lista aberta', [aNoite(), aNoite([TAYLOR_LIDO]), aNoite([TAYLOR_LIDO, ABRIU])]);

// A ROTINA QUE VOCÊ CRIOU PELO APP (28/12/2026) entra no aviso como qualquer outra.
const CRIADA = L('rotina', 'def/rot-teste-1', { t: 'Caminhada', dias: [3, 6], desde: '2027-01-01' });
const comCriada = (d, mais) => resumo(d, 12, LINHAS_DIA.concat([CRIADA], mais || []));
const dela = (r) => r.rotinas.filter((x) => x.id === 'rot-teste-1').map((x) => x.titulo + ':' + x.feita).join();
ok(dela(comCriada(13)) === 'Caminhada:false' && dela(comCriada(14)) === '' &&
   dela(comCriada(13, [L('rotina', '2027-01-13/rot-teste-1', { feito: true })])) === 'Caminhada:true',
   '    a rotina criada pelo app entra nos dias dela, com a marca', [dela(comCriada(13)), dela(comCriada(14))]);
ok(dela(comCriada(13, [Object.assign({}, CRIADA, { valor: {}, del: true, em: '2027-01-12T13:00:00.000Z' })])) === '',
   '    e, removida, sai do aviso');
const corpoSab = D.montarAvisoDoDia('12h', comCriada(16), null).corpo;
ok(/; Caminhada$/m.test(corpoSab) && !/e mais/.test(corpoSab) && comCriada(16).rotinas.length === 5,
   '    e no sábado, que já tem quatro, ela não fica escondida num "e mais 1"', corpoSab);

// A ABERTURA DO DIA (28/12/2026) não é assunto do resumo, e o notificador não é você:
// ele roda o aplicativo inteiro duas vezes por dia, e se marcasse a abertura o cartão da
// tela bloqueada nunca apareceria.
const COM_ABERTURA = LINHAS_DIA.concat([L('dispensa', 'abriu/2027-01-12', {}), L('dispensa', 'abriu/2027-01-13', {})]);
ok(JSON.stringify(resumo(13, 12, COM_ABERTURA)) === JSON.stringify(rQua), '    a marca de abertura não muda o resumo');
ok((appQua.LS('cron:sync-fila', []) || []).length === 0 && !/abriu/.test(JSON.stringify(appQua.LS('cron:sync-cache', {}))),
   '    e o notificador não a cria', appQua.LS('cron:sync-fila', []));

const rAmanha = D.resumoDoDia(D.carregarApp({ fonte: FONTE_APP, entrada: ENTRADA, linhas: LINHAS_DIA,
                                              instante: D.instanteDeAmanha(new Date(2027, 0, 16, 18, 0)) }));
ok(rAmanha.data === '2027-01-17' && rAmanha.nome === 'Domingo', '(dia) amanhã é outro contexto, ao meio-dia', [rAmanha.data, rAmanha.nome]);
ok(rSeg.prioridades.length === 0, '(dia) segunda é semana nova: as prioridades da W02 não vêm junto', rSeg.prioridades);
// O ARTIGO PRONTO NÃO É SUGERIDO (27/12/2026). A primeira etapa da a00 nunca teve
// marca no banco: ela nasceu concluída na publicação. Com ela por fazer na semente, o
// aviso mandava começar um artigo pronto desde outubro.
const PRONTO = ['a00-2', 'a00-4', 'a00-4b', 'a00-5', 'a00-6'].map((s) =>
  L('item', 'pipeline/a00/' + s, { st: 2, vida: 'ativo', motivo: '', voltar_em: '', vidaDesde: '' }));
const sugeridas = (linhas) => resumo(13, 12, linhas).sugeridas.map((x) => x.nome);
ok(sugeridas(PRONTO.slice(0, 3)).some((x) => /Confusão de reinos/.test(x)) &&
   !sugeridas(PRONTO).some((x) => /Confusão de reinos/.test(x)),
   '(dia) o artigo começado é sugerido; o pronto, não', [sugeridas(PRONTO.slice(0, 3)), sugeridas(PRONTO)]);

console.log('\n=== Dia. Os textos ===');
const av12 = D.montarAvisoDoDia('12h', rQua, null);
ok(av12.titulo === 'Quarta · ' + rQua.eixo, '(12h) o título é o dia e o eixo', av12.titulo);
ok(/Pagar a conta/.test(av12.corpo) && /Lutero e Spinoza → /.test(av12.corpo),
   '    com as prioridades abertas', av12.corpo);
ok(/Rotinas \(1 de 2 feitas\): TOEFL/.test(av12.corpo) && !/Leitura, 2 h/.test(av12.corpo),
   '    e só as rotinas em aberto, dizendo quanto já foi', av12.corpo);
ok(av12.tag === 'dia' && av12.ttl === 2 * 3600 && av12.urgencia === 'high',
   '    tag única do dia, TTL curto e urgência alta', [av12.tag, av12.ttl, av12.urgencia]);
ok(JSON.stringify(av12.ids) === '["dia:2027-01-13:12h"]', '    identidade dia:<data>:<momento>', av12.ids);
const avSeg = D.montarAvisoDoDia('12h', rSeg, null);
ok(/Segunda é decisão/.test(avSeg.corpo) && /Rotinas: Manutenção ministerial/.test(avSeg.corpo),
   '    na segunda sem prioridade, lembra que é dia de eleger', avSeg.corpo);
const avDom12 = D.montarAvisoDoDia('12h', rDom, rSeg);
ok(!/9h00|Amanhã/.test(avDom12.corpo), '    e não repete a hora marcada que já passou', avDom12.corpo);

const av18 = D.montarAvisoDoDia('18h', rQua, rQui);
ok(av18.titulo === 'O que ainda dá para fazer hoje' && /TOEFL/.test(av18.corpo) && /Pagar a conta/.test(av18.corpo),
   '(18h) o que ainda dá para fazer hoje', av18);
ok(/A revisão da semana está no Hoje/.test(D.montarAvisoDoDia('18h', rDom, rSeg).corpo) &&
   !/revisão da semana/.test(av18.corpo), '    a revisão entra no domingo, e só nele');
ok(/Amanhã, 9h00 · Escola Bíblica/.test(D.montarAvisoDoDia('18h', rSab, rDom).corpo),
   '    e no sábado a hora marcada do domingo vai de carona', D.montarAvisoDoDia('18h', rSab, rDom).corpo);

/* A SUGESTÃO DO MOTOR se repete a semana inteira enquanto nada é eleito. */
const comSugestao = (r) => ({ ...r, prioridades: [], sugeridas: [{ nome: 'Artigo X', etapa: 'Mapa' }] });
const linhas12 = (r) => { const a = D.montarAvisoDoDia('12h', comSugestao(r), null); return a ? a.corpo.split('\n') : []; };
ok(/^Rotinas/.test(linhas12(rQui)[0]) && /Sugestão: Artigo X → Mapa/.test(linhas12(rQui)[1]),
   '(12h) a sugestão vem depois das rotinas', linhas12(rQui));
ok(/^Segunda é decisão.*Sugestão: Artigo X/.test(linhas12(rSeg)[0]) && /^Rotinas/.test(linhas12(rSeg)[1]),
   '    na segunda ela abre o aviso', linhas12(rSeg));
ok(linhas12(rDom).every((l) => !/Sugestão/.test(l)), '    e no domingo não aparece', linhas12(rDom));

const feito = (r) => ({ ...r, prioridades: [], sugeridas: [], rotinas: r.rotinas.map((x) => ({ ...x, feita: true })) });
ok(D.montarAvisoDoDia('12h', { ...feito(rQui), sugeridas: comSugestao(rQui).sugeridas }, null) === null,
   '(dia) só por uma sugestão o telefone não toca');
ok(D.montarAvisoDoDia('12h', feito(rQua), null) === null && D.montarAvisoDoDia('18h', feito(rQua), rQui) === null,
   '(dia) nada aberto, nada a dizer: o telefone não toca');
ok(D.montarAvisoDoDia('18h', feito(rSab), rDom) === null, '    nem só pela hora marcada de amanhã');
let desconhecido = null;
try { D.montarAvisoDoDia('manha', rQua, null); } catch (e) { desconhecido = e.message; }
ok(/momento desconhecido/.test(desconhecido || ''), '    e um momento de antes não passa em silêncio', desconhecido);

const dadosComDia = { vagas: [], lote: null, eventos: {}, dia: av12 };
ok(N.decidir(dadosComDia, { enviados: {} }, '2027-01-13')[0] === av12,
   '(dia) o resumo entra primeiro no decidir');
ok(N.decidir(dadosComDia, { enviados: { 'dia:2027-01-13:12h': '2027-01-13' } }, '2027-01-13').length === 0,
   '    e o mesmo momento do mesmo dia não sai duas vezes');

console.log('\n=== Chamadas ===');
const CH = [
  { id: 'c1', veredicto: 'relevante', titulo: 'Journal A', prazo: '2026-10-20' },
  { id: 'c2', veredicto: 'relevante', titulo: 'Revista B' },
  { id: 'c3', veredicto: 'revisar',   titulo: 'Revisar C' },
  { id: 'c4', veredicto: 'relevante', titulo: 'Vencida D', prazo: '2026-10-01', vencida: true },
  { id: 'c5', veredicto: 'relevante', titulo: 'Triada E' },
  { id: 'c6', veredicto: 'relevante', titulo: 'Passou F', prazo: '2026-10-07' }
];
const TRI = { c5: 2 };
const paraAvisar = N.chamadasParaAvisar(CH, TRI, '2026-10-08').map((c) => c.id);
ok(JSON.stringify(paraAvisar) === '["c1","c2"]',
   '(ch) só relevante, não vencida, não triada e com prazo por vir', paraAvisar);
const dCh = N.decidir({ vagas: [], lote: null, eventos: {}, chamadas: CH, triagem: TRI }, { enviados: {} }, '2026-10-08');
ok(dCh.length === 1 && /2 chamadas relevantes/.test(dCh[0].titulo), '(ch) UM aviso agregado', dCh[0] && dCh[0].titulo);
ok(/Journal A \(vence em 12 dias\)/.test(dCh[0].corpo) && dCh[0].corpo.indexOf('Journal A') < dCh[0].corpo.indexOf('Revista B'),
   '    o prazo mais curto primeiro, com o prazo dito', dCh[0].corpo);
ok(JSON.stringify(dCh[0].ids) === '["chamada:c1","chamada:c2"]', '    identidade por item, não por lote', dCh[0].ids);
ok(N.decidir({ vagas: [], lote: null, eventos: {}, chamadas: CH, triagem: TRI },
             { enviados: { 'chamada:c1': 'x', 'chamada:c2': 'x' } }, '2026-10-08').length === 0,
   '    e a chamada curada revista toda semana não toca de novo');
ok(JSON.stringify(N.triagemDeLinhas([{ dominio: 'triagem', chave: 'c5', valor: { st: 2 } },
                                     { dominio: 'rotina', chave: 'x', valor: {} }])) === '{"c5":2}',
   '(ch) a triagem vem do cron_estado');
/* 15/10/2026: "submeti" (4) e "desisti" (5), com o porque no valor. O
   notificador le so o `st`, e qualquer st diferente de 0 ja e triado. */
const TRI2 = N.triagemDeLinhas([{ dominio: 'triagem', chave: 'c1', valor: { st: 4 } },
                                { dominio: 'triagem', chave: 'c2', valor: { st: 5, mot: 'prazo' } }]);
ok(JSON.stringify(TRI2) === '{"c1":4,"c2":5}', '(ch) enviada e desistida chegam com o st, e o motivo fica de fora', TRI2);
const aviso2 = N.chamadasParaAvisar(CH, TRI2, '2026-10-08').map((c) => c.id);
ok(JSON.stringify(aviso2) === '["c5"]',
   '    e chamada submetida ou desistida não toca o telefone (a c5, não triada aqui, toca)', aviso2);

console.log('\n=== Envio: urgência, TTL e o registro no Supabase ===');
const opcoesVistas = [];
const espiaoOpc = { webpush: { sendNotification: async (a, c, o) => { opcoesVistas.push(o); } },
                    api: async () => null, log: () => {} };
await N.enviarAviso(av12, INSCR, espiaoOpc);
await N.enviarAviso({ titulo: 'x', corpo: 'y', tag: 'vagas', url: '.', ids: ['vagas:z'] }, INSCR, espiaoOpc);
ok(opcoesVistas[0].TTL === 7200 && opcoesVistas[0].urgency === 'high', '(env) o resumo vai com TTL 2h e urgência alta', opcoesVistas[0]);
ok(opcoesVistas[1].TTL === N.TTL && !opcoesVistas[1].urgency, '    e os outros como sempre', opcoesVistas[1]);

const pedidos = [];
const apiReg = async (c, o) => { pedidos.push([c, o]); return c.indexOf('/cron_aviso_enviado?') === 0 ? [{ id: 'dia:2027-01-13:12h', enviado_em: '2027-01-13' }] : null; };
const lidos = await N.lerEnviados(apiReg, { enviados: { 'vagas:2026-09-28': '2026-09-28' } });
ok(lidos.enviados['vagas:2026-09-28'] && lidos.enviados['dia:2027-01-13:12h'],
   '(reg) o que já foi avisado = arquivo antigo + tabela', lidos.enviados);
await N.gravarEnviados(apiReg, ['dia:2027-01-13:18h'], '2027-01-13');
const post = pedidos.find((p) => p[1] && p[1].method === 'POST');
ok(post && post[0] === '/cron_aviso_enviado' && /ignore-duplicates/.test(post[1].headers.Prefer) &&
   JSON.parse(post[1].body)[0].id === 'dia:2027-01-13:18h',
   '    e o novo vai para a tabela, sem duplicar', post);
await N.gravarEnviados(apiReg, [], '2027-01-13');
ok(pedidos.filter((p) => p[1] && p[1].method === 'POST').length === 1, '    nada a gravar, nenhum pedido');

const logs = [];
await N.rodar({ vagas: [], lote: null, eventos: {}, dia: av12 }, { enviados: {} }, INSCR, '2027-01-13',
              { ...espiao([{}]), log: (m) => logs.push(m) });
ok(logs.length && logs.every((m) => !/Pagar a conta|Lutero e Spinoza/.test(m)) && /corpo omitido/.test(logs[0]),
   '(log) o corpo do resumo do dia NUNCA vai ao log público do Actions', logs);
ok(/Journal A/.test(N.textoDoLog(dCh[0])), '    e o das chamadas, que é público, continua indo');

const avEv = N.montarAvisoEventos([{ id: 'vg-1', t: 'Candidatura: Vienna', dias: 3, data: '2027-01-16' }]);
ok(/Candidatura: Vienna/.test(avEv.corpo) && !/Vienna/.test(N.textoDoLog(avEv)),
   '    o nome de uma data importante vai ao telefone, e não ao log', N.textoDoLog(avEv));

const yml = fs.readFileSync(path.join(RAIZ_D, '.github', 'workflows', 'avisos.yml'), 'utf8');
ok(!/git push/.test(yml) && /contents: read/.test(yml),
   '(reg) o workflow não escreve mais no repositório');
ok(/TZ: America\/Sao_Paulo/.test(yml), '    e roda no fuso de São Paulo');

console.log('\n' + '='.repeat(62));
console.log('FALHAS: ' + falhas.length);
falhas.forEach((f) => console.log('  - ' + f));
process.exit(falhas.length ? 1 : 0);
