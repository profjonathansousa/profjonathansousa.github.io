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
console.log('\n=== Dia. Os quatro momentos ===');
const D = await import('../avisos/dia.mjs');
const em = (h, m) => new Date(2026, 9, 8, h, m);          /* quinta, 08/10 */
ok(D.momentoDaHora(em(6, 30)) === 'manha', '(dia) 06:30 é a manhã');
ok(D.momentoDaHora(em(6, 28)) === 'manha', '    e o disparo de 06:28 também (folga de 15 min)');
ok(D.momentoDaHora(em(6, 14)) === null, '    mas 06:14 ainda não é nada');
ok(D.momentoDaHora(em(7, 59)) === 'manha' && D.momentoDaHora(em(8, 0)) === null,
   '    e a manhã fecha 90 min depois: atrasado demais não sai');
ok(D.momentoDaHora(em(12, 58)) === 'tarde' && D.momentoDaHora(em(18, 58)) === 'noite' &&
   D.momentoDaHora(em(22, 58)) === 'fim', '    tarde, noite e fim nos disparos do pg_cron');
ok(D.momentoDaHora(em(10, 17)) === null,
   '    a rede de segurança do GitHub fora da janela não manda resumo');

console.log('\n=== Dia. O aplicativo carregado, com linhas do cron_estado ===');
const RAIZ_D = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const FONTE_APP = D.fonteDoApp(RAIZ_D);
const ENTRADA = fs.readFileSync(path.join(RAIZ_D, 'Cronograma', 'entrada.json'), 'utf8');
const L = (dominio, chave, valor, extra) => Object.assign(
  { dominio, chave, valor, del: false, em: '2026-10-07T12:00:00.000Z', aparelho: 'outro',
    servidor_em: '2026-10-07T12:00:01.000000Z' }, extra || {});
const LINHAS_DIA = [
  L('prioridade', '2026-W41/p1', { tipo: 'livre', t: 'Pagar a conta', feito_em: '' }),
  L('prioridade', '2026-W41/p2', { tipo: 'livre', t: 'Feita ontem', feito_em: '2026-10-07' }),
  L('prioridade', '2026-W41/p3', { tipo: 'livre', t: 'Apagada', feito_em: '' }, { del: true }),
  L('prioridade', '2026-W41/p4', { tipo: 'trilho', painel: 'pipeline', projId: 'a01', t: 'Lutero e Spinoza', feito_em: '' }),
  L('rotina', '2026-10-08/qui-leit', { feito: true }),
  L('rotina', '2026-10-07/qua-leit', { feito: true })
];
const appQui = D.carregarApp({ fonte: FONTE_APP, entrada: ENTRADA, linhas: LINHAS_DIA,
                               instante: em(6, 30).getTime() });
const rQui = D.resumoDoDia(appQui);
ok(rQui.data === '2026-10-08' && rQui.nome === 'Quinta', '(dia) o contexto vive na data pedida', [rQui.data, rQui.nome]);
const nomesPr = rQui.prioridades.map((p) => p.nome);
ok(nomesPr.indexOf('Pagar a conta') > -1, '    a prioridade da semana chegou pelo SYNC.aplicarRemoto', nomesPr);
ok(nomesPr.indexOf('Feita ontem') < 0, '    a livre cumprida ontem sai, como no Hoje', nomesPr);
ok(nomesPr.indexOf('Apagada') < 0, '    e a lápide vale', nomesPr);
const trilho = rQui.prioridades.find((p) => p.nome === 'Lutero e Spinoza');
ok(trilho && trilho.aberta && trilho.etapa === appQui.estagioDoTrilho('pipeline', 'a01').subT,
   '    a de trilho traz o ESTÁGIO REAL, lido do trilho', trilho);
const rotQui = rQui.rotinas.find((x) => x.id === 'qui-leit');
ok(rotQui && rotQui.feita, '    a rotina marcada em outro aparelho vem marcada', rQui.rotinas);
ok(rQui.rotinas.some((x) => /^TOEFL · Writing/.test(x.titulo)),
   '    e a rotina de processo vira a ação do dia (quinta: Writing)', rQui.rotinas.map((x) => x.titulo));
// O Joel está de férias até o planejamento de fevereiro de 2027: a quinta não tem
// hora de aula. A âncora continua chegando, e quem prova é o domingo.
ok(rQui.ancoras.length === 0, '    e sem hora de aula: o Joel está de férias', rQui.ancoras);
const rDom = D.resumoDoDia(D.carregarApp({ fonte: FONTE_APP, entrada: ENTRADA, linhas: LINHAS_DIA,
                                           instante: new Date(2026, 9, 11, 12, 0).getTime() }));
ok(rDom.nome === 'Domingo' && rDom.ancoras.length === 1 && /^9h00 · Escola Bíblica/.test(rDom.ancoras[0]),
   '    a âncora do domingo chega ao resumo', rDom.ancoras);

const appSab = D.carregarApp({ fonte: FONTE_APP, entrada: ENTRADA, linhas: LINHAS_DIA,
                               instante: D.instanteDeAmanha(new Date(2026, 9, 9, 23, 0)) });
const rSab = D.resumoDoDia(appSab);
ok(rSab.data === '2026-10-10' && rSab.nome === 'Sábado', '(dia) amanhã é outro contexto, ao meio-dia', [rSab.data, rSab.nome]);
ok(!rSab.rotinas.some((x) => /TOEFL/.test(x.titulo)), '    e no sábado o TOEFL não pede nada');
const appSeg = D.carregarApp({ fonte: FONTE_APP, entrada: ENTRADA, linhas: LINHAS_DIA,
                               instante: new Date(2026, 9, 12, 12, 0).getTime() });
const rSeg = D.resumoDoDia(appSeg);
ok(rSeg.prioridades.length === 0, '(dia) segunda é semana nova: as prioridades da W41 não vêm junto', rSeg.prioridades);

console.log('\n=== Dia. Os textos ===');
const avManha = D.montarAvisoDoDia('manha', rQui, null);
ok(avManha.titulo === 'Quinta · ' + rQui.eixo, '(dia) manhã: o título é o dia e o eixo', avManha.titulo);
ok(/Pagar a conta/.test(avManha.corpo) && /Lutero e Spinoza → /.test(avManha.corpo),
   '    com as prioridades abertas', avManha.corpo);
ok(!/Leitura, 2 h/.test(avManha.corpo), '    sem a rotina já marcada', avManha.corpo);
ok(avManha.tag === 'dia' && avManha.ttl === 2 * 3600 && avManha.urgencia === 'high',
   '    tag única do dia, TTL curto e urgência alta', [avManha.tag, avManha.ttl, avManha.urgencia]);
ok(JSON.stringify(avManha.ids) === '["dia:2026-10-08:manha"]', '    identidade dia:<data>:<momento>', avManha.ids);

const tudoFeito = { ...rQui, prioridades: [], rotinas: rQui.rotinas.map((x) => ({ ...x, feita: true })) };
ok(D.montarAvisoDoDia('tarde', tudoFeito, null) === null && D.montarAvisoDoDia('noite', tudoFeito, null) === null,
   '(dia) tarde e noite: nada aberto, nada a dizer');
const avTarde = D.montarAvisoDoDia('tarde', rQui, null);
ok(avTarde && /\(1 de 2 feitas\)/.test(avTarde.corpo), '    com algo aberto, diz quanto já foi', avTarde && avTarde.corpo);

const avFim = D.montarAvisoDoDia('fim', { ...rSab, dia: 0, nome: 'Domingo' }, rSeg);
ok(/amanhã é segunda/.test(avFim.titulo), '(dia) 23h: o fechamento olha para amanhã', avFim.titulo);
ok(/Segunda é decisão/.test(avFim.corpo), '    e na véspera de segunda lembra de eleger as prioridades', avFim.corpo);
ok(/Rotinas de amanhã: Manutenção ministerial/.test(avFim.corpo), '    com as rotinas de amanhã', avFim.corpo);

const dadosComDia = { vagas: [], lote: null, eventos: {}, dia: avManha };
ok(N.decidir(dadosComDia, { enviados: {} }, '2026-10-08')[0] === avManha,
   '(dia) o resumo entra primeiro no decidir');
ok(N.decidir(dadosComDia, { enviados: { 'dia:2026-10-08:manha': '2026-10-08' } }, '2026-10-08').length === 0,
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
await N.enviarAviso(avManha, INSCR, espiaoOpc);
await N.enviarAviso({ titulo: 'x', corpo: 'y', tag: 'vagas', url: '.', ids: ['vagas:z'] }, INSCR, espiaoOpc);
ok(opcoesVistas[0].TTL === 7200 && opcoesVistas[0].urgency === 'high', '(env) o resumo vai com TTL 2h e urgência alta', opcoesVistas[0]);
ok(opcoesVistas[1].TTL === N.TTL && !opcoesVistas[1].urgency, '    e os outros como sempre', opcoesVistas[1]);

const pedidos = [];
const apiReg = async (c, o) => { pedidos.push([c, o]); return c.indexOf('/cron_aviso_enviado?') === 0 ? [{ id: 'dia:2026-10-08:manha', enviado_em: '2026-10-08' }] : null; };
const lidos = await N.lerEnviados(apiReg, { enviados: { 'vagas:2026-09-28': '2026-09-28' } });
ok(lidos.enviados['vagas:2026-09-28'] && lidos.enviados['dia:2026-10-08:manha'],
   '(reg) o que já foi avisado = arquivo antigo + tabela', lidos.enviados);
await N.gravarEnviados(apiReg, ['dia:2026-10-08:tarde'], '2026-10-08');
const post = pedidos.find((p) => p[1] && p[1].method === 'POST');
ok(post && post[0] === '/cron_aviso_enviado' && /ignore-duplicates/.test(post[1].headers.Prefer) &&
   JSON.parse(post[1].body)[0].id === 'dia:2026-10-08:tarde',
   '    e o novo vai para a tabela, sem duplicar', post);
await N.gravarEnviados(apiReg, [], '2026-10-08');
ok(pedidos.filter((p) => p[1] && p[1].method === 'POST').length === 1, '    nada a gravar, nenhum pedido');

const logs = [];
await N.rodar({ vagas: [], lote: null, eventos: {}, dia: avManha }, { enviados: {} }, INSCR, '2026-10-08',
              { ...espiao([{}]), log: (m) => logs.push(m) });
ok(logs.length && logs.every((m) => !/Pagar a conta|Lutero e Spinoza/.test(m)) && /corpo omitido/.test(logs[0]),
   '(log) o corpo do resumo do dia NUNCA vai ao log público do Actions', logs);
ok(/Journal A/.test(N.textoDoLog(dCh[0])), '    e o das chamadas, que é público, continua indo');

const yml = fs.readFileSync(path.join(RAIZ_D, '.github', 'workflows', 'avisos.yml'), 'utf8');
ok(!/git push/.test(yml) && /contents: read/.test(yml),
   '(reg) o workflow não escreve mais no repositório');
ok(/TZ: America\/Sao_Paulo/.test(yml), '    e roda no fuso de São Paulo');

console.log('\n' + '='.repeat(62));
console.log('FALHAS: ' + falhas.length);
falhas.forEach((f) => console.log('  - ' + f));
process.exit(falhas.length ? 1 : 0);
