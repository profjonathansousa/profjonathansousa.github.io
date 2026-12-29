/* CRONOGRAMA — 20-regras.js
   Logica de dominio e derivacao: trilhos, estagios, prioridades, motor,
   retomadas, processos, TOEFL, vagas, datas e revisao dominical.

   O CRITERIO DA DIVISAO: se a funcao produz a resposta sem tocar no DOM, ela
   mora aqui e nao em 30-render.js — mesmo quando devolve HTML. */
function podarDispensados(){
  var disp = LS(ATRASO_KEY, {}) || {}, out = {};
  var limite = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate()-ATRASO_DIAS));
  Object.keys(disp).forEach(function(k){ if(String(k).slice(0,10) >= limite) out[k] = disp[k]; });
  return out;
}
function atrasadas(){
  var out = [], disp = LS(ATRASO_KEY, {}) || {};
  for(var k=ATRASO_DIAS; k>=1; k--){
    var dt = new Date(now.getFullYear(), now.getMonth(), now.getDate()-k);
    var dia = ymd(dt), D = DIAS[dt.getDay()];
    if(!D) continue;
    var ck = LS("cron:checks:"+dia, {}) || {};
    D.tasks.forEach(function(t){
      if(t.desde && dia < t.desde) return;   /* ainda nao conta: ver DIAS */
      /* O PROCESSO NAO PEDIU NADA NAQUELE DIA, ENTAO NADA FICOU PARA TRAS. Sem
         isto a revisao cobraria o TOEFL nos dias que a rampa deixou livres. E o
         nome sai dele, como no Hoje: a rotina de processo nao tem texto proprio. */
      var ac = t.processo ? acaoDoDiaDoProcesso(t.processo, dia) : null;
      if(t.processo && !ac) return;
      if(ck[t.id]) return;
      if(disp[dia+"|"+t.id]) return;
      out.push({dia:dia, id:t.id, t:(ac ? ac.t : t.t), nome:D.nome});
    });
  }
  return out;
}
function weekOfMonth(d){return Math.min(4, Math.ceil(d.getDate()/7));}
const wom = weekOfMonth(now);
const phase = wom<=2 ? "livre" : (wom===3 ? "ebd1" : "ebd2");
/* A fase que o CALENDARIO previa. Só serve para o aviso. */
function faseDoCalendario(){
  const P=TOEFL_PLANO, h=ymd(now);
  return h < P.fase2 ? "f1" : (h < P.fase3 ? "f2" : "f3");
}
/* A ETAPA DA RAMPA QUE VALE NUMA DATA ("aaaa-mm-dd"). null antes do comeco e do
   dia da prova em diante: fora do plano, o TOEFL nao pede nada. */
function toeflEtapa(iso){
  if(iso >= TOEFL_PLANO.prova) return null;
  return TOEFL_RAMPA.filter(function(e){ return e.de <= iso; }).pop() || null;
}
/* O EXERCICIO DE UMA DATA, ou null nos dias que a rampa deixa livres. A posicao na
   fila e o numero de sessoes previstas desde o comeco da etapa. ELA SAI DA DATA, E
   NAO DAS MARCAS: assim os dois aparelhos, o aviso e o widget chegam ao mesmo
   exercicio, e a sessao que falhou nao empurra as seguintes. */
function toeflDoDia(iso){
  var et = toeflEtapa(iso); if(!et) return null;
  var utc = function(s){ var p = s.split("-").map(Number); return Date.UTC(p[0], p[1]-1, p[2]); };
  var lugar = et.dias.indexOf(new Date(utc(iso)).getUTCDay()); if(lugar < 0) return null;
  var semanas = Math.floor((utc(iso) - utc(et.de)) / (7*86400000));
  return TOEFL_FILA[(semanas*et.dias.length + lugar) % TOEFL_FILA.length];
}
/* O ritmo em palavras, para a aba Processos: o de agora e o da proxima etapa. */
function toeflRitmo(){
  var hoje = ymd(now), et = toeflEtapa(hoje);
  var prox = TOEFL_RAMPA.filter(function(e){ return e.de > hoje; })[0];
  var ritmo = function(e){
    var nomes = e.dias.map(function(d){ return DIAS[d].nome.toLowerCase(); });
    return e.dias.length+" dias por semana: "+nomes.slice(0,-1).join(", ")+" e "+nomes[nomes.length-1];
  };
  if(!et) return prox ? "Come\u00e7a em "+fmtData(prox.de)+". "+ritmo(prox) : "";
  return ritmo(et)+(prox ? ". A partir de "+fmtData(prox.de)+", "+prox.dias.length+" dias" : "");
}
function toeflFase(){
  try{
    const dias = diasAte(TOEFL_PLANO.prova);
    if(dias < 0) return null;              // prova já passou
    const fid = currentFaseId(); if(!fid) return null;
    const r = TOEFL_ROTULO[fid], falta = nucleoQueFalta(fid);
    return {dias, sem: Math.max(0, Math.ceil(dias/7)), fid, provisoria: !!TOEFL_PLANO.janela,
            fase:r.fase, foco:r.foco, falta:falta.length};
  }catch(e){ return null; }
}
/* Guia TOEFL — conteúdo por fase, marcável e com links (persistido)

   NUCLEO E REFORCO. `n:true` e nucleo: e o que a fase SEGUINTE precisa para
   fazer sentido, e o que da para fazer sozinho. `n:false` e reforco: vale a
   pena, mas nao tranca nada — tipicamente o que depende de terceiro, de
   dinheiro ou de agenda que nao e sua. Foi assim que a Fase 3 pos "feedback
   externo (tutor)" no reforco: uma tarefa que pode ser inviavel nao pode
   congelar a trilha inteira.

   O `id` E A IDENTIDADE, E ELE NAO PODE MUDAR (Fase 6A). Ate aqui a marcacao
   morava em cron:toefl-guia:<fase> indexada por POSICAO, e por isso a ordem
   desta lista era intocavel: reordenar movia as marcacoes para os itens
   errados, em silencio. Agora a marca mora em cron:toefl-guia endereçada pelo
   `id`, e o risco mudou de lugar — a ordem e o texto ficaram livres, e quem
   nao pode mudar (nem ser reaproveitado em outro item) e o `id`. Ele e global
   e nao leva a fase junto, para que a marca siga o item se ele mudar de fase.
   A separacao visual entre nucleo e reforco continua acontecendo na hora de
   desenhar, e cada item continua levando consigo o indice original. */
function guiaFeito(iid){ var r = guiaStore()[iid]; return !!(r && r.feito); }
/* Grava a marca e enfileira o toque no mesmo ato, com o MESMO instante: o
   enfileirarToque devolve o iso que usou, e guardar outro valor aqui faria os
   dois lados discordarem sobre quando aquilo aconteceu.

   Desmarcar viaja (feito:false com instante proprio). Ausencia nao viaja, e
   nao e false: e "nunca decidido". */
/* O FUNIL DO GUIA (Fase 9E), e o unico escritor. O `quandoISO` existe para a
   migracao, que publica marcacao antiga com um piso fixo no passado — sem ele
   uma marca de meses atras subiria com a data de hoje e venceria uma decisao
   recente do outro aparelho. */
function marcarGuia(iid, feito, quandoISO){
  var st = guiaStore();
  var iso = instanteISO(quandoISO);
  st[iid] = {feito:!!feito, em:iso};
  save(TOEFL_GUIA_KEY, st);
  try{
    if(typeof SYNC !== "undefined" && SYNC.guarda()){
      SYNC.salvarAlteracao("toefl", String(iid), {feito: !!feito}, {em: iso});
    }
  }catch(e){ try{ console.error("sync: toefl nao subiu:", e); }catch(e2){} }
  return iso;
}
/* MESMA ASSINATURA DE SEMPRE: devolve {indice:true} da fase pedida. Quem chama
   (guiaItens) continua sem precisar saber que a identidade virou `id`. */
function guiaChecks(fid){
  var g = TOEFL_GUIA[fid]; if(!g) return {};
  var st = guiaStore(), out = {};
  g.itens.forEach(function(it, i){ if(st[it.id] && st[it.id].feito) out[i] = true; });
  return out;
}
/* Itens de uma fase com o INDICE ORIGINAL preso a cada um. Tudo o que desenha
   ou conta passa por aqui, para que ninguem precise lembrar de que a chave de
   marcacao e a POSICAO no array. */
function guiaItens(fid){
  const g=TOEFL_GUIA[fid]; if(!g) return [];
  const st=guiaChecks(fid);
  return g.itens.map((it,i)=>({i:i, iid:it.id, t:it.t, nucleo:!!it.n, feito:!!st[i]}));
}
function nucleoQueFalta(fid){ return guiaItens(fid).filter(x=>x.nucleo && !x.feito); }
function guiaQueFalta(fid){ return guiaItens(fid).filter(x=>!x.feito); }
/* A FASE AVANCA PELO NUCLEO, E NAO PELO CALENDARIO.
   A primeira fase cujo nucleo ainda nao fechou e a fase corrente. Fechados
   todos, a corrente e a ultima: a Fase 3 nao tem para onde avancar, e a
   prova continua sendo a unica data dura deste plano. */
function currentFaseId(){
  if(diasAte(TOEFL_PLANO.prova) < 0) return null;
  for(let k=0;k<TOEFL_FASES.length;k++){
    if(nucleoQueFalta(TOEFL_FASES[k]).length) return TOEFL_FASES[k];
  }
  return TOEFL_FASES[TOEFL_FASES.length-1];
}
/* Marcar um item do nucleo pode AVANCAR A FASE, e a fase aparece nos dois
   lugares: no corpo do processo e no banner de execucao do Hoje. Por isso os
   dois sao redesenhados — redesenhar so um deixaria o outro mentindo ate o
   proximo carregamento. */
function calcularRecalibragem(){
  const dias = diasAte(TOEFL_PLANO.prova);
  if(dias < 0) return null;
  const atual = currentFaseId(); if(!atual) return null;
  const desde = TOEFL_FASES.indexOf(atual);
  const fases = TOEFL_FASES.slice(desde).map(fid=>({fid:fid, falta:guiaQueFalta(fid).length}));
  const total = fases.reduce((s,f)=>s+f.falta, 0);
  const semanas = Math.max(1, dias/7);
  /* Fase sem nada pendente ainda ocupa tempo: dividir a janela pelo numero de
     pendencias faria a dela virar zero e empurraria a fase seguinte para
     comecar hoje. O piso de 1 mantem a ordem das janelas legivel. */
  const peso = fases.map(f=>Math.max(1, f.falta));
  const somaPeso = peso.reduce((s,x)=>s+x, 0);
  let acumulado = 0;
  const janelas = fases.map((f,k)=>{
    acumulado += dias * (peso[k]/somaPeso);
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + Math.round(acumulado));
    return {fid:f.fid, falta:f.falta, ate:ymd(d)};
  });
  if(janelas.length) janelas[janelas.length-1].ate = TOEFL_PLANO.prova;
  /* `prova` diz para qual data a conta foi feita: ver renderRecalibragem. */
  return {quando:new Date().toISOString(), prova:TOEFL_PLANO.prova, dias:dias, restantes:total,
          semanas:Math.round(semanas*10)/10,
          porSemana:Math.round((total/semanas)*10)/10, janelas:janelas};
}
function avisoDoCalendario(){
  const real=currentFaseId(), cal=faseDoCalendario();
  if(!real || TOEFL_FASES.indexOf(cal) <= TOEFL_FASES.indexOf(real)) return "";
  const marco = cal==="f2" ? TOEFL_PLANO.fase2 : TOEFL_PLANO.fase3;
  const nome = TOEFL_ROTULO[cal].fase.replace(/ \u00b7 .*$/, "");
  const atraso = diasAte(marco);
  return `<div class="aviso-cal">O calend\u00e1rio previa a <b>${nome}</b> desde ${
    fmtData(marco)}${atraso<0?" \u2014 h\u00e1 "+(-atraso)+" dia"+(atraso===-1?"":"s"):""}.
    A fase agora anda pelo n\u00facleo, ent\u00e3o a data virou aviso: nada avan\u00e7a sozinho e nada congela.</div>`;
}
function processoDef(pid){
  for(var i=0;i<PROCESSOS.length;i++){ if(PROCESSOS[i].id===pid) return PROCESSOS[i]; }
  return null;
}

/* ================= PROCESSO DERIVADO DE UM TRILHO =================
   A aba prometia "a estrutura completa de um trabalho complexo" e entregava um
   processo so, porque PROCESSOS e uma lista escrita a mao. Um artigo nao cabe
   nessa lista: sao 13 na esteira, mudam a cada ciclo e vem do entrada.json.

   Entao PROCESSOS deixa de ser A lista e passa a ser a lista dos processos
   ESCRITOS A MAO. Os outros sao derivados do trilho a cada desenho, pelos
   dados que ja existem. NENHUM METADADO NOVO, nenhuma chave de localStorage,
   nenhum tipo de toque, nenhum cadastro paralelo.

   COMECADO E UMA DEFINICAO SO: alguma etapa em andamento ou feita. O motor e as
   retomadas usam a mesma, em linha, no laco em que apuram `ultimo` e `temAtivo`.

   ATE 28/12/2026 BASTAVA A DATA. Uma etapa marcada e desmarcada em seguida guarda o
   `em` do ultimo toque, e um projeto em que nada foi feito aparecia como em curso e
   era cobrado como parado. A data diz quando voce mexeu; o que diz se comecou e a
   marca. Pelo mesmo motivo, adiar uma etapa nao comeca o projeto. */
function projetoComecou(pr){
  var subs = (pr && pr.subs) || [];
  for(var i=0;i<subs.length;i++){
    if(normSub(subs[i]).st > 0) return true;
  }
  return false;
}
/* X DE Y ETAPAS, e nada mais fino do que isso. O `medida` ({feito,total}) existe
   no esquema e ja e desenhado nos Trilhos, mas esta vazio nos 78 subitens reais:
   usa-lo aqui seria inventar tamanho. Subitem "nao se aplica" sai da conta —
   ele nao e etapa que falta, e etapa que nao existe para este projeto. */
function resumoDoTrilho(pid, pr){
  var total = 0, feito = 0, ultimo = "", pos = {};
  (pr.subs || []).forEach(function(sx){
    var x = normSub(sx);
    if(x.em && x.em > ultimo) ultimo = x.em;
    if(x.vida === "inaplicavel" || estaArquivado(x)) return;
    pos[x.id] = ++total;
    if(x.st === 2) feito++;
  });
  /* A POSICAO DA ETAPA ATUAL NAO SE DEDUZ DA CONTAGEM. `feito + 1` so acerta quando
     as conclusoes sao um prefixo da lista, e nao sao: fechar a etapa 3 antes da 2 e
     comum na esteira. A posicao vem da propria etapa que o estagioDoTrilho aponta, e
     por isso a tela nao se contradiz nem na lista de leitura, que pula a adiada. */
  var et = estagioDoTrilho(pid, pr.id), posAtual = (et && !et.concluido && pos[et.subId]) || 0;
  return {
    /* "Etapa 3 de 6" e uma CONTAGEM, nao uma sintese: o texto da etapa nunca e
       reescrito. Ele aparece verbatim no corpo, na linha "Agora". */
    fase: !total ? "sem etapas"
        : posAtual ? ((ehLeitura(pid) ? "Leitura " : "Etapa ") + posAtual + " de " + total)
        : "sem etapa aberta",
    feito: feito, total: total, falta: total - feito,
    /* Dias do calendario, e nunca negativo: `now` e a hora em que a pagina abriu, e o
       que se marca depois dela dava "-1 dias" (28/12/2026). */
    dias: isFinite(Date.parse(ultimo)) ? Math.max(0, -diasAte(ymd(new Date(ultimo)))) : null,
    estagio: (et && !et.concluido) ? et : null
  };
}
function corpoDoTrilho(pid, pr){
  var r = resumoDoTrilho(pid, pr);
  var atual = r.estagio ? r.estagio.subId : "";
  var h = '<div class="g-body">';
  if(pr.n) h += '<p class="g-meta">' + escapeHtml(pr.n) + '</p>';
  /* A LINHA "Agora" SAIU (10/09), e a razao e que ela dizia duas vezes a mesma
     coisa: o mesmo subitem aparecia aqui em cima e de novo na lista logo
     abaixo, ali marcado "agora". Num trilho de tres etapas isso e metade do
     painel repetindo-se. A lista NAO perdeu nada — ela ja destaca a etapa
     corrente pelo rotulo e pela classe .agora, que e a mesma marcacao visual.
     O `atual` continua sendo calculado, e continua sendo ele quem marca. */
  h += '<div class="g-grupo primeiro">' + (ehLeitura(pid) ? "Leituras" : "Etapas") + ' <em>\u00b7 ' +
       r.feito + ' de ' + r.total + ' conclu\u00eddas</em></div>';
  vivos(pr.subs).forEach(function(sx){
    var x = normSub(sx);
    /* O SELO DIZ DE QUEM DEPENDE A ETAPA. Os dois campos vem do entrada.json e
       estao preenchidos nos 78 subitens: `prova` diz quem fecha (estrela e
       decisao sua, maquina e o pipeline) e `onde` diz o lugar. Nenhum dos dois
       e inventado aqui, e nenhum e alterado. */
    var selo = x.prova && TRILHO_PROVA[x.prova]
      ? '<span class="pr-estrela">' + TRILHO_PROVA[x.prova] + '</span>' : "";
    var onde = x.onde ? '<span class="sub-onde">' + escapeHtml(x.onde) + '</span>' : "";
    var marca = x.vida === "inaplicavel" ? "n\u00e3o se aplica"
              : x.st === 2 ? (ehLeitura(pid) ? "lida" : "feita")
              : x.id === atual ? "agora" : (x.st === 1 ? "em curso" : "falta");
    h += '<div class="proc-linha' + (x.id === atual ? ' agora' : '') + '">' +
         '<span class="pl-r">' + marca + '</span>' +
         '<span class="pl-v">' + escapeHtml(x.t || "") + ' ' + onde + selo + '</span></div>';
  });
  return h + '</div>';
}
/* SOMENTE LEITURA. Sem acoes e sem acao do dia — as duas por decisao, nao por
   falta de dado. Um artigo nao tem semana como a TOEFL_RAMPA, e inventar uma
   seria inventar metadado; e concluir etapa continua sendo do Trilho, do Hoje e
   do pipeline, pelo toque `registro`. Um segundo lugar de marcar seria um
   segundo mecanismo de conclusao. */
function processoDeTrilho(pid, pr){
  return {
    id: "trilho:" + pid + "/" + pr.id,
    /* A lista do artigo tem o nome do artigo: sem isto os dois sairiam iguais. */
    titulo: (ehLeitura(pid) ? "Leituras \u00b7 " : "") + (pr.t || pr.id),
    resumo:    function(){ return resumoDoTrilho(pid, pr); },
    acaoDoDia: function(){ return null; },
    linhas:    function(){ return ""; },
    corpo:     function(){ return corpoDoTrilho(pid, pr); },
    acoes:     function(){ return ""; }
  };
}
/* A LISTA VISIVEL: os escritos a mao primeiro, depois os trilhos comecados e
   nao concluidos. A ordem e a dos PAINEIS e a dos projetos dentro de cada
   painel — estavel e sem heuristica: nada de "estagio mais avancado", que
   mudaria a ordem da tela a cada marcacao. */
function processosVisiveis(){
  var out = PROCESSOS.slice();
  PAINEIS.forEach(function(P){
    vivos(getProjs(P.id)).forEach(function(pr){
      if(projConcluido(pr)) return;
      if(!projetoComecou(pr)) return;
      out.push(processoDeTrilho(P.id, pr));
    });
  });
  return out;
}

/* A PONTE PROCESSO -> HOJE. O Hoje nao sabe mais o que o TOEFL faz na terca:
   ele pergunta. Devolve null quando o processo nao pede nada naquele dia.
   `dia` e uma DATA ("aaaa-mm-dd"), e sem ela vale hoje. Era o dia da semana ate a
   rampa do TOEFL: a mesma segunda e livre em janeiro e tem sessao em abril. */
function acaoDoDiaDoProcesso(pid, dia){
  const P = processoDef(pid); if(!P || !P.acaoDoDia) return null;
  const a = P.acaoDoDia(dia || dateKey);
  return a ? {processo:pid, titulo:P.titulo, comp:a.comp, t:a.t, n:a.n} : null;
}

/* A preferencia de abertura herda a antiga: quem ja tinha o guia aberto no
   Hoje encontra o processo aberto aqui. A chave velha continua existindo e
   nao e apagada — ela so deixa de ser a unica. */
function processoAberto(pid){
  const nova = LS("cron:processo-open:"+pid, null);
  if(nova !== null) return !!nova;
  return !!LS("cron:toefl-guia-open", false);
}

function _diasDaSemana(seg){
  var out = [], base = new Date(seg.slice(0,4), Number(seg.slice(5,7))-1, seg.slice(8,10));
  for(var k=0;k<7;k++){
    var d = new Date(base.getFullYear(), base.getMonth(), base.getDate()+k);
    out.push({dia:ymd(d), idx:d.getDay()});
  }
  return out;
}

function revisaoDaSemana(){
  var seg = segundaDaSemana(), dias = _diasDaSemana(seg), dom = dias[6].dia;
  var hojeStr = ymd(now);

  /* ---- CONCLUIDO · etapas de trilho ----
     A REGRA DAS TRES CONDICOES, e cada uma existe por um caso real. O
     cron:registro grava OS DOIS SENTIDOS: nas 19 linhas reais de 30 e 31/08 ha
     "de=1 para=2" seguido de "de=2 para=0" no mesmo subitem, no mesmo dia.
     Contar `para===2` ingenuamente diria duas etapas concluidas naquela
     semana; a verdade e zero.

       1. existe linha com para===2 dentro da semana
       2. ela e o ULTIMO movimento daquele subitem na semana
       3. o subitem esta com st===2 AGORA

     A 3 sozinha ja pegaria o caso acima — mas ela e o saldo, e a 2 e o
     diario. Manter as duas e o que preserva a distincao entre registro
     historico e estado atual: se um dia elas discordarem, o item nao entra, e
     discordar em silencio e o defeito caro. A ordem do array e confiavel
     porque a descida reordena por `d` com sort estavel. */
  var ultimoNaSemana = {};
  getReg().forEach(function(o){
    if(!o || !o.subId || !o.d) return;
    if(o.d < seg || o.d > dom) return;
    ultimoNaSemana[o.pid + "/" + o.projId + "/" + o.subId] = o;
  });
  var etapas = [];
  Object.keys(ultimoNaSemana).forEach(function(k){
    var o = ultimoNaSemana[k];
    if(o.para !== 2) return;                                  /* condicao 2 */
    var partes = k.split("/");
    var pr = vivos(getProjs(partes[0])).filter(function(x){ return x.id===partes[1]; })[0];
    var sx = pr && (pr.subs||[]).filter(function(x){ return x.id===partes[2]; })[0];
    if(!sx || sx.st !== 2) return;                            /* condicao 3 */
    etapas.push({pid:partes[0], projId:partes[1], subId:partes[2],
                 projT:o.projT || partes[1], subT:sx.t || o.subT || "", d:o.d});
  });
  etapas.sort(function(a,b){ return a.d < b.d ? -1 : (a.d > b.d ? 1 : 0); });

  /* ---- CONCLUIDO · metas ----
     A meta traz o proprio `done` e o `em` da ultima mudanca. A semana pode
     atravessar a virada do mes, entao os dois meses sao olhados. */
  var metasFeitas = [], meses = {};
  meses[seg.slice(0,7)] = true; meses[dom.slice(0,7)] = true;
  Object.keys(meses).forEach(function(mk){
    (getMetas(mk) || []).forEach(function(m){
      if(!m || !m.done || !m.em) return;
      var d = String(m.em).slice(0,10);
      if(d >= seg && d <= dom) metasFeitas.push({t:m.t || "", d:d});
    });
  });

  /* ---- CONCLUIDO · rotinas ----
     ISTO E DESTE APARELHO, e o rotulo na tela diz isso. cron:checks: sempre
     foi por aparelho — marcar no Mac nao aparece no celular. Mostrar o numero
     sem a ressalva seria apresentar dado local como se fosse o estado de
     todos. So contam ids que sao rotina do dia: prioridade livre tambem mora
     no cron:checks, e ela e contada a parte. */
  var rotinasFeitas = 0;
  dias.forEach(function(D){
    if(D.dia > hojeStr) return;
    var ck = LS("cron:checks:"+D.dia, {}) || {};
    ((DIAS[D.idx] || {}).tasks || []).forEach(function(t){ if(ck[t.id] && !t.minha) rotinasFeitas++; });
    /* AS SUAS CONTAM PELA MARCA (28/12/2026), e nao pela grade: a que mudou de dia, ou que
       voce ja tirou, foi feita do mesmo jeito. */
    Object.keys(ck).forEach(function(id){ if(ck[id] && ROTINA_ID.test(id)) rotinasFeitas++; });
  });

  /* ---- PRIORIDADES · cada tipo na sua fonte de verdade ---- */
  var feitas = [], abertas = [];
  getPrio().forEach(function(pp){
    if(pp.tipo === "trilho"){
      var andou = etapas.some(function(e){
        return e.pid === pp.painel && e.projId === pp.projId; });
      var et = estagioDoTrilho(pp.painel, pp.projId);
      var rot = {tipo:"trilho", t:pp.t || (et && et.projT) || pp.projId,
                 etapa: (et && !et.concluido) ? et.subT : "",
                 concluido: !!(et && et.concluido)};
      (andou || rot.concluido ? feitas : abertas).push(rot);
    } else {
      /* Prioridade livre: a propria prioridade diz quando foi cumprida. Antes
         isto varria os sete dias do cron:checks, porque a marca morava la e
         podia estar em qualquer dia; agora mora aqui, e nao ha o que varrer.
         `feito_em` fora da semana nao conta — a prioridade e da semana. */
      var d = pp.feito_em || "";
      var marcada = !!d && d >= seg && d <= dom;
      (marcada ? feitas : abertas).push({tipo:"livre", t:pp.t || "", etapa:""});
    }
  });

  /* ---- SUGESTOES QUE NAO VIRARAM ESCOLHA ----
     O motor ja exclui o que virou manual, entao o que ele devolve agora e,
     por construcao, o que foi sugerido e nao foi adotado. Aparece rotulado
     como sugestao e NUNCA como prioridade sua. */
  var sugeridas = [];
  try{ sugeridas = motorDePrioridades(getPrio()) || []; }catch(e){ sugeridas = []; }

  /* ---- ATENCAO ---- */
  var paradas = [];
  try{ paradas = (retomadas() || []).slice(0, 3); }catch(e){ paradas = []; }
  var processos = [];
  (typeof PROCESSOS !== "undefined" ? PROCESSOS : []).forEach(function(P){
    var r = P.resumo ? P.resumo() : null;
    if(!r) return;
    processos.push({titulo:P.titulo, fase:r.fase, falta:r.falta, dias:r.dias});
  });

  /* ---- PROXIMA SEMANA ---- */
  var eventos = (getEventos() || []).map(function(e){
    return {t:e.t || "", data:e.data, dias:diasAte(e.data)}; })
    .filter(function(e){ return e.dias >= 0 && e.dias <= REVISAO_HORIZONTE; })
    .sort(function(a,b){ return a.dias - b.dias; });
  var prazos = [], vagas = null;
  try{ prazos = (prazosProximos(2) || {}).lista || []; }catch(e){ prazos = []; }
  try{
    vagas = contagemDeVagas();
    /* "NOVAS" NUMA REVISAO SEMANAL PRECISA QUERER DIZER "DESTA SEMANA".
       O contagemDeVagas() conta `i.novo`, que e posto na coleta e nunca
       apagado — no dado real de hoje isso da 160, que num digest e ruido e
       nao informacao. O `visto_em` diz quando o item foi visto pela primeira
       vez, e e ele que responde a pergunta que a revisao faz. O indicador do
       Hoje continua como esta: la "novas" quer dizer "ainda nao triadas", que
       e a pergunta certa para aquela tela. */
    var doFeed = ((typeof VG_VAGAS !== "undefined" && VG_VAGAS.itens) || [])
      .concat((typeof VG_CHAMADAS !== "undefined" && VG_CHAMADAS.itens) || []);
    vagas = {total:vagas.total, revisar:vagas.revisar, marcadas:vagas.marcadas,
             novas: doFeed.filter(function(i){
               return i && i.visto_em && i.visto_em >= seg && i.visto_em <= dom &&
                      i.veredicto !== "rejeitado" && !vgVencida(i) &&
                      (typeof vgEstado === "function" ? vgEstado(i.id) === 0 : true);
             }).length};
  }catch(e){ vagas = null; }

  return {
    seg:seg, dom:dom, emCurso: hojeStr < dom,
    concluido:{etapas:etapas, metas:metasFeitas, rotinas:rotinasFeitas,
               prioridades:feitas},
    atras:{rotinas:(function(){ try{ return atrasadas(); }catch(e){ return []; } })(),
           prioridades:abertas, sugeridas:sugeridas},
    atencao:{paradas:paradas, processos:processos},
    frente:{eventos:eventos, prazos:prazos, vagas:vagas}
  };
}
let mesAtivo = monthKey;
function mesLabel(k){const [y,m]=k.split("-").map(Number);
  return new Date(y,m-1,1).toLocaleDateString("pt-BR",{month:"long",year:"numeric"});}
function mesCurto(k){const [y,m]=k.split("-").map(Number);
  return new Date(y,m-1,1).toLocaleDateString("pt-BR",{month:"long"});}
function mesSoma(k,n){const [y,m]=k.split("-").map(Number);const d=new Date(y,m-1+n,1);
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");}
function listaMeses(){
  const out=[];let k=MES_INICIO;const fim=mesSoma(monthKey,18);
  while(k<=fim){out.push(k);k=mesSoma(k,1);}
  return out;
}
function pendencias(){
  const out=[];let k=MES_INICIO;
  while(k<monthKey){
    getMetas(k).forEach(function(m){if(!m.done && m.t.trim()) out.push({mes:k,meta:m});});
    k=mesSoma(k,1);
  }
  return out;
}
function diasAte(iso){const [y,m,dd]=iso.split("-").map(Number);
  const t0=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  return Math.round((new Date(y,m-1,dd)-t0)/86400000);}
function fmtData(iso){const [y,m,dd]=iso.split("-").map(Number);
  return new Date(y,m-1,dd).toLocaleDateString("pt-BR",{day:"numeric",month:"long"});}
/* CINCO NA PRIMEIRA TELA — Fase 2.
   A lista inteira nao cabe num celular sem empurrar tudo o mais para fora, e a
   sexta data nunca foi a que decide o dia. As demais NAO somem: ficam atras de
   um "ver todas", e continuam inteiras no cron:eventos. O contador grande
   continua sendo o da data mais proxima, como sempre foi.

   OS BOTOES PASSARAM A ANDAR POR ID, e isto nao e estilo — e correcao de um
   defeito que o corte teria criado. editEv/dateEv/delEv/privEv recebiam o
   INDICE da lista ordenada e o resolviam pelo sortedRef(i). Desenhando so
   cinco, o indice da tela deixaria de ser o indice da lista: o botao da sexta
   data editaria e APAGARIA a data errada. O id do evento e estavel e nao
   depende de quantos estao na tela. */
/* UMA fonte para o que o toque de evento carrega. O botao do acervo montava o
   proprio payload e ficou para tras quando o titulo passou a viajar: publicava
   sem `t` e sem `priv`, justamente na hora em que existia para republicar os
   titulos que faltavam. Com uma funcao so, nao ha como um caminho envelhecer
   sem o outro. */
function dadosDoEvento(ev, apagado){
  var d = {eid:ev.id, data:ev.data||null, priv:!!ev.priv, del:!!apagado};
  /* O titulo entra so quando pode sair daqui. Num evento privado ele nem chega
     a ser montado: nao ha o que vazar por engano mais adiante. */
  if(!ev.priv) d.t = ev.t || "";
  return d;
}
/* NUMA LISTA DE LEITURA, O ADIADO NAO TRANCA A FILA (27/12/2026). No artigo as
   etapas sao uma sequencia: a adiada segura as seguintes, e e isso que a tela tem
   de dizer. Na leitura nao: se o texto da vez nao esta a mao, le-se o seguinte.
   Quando a data de voltar chega, ele retoma o lugar. Data em outro formato nao e
   data: o texto continua adiado. */
function ehLeitura(pid){ var P = painelDef(pid); return !!(P && P.leitura); }
function paradoPorDecisao(x){
  if(x.vida === "abandonado") return true;
  if(x.vida !== "adiado") return false;
  return !(/^\d{4}-\d{2}-\d{2}$/.test(x.voltar_em || "") && x.voltar_em <= ymd(now));
}
function estagioDoTrilho(pid, projId){
  var projs = vivos(getProjs(pid)), leitura = ehLeitura(pid), parado = null, fixa = null;
  for(var i=0;i<projs.length;i++){
    var pr = projs[i];
    if(projId){ if(pr.id !== projId) continue; }
    else if(projConcluido(pr)) continue;
    for(var j=0;j<(pr.subs||[]).length;j++){
      var x = normSub(pr.subs[j]);
      if(x.vida === "inaplicavel" || estaArquivado(x)) continue;
      if(x.st === 2) continue;
      var et = {pid:pid, projId:pr.id, projT:pr.t, subId:x.id, subT:x.t, st:x.st,
                vida:x.vida, motivo:x.motivo, prova:x.prova||"", em:x.em||""};
      if(leitura && paradoPorDecisao(x)){ parado = parado || et; continue; }
      /* A que e de outra rotina (`fixa`, em DIAS) so entra se nao sobrar mais nada. */
      if(leitura && ehLeituraFixa(x.id)){ fixa = fixa || et; continue; }
      return et;
    }
    /* So restou o que voce parou: ele aparece, com o selo, em vez de "concluido".
       Sem projeto pedido, uma lista parada nao esconde a seguinte. */
    if(fixa || parado){ if(projId) return fixa || parado; continue; }
    /* Pedido por projeto e o projeto acabou: dizer "concluido" e diferente de
       devolver nada. Prioridade apontada para um artigo pronto merece dizer
       que ele esta pronto, e nao sumir da tela sem explicacao. */
    if(projId) return {pid:pid, projId:pr.id, projT:pr.t, concluido:true};
  }
  return fixa || parado;               /* null quando nao ha nada, nem parado */
}
function proximaDoTrilho(pid){ return estagioDoTrilho(pid, null); }

/* QUANDO A ROTINA AINDA PODE APONTAR UM ESTAGIO SOZINHA: quando nao ha escolha
   a fazer. Um painel com um projeto ativo so tem uma proxima etapa possivel, e
   mostra-la nao e o sistema decidindo nada. Com dois ou mais, mostrar o
   primeiro do array E decidir — e essa decisao passou a ser sua, nas
   Prioridades. A regra le o dado, entao ela se corrige sozinha conforme os
   paineis enchem e esvaziam; nao ha lista de excecao para manter. */
function projetosAtivos(pid){
  return vivos(getProjs(pid)).filter(function(pr){ return !projConcluido(pr); });
}
function trilhoSemEscolha(pid){
  /* Nas listas de leitura a ordem ja e a escolha: le-se a primeira aberta (28/12/2026). */
  if(ehLeitura(pid)) return proximaDoTrilho(pid);
  var ativos = projetosAtivos(pid);
  return ativos.length === 1 ? estagioDoTrilho(pid, ativos[0].id) : null;
}
/* DE QUE PAINEL A ROTINA FALA HOJE (27/12/2026). Quase sempre, do `link` ou do
   `painel` dela. A rotina de leitura tem dois: a lista do artigo e, quando nao
   sobra o que ler nela, a do `depois`. A lista toda lida e a que so tem texto
   adiado passam a vez do mesmo jeito; quando o texto volta, a vez volta. */
function temOQueLer(pid){ return !!acharLeitura(pid, function(){ return true; }); }
/* A primeira leitura por fazer, nas listas abertas do painel, que passa no teste. */
function acharLeitura(pid, teste){
  var achou = null;
  projetosAtivos(pid).some(function(pr){
    return vivos(pr.subs).some(function(s){
      var x = normSub(s);
      if(x.st === 2 || x.vida === "inaplicavel" || paradoPorDecisao(x) || !teste(x)) return false;
      achou = {pid:pid, projId:pr.id, projT:pr.t, subId:x.id, subT:x.t, st:x.st,
               vida:x.vida, motivo:x.motivo, prova:x.prova||"", em:x.em||""};
      return true;
    });
  });
  return achou;
}
function painelDaRotina(t){
  if(t.link && t.depois && !temOQueLer(t.link)) return t.depois;
  return t.link || t.painel || "";
}
/* QUAL ETAPA A ROTINA MOSTRA (28/12/2026). Fora das leituras, a de sempre: a do painel
   em que nao ha escolha a fazer. Nas leituras, nesta ordem:

     1. a que e so dela (`fixa`): Taylor, nas noites de sabado e domingo, ate acabar;
     2. a que vem logo depois de outra ja lida (`apos`): Herdt, depois de Laffin,
        mesmo com a lista do artigo pela metade;
     3. a da vez, na lista do artigo e, quando ela acaba, na do `depois`.

   Adiar vale nas tres: o texto que nao esta a mao passa a vez. */
function ehLeituraFixa(subId){
  return Object.keys(DIAS).some(function(d){ return DIAS[d].tasks.some(function(t){ return t.fixa === subId; }); });
}
function jaLida(endereco){
  var k = String(endereco).split("/"), x = acharSub(getProjs(k[0]), k[1], k[2]);
  return !!x && x.st === 2;
}
function estagioDaRotina(t){
  if(!t.link) return null;
  return (t.fixa && acharLeitura(t.link, function(x){ return x.id === t.fixa; })) ||
         (t.depois && acharLeitura(t.depois, function(x){ return x.apos && jaLida(x.apos); })) ||
         trilhoSemEscolha(painelDaRotina(t));
}
/* "Leitura a noite: Taylor". O texto da leitura e sempre "Autor \u00b7 Obra"; o que voce
   escrever de outro jeito fica so na linha da leitura. */
function tituloDaLeitura(base, t){
  var e = estagioDaRotina(t), p = String((e && !e.concluido && e.subT) || "").split(" \u00b7 ");
  return p.length > 1 ? base + ": " + p[0] : base;
}
/* A LISTA QUE ABRE COM O ARTIGO (28/12/2026). Quando chega a vez dele na esteira, ou
   quando voce o comeca antes, a lista em reserva que o cita (`abreCom`) abre sozinha.

   SO ENQUANTO VOCE NAO DECIDIU NADA SOBRE ELA. Abrir ou guardar com a mao deixa uma
   linha no banco, e dai em diante vale a sua decisao. Aqui nao se manda nada ao banco:
   a esteira e a mesma em todo aparelho, e todos chegam a mesma resposta. Por isso o
   artigo ja pronto tambem conta: num aparelho novo a lista abre como nos outros. */
function abrirListasDoArtigo(){
  var cache = (typeof syncCache === "function") ? (syncCache() || {}) : {}, pc = pecaDoMes(), n = 0;
  PAINEIS.forEach(function(P){
    var ps = getProjs(P.id) || [], mudou = false;
    ps.forEach(function(p){
      if(!p.abreCom || !estaArquivado(p)) return;
      if(cache[SYNC.chave("estrutura_proj", P.id + "/" + p.id + "#vida")]) return;
      var art = acharProj(getProjs("pipeline"), p.abreCom);
      if(!art || estaArquivado(art)) return;
      if(!projetoComecou(art) && !(pc && pc.id === art.id)) return;
      p.vida = "ativo"; mudou = true; n++;
    });
    if(mudou) setProjs(P.id, ps);
  });
  return n;
}

/* ==================== PRIORIDADES — Fase 2 ====================
   O QUE VOCE ELEGEU PARA A SEMANA. E a unica coisa no Hoje que decide QUAL
   projeto concreto recebe o dia; a rotina diz o que fazer, a prioridade diz
   em que.

   POR SEMANA, E NAO POR DIA. Voce elege na segunda e a escolha vale ate
   domingo. Prioridade diaria seria uma lista para alimentar todo dia — o
   oposto do que este sistema existe para fazer.

   ATRAVESSA APARELHOS, pelo mecanismo que ja existia. Nenhuma arquitetura
   nova: toque tipo "prioridade" -> dobrar_toques.py -> estado.prioridades ->
   descida pelo relogio, item a item. E o mesmo caminho da meta, que era o
   caso mais proximo. O frontend NUNCA escreve no estado.json.

   A PRIORIDADE DE TRILHO NAO GUARDA O TEXTO DA ETAPA. Guarda o endereco do
   projeto (painel + projId). O estagio e lido do trilho toda vez que a tela
   desenha — por isso, se o pipeline fechar uma etapa pelo --registrar, o Hoje
   mostra a proxima sem ninguem tocar em nada. Congelar o texto aqui seria
   inventar um estagio, que e o que a Fase 2 proibe.
   ============================================================== */
function semanaISO(d){
  /* Semana ISO: a que contem a quinta-feira. Sem isto, virada de ano parte a
     semana em duas chaves e a prioridade de 31/12 some no dia 1o. */
  var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  var dia = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dia);
  var ano = t.getUTCFullYear();
  var jan1 = Date.UTC(ano, 0, 1);
  var n = Math.ceil(((t.getTime() - jan1) / 86400000 + 1) / 7);
  return ano + "-W" + String(n).padStart(2, "0");
}
var semanaAtual = semanaISO(now);
function dadosDaPrioridade(p, sem, apagada){
  /* `feito_em` viaja: cumprir uma prioridade no computador tem de aparecer no
     celular. E uma DATA, e nao um booleano, porque a regra de tela depende de
     QUANDO foi cumprida — hoje ela fica marcada, amanha ela sai. Um booleano
     obrigaria cada aparelho a adivinhar o dia. */
  return {sem: sem || semanaAtual, prid: p.id, tipo: p.tipo || "livre",
          painel: p.painel || "", projId: p.projId || "",
          t: p.t || "", feito_em: p.feito_em || "", del: !!apagada};
}
function prazoDoProjeto(pr){
  if(!pr || !pr.mes || !/^\d{4}-\d{2}$/.test(pr.mes)) return null;
  var y = Number(pr.mes.slice(0, 4)), m = Number(pr.mes.slice(5, 7));
  var ultimo = new Date(y, m, 0);          /* dia 0 do mes seguinte = ultimo deste */
  return Math.round((ultimo.getTime() -
    new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
}

/* VOCE JA PRIORIZOU ISTO? Quatro semanas para tras, pelas chaves calculadas —
   sem varrer o localStorage, o que manteria o teste preso a uma implementacao
   de armazenamento. E o sinal de importancia mais honesto que existe aqui: nao
   e o sistema adivinhando o que importa, e o sistema lembrando do que VOCE
   disse que importava. */
function priorizadoRecentemente(painel, projId){
  for(var k = 1; k <= 4; k++){
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7 * k);
    var lista = getPrio(semanaISO(d));
    for(var i = 0; i < lista.length; i++){
      if(lista[i].painel === painel && lista[i].projId === projId) return true;
    }
  }
  return false;
}

/* O BANCO DE IDEIAS (27/12/2026) fica no fim da esteira, e a peca se reconhece pela
   nota, que comeca assim. Ela espera de proposito: nao e cobrada como parada nem
   sugerida, mesmo com uma etapa ja marcada. Escolhe-la na semana continua na sua mao. */
function ideiaGuardada(pr){ return /^Banco de ideias\b/.test(String((pr && pr.n) || "")); }

/* Um projeto so e candidato se houver o que fazer nele HOJE. Espelha os
   filtros das retomadas, e pela mesma razao: decisao sua nao e esquecimento. */
function candidatoDoMotor(P, pr){
  if(projConcluido(pr) || ideiaGuardada(pr)) return null;
  var ultimo = "", comecou = false, temAtivo = false, adiadoAte = "";
  (pr.subs || []).forEach(function(sx){
    var x = normSub(sx);
    if(x.em > ultimo) ultimo = x.em;
    if(x.st > 0) comecou = true;
    if(x.st === 2) return;
    if(x.vida === "inaplicavel" || x.vida === "abandonado" || estaArquivado(x)) return;
    if(x.vida === "adiado"){
      /* Na lista de leitura, um texto adiado nao cala os outros (27/12/2026). */
      if(!P.leitura && x.voltar_em && x.voltar_em > adiadoAte) adiadoAte = x.voltar_em;
      return;
    }
    temAtivo = true;
  });
  if(!temAtivo) return null;         /* so restou o que voce parou, ou nada */
  var et = estagioDoTrilho(P.id, pr.id);
  if(!et || et.concluido || !et.subId) return null;
  return {painel:P.id, painelT:P.titulo, peso:P.peso || "medio",
          projId:pr.id, projT:pr.t, subId:et.subId, subT:et.subT,
          st:et.st, prova:et.prova || "", comecou: comecou,
          dias: comecou ? diasDesde(ultimo) : null,
          prazo: prazoDoProjeto(pr), adiadoAte: adiadoAte};
}

/* A CLASSIFICACAO. Primeira regra que casar vence; nada abaixo dela e somado.
   Devolve null para o que nao merece ser sugerido — que e a maioria, e e assim
   que a lista fica curta sem precisar de corte artificial. */
function classificarCandidato(c){
  if(c.prazo !== null && c.prazo <= MOTOR_PRAZO_DIAS){
    if(c.prazo < 0){
      var meses = Math.max(1, Math.round(-c.prazo / 30));
      return {classe:"URGENTE", motivo:"atrasado " + meses + " m\u00eas" + (meses===1?"":"es")};
    }
    return {classe:"URGENTE", motivo: c.prazo === 0 ? "o m\u00eas-alvo fecha hoje"
            : "prazo em " + c.prazo + " dia" + (c.prazo===1?"":"s")};
  }
  /* A unica dependencia que o dado conhece: etapa que o pipeline NAO fecha
     sozinho, porque a conclusao e decisao do autor. Enquanto ela nao for
     decidida, nada abaixo dela anda. */
  if(c.prova === "estrela") return {classe:"DECISAO", motivo:"depende de uma decis\u00e3o sua"};
  if(c.dias !== null && c.dias >= RETOMADA_DIAS)
    return {classe:"RETOMADA", motivo:c.dias + " dias sem avan\u00e7o"};
  /* PESO ALTO NAO ELEGE SOZINHO, e isto custou um defeito medido em
     2026-09-01, no primeiro ensaio do motor: com o pipeline zerado, os sete
     projetos do painel de candidatura (peso alto) viraram sugestao TODOS, para
     sempre, so por estarem nele. Um painel estrategico com doze projetos
     dentro nao diz qual deles importa hoje — dizer "isto e estrategico" sobre
     um artigo de julho de 2027 que ninguem abriu e recitar o painel, nao
     recomendar nada.
     Exige-se, portanto, um vinculo com a sua vida real: ou o projeto ja
     comecou, ou voce ja o escolheu a mao nas ultimas quatro semanas. */
  if(c.peso === "alto" && c.comecou)
    return {classe:"ESTRATEGICO", motivo:"prioridade estrat\u00e9gica"};
  if(priorizadoRecentemente(c.painel, c.projId))
    return {classe:"ESTRATEGICO", motivo:"voc\u00ea priorizou isto recentemente"};
  if(c.st === 1) return {classe:"EM CURSO", motivo:"come\u00e7ado e n\u00e3o terminado"};
  return null;                        /* NORMAL: existe, mas nao se sugere */
}

/* O DESEMPATE, e ele e inteiro deterministico — nada de aleatorio, nada que
   dependa da hora. A ultima chave e o endereco em ordem alfabetica, e ela
   existe justamente para que duas chamadas seguidas devolvam a MESMA lista. */
function ordenarSugestoes(a, b){
  var ca = MOTOR_CLASSES.indexOf(a.classe), cb = MOTOR_CLASSES.indexOf(b.classe);
  if(ca !== cb) return ca - cb;
  var pa = a.prazo === null ? 99999 : a.prazo, pb = b.prazo === null ? 99999 : b.prazo;
  if(pa !== pb) return pa - pb;                       /* prazo mais perto */
  var da = a.dias === null ? -1 : a.dias, db = b.dias === null ? -1 : b.dias;
  if(da !== db) return db - da;                       /* mais tempo parado */
  var wa = MOTOR_PESO_ORDEM[a.peso] !== undefined ? MOTOR_PESO_ORDEM[a.peso] : 1;
  var wb = MOTOR_PESO_ORDEM[b.peso] !== undefined ? MOTOR_PESO_ORDEM[b.peso] : 1;
  if(wa !== wb) return wa - wb;
  var ea = a.painel + "/" + a.projId, eb = b.painel + "/" + b.projId;
  return ea < eb ? -1 : (ea > eb ? 1 : 0);
}

/* SEAM PARA A FASE 4. Processos (o TOEFL e os que vierem) ainda nao
   existem como estrutura, e esta fase nao os inventa. Quando existirem, e daqui
   que os sinais deles entram: mesma forma de candidato, mesma classificacao,
   mesmo desempate. Devolver [] ate la mantem o motor honesto — ele nao finge
   conhecer um processo que ninguem escreveu. */
function sinaisDeProcesso(){ return []; }

function motorDePrioridades(manuais){
  manuais = manuais || [];
  var vagas = Math.min(MOTOR_TETO_TOTAL - manuais.length, MOTOR_TETO_SUGESTOES);
  if(vagas <= 0) return [];

  var jaManual = {}, silenciadas = retomadasAdiadas(), hojeStr = ymd(now);
  manuais.forEach(function(p){
    if(p.tipo === "trilho") jaManual[p.painel + "/" + p.projId] = true;
  });

  var candidatos = [];
  PAINEIS.forEach(function(P){
    vivos(getProjs(P.id)).forEach(function(pr){
      var chave = P.id + "/" + pr.id;
      if(jaManual[chave]) return;                       /* voce ja escolheu */
      if(retomadaSilenciada(silenciadas, chave, hojeStr)) return;
      var c = candidatoDoMotor(P, pr);
      if(!c) return;
      if(c.adiadoAte && c.adiadoAte > hojeStr) return;  /* voltar_em no futuro */
      var cl = classificarCandidato(c);
      if(!cl) return;
      c.classe = cl.classe; c.motivo = cl.motivo;
      c.pedeComputador = true;   /* etapa de trilho e trabalho de computador */
      candidatos.push(c);
    });
  });
  candidatos = candidatos.concat(sinaisDeProcesso());

  /* NAO REPETIR O QUE A TELA JA MOSTRA. Se uma rotina de hoje ja desenha a
     etapa de um projeto (trilhoSemEscolha), sugeri-lo de novo seria a mesma
     coisa duas vezes na mesma tela. */
  var naRotina = {};
  ((DIAS[todayIdx] || {}).tasks || []).forEach(function(t){
    var e = estagioDaRotina(t);
    if(e && e.projId) naRotina[e.pid + "/" + e.projId] = true;
  });

  var vistos = {}, saida = [];
  candidatos.sort(ordenarSugestoes);
  for(var i = 0; i < candidatos.length && saida.length < vagas; i++){
    var c = candidatos[i], ch = c.painel + "/" + c.projId;
    if(vistos[ch] || naRotina[ch]) continue;
    vistos[ch] = true;
    c.id = "sug-" + ch.replace(/[^a-zA-Z0-9]/g, "-");
    c.tipo = "trilho";
    c.sugerida = true;
    saida.push(c);
  }
  return saida;
}

/* Dispensar uma sugestao usa A MESMA CHAVE das retomadas, de proposito: quem
   disse "agora nao" para um projeto disse para o projeto, e nao para o bloco
   onde ele apareceu. Dispensar num lugar silencia nos dois. */
function prioridadesDoDia(){
  /* SAIR DA TELA NAO E SUMIR. A prioridade cumprida ontem para de ocupar o
     Hoje, mas continua na semana: o `getPrio()` do motor e o da revisao
     dominical enxergam a lista inteira, e ela e contada como cumprida no
     domingo. O que muda e so o que disputa a sua atencao hoje.

     No dia em que voce marcou, ela FICA — marcada, riscada, visivel. Ver uma
     coisa sumir no instante do toque e perder a confirmacao de que o toque
     valeu. So no dia seguinte ela sai.

     A prioridade DE TRILHO nao entra nesta regra: ela e o projeto da semana, e
     fechar uma etapa nao e cumprir a semana. Ela avanca para a etapa seguinte
     e so sai quando a semana acaba. */
  var todas = getPrio(), hojeStr = ymd(now);
  var manuais = todas.filter(function(p){
    if(!p) return false;
    if((p.tipo || "livre") === "trilho") return true;
    return !(p.feito_em && p.feito_em < hojeStr);
  });
  /* O motor recebe a lista INTEIRA. Ele usa `manuais` para nao sugerir o que
     ja e escolha sua; uma prioridade que saiu da tela continua sendo escolha
     sua, e sugeri-la de volta seria o sistema propondo o que voce ja fez. */
  return {manuais: manuais, sugeridas: motorDePrioridades(todas)};
}

/* MUDANCA DE GAVETA, UMA VEZ POR APARELHO. Le as marcas de prioridade livre
   que ficaram no cron:checks desta semana e as grava como `feito_em` na
   propria prioridade. Sem isto, a prioridade que voce marcou ontem volta hoje
   por marcar — que e exatamente o defeito que esta correcao existe para
   resolver — e a revisao de domingo perderia a conta.

   NAO PUBLICA TOQUE, de proposito: ver PRIO_MIGRADO_KEY em 00-config.js.

   O `cron:checks` NAO e limpo. A marca antiga fica onde esta: ela nao atrapalha
   (nada mais a le para prioridade) e apaga-la seria destruir dado de um
   aparelho para arrumar a gaveta de outro. Mesma decisao da chave antiga do
   guia TOEFL na Fase 6A. */
function migrarPrioridadesFeitas(){
  if(LS(PRIO_MIGRADO_KEY, false)) return 0;
  var dias = _diasDaSemana(segundaDaSemana()), lista = getPrio(), n = 0;
  lista.forEach(function(p){
    if(!p || (p.tipo || "livre") === "trilho" || p.feito_em) return;
    var ultima = "";
    dias.forEach(function(D){
      if((LS("cron:checks:"+D.dia, {}) || {})[p.id]) ultima = D.dia;
    });
    if(!ultima) return;
    p.feito_em = ultima;          /* a ULTIMA vez em que foi marcada na semana */
    n++;
  });
  if(n) setPrio(lista);
  save(PRIO_MIGRADO_KEY, true);
  return n;
}

/* ==================== RETOMADAS — Fase 2 ====================
   PROJETO IMPORTANTE QUE PAROU. Nao e cobranca e nao e abandono: e memoria
   externa, para que um artigo nao desapareca so porque nenhuma tela o
   mencionou por tres semanas.

   DE ONDE VEM A DATA: de `sub.em`, que ja existia e ja atravessa aparelhos. O
   `em` e gravado pelo logar() quando voce marca aqui, e sobrescrito pela
   descida do estado.json quando o outro aparelho marcou. Ou seja: e o instante
   do ultimo movimento CONHECIDO POR TODOS, e nao o deste aparelho. Nao foi
   preciso inventar campo nenhum.

   QUATRO FILTROS, e cada um evita um falso diferente:

     1. so projeto JA COMECADO. Sem isto, um artigo de dezembro que nunca foi
        aberto apareceria com "45 dias sem avanco" — e nao ha nada para
        retomar em algo que nao comecou. Comecado = algum subitem com `em` ou
        com st > 0.
     2. `vida` adiado/abandonado/inaplicavel fica de fora. Voce DECIDIU parar;
        chamar isso de esquecimento e transformar uma decisao sua em cobranca.
     3. `voltar_em` no futuro fica de fora. Adiar ate 15/10 e ser lembrado em
        20/09 e o mesmo erro, so que pior, porque voce ja tinha respondido.
     4. concluido fica de fora, e a peca do banco de ideias tambem.

   O TEXTO NUNCA E INVENTADO. A linha diz "N dias sem avanco" e o subtitulo e o
   estagio real do trilho, lido pelo estagioDoTrilho. Nunca "trabalhar no
   artigo".

   NAO VIRA PRIORIDADE SOZINHA. Esta fase nao tem motor de recomendacao: a
   retomada lembra, e quem promove e voce, no botao. */
function retomadaAte(m, chave){
  var r = m[chave];
  if(!r) return "";
  return (typeof r === "string") ? r : (r.ate || "");
}
function retomadaSilenciada(m, chave, hojeStr){
  var ate = retomadaAte(m, chave);
  return !!ate && ate > hojeStr;
}
/* SO O QUE AINDA CALA SOBE — mas TUDO FICA. Sao duas coisas diferentes:
   converter e publicar. Toda entrada e convertida para {ate, em} e continua no
   aparelho; so as que ainda calam viram toque. Publicar uma silenciada vencida
   seria historia publica permanente por nada, num historico que nunca e podado
   — e apaga-la seria perder dado, que e o que este projeto nao faz. Uma vencida
   nao afeta ninguem: os dois leitores exigem `ate > hoje`. */
function diasDesde(iso){
  if(!iso) return null;
  var t = new Date(iso).getTime();
  if(!isFinite(t)) return null;
  return Math.floor((now.getTime() - t) / 86400000);
}
function retomadas(limite){
  limite = (typeof limite === "number") ? limite : RETOMADA_DIAS;
  var adiadas = retomadasAdiadas(), hojeStr = ymd(now), out = [];
  PAINEIS.forEach(function(P){
    vivos(getProjs(P.id)).forEach(function(pr){
      if(projConcluido(pr) || ideiaGuardada(pr)) return;
      var chave = P.id + "/" + pr.id;
      if(retomadaSilenciada(adiadas, chave, hojeStr)) return;  /* silenciada */
      var ultimo = "", comecou = false, temAtivo = false;
      (pr.subs || []).forEach(function(sx){
        var x = normSub(sx);
        if(x.em > ultimo) ultimo = x.em;
        if(x.st > 0) comecou = true;
        if(x.st === 2) return;
        if(x.vida === "inaplicavel" || x.vida === "abandonado" || estaArquivado(x)) return;
        if(x.vida === "adiado"){
          /* Adiada COM data no futuro nao conta; adiada sem data nenhuma
             tambem nao, porque continua sendo uma decisao sua. */
          return;
        }
        temAtivo = true;
      });
      if(!comecou) return;          /* filtro 1: nunca comecou */
      if(!temAtivo) return;         /* filtros 2 e 3: so restou o que voce parou */
      var dias = diasDesde(ultimo);
      if(dias === null || dias < limite) return;
      var et = estagioDoTrilho(P.id, pr.id);
      if(!et || et.concluido) return;
      out.push({pid:P.id, painelT:P.titulo, projId:pr.id, projT:pr.t,
                dias:dias, subT:et.subT, subId:et.subId, st:et.st,
                prova:et.prova||""});
    });
  });
  out.sort(function(a, b){ return b.dias - a.dias; });
  return out;
}
function getContexto(){ return LS("cron:contexto", "casa") || "casa"; }
function exigeComputador(o){ return (o && o.ctx === "computador") || false; }
function avisoDeContexto(o){
  return (getContexto() === "fora" && exigeComputador(o))
    ? '<span class="ctx-aviso" title="fora de casa: isto pede computador">pede computador</span>' : "";
}

/* ==================== INDICADOR DE VAGAS — Fase 2 ====================
   UMA LINHA, e nada mais. A triagem continua inteira na aba Vagas: trazer os
   cartoes para ca obrigaria a decidir sobre vagas no meio do dia, que e
   justamente o que a secao 18 do briefing separa.

   Nao custa requisicao: o vgCarregar() ja e chamado no boot, porque a aba
   Semana tambem precisa dos prazos. */
function contagemDeVagas(){
  var itens = ((typeof VG_VAGAS !== "undefined" && VG_VAGAS.itens) || [])
    .concat((typeof VG_CHAMADAS !== "undefined" && VG_CHAMADAS.itens) || []);
  var novas = 0, revisar = 0, marcadas = 0;
  itens = itens.filter(function(i){ return !vgVencida(i); });
  itens.forEach(function(i){
    var st = (typeof vgEstado === "function") ? vgEstado(i.id) : 0;
    if(i.veredicto === "rejeitado") return;
    if(!vgEmAberto(st)) return;
    if(st === VG_ST.SIM) marcadas++;
    if(st === VG_ST.NOVO && i.novo) novas++;
    if(i.veredicto === "revisar") revisar++;
  });
  return {novas:novas, revisar:revisar, marcadas:marcadas, total:itens.length};
}
function projConcluido(p){
  var conta = (p && p.subs || []).filter(function(x){ return x.vida !== "inaplicavel" && !estaArquivado(x); });
  return conta.length > 0 && conta.every(function(x){ return x.st === 2; });
}
/* ====== O MES SAI DO TITULO E ENTRA NO CARTAO (18/11/2026) ======

   O titulo da peca carregava o mes por extenso ("Out · A genealogia..."), e o
   mes ja e um campo, o `mes`, que e quem ordena o painel, acusa atraso e liga a
   peca a entrega do mes. Eram duas copias do mesmo dado, e a escrita a mao
   ficava para tras na primeira mudanca de calendario: em 31/10 nove titulos
   tiveram de ser reescritos porque as pecas andaram dois meses.

   AGORA o cartao mostra o mes lido do `mes`, e o titulo e so o titulo. O
   prefixo antigo e tirado NA TELA enquanto a publicacao nova nao chega, e so de
   peca que tem `mes`: um titulo de outro painel que comece por "Mar · " nao e
   mes nenhum, e fica como esta. */
var PREFIXO_MES = /^(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\s*·\s*/i;
function tituloDaPeca(p){
  var t = (p && p.t) || "";
  return (p && p.mes) ? t.replace(PREFIXO_MES, "") : t;
}
/* "2026-11" -> "nov/26", a forma que o subtitulo da esteira sempre usou. */
function mesAbrev(k){
  var m = /^(\d{4})-(\d{2})$/.exec(String(k || ""));
  if(!m) return "";
  var nomes = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
  return (nomes[Number(m[2]) - 1] || "") + "/" + m[1].slice(2);
}
/* "2026-11-03" (ou um ISO inteiro) -> "03/11/2026". */
function dataCurta(iso){
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
}

/* ====== A PECA CONCLUIDA SAI DA ESTEIRA (18/11/2026) ======

   A esteira e uma FILA: o que esta pronto ja nao pede nada dela. A peca cuja
   etapa que conta esta toda concluida sai do painel e vai para "Encerrados",
   ao lado das arquivadas, com a data em que ficou pronta.

   NAO E UM ESTADO NOVO, e um FILTRO, como o arquivo. "Concluida" e o mesmo
   projConcluido() que o pecaDoMes e o entregaDosArtigos ja usam, calculado do
   andamento das etapas — e o andamento ja atravessa aparelhos pelo `item`.
   Por isso a peca sai da esteira em todo aparelho ao mesmo tempo, sem campo
   novo e sem toque novo; e volta sozinha se uma etapa for reaberta.

   SO NOS PAINEIS QUE PEDEM (`concluidosSaem` no PAINEIS). Hoje, so a esteira:
   nos outros, um bloco concluido costuma servir de consulta (a lista de
   documentos do pos-doc, por exemplo), e sumir com ele seria uma surpresa. */
function concluidosSaem(pid){ var P = painelDef(pid); return !!(P && P.concluidosSaem); }
/* O que o painel desenha: os vivos e, onde a regra vale, so os nao concluidos. */
function naFila(pid, lista){
  var v = vivos(lista);
  return concluidosSaem(pid) ? v.filter(function(p){ return !projConcluido(p); }) : v;
}
/* A DATA EM QUE A PECA FICOU PRONTA e a da ULTIMA etapa que conta a ser
   concluida. O instante vem do `em` da etapa, o mesmo que o `item` carrega
   entre aparelhos; na falta dele (etapa fechada antes da Fase 9), do registro
   datado, que guarda cada conclusao com o dia. Sem nenhum dos dois, vazio: a
   tela diz "concluido" sem inventar data. */
function dataDeConclusao(pid, p){
  var conta = (p && p.subs || []).filter(function(x){ return x.vida !== "inaplicavel" && !estaArquivado(x); });
  var maior = "";
  conta.forEach(function(x){ var d = String(x.em || "").slice(0, 10); if(d > maior) maior = d; });
  if(maior) return maior;
  (getReg() || []).forEach(function(o){
    if(o && o.pid === pid && o.projId === p.id && o.para === 2 && String(o.d || "") > maior) maior = String(o.d);
  });
  return maior;
}
/* As pecas concluidas dos paineis onde elas saem da fila, com a data. */
function concluidas(){
  var fora = [];
  PAINEIS.forEach(function(P){
    if(!P.concluidosSaem) return;
    vivos(getProjs(P.id) || []).forEach(function(p){
      if(!projConcluido(p)) return;
      fora.push({pid:P.id, projId:p.id, t:tituloDaPeca(p), quando:dataDeConclusao(P.id, p),
                 submetida:p.submetida || ""});
    });
  });
  return fora;
}
/* O subtitulo do painel. Na esteira ele CONTA — era um texto fixo ("14 pecas ·
   ago/26 a set/27") que ficava errado a cada peca que entrava, saia ou mudava de
   mes. Desde 27/12/2026, com mes so na peca de data marcada, ele diz quantas estao
   na fila, a data mais proxima e quantas ideias esperam. Nos outros paineis, o
   texto de sempre. */
function subDoPainel(P){
  if(!P || !P.concluidosSaem) return P ? P.sub : "";
  var tudo = naFila(P.id, getProjs(P.id) || []);
  if(!tudo.length) return "nenhuma peça na fila";
  var fila = tudo.filter(function(p){ return !ideiaGuardada(p); }), ideias = tudo.length - fila.length;
  var meses = fila.map(function(p){ return p.mes; }).filter(Boolean).sort();
  var partes = [];
  if(fila.length) partes.push(fila.length + (fila.length === 1 ? " peça" : " peças"));
  if(meses.length) partes.push("a próxima até " + mesAbrev(meses[0]));
  if(ideias) partes.push(ideias + (ideias === 1 ? " ideia" : " ideias"));
  return partes.join(" · ");
}
/* A PECA CORRENTE DA ESTEIRA — e por que ela deixou de ser "a peca do mes".

   ANTES: `mes === monthKey`. A esteira avancava porque o calendario virou. Em
   1o de setembro a peca de agosto que nao ficou pronta simplesmente sumia do
   Hoje e da chamada dos Trilhos, e a de setembro tomava o lugar sem ninguem
   decidir nada — exatamente o que a fase do TOEFL fazia em 17/08.

   AGORA: a corrente e a PRIMEIRA que ainda nao esta pronta, na ordem da
   esteira. O mes vira aviso: se ela ja devia ter saido, a tela diz isso, em
   vez de trocar de peca pelas costas. Uma peca so sai de cena quando fica
   pronta, que e a unica coisa que significa "entregue".

   `atraso` e em meses, e alimenta o aviso. `adiantada` cobre o caso de tudo
   estar pronto ate aqui e a proxima ser de um mes que ainda nao chegou. */
function mesesEntre(a, b){
  var pa=String(a).split("-"), pb=String(b).split("-");
  return (Number(pb[0])-Number(pa[0]))*12 + (Number(pb[1])-Number(pa[1]));
}
function pecaDoMes(){
  var projs=vivos(getProjs("pipeline")), p=null;
  for(var i=0;i<projs.length;i++){ if(!projConcluido(projs[i])){ p=projs[i]; break; } }
  if(!p) return null;
  var etapa=null;
  for(var j=0;j<p.subs.length;j++){
    if(p.subs[j].vida==="inaplicavel" || estaArquivado(p.subs[j])) continue;
    if(p.subs[j].st!==2){etapa=p.subs[j].t;break;}
  }
  var atraso = (p.mes && p.mes < monthKey) ? mesesEntre(p.mes, monthKey) : 0;
  return {id:p.id, curto:tituloDaPeca(p), mes:p.mes,
          proxima: !!(p.mes && p.mes > monthKey), atraso: atraso,
          etapa: etapa || "pronta para submeter"};
}
/* O aviso da esteira, irmao do aviso do TOEFL e pela mesma razao. */
function avisoDaEsteira(){
  var pc = pecaDoMes();
  if(!pc || !pc.atraso) return "";
  return '<div class="aviso-cal">O calend\u00e1rio previa <b>' + escapeHtml(pc.curto) +
         '</b> em ' + escapeHtml(mesLabel(pc.mes)) + ', h\u00e1 ' + pc.atraso + ' m\u00eas' +
         (pc.atraso===1?'':'es') + '. A esteira n\u00e3o pula: ela s\u00f3 anda quando a pe\u00e7a fica pronta.</div>';
}
function segundaDaSemana(){
  return ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay()+6)%7)));
}
/* Marcacoes no registro: esta semana contra a media semanal desde a primeira
   linha. Depois da descida do registro isto conta os DOIS aparelhos — e o que
   torna a media honesta, porque antes cada um media so a propria metade. */
function ritmoDoRegistro(){
  var r = getReg().filter(function(o){ return o && /^\d{4}-\d{2}-\d{2}$/.test(o.d||""); });
  if(!r.length) return null;
  var seg = segundaDaSemana();
  var nSemana = r.filter(function(o){ return o.d >= seg; }).length;
  var primeira = r.reduce(function(a,o){ return (!a || o.d < a) ? o.d : a; }, null);
  var span = Math.max(1, Math.ceil((-diasAte(primeira) + 1) / 7));
  return {semana:nSemana, media:Math.round((r.length/span)*10)/10, total:r.length, semanas:span};
}
/* Artigos entregues contra previstos. "Previsto" e a peca cujo mes ja chegou;
   "entregue" e a peca com todas as etapas que contam concluidas — a mesma
   regra do pecaDoMes, e nao uma segunda contagem paralela que um dia
   discordaria dela. O `total` e o da fila, com mes ou sem, e sem as ideias: a
   mesma conta do subtitulo da esteira. */
function entregaDosArtigos(){
  var projs = vivos(getProjs("pipeline"));
  var previstos = projs.filter(function(p){ return p.mes && p.mes <= monthKey; });
  return {previstos:previstos.length, entregues:previstos.filter(projConcluido).length,
          total:projs.filter(function(p){ return !projConcluido(p) && !ideiaGuardada(p); }).length};
}
/* EM ABERTO E O QUE AINDA PEDE ALGUMA COISA DE VOCE: a vaga nao triada e a
   marcada "vou me candidatar". Descartada, arquivada, enviada e desistida ja
   tiveram desfecho.

   UMA REGRA SO, e nao uma comparacao por leitor. Ate 15/10/2026 cada leitor
   dizia "aberto" do seu jeito — `st !== 2`, `st !== NAO && st !== ARQ`, `st === 3`
   com o numero cru —, e as formas so concordavam porque havia quatro estados.
   Com seis, a enviada entraria nos urgentes, no "Revisar" e nos prazos da
   Semana sem ninguem ter decidido isso. */
function vgEmAberto(st){ return st === VG_ST.NOVO || st === VG_ST.SIM; }

/* Prazos ordenados por proximidade. Sai do mesmo feed e da mesma triagem da
   aba Vagas: o que ja teve desfecho nao aparece, e o que ja venceu tambem nao.
   Nenhuma ordem inventada — e a data, so. */
function prazosProximos(n){
  var itens = (VG_VAGAS.itens||[]).concat(VG_CHAMADAS.itens||[]);
  var hoje = ymd(now);
  var abertas = itens.filter(function(i){
    if(!i || !/^\d{4}-\d{2}-\d{2}$/.test(i.prazo||"")) return false;
    if(i.prazo < hoje) return false;
    return vgEmAberto(vgEstado(i.id));
  });
  abertas.sort(function(a,b){ return a.prazo < b.prazo ? -1 : (a.prazo > b.prazo ? 1 : 0); });
  /* De quando e o feed que esta na tela. O painel abre pelo cache, que pode
     ser de dias atras: sem esta linha, "31 em aberto" parece de agora. */
  var quando = [VG_VAGAS._gerado_em, VG_CHAMADAS._gerado_em].filter(Boolean).sort().pop() || "";
  return {lista:abertas.slice(0,n), total:abertas.length, temFeed:itens.length>0,
          coletado: quando ? String(quando).slice(0,10) : ""};
}

/* VENCEU? PELA DATA DE HOJE, e nao so pela marca do arquivo (28/12/2026). O
   arquivo e de segunda-feira: a vaga que vence na quarta continuaria na lista
   ate a coleta seguinte, e sem rede o painel abre pelo cache, que pode ser mais
   velho ainda. O que veio do historico ja saiu da lista, com data ou sem. */
function vgVencida(i){
  if(!i) return false;
  if(i._hist || i.vencida || i.encerrada) return true;
  return /^\d{4}-\d{2}-\d{2}$/.test(i.prazo || "") && i.prazo < ymd(now);
}

/* A VENCIDA NAO APARECE NAS LISTAS DE TRABALHO, nem em "Tudo". Ela so existe
   onde ha uma decisao SUA: o que voce descartou, arquivou ou enviou continua no
   filtro de sempre, e a marcada "vou me candidatar" fica la, perguntando, ate
   voce responder. */
var VG_FILTROS_COM_HISTORICO = ["sim", "enviadas", "nao", "arquivadas"];

/* ============ A CANDIDATURA NAS DATAS IMPORTANTES (29/12/2026) ============
   Marcar "vou me candidatar" cria uma data importante com o prazo da vaga. Ela e um
   evento como os outros: o autor muda o nome, o dia e o cadeado, e ela atravessa os
   aparelhos pelo mesmo caminho.

   O DIA: o prazo. Sem prazo final, a consideracao plena, e o titulo diz isso. Sem
   nenhum dos dois, ou com o dia ja passado, nao nasce data nenhuma. */
function vgDataAlvo(i){
  if(!i || vgVencida(i)) return null;
  var boa = function(d){ return /^\d{4}-\d{2}-\d{2}$/.test(d || "") && d >= ymd(now); };
  if(i.prazo) return boa(i.prazo) ? {data:i.prazo, plena:false} : null;
  return boa(i.consideracao_plena) ? {data:i.consideracao_plena, plena:true} : null;
}
function vgCortar(s, n){
  if(s.length <= n) return s;
  return s.slice(0, n - 1).replace(/\s+\S*$/, "").replace(/[\s,;:&\u2013-]+$/, "") + "\u2026";
}
function vgSemGrito(s){
  return s !== s.toUpperCase() ? s : s.charAt(0) + s.slice(1).toLowerCase();
}
/* O NOME CURTO. Na vaga, a instituicao sem o "University of"; na do Brasil, a sigla.
   Na chamada, a revista quando o titulo a diz, e senao o comeco do titulo. */
var VG_SIGLA = /\b(?:U[A-Z]{2,9}|UnB|USP|PUC(?:[- ][A-Z][A-Za-z]+)?|IF[A-Z]{1,3}|FAPE[A-Z]{1,3}|CEFET|CEBRAP|CNPq|CAPES)\b/;
function vgNomeCurto(i){
  var titulo = String(i.titulo || "").replace(/\s+/g, " ").trim();
  if(i.forma || i._chamada){
    var revista = /\brevista\s+(?!d[aeo]s?\b)[^:;,(\u2013-]+/i.exec(titulo);
    if(revista){
      var rv = revista[0].trim();
      if(rv === rv.toUpperCase()) rv = rv.toLowerCase().replace(/(^|\s)\S/g, function(c){ return c.toUpperCase(); });
      return vgCortar(rv, 40);
    }
    var limpo = titulo.replace(/^(?:(?:cfp|cfa|call for (?:papers|abstracts)|convite|dossi\u00ea|chamada(?:\s+(?:de|para)\s+(?:artigos|submiss\u00f5es|trabalhos|publica\u00e7\u00e3o|o dossi\u00ea))?)\s*(?:[:\u2013-]\s*|(?=['"\u2018\u201c])))+/i, "")
                      .replace(/^['"\u2018\u201c]/, "") || titulo;
    /* Antes dos dois-pontos, salvo se sobrar uma palavra solta ("Ethics: All Things..."). */
    var cabeca = limpo.split(/:\s/)[0].trim();
    return vgCortar(vgSemGrito(cabeca.length >= 12 ? cabeca : limpo), 40);
  }
  var inst = String(i.instituicao || "").split("|")[0].replace(/\s+/g, " ").trim();
  if(i.fonte !== "philjobs"){
    var s = VG_SIGLA.exec(titulo) || VG_SIGLA.exec(inst);
    if(s) return s[0];
  }
  if(!inst) return vgCortar(vgSemGrito(titulo), 40);
  return vgCortar(inst.replace(/^The\s+/i, "").replace(/^University of (the\s+)?/i, "")
    .replace(/\s+University(?=\s*[-\u2013,]|$)/i, "").trim() || inst, 32);
}
var VG_TIPO_NO_TITULO = ["pos-doc", "senior", "tenure-track", "efetivo", "visitante", "substituto"];
function vgTituloDaData(i, plena){
  var ehChamada = !!i.forma || !!i._chamada;
  var fim = plena ? "considera\u00e7\u00e3o plena"
          : (!ehChamada && VG_TIPO_NO_TITULO.indexOf(i.tipo) >= 0) ? vgL(i.tipo) : "";
  return (ehChamada ? "Submiss\u00e3o: " : "Candidatura: ") + vgNomeCurto(i) + (fim ? ", " + fim : "");
}
function vgAchar(id){
  return (VG_VAGAS.itens || []).concat(VG_CHAMADAS.itens || [], VG_HIST.itens || [])
    .find(function(i){ return i && i.id === id; }) || null;
}
/* O ID SAI DO ID DA VAGA, e por isso dois aparelhos chegam a mesma data, e nao a duas. */
function vgEventoDe(id){
  var eid = vgIdDaFicha(id);
  return getEventos().find(function(e){ return e.id === eid; }) || null;
}

function vgVisivel(i){
  var st = vgEstado(i.id);
  if(vgVencida(i) && VG_FILTROS_COM_HISTORICO.indexOf(VG_FILTRO) < 0) return false;
  /* ARQUIVAR DEIXOU DE SER SUMIR. Ate 15/10/2026 a arquivada nao aparecia em
     filtro nenhum, nem em "Tudo", e nao havia como desfazer: um toque errado
     num cartao vencido era definitivo. Ela continua fora de todos os outros
     filtros — e para isso que se arquiva — e tem o seu. */
  if(VG_FILTRO==="arquivadas") return st===VG_ST.ARQ;
  if(st===VG_ST.ARQ) return false;
  /* Vagas 2. O que a maquina rejeitou sai das listas de TRABALHO e continua
     em "Tudo" — nesta primeira rodada o coletor nao remove nada do arquivo,
     de proposito, para que o resultado possa ser auditado antes de virar
     remocao automatica. Item sem o campo se comporta como sempre. */
  var rejeitado = (i.veredicto==="rejeitado");
  if(VG_FILTRO==="abertas")  return vgEmAberto(st) && !rejeitado;
  if(VG_FILTRO==="novas")    return st===VG_ST.NOVO && i.novo && !rejeitado;
  if(VG_FILTRO==="revisar")  return vgEmAberto(st) && i.veredicto==="revisar";
  if(VG_FILTRO==="sim")      return st===VG_ST.SIM;
  if(VG_FILTRO==="enviadas") return st===VG_ST.ENV;
  /* Descartada e desistida moram juntas na tela, e separadas no dado: o
     cartao diz qual e qual, e o motivo de cada uma. */
  if(VG_FILTRO==="nao")      return st===VG_ST.NAO || st===VG_ST.DES;
  return true;
}

/* AS ENVIADAS VEM DE DOIS LUGARES: do feed, enquanto a vaga estiver nele, e
   do historico depois que ela sai. O feed vence quando os dois a tem, porque
   e o mais novo. A ordem e a da decisao, a mais recente primeiro — e a
   pergunta que esta lista responde e "a que me candidatei por ultimo". */
function vgEnviadas(){ return vgTriadas([VG_ST.ENV]); }
/* A mesma busca serve aos quatro filtros de decisao: a triagem mora no banco e
   nao depende da lista, entao a vaga que saiu dela e achada no historico. */
function vgTriadas(estados){
  var tri = vgTriagem(), porId = {};
  (VG_HIST.itens || []).forEach(function(i){ if(i && i.id) porId[i.id] = i; });
  (VG_VAGAS.itens || []).concat(VG_CHAMADAS.itens || [])
    .forEach(function(i){ if(i && i.id) porId[i.id] = i; });
  var ids = Object.keys(tri).filter(function(id){ return tri[id] && estados.indexOf(tri[id].st) >= 0; });
  var achadas = ids.filter(function(id){ return porId[id]; }).map(function(id){ return porId[id]; });
  achadas.sort(function(a, b){
    var ea = tri[a.id].em || "", eb = tri[b.id].em || "";
    return ea < eb ? 1 : (ea > eb ? -1 : 0);
  });
  return {lista: achadas, total: ids.length};
}

/* ==================== AVISOS — Fase 8 ====================
   Pura de proposito, e por isso mora aqui e nao no 30-render: ela responde sem
   tocar no DOM, e e ela que decide se o botao existe. Sem as tres chaves nao ha
   o que inscrever, e um botao que so pode falhar e pior do que botao nenhum. */
function avisosConfigurados(){
  return !!(typeof AVISOS !== "undefined" && AVISOS && AVISOS.URL && AVISOS.CHAVE && AVISOS.VAPID);
}
