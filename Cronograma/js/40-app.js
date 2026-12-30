/* CRONOGRAMA — 40-app.js
   Bootstrap: as migracoes de abertura, as sementes, os primeiros desenhos e a
   busca da entrada e do estado, mais os ouvintes de online e visibilitychange.

   E o unico arquivo com codigo executavel de topo, e carrega por ultimo. */
(function pullToRefresh(){
  let startY=null, armed=false;
  const ptr=document.getElementById("ptr");
  /* ARRASTAR SOBRE UM CONTROLE NAO E PUXAR A PAGINA. Sem esta guarda, deslizar
     o dedo sobre "Vou me candidatar" na aba Vagas — com a lista no topo e mais
     de 70px para baixo — armava o gesto e o touchend fazia location.replace: a
     pagina recarregava, e como view-hoje e o unico painel sem `hidden`, o app
     reabria no Hoje. Pior: a vaga nem chegava a ser marcada, porque o arrasto
     nao vira clique. Era exatamente o "as vezes ele volta para o Hoje".

     O gesto de atualizar continua inteiro na area livre da tela; ele so deixa
     de nascer em cima de algo que existe para ser tocado. */
  window.addEventListener("touchstart",e=>{
    var emControle = e.target && e.target.closest &&
                     e.target.closest("button, a, select, input, textarea, [contenteditable]");
    startY = (!emControle && window.scrollY<=0)? e.touches[0].clientY : null;
  },{passive:true});
  window.addEventListener("touchmove",e=>{
    if(startY===null || window.scrollY>0){return;}
    const dy=e.touches[0].clientY-startY;
    if(dy>70){ ptr.classList.add("show"); ptr.textContent="Solte para atualizar"; armed=true; }
    else{ ptr.classList.remove("show"); armed=false; }
  },{passive:true});
  window.addEventListener("touchend",()=>{
    if(armed){ ptr.textContent="Atualizando…"; location.replace(baseUrl()+"?v="+Date.now()); }
    startY=null; armed=false;
  });
})();
/* Fase 8: o service worker existe so para receber o push. Ele NAO tem ouvinte
   de fetch, entao nao intercepta o entrada.json — a unica coisa que a pagina
   ainda busca no repositorio — nem as chamadas do Supabase. */
try{
  if(avisosConfigurados()) registrarServiceWorker();
  var _btnAvisos = document.getElementById("btn-avisos");
  if(_btnAvisos) _btnAvisos.addEventListener("click", alternarAvisos);
  renderAvisos();
  curarInscricao().then(function(r){ if(r === "perdida") renderHoje(); });
  /* O toque num aviso com o app JA ABERTO nao recarrega a pagina: o service
     worker so traz a janela para a frente e manda o destino por mensagem. */
  if(navigator.serviceWorker && navigator.serviceWorker.addEventListener){
    navigator.serviceWorker.addEventListener("message", function(ev){
      var d = (ev && ev.data) || {};
      if(d.tipo !== "abrir") return;
      if(recarregarSeODiaVirou(d.url)) return;
      abrirPeloEndereco(d.url);
    });
  }
}catch(e){ console.error("avisos:", e); }
renderBackupAviso();
/* O GITHUB SAIU DOS DOIS LADOS. A subida legada foi na 9G-2 — o `enviarToques`
   e os quatro ouvintes que o chamavam (abrir, `online`, `visibilitychange`,
   `pagehide`) —, e a descida na 9G-3: o `buscarEstado`, os `aplicar*DoEstado` e
   a leitura do estado.json. Cada decisao sobe e desce pelo SYNC, que tem a
   propria fila e os proprios ouvintes. O que continua vindo do repositorio e a
   ESTRUTURA, pelo entrada.json, logo abaixo. */
try{ migrarTriagemUmaVez(); }catch(e){ console.error("migracao da triagem falhou:", e); }
document.getElementById("ver").textContent = "v"+APP_VERSION;
/* Migração do esquema v1 -> v2. Roda UMA vez, antes das sementes e de
   qualquer render. Nada é descartado: ver migrarEsquema(). */
try{ migrarEsquema(); }catch(e){ console.error("migração do esquema falhou:", e); }
/* Fase 9G-0 B2: a gaveta antiga vira `vida=arquivado` no proprio painel, uma
   vez por aparelho. Antes do mesclarEntrada, para que a entrada ja encontre as
   pecas arquivadas no lugar e nao as recrie como novas. */
try{
  var _arq = migrarArquivo();
  if(_arq.travados && _arq.travados.length)
    console.error("cron:arquivo NAO migrado: " + _arq.travados.length +
                  " entrada(s) sem projeto-pai. A gaveta ficou intacta.", _arq.travados);
}catch(e){ console.error("migracao do arquivo falhou:", e); }
/* O pos-doc virou dois paineis (27/12/2026), e as leituras de religious studies, um nucleo
   e quatro listas em reserva (28/12/2026). Uma vez por versao, e antes da mesclagem: ver
   renovarIntocado(). */
try{ if(LS(CACHE_REAPLICADO_KEY, "") !== APP_VERSION) ["posdoc", "leituras"].forEach(renovarIntocado); }
catch(e){ console.error("renovacao dos paineis falhou:", e); }
try{ mesclarEntrada(); }catch(e){ console.error("mesclagem da entrada falhou:", e); }
/* A PRIMEIRA ETAPA DA a00 NASCEU PRONTA (27/12/2026). Publicada ja concluida em
   setembro, ela nunca teve marca no banco, e a semente de 19/11 a trouxe por fazer:
   quem nasceu depois (um aparelho novo, o widget, que guarda copia propria) via o
   artigo pronto parado no Brainstorm. So mexe onde ninguem tocou nela, sem mandar
   nada ao servidor; a marca com data, sua ou de outro aparelho, vale mais. */
try{
  var _esteira = getProjs("pipeline"), _a00 = acharProj(_esteira, "a00");
  var _primeira = ((_a00 && _a00.subs) || []).find(function(s){ return s.id === "a00-1"; });
  if(_primeira && !_primeira.st && !_primeira.em){ _primeira.st = 2; setProjs("pipeline", _esteira); }
}catch(e){ console.error("acerto da a00 falhou:", e); }
/* A PRIMEIRA ABERTURA DE CADA VERSAO REPASSA O CACHE (27/12/2026). O painel novo
   nasce da semente, e a marca feita nele pelo outro aparelho pode ter chegado aqui
   com o codigo velho, que nao o conhecia. Ver reaplicarDoCache(). */
try{
  if(LS(CACHE_REAPLICADO_KEY, "") !== APP_VERSION){
    reaplicarDoCache();
    save(CACHE_REAPLICADO_KEY, APP_VERSION);
  }
}catch(e){ console.error("repasse do cache falhou:", e); }
/* As rotinas que voce criou entram na semana antes do primeiro desenho. */
try{ montarRotinas(); }catch(e){ console.error("rotinas suas falharam:", e); }
/* Depois do repasse, para a sua decisao sobre a lista ja estar aqui. */
try{ abrirListasDoArtigo(); }catch(e){ console.error("abertura das listas do artigo falhou:", e); }
/* Antes de qualquer descida: o aparelho precisa falar por `id` para que o
   estado compartilhado possa responder por `id`. */
try{ migrarGuiaToefl(); }catch(e){ console.error("migracao do guia TOEFL falhou:", e); }
try{ migrarRetomadas(); }catch(e){ console.error("migracao das retomadas falhou:", e); }
/* Esta nao publica toque — so muda a conclusao da prioridade de gaveta, do
   cron:checks do dia para a propria prioridade. Ver PRIO_MIGRADO_KEY. */
try{ migrarPrioridadesFeitas(); }catch(e){ console.error("migracao das prioridades falhou:", e); }
/* Seed do bloco de projetos por MESCLAGEM (não destrutiva).
   Acrescenta projetos e subtarefas novos sem apagar o estado já marcado. */
if(LS("cron:tecnico-seed", null) !== TEC_SEED){
  let atual = getTec().filter(function(p){return p.id !== "p5" && p.id !== "p6";});
  const base = JSON.parse(JSON.stringify(TECNICO_DEFAULT));
  base.forEach(function(pNovo){
    const pAtual = atual.find(function(p){return p.id === pNovo.id;});
    if(!pAtual){ atual.push(pNovo); return; }
    pNovo.subs.forEach(function(sNovo){
      if(!pAtual.subs.find(function(s){return s.id === sNovo.id;})) pAtual.subs.push(sNovo);
    });
  });
  setTec(atual);
  save("cron:tecnico-seed", TEC_SEED);
}
/* Seed das entregas mensais.
   Acrescenta por id ausente (n\u00e3o pula o m\u00eas inteiro) e remove o roteiro antigo,
   que fatiava o ensaio Berggruen em v\u00e1rios meses.

   E TROCA A ENTREGA SEMEADA QUE NINGUEM TOCOU (30/10/2026). A esteira andou, e
   o texto de uma meta que ja existe nunca e reescrito aqui \u2014 e isso que
   preserva o que voce editou. So muda a `art-<mes>-<i>` que ainda tem EXATAMENTE
   o texto do ROTEIRO_ANTERIOR, nao concluida e nao trazida de outro mes; e muda
   pelo caminho de uma edicao sua, setMetas + tocarMeta, para que a troca
   atravesse aparelhos. Dois aparelhos chegam a mesma chave com o mesmo valor, e
   a meta que ja chegou trocada do outro tem o texto novo e fica como esta. O que
   nao foi trocado por ter sido editado ou concluido fica no
   cron:metas-seed-relatorio, que vai junto no backup. */
/* E RETIRA A ENTREGA SEMEADA QUE PERDEU O MES (19/11/2026). Quando a esteira muda,
   ha mes que deixa de ter entrega. O indice que ficou vazio no ROTEIRO (ausente ou
   null) e a meta que ainda tem EXATAMENTE o texto do ROTEIRO_ANTERIOR, nao
   concluida e nao trazida, sai pelo caminho de uma remocao sua: setMetas +
   tocarMeta com lapide, para atravessar aparelhos. A editada, a concluida e a
   trazida ficam, e vao para o relatorio. Os meses que so o ROTEIRO_ANTERIOR
   conhece tambem sao percorridos: e la que mora o que saiu. */
/* E NAO RESSUSCITA A QUE VOCE APAGOU (27/12/2026). "Id ausente" pode ser meta nova
   ou meta que voce apagou, e o seed criava as duas: a cada roteiro novo, a apagada
   voltava. A lapide fica no cache da sincronia, com o texto que tinha: se e o mesmo
   de agora, ela nao volta. Se o texto e outro, e uma entrega nova num mes que ja teve
   lapide, e ela sobe na hora: sem isso, a lapide antiga a apagaria no aparelho que
   baixasse o estado inteiro. */
function lapideDaMeta(k, id){
  try{ var c = syncCache()[SYNC.chave("meta", k+"/"+id)]; return (c && c.del) ? c : null; }
  catch(e){ return null; }
}
/* A TROCA QUE NAO SOBE NAO GANHA HORA (27/12/2026). Fora da conta ela fica so aqui (ver
   SYNC.guarda), e com a hora de agora recusaria, ao entrar, a marca que voce fez antes no
   outro aparelho: a meta ficava concluida num e aberta no outro. */
function instanteDaTroca(k, m){
  var iso = tocarMeta(k, m, false);
  return SYNC.guarda() ? iso : null;
}
if(LS("cron:metas-seed", null) !== METAS_SEED){
  var _trocadas = [], _retiradas = [], _intocadas = [];
  var _meses = Object.keys(ROTEIRO);
  Object.keys(ROTEIRO_ANTERIOR).forEach(function(k){ if(_meses.indexOf(k) < 0) _meses.push(k); });
  _meses.forEach(function(k){
    var atual = LS("cron:metas:"+k, []).filter(function(m){
      return String(m.id).indexOf("seed-") !== 0;   // limpa o seed antigo, preserva o que voc\u00ea escreveu
    });
    var novos = ROTEIRO[k] || [], antigos = ROTEIRO_ANTERIOR[k] || [];
    var n = Math.max(novos.length, antigos.length);
    for(var i = 0; i < n; i++){
      var t = novos[i], id = "art-"+k+"-"+i, m = null, pos = -1;
      atual.forEach(function(x, q){ if(x.id===id){ m = x; pos = q; } });
      var antigo = antigos[i];
      if(!t){
        if(!m || !antigo) continue;
        if(m.t === antigo && !m.done && !m.de){
          atual.splice(pos, 1);
          save("cron:metas:"+k, atual);
          tocarMeta(k, m, true);
          _retiradas.push(k+"/"+id);
        } else {
          _intocadas.push({mes:k, id:id, t:m.t, done:!!m.done});
        }
        continue;
      }
      if(!m){
        var lapide = lapideDaMeta(k, id);
        if(lapide && (lapide.valor||{}).t === t) continue;
        m = {id:id, t:t, done:false}; atual.push(m);
        if(lapide){ save("cron:metas:"+k, atual); m.em = instanteDaTroca(k, m) || m.em; }
        continue;
      }
      if(!antigo || antigo === t || m.t === t) continue;
      if(m.t === antigo && !m.done && !m.de){
        m.t = t;
        save("cron:metas:"+k, atual);
        m.em = instanteDaTroca(k, m) || m.em;
        _trocadas.push(k+"/"+id);
      } else {
        _intocadas.push({mes:k, id:id, t:m.t, done:!!m.done});
      }
    }
    save("cron:metas:"+k, atual);
  });
  save("cron:metas-seed-relatorio", {quando:new Date().toISOString(), seed:METAS_SEED,
                                     trocadas:_trocadas, retiradas:_retiradas, intocadas:_intocadas});
  save("cron:metas-seed", METAS_SEED);
}
/* DAQUI PARA BAIXO, QUEM ESCREVE E VOCE (27/12/2026). O que o app grava sozinho ao abrir
   ja foi, e nao entra na fila de um aparelho fora da conta. Ver SYNC.guarda(). */
SYNC_ABRINDO = false;
renderOrdo(); renderHoje(); renderSemana(); renderTrilhos();
try{
  abrirPeloEndereco(location.hash);
  window.addEventListener("hashchange", function(){ abrirPeloEndereco(location.hash); });
}catch(e){ console.error("endereco:", e); }
checkUpdate();

/* ---- Entrada: o Cowork escreve, a pagina mescla ----
   O mesclarEntrada() existe desde o Passo 2 e nunca teve quem o alimentasse.
   Este e o alimentador: um arquivo no repositorio, escrito pelo Cowork a partir
   do que o pipeline produziu, com a ESTRUTURA das pecas — quais artigos, quais
   subitens, e os titulos.

   A divisao de trabalho e a de sempre: a ENTRADA manda na estrutura, o TOQUE
   manda no progresso. Por isso o mesclarEntrada() nao encosta em st nem em vida
   de subitem que ja existe. Projeto NOVO entra inteiro, com os estados que
   vierem nele — e assim que uma peca nasce ja marcada.

   Sem rede nao acontece nada: o que ja foi mesclado continua valendo. */
try{
  buscarEntrada();
  window.addEventListener("online", function(){ buscarEntrada(); });
  /* Voltar para a aba pede a VERSAO, e so ela. Ate a 9G-3 este ouvinte tambem
     chamava o buscarEstado(): o progresso descia do estado.json e uma aba
     aberta no bolso mostraria o que era verdade quando foi aberta. Agora quem
     mantem o progresso em dia e o SYNC, que tem os proprios ouvintes e o
     proprio catch-up por delta — buscar aqui seria uma segunda descida com
     regra propria, que e exatamente o que a 9G veio desfazer.

     O checkUpdate FICA, e a trava de 20s com ele. Ele so rodava no boot, entao
     uma aba deixada aberta nunca ficava sabendo de uma versao nova. Foi
     exatamente assim que o Safari do Mac passou a tarde na sincronia2 depois
     da sincronia3 no ar: marcando vagas sem publicar nada, porque o codigo que
     publica estava na versao que ele nao tinha carregado. Uma correcao que so
     chega a quem recarrega e meia correcao. */
  document.addEventListener("visibilitychange", function(){
    if(document.visibilityState !== "visible") return;
    /* A virada do dia vem ANTES da trava de 20s: voltar ao app na manha
       seguinte tem de mostrar a manha seguinte. Ver recarregarSeODiaVirou. */
    if(recarregarSeODiaVirou()) return;
    var agora = Date.now();
    if(agora - ULTIMA_BUSCA < 20000) return;
    ULTIMA_BUSCA = agora;
    try{ checkUpdate(); }catch(e){}
  });
  /* A pagina que volta do cache do navegador nao dispara visibilitychange. */
  window.addEventListener("pageshow", function(){ recarregarSeODiaVirou(); });
  /* E o app aberto na tela a meia-noite. Nunca no meio de uma digitacao: o
     render da 9A ja se recusa a destruir o que se esta escrevendo, e a virada
     do dia nao tem por que ser mais apressada que ele. */
  setInterval(function(){
    if(document.visibilityState !== "visible") return;
    var foco = document.activeElement;
    if(foco && (/^(INPUT|TEXTAREA|SELECT)$/.test(foco.tagName || "") || foco.isContentEditable)) return;
    recarregarSeODiaVirou();
  }, 60000);
}catch(e){ console.error("busca da entrada falhou:", e); }

/* ---- Abriu hoje (28/12/2026) ----
   Uma marca por dia, que nao aparece em lugar nenhum: ela diz ao banco que voce abriu o
   Cronograma, e a que horas. Serve a conta dos dias seguidos e apaga a contagem regressiva
   da tela bloqueada do iPhone (sql/cron_contagem.sql). E uma DISPENSA, como a da rotina
   atrasada e a do aviso de metas.

   A MESMA MARCA, DE NOVO, AS 20H E AS 23H (30/12/2026). O cartao vem nessas duas horas
   mesmo que voce ja tenha aberto o app, e so o apaga quem abre depois de ele aparecer. Por
   isso a primeira abertura de cada trecho grava a hora por cima. As horas sao as de
   Brasilia, como no banco: longe daqui o cartao vem na mesma hora.

   UMA VEZ POR TRECHO, VENHA DE ONDE VIER: a marca do outro aparelho vale aqui.

   ABRIR NAO E ESTAR ABERTO. No celular, app na tela e voce com ele na mao. No computador
   a janela fica aberta por dias, e a virada da meia-noite recarrega a pagina sozinha: ali
   vale o primeiro clique, tecla ou rolagem do dia. Sem essa diferenca, um Mac esquecido
   ligado diria toda noite que voce abriu, e o cartao nunca apareceria. O widget e o
   notificador rodam este arquivo sem tela de toque e sem gesto, e por isso nao marcam. */
var ABERTURA_DE = "";      /* o trecho ja marcado: a rolagem chama isto dezenas de vezes */
/* Quando veio o ultimo cartao desta noite, em milissegundos; 0 antes das 20h. */
function cartaoDesde(ms){
  var aqui = new Date(ms - 3*3600000), h = aqui.getUTCHours();     /* Brasilia e UTC-3 o ano inteiro */
  return h < 20 ? 0 : Date.UTC(aqui.getUTCFullYear(), aqui.getUTCMonth(), aqui.getUTCDate(), (h < 23 ? 20 : 23) + 3);
}
function marcarAbertura(){
  var agora = new Date(), hoje = ymd(agora), desde = cartaoDesde(agora.getTime()), trecho = hoje + "/" + desde;
  if(ABERTURA_DE === trecho) return;
  try{
    if(typeof SYNC === "undefined" || !SYNC.guarda()) return;
    ABERTURA_DE = trecho;
    var marca = syncCache()[SYNC.chave("dispensa", "abriu/" + hoje)];
    if(marca && Date.parse(marca.em) >= desde) return;
    SYNC.salvarAlteracao("dispensa", "abriu/" + hoje, {},
                         {fato:true, expira_em: rotinaExpira(hoje, ABERTURA_VIDA_DIAS)});
    SYNC.drenarFila(true);      /* com a conta ja ligada, sobe agora; senao, o iniciar() a leva */
  }catch(e){ console.error("abertura do dia:", e); }
}
try{
  if(navigator.maxTouchPoints > 0){
    var _naTela = function(){ if(document.visibilityState === "visible") marcarAbertura(); };
    document.addEventListener("visibilitychange", _naTela);
    _naTela();
  }
  ["pointerdown", "keydown", "wheel"].forEach(function(gesto){
    window.addEventListener(gesto, marcarAbertura, {passive:true});
  });
}catch(e){ console.error("abertura do dia:", e); }

/* ---- Fase 9A: a sincronia online, se este aparelho a tiver ligado ----
   ULTIMA LINHA DO BOOT, e de proposito: tudo acima ja rodou, entao um erro aqui
   nao pode deixar a pagina pela metade. E ela devolve na primeira linha quando
   cron:sync-ligado e falso, que e o padrao.

   DESDE A 9G ELA E A SINCRONIA, e nao mais uma segunda ao lado de outra: os
   ouvintes do GitHub sairam (subida na 9G-2, descida na 9G-3) e o que restou
   acima e o entrada.json, que traz ESTRUTURA e nao progresso. Um aparelho que
   nao entrou nao sincroniza — nao ha mais caminho de reserva por baixo. */
/* Fase 9B: as prioridades sao o primeiro dominio a usar a camada. O registro
   mora aqui, e nao dentro do 15-sync.js, porque a camada e infraestrutura e nao
   pode conhecer dominio nenhum — quem conhece os dois lados e o bootstrap. */
try{ SYNC.assinarDominio("prioridade", aplicarPrioridadeOnline); }
catch(e){ console.error("sincronia: dominio prioridade:", e); }
/* Fase 9C-2: as metas sao o segundo dominio. */
try{ SYNC.assinarDominio("meta", aplicarMetaOnline); }
catch(e){ console.error("sincronia: dominio meta:", e); }
/* Fase 9C-3: as datas importantes sao o terceiro. */
try{ SYNC.assinarDominio("evento", aplicarEventoOnline); }
catch(e){ console.error("sincronia: dominio evento:", e); }
/* Fase 9D (1 de 5): a triagem das vagas. Retomadas, registro, rotinas e
   dispensas continuam LEGADOS. */
try{ SYNC.assinarDominio("triagem", aplicarTriagemOnline); }
catch(e){ console.error("sincronia: dominio triagem:", e); }
/* Fase 9D (2 de 5): as retomadas silenciadas. Rotinas e dispensas continuam
   LEGADAS. */
try{ SYNC.assinarDominio("retomada", aplicarRetomadaOnline); }
catch(e){ console.error("sincronia: dominio retomada:", e); }
/* Fase 9D (3 de 5): o registro datado. NAO e assinarDominio, e nao por
   distracao: o registro nao mora em cron_estado — tem tabela propria, e a
   camada trata os dois caminhos separados porque as regras sao outras (nao ha
   relogio nem lapide para historico). Rotinas e dispensas continuam LEGADAS. */
try{ SYNC.assinarRegistro(aplicarRegistroOnline); }
catch(e){ console.error("sincronia: registro datado:", e); }
/* Fase 9D (4 de 5): as marcas de rotina do dia. Elas NUNCA atravessaram
   aparelho — nao havia caminho legado a preservar aqui, so um a estrear. */
try{ SYNC.assinarDominio("rotina", aplicarRotinaOnline); }
catch(e){ console.error("sincronia: dominio rotina:", e); }
/* Fase 9D (5 de 5): as dispensas de rotina atrasada. Fecha a 9D — e, como a
   rotina, estreia em vez de migrar: cron:hoje-dispensados tambem nunca
   atravessou aparelho. */
try{ SYNC.assinarDominio("dispensa", aplicarDispensaOnline); }
catch(e){ console.error("sincronia: dominio dispensa:", e); }
/* Fase 9E: os Trilhos. O `item` e o unico dominio com DOIS escritores reais —
   voce e o pipeline, pelo `--registrar` —, e a fronteira que os separa esta no
   dado e nao no desempate: o pipeline recusa subitem de prova "estrela". O
   `toefl` vem junto por ser progresso pela mesma regra. */
try{ SYNC.assinarDominio("item", aplicarItemOnline); }
catch(e){ console.error("sincronia: dominio item:", e); }
/* A ESTRUTURA QUE VOCE DECIDE (19/11/2026): nome de peca e de etapa,
   arquivamento de peca, submissao, item feito a mao. Ficou de fora da 9E porque
   dependia do merge de tres vias e da cron_estrutura_base; as duas existem
   desde 30/10. Ver os aplicadores no 10-nucleo.js. */
try{ SYNC.assinarDominio("estrutura_proj", aplicarEstruturaProjOnline); }
catch(e){ console.error("sincronia: dominio estrutura_proj:", e); }
try{ SYNC.assinarDominio("estrutura_sub", aplicarEstruturaSubOnline); }
catch(e){ console.error("sincronia: dominio estrutura_sub:", e); }
try{ SYNC.assinarDominio("toefl", aplicarToeflOnline); }
catch(e){ console.error("sincronia: dominio toefl:", e); }
try{ renderConta(); }catch(e){}
/* DEPOIS do iniciar(), e nao antes: a publicacao das decisoes anteriores ao
   corte precisa da sincronia LIGADA para ter onde escrever, e o iniciar() e
   quem estabelece a sessao. Rodando antes, ela devolveria na primeira linha e
   gravaria a trava sem ter publicado nada — o pior dos dois mundos. */
try{
  SYNC.iniciar().then(function(){
    try{ renderConta(); }catch(e){}
    try{
      var pub = publicarDecisoesAntigas();
      if(pub && (pub.triagem || pub.itens)){
        try{ renderVistaVagas(); }catch(e){}
        try{ renderProcessos(); }catch(e){}
      }
    }catch(e){ console.error("publicacao das decisoes antigas:", e); }
    /* A lista de vagas pode ter chegado antes da conta. */
    try{ acertarDatasDasVagas(); }catch(e){ console.error("datas das vagas:", e); }
    /* Depois do carregarEstado (dentro do iniciar): a publicacao unica da
       estrutura confere no cache o que ja esta online, para nao subir de novo. */
    try{ publicarEstruturaAntiga(); }catch(e){ console.error("publicacao da estrutura antiga:", e); }
  });
}catch(e){ console.error("sincronia online:", e); }
