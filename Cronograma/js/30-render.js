/* CRONOGRAMA — 30-render.js
   Apresentacao: os render*, e os handlers presos ao DOM (marcar, editar,
   apagar, trocar de aba). Nenhuma regra de dominio mora aqui: quem decide o
   que e verdade sao 20-regras.js e 10-nucleo.js; aqui so se desenha e se
   reage ao toque na tela. */
/* O FUNIL DAS ROTINAS (Fase 9D.4), e o UNICO lugar que escreve `cron:checks`.
   Antes eram tres — toggleCheck, marcarAtrasada e limparHoje —, cada um
   gravando por conta propria. Enquanto a marca era local isso nao custava
   nada; a partir do momento em que ela viaja, tres escritores seriam tres
   chances de uma marca ficar so aqui.

   NAO HA CAMINHO LEGADO PARA ESTE DOMINIO, e a ausencia e da historia dele:
   `cron:checks:` nunca atravessou aparelho. Nao havia toque `rotina` nem secao
   no estado.json, e nao houve por que inventar um — o caminho do GitHub saiu
   na 9G. A razao de ele ser local era "historico permanente em repositorio
   publico por um valor que morre numa semana"; numa base privada e podavel a
   razao nao sobrevive, e e por isso que a 9D.4 existe.

   ELA MORRE DE VELHA, e por isso `expira_em`. atrasadas() le sete dias para
   tras e a revisao le a semana corrente: marca de rotina com mais de 90 dias
   nao e lida por ninguem. Sem lapide — "nao marcada" e um estado, e e assim
   que DESMARCAR atravessa aparelhos. */
function rotinaExpira(dia, vida){
  try{
    var t = new Date(String(dia) + "T00:00:00.000Z").getTime();
    if(!isFinite(t)) return null;
    return new Date(t + (vida || ROTINA_VIDA_DIAS) * 86400000).toISOString();
  }catch(e){ return null; }
}
function tocarRotina(dia, id, feito){
  if(!dia || !id) return null;
  var ck = LS("cron:checks:"+dia, {}) || {};
  ck[id] = !!feito;
  save("cron:checks:"+dia, ck);
  /* O `checks` do 10-nucleo.js e uma copia em memoria do dia de hoje, lida uma
     vez no carregamento. Gravar sem atualiza-la faria o renderHoje repintar o
     valor velho. */
  if(dia === dateKey) checks = ck;
  var iso = null;
  try{
    if(typeof SYNC !== "undefined" && SYNC.guarda()){
      var it = SYNC.salvarAlteracao("rotina", dia + "/" + id, {feito: !!feito},
                                    {expira_em: rotinaExpira(dia)});
      iso = it && it.em;
    }
  }catch(e){ try{ console.error("sync: rotina nao subiu:", e); }catch(e2){} }
  return iso;
}
function toggleCheck(id){ tocarRotina(dateKey, id, !checks[id]); renderHoje(); }

/* ================== AS ROTINAS QUE VOCE CRIA (28/12/2026) ==================
   Ate aqui a rotina so nascia no codigo. Agora ela tem nome e dias da semana, e vale nos
   dois aparelhos: entra no DIAS pelo montarRotinas(), e dali aparece no Hoje, na grade da
   Semana, na revisao de domingo, no aviso do telefone e no widget.

   `desde` E O DIA EM QUE ELA PASSOU A VALER NESTES DIAS. Criada na quarta, a revisao de
   domingo nao cobra a segunda; mudada de terca para quinta, nao cobra a quinta passada.
   Trocar so o nome nao mexe nele.

   ESTE E O UNICO LUGAR QUE A ESCREVE, aqui e la, com um instante so: e por ele que as
   duas copias se comparam. A remocao sobe como lapide, sem o nome. */
function tocarMinhaRotina(r, apagada){
  if(!r || !r.id) return null;
  r.em = instanteISO();
  var lista = getRotinas().filter(function(x){ return x.id !== r.id; });
  setRotinas(apagada ? lista : lista.concat([r]));
  try{
    if(typeof SYNC !== "undefined" && SYNC.guarda()){
      SYNC.salvarAlteracao("rotina", "def/" + r.id,
        apagada ? {} : {t:r.t, dias:r.dias, desde:r.desde}, {em: r.em, del: !!apagada});
    }
  }catch(e){ try{ console.error("sync: a rotina nao subiu:", e); }catch(e2){} }
  return r.em;
}
/* O FORMULARIO FICA NUMA VARIAVEL, e nao so na tela: o Hoje e redesenhado inteiro a cada
   marca, sua ou do outro aparelho, e o que voce estava escrevendo sumiria no meio. */
var ROTINA_FORM = null;
function abrirRotina(id){
  var r = getRotinas().find(function(x){ return x.id === id; });
  if(id && !r) return;
  ROTINA_FORM = {id: r ? r.id : "", t: r ? r.t : "", dias: r ? diasValidos(r.dias) : [], falta:""};
  renderHoje();
  var cx = document.getElementById("rotina-form"), nome = document.getElementById("rotina-nome");
  if(cx && cx.scrollIntoView) cx.scrollIntoView({block:"nearest"});
  if(!r && nome) nome.focus();
}
function fecharRotina(){ ROTINA_FORM = null; renderHoje(); }
function nomeDaRotina(t){ if(ROTINA_FORM) ROTINA_FORM.t = t; }
/* Tocar num dia pinta so os botoes: redesenhar fecharia o teclado. */
function diaDaRotina(d){
  if(!ROTINA_FORM) return;
  var todos = [0,1,2,3,4,5,6], tem = ROTINA_FORM.dias;
  ROTINA_FORM.dias = d === "todos" ? (tem.length === 7 ? [] : todos)
                                   : todos.filter(function(x){ return (tem.indexOf(x) > -1) !== (x === d); });
  document.querySelectorAll("#rotina-form [data-dia]").forEach(function(b){
    var on = ROTINA_FORM.dias.indexOf(Number(b.dataset.dia)) > -1;
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
  });
}
function faltaNaRotina(f){
  return !f.t.replace(/\s+/g, " ").trim() ? "Escreva o nome da rotina."
       : !f.dias.length ? "Escolha pelo menos um dia." : "";
}
/* O Enter do teclado salva quando ja ha nome e dia; antes disso, so o fecha. */
function teclaDaRotina(ev){
  if(ev.key !== "Enter") return;
  ev.preventDefault();
  if(ROTINA_FORM && !faltaNaRotina(ROTINA_FORM)) salvarRotina(); else ev.target.blur();
}
function salvarRotina(){
  var f = ROTINA_FORM; if(!f) return;
  f.falta = faltaNaRotina(f);
  if(f.falta){
    var aviso = document.getElementById("rotina-falta");
    if(aviso) aviso.textContent = f.falta;
    return;
  }
  var antes = getRotinas().find(function(x){ return x.id === f.id; });
  var t = f.t.replace(/\s+/g, " ").trim(), dias = diasValidos(f.dias);
  var mesmosDias = !!antes && diasValidos(antes.dias).join() === dias.join();
  if(!antes || antes.t !== t || !mesmosDias){
    tocarMinhaRotina({id: f.id || "rot-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
                      t:t, dias:dias, desde: mesmosDias ? antes.desde : dateKey}, false);
  }
  /* A que nao e de hoje nao aparece na lista do dia: a gaveta aberta mostra que ela ficou. */
  if(dias.indexOf(todayIdx) < 0) save("cron:rotinas-open", true);
  fecharRotina();
}
function removerRotina(id){
  var r = getRotinas().find(function(x){ return x.id === id; });
  if(!r || !confirm('Remover "' + r.t + '"? Ela sai de todos os aparelhos. O que voc\u00ea j\u00e1 marcou continua na conta da semana.')) return;
  tocarMinhaRotina(r, true);
  fecharRotina();
}
function diasPorExtenso(dias){
  var l = ORDEM_SEMANA.filter(function(d){ return dias.indexOf(d) > -1; });
  return l.length === 7 ? "todos os dias" : l.join() === "1,2,3,4,5" ? "de segunda a sexta"
       : l.map(function(d){ return DIA_CURTO[d]; }).join(" \u00b7 ");
}
/* O botao, ou o formulario no lugar dele, e a gaveta com todas as suas. */
function renderMinhasRotinas(){
  var f = ROTINA_FORM, l = getRotinas();
  var h = !f ? '<button class="add-row" onclick="abrirRotina()">+ Nova rotina</button>' :
    '<div class="rot-form" id="rotina-form"><div class="rot-h">' + (f.id ? "Mudar a rotina" : "Nova rotina") + '</div>' +
    '<input id="rotina-nome" type="text" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="Nome da rotina" aria-label="Nome da rotina" value="' +
      escapeHtml(f.t) + '" oninput="nomeDaRotina(this.value)" onkeydown="teclaDaRotina(event)">' +
    '<div class="rot-l"><span>Em que dias?</span><button class="carry-b" onclick="diaDaRotina(\'todos\')">todos</button></div>' +
    '<div class="rot-dias">' + ORDEM_SEMANA.map(function(d){
      var on = f.dias.indexOf(d) > -1;
      return '<button data-dia="' + d + '" class="' + (on ? "on" : "") + '" aria-pressed="' + on + '" aria-label="' + DIAS[d].nome +
             '" onclick="diaDaRotina(' + d + ')">' + DIA_CURTO[d] + '</button>';
    }).join("") + '</div>' +
    '<div class="rot-falta" id="rotina-falta" role="alert">' + escapeHtml(f.falta) + '</div>' +
    '<div class="rot-acoes"><button class="rot-ok" onclick="salvarRotina()">' + (f.id ? "Salvar" : "Criar rotina") + '</button>' +
      '<button class="carry-b" onclick="fecharRotina()">cancelar</button>' +
      (f.id ? '<button class="carry-b rot-tirar" onclick="removerRotina(\'' + f.id + '\')">remover</button>' : "") + '</div></div>';
  if(!l.length) return h;
  return h + '<details class="carry recolhido rot-gaveta" ' + (LS("cron:rotinas-open", false) ? "open" : "") +
    ' ontoggle="save(\'cron:rotinas-open\', this.open)"><summary>Rotinas que voc\u00ea criou \u00b7 ' + l.length + '</summary><div class="c-corpo">' +
    l.map(function(r){
      return '<div class="carry-i"><span class="carry-t">' + escapeHtml(r.t) + '<small>' + diasPorExtenso(diasValidos(r.dias)) + '</small></span>' +
             '<button class="carry-b" onclick="abrirRotina(\'' + r.id + '\')">mudar</button></div>';
    }).join("") + '</div></details>';
}

/* ================== O QUE FICOU PARA TRAS ==================
   As marcacoes do dia sao por DATA (cron:checks:AAAA-MM-DD). Isso e certo — o
   dia de ontem nao pode ser reescrito por um toque de hoje —, mas tem um
   custo: a tarefa que nao foi marcada simplesmente evapora com o dia. Nunca
   houve onde ve-la de novo.

   A JANELA E DE SETE DIAS, E ELA MESMA E A REGRA. Passados sete dias o item
   sai sozinho, sem ninguem dispensar nada. Nao ha ritual noturno para
   alimentar e nao ha lista que so cresce: o esquecimento e o padrao, e as duas
   acoes existem para as excecoes.

   MARCAR GRAVA NA DATA DE ORIGEM, e nao em hoje. Se a aula de quarta foi dada
   e voce so lembrou no sabado, quem recebe a marca e a quarta. Marcar em hoje
   faria a semana mentir duas vezes: quarta vazia e sabado cheio.

   ISTO VIAJA DESDE A FASE 9D.4. Ate ali `cron:checks:` era por aparelho, e o
   bloco dizia isso. Agora marcar a quarta no Mac marca a quarta no celular —
   e a gravacao continua sendo na DATA DE ORIGEM, entao o que viaja e a quarta,
   e nao o sabado em que voce lembrou. O bloco le e escreve a mesma chave que a
   aba Hoje ja usava, agora pelo mesmo funil.
   =========================================================== */
function marcarAtrasada(dia, id){
  tocarRotina(dia, id, true);
  renderHoje();
}
/* O FUNIL DAS DISPENSAS (Fase 9D.5), e o unico lugar que escreve
   `cron:hoje-dispensados`. Mesma historia da 9D.4 e pela mesma razao: a chave
   era local porque o repositorio e publico, nunca houve toque `dispensa` nem
   secao no estado.json, e nao houve por que inventar um — o caminho do GitHub
   saiu na 9G.

   AS DUAS FORMAS DA CHAVE. No aparelho a entrada e `AAAA-MM-DD|id`, com barra
   vertical; no estado online e `rotina/AAAA-MM-DD/id`, o formato que o esquema
   declara desde a 9A. O prefixo existe porque a tabela guarda os dois tipos de
   dispensa na mesma chave composta: o outro, `meta-aviso/AAAA-MM`, e o do aviso
   de metas em aberto, e quem o escreve e o dispensarAviso() (28/12/2026). O terceiro,
   `abriu/AAAA-MM-DD`, nao tem forma no aparelho: ver marcarAbertura(), no 40-app.js.

   NAO HA LAPIDE, e a ausencia e do dominio: nao existe "desdispensar". A
   entrada some sozinha quando o dia sai da janela de sete dias — e do servidor,
   pelo `expira_em`, com a mesma vida da marca de rotina. */
function tocarDispensa(dia, id){
  if(!dia || !id) return null;
  var disp = podarDispensados();
  disp[dia+"|"+id] = true;
  save(ATRASO_KEY, disp);
  var iso = null;
  try{
    if(typeof SYNC !== "undefined" && SYNC.guarda()){
      var it = SYNC.salvarAlteracao("dispensa", "rotina/" + dia + "/" + id, {},
                                    {expira_em: rotinaExpira(dia)});
      iso = it && it.em;
    }
  }catch(e){ try{ console.error("sync: dispensa nao subiu:", e); }catch(e2){} }
  return iso;
}
function dispensarAtrasada(dia, id){
  tocarDispensa(dia, id);
  renderHoje();
}
function renderAtrasadas(){
  var a = atrasadas();
  if(!a.length) return "";
  var aberto = LS("cron:atrasadas-open", false);
  /* O ROTULO DIZ O OBJETO, e por duas razoes. A revisao dominical tem um bloco
     chamado "Ficou para tras" que cobre prioridades, rotinas E sugestoes nao
     adotadas; este aqui cobre SO rotinas. Dois blocos com o mesmo nome e
     escopos diferentes apareciam juntos na tela de domingo.
     E A FLEXAO NAO PODE SER MONTADA POR CONCATENACAO. O plural de "ficou" e
     "ficaram": troca o radical, nao ganha sufixo. Colar "ram" no singular
     produzia uma forma que nao existe em portugues, e nenhum sufixo resolveria
     — o verbo e irregular. Passando a contagem para o substantivo ("1 rotina",
     "3 rotinas") o problema deixa de existir por construcao, e o teste guarda
     a forma errada para que ela nao volte. */
  var um = a.length === 1;
  var h = '<details class="carry recolhido" '+(aberto?"open":"")+
          ' ontoggle="save(\'cron:atrasadas-open\', this.open)">'+
          '<summary>'+a.length+(um?' rotina n\u00e3o marcada':' rotinas n\u00e3o marcadas')+
          '<span class="c-sub">nos \u00faltimos '+ATRASO_DIAS+' dias \u00b7 '+
            (um?'some sozinha':'somem sozinhas')+' depois disso</span>'+
          '</summary><div class="c-corpo">';
  a.forEach(function(o){
    h += '<div class="carry-i">'+
         '<span class="carry-dia">'+o.nome.slice(0,3)+' '+Number(o.dia.slice(8,10))+'</span>'+
         '<span class="carry-t">'+escapeHtml(o.t)+'</span>'+
         '<span class="carry-acoes">'+
         '<button class="carry-b" onclick="marcarAtrasada(\''+o.dia+'\',\''+o.id+'\')">marcar</button>'+
         '<button class="carry-b" onclick="dispensarAtrasada(\''+o.dia+'\',\''+o.id+'\')">dispensar</button>'+
         '</span></div>';
  });
  return h + '</div></details>';
}
/* AS CAIXAS DE NUMERO ROMANO SAIRAM DO TOPO (10/09). Elas mostravam as quatro
   semanas do mes com o rotulo livre/EBD e a semana corrente acesa, e comiam a
   primeira tela de um telefone para dizer algo que nao muda em sete dias.

   O QUE ELAS DIZIAM NAO SE PERDEU: passou inteiro para o rodape. Antes so a
   fase CORRENTE aparecia la; agora as tres linhas aparecem juntas, com a de
   hoje destacada — quem olha o rodape ve o mes todo, que era exatamente o que
   as caixas ofereciam de relance. Nenhum dos tres textos foi reescrito. */
function renderOrdo(){
  const notes = [
    {fase:"livre", t:"Semanas I–II · produção livre: artigo, pós-doc, agentes, técnico, Acolher."},
    {fase:"ebd1", t:"Semana III · sprint EBD acende — Momento 1 (Cowork)."},
    {fase:"ebd2", t:"Semana IV · sprint EBD — Momento 2: revisar e formatar o material do mês seguinte."}
  ];
  const el = document.getElementById("phase-note"); if(!el) return;
  el.innerHTML = notes.map(function(o){
    return '<span class="fase-linha' + (o.fase === phase ? ' agora' : '') + '">' +
           escapeHtml(o.t) + '</span>';
  }).join("");
}
function tag(t){return t?`<span class="tag">${t}</span>`:"";}
function toggleGuia(fid,i){
  const g=TOEFL_GUIA[fid]; if(!g) return;
  const it=g.itens[i]; if(!it) return;
  marcarGuia(it.id, !guiaFeito(it.id));
  try{ renderProcessos(); }catch(e){}
  renderHoje();
}
/* ---- Migracao das marcas por posicao, uma vez por aparelho ----
   {0:true, 3:true} em f1 vira f1-conta e f1-diagnostico.

   SO O QUE E EXATAMENTE `true` SOBE. Ausencia e false no formato antigo querem
   dizer "nunca marcado", que nao e uma decisao: publica-los como feito:false
   deixaria um aparelho que migrasse depois apagar marca legitima de outro. Como
   so sobem as verdadeiras, dois aparelhos migrando em ordens diferentes
   produzem UNIAO, nunca subtracao.

   As chaves antigas ficam onde estao. */
/* A DESCIDA DO GUIA. Funcao propria, no molde do aplicarPrioridadesDoEstado:
   e o que permite ao teste exercitar a chegada sem rede nenhuma.
   Devolve true se algo mudou aqui. */
function recalibrarToefl(){
  const r = calcularRecalibragem();
  if(!r){ alert("A prova j\u00e1 passou \u2014 n\u00e3o h\u00e1 o que recalibrar."); return; }
  save(RECALIBRE_KEY, r);
  try{ renderProcessos(); }catch(e){}
  renderHoje();
}
/* O AVISO. E tudo o que restou do calendario: ele diz o que previa e nao manda
   mais em nada. So aparece quando a previsao e o estado real divergem —
   batendo, nao ha o que avisar. */
function renderRecalibragem(){
  const r = LS(RECALIBRE_KEY, null);
  if(!r || !r.janelas || !r.janelas.length) return "";
  /* A CONTA VALE PARA UMA PROVA. A guardada no aparelho antes de a prova mudar de
     data distribui o que falta ate o dia antigo: nao se mostra. */
  if(r.prova !== TOEFL_PLANO.prova) return "";
  const nomes = r.janelas.map(j=>TOEFL_ROTULO[j.fid].fase.replace(/ \u00b7 .*$/, "")+" at\u00e9 "+fmtData(j.ate));
  return `<div class="aviso-cal"><b>${r.porSemana}</b> tarefa${r.porSemana===1?"":"s"} por semana \u2014
    ${r.restantes} pendente${r.restantes===1?"":"s"} em ${r.semanas} semana${r.semanas===1?"":"s"}.
    <span style="display:block;margin-top:3px;color:var(--muted);">${escapeHtml(nomes.join(" \u00b7 "))}
    \u00b7 recalibrado em ${fmtData(String(r.quando).slice(0,10))}</span></div>`;
}
/* O CORPO DO PROCESSO TOEFL. E a mesma funcao de antes — nucleo, reforco,
   aviso do calendario, recalibragem e links —, com uma unica mudanca de forma:
   ela deixou de ser um <details> dentro do Hoje e passou a ser a secao da aba
   Processos. Nenhuma linha de logica foi reimplementada em outro lugar; se
   houvesse duas versoes disto, uma das duas comecaria a mentir. */
function renderGuia(){
  const fid=currentFaseId(); if(!fid) return "";
  const g=TOEFL_GUIA[fid]; if(!g) return "";
  const itens=guiaItens(fid);
  const nucleo=itens.filter(x=>x.nucleo), reforco=itens.filter(x=>!x.nucleo);
  const faltaN=nucleo.filter(x=>!x.feito).length;
  const linha=(x)=>`<div class="g-item ${x.feito?'on':''}" onclick="toggleGuia('${fid}',${x.i})">
      <span class="box">${CHK}</span><span class="g-x">${escapeHtml(x.t)}</span></div>`;
  let h=`<div class="g-body"><p class="g-meta">${g.meta}</p>`;
  h+=avisoDoCalendario();
  h+=`<div class="g-grupo primeiro">N\u00facleo <em>\u00b7 ${
        faltaN ? "trava o avan\u00e7o para a pr\u00f3xima fase" : "cumprido"}</em></div>`;
  nucleo.forEach(x=>{ h+=linha(x); });
  if(reforco.length){
    h+=`<div class="g-grupo">Refor\u00e7o <em>\u00b7 vale a pena, n\u00e3o trava nada</em></div>`;
    reforco.forEach(x=>{ h+=linha(x); });
  }
  h+=renderRecalibragem();
  /* O botao de recalibrar saiu daqui e virou `acoes` do processo — e uma acao
     sobre o processo inteiro, e nao um item do guia. A funcao chamada e a
     mesma, recalibrarToefl(), sem copia. */
  h+=`<div class="g-links">`;
  g.links.forEach(l=>{ h+=`<a href="${l.u}" target="_blank" rel="noopener">${l.t} \u2197</a>`; });
  h+=`</div></div>`;
  return h;
}

/* ============== PROCESSOS — Fase 4 ==============
   PROCESSO E A ESTRUTURA COMPLETA DE UM TRABALHO COMPLEXO. HOJE E A ACAO QUE
   PRECISA SER FEITA AGORA. Ate aqui as duas coisas moravam na mesma tela: o
   guia inteiro do TOEFL — fase, meta, nucleo, reforco, calendario,
   recalibragem e links — abria numa gaveta dentro do Hoje.

   O REGISTRO ABAIXO NAO E UMA ABSTRACAO GENERICA, e nao deve virar uma
   enquanto houver um processo so. Ele e uma lista com quatro funcoes por
   entrada, todas ja existentes no caso do TOEFL. Quando chegar outro,
   ele implementa as mesmas quatro e entra na lista; se nessa hora o contrato
   nao servir, ele muda com dois casos reais na mao, que e a unica hora em que
   se sabe qual abstracao serve. */
function alternarProcesso(pid, aberto){
  save("cron:processo-open:"+pid, !!aberto);
}

function renderProcessos(){
  const alvo=document.getElementById("view-processos"); if(!alvo) return;
  let h='<p class="plate-eyebrow">Processos</p>'+
        '<h1 class="plate-day" style="font-size:30px;margin-bottom:6px;">O que est\u00e1 em curso</h1>'+
        '<p class="plate-eixo">A estrutura inteira. A a\u00e7\u00e3o do dia fica no Hoje.</p>';
  processosVisiveis().forEach(function(P){
    const r = P.resumo ? P.resumo() : null;
    const aberto = processoAberto(P.id);
    /* O processo diz se pede algo hoje; a aba nao adivinha. O derivado de
       trilho devolve null sempre, e por isso Processos nunca cria tarefa. */
    const acao = P.acaoDoDia ? P.acaoDoDia(dateKey) : null;
    /* O contador da direita so faz sentido com numero. O TOEFL conta os dias
       ate a prova; um trilho conta os dias desde o ultimo avanco, e pode nao
       ter nenhum ainda. */
    const dias = (r && typeof r.dias === "number")
      ? (r.dias===0 ? "hoje" : r.dias+" dia"+(r.dias===1?"":"s")) : "\u2014";
    h += '<details class="proc" '+(aberto?"open":"")+
         ' ontoggle="alternarProcesso(\''+P.id+'\', this.open)">'+
         '<summary><span class="proc-t">'+escapeHtml(P.titulo)+'</span>'+
           '<span class="proc-sub">'+(r ? escapeHtml(r.fase) : "sem fase")+'</span>'+
           '<span class="proc-n">'+dias+'</span>'+
         '</summary><div class="proc-corpo">';
    h += P.linhas ? P.linhas(r) : "";
    if(acao){
      /* A ACAO DE HOJE APARECE AQUI TAMBEM, mas so como leitura: quem executa
         e o Hoje, e a caixa de marcar mora la. Repetir a caixa criaria dois
         lugares para marcar a mesma coisa. */
      h += '<div class="proc-linha agora"><span class="pl-r">Agora</span>'+
           '<span class="pl-v">'+escapeHtml(acao.t)+
           ' <button class="proc-ir" onclick="setView(\'hoje\')">ver no Hoje \u203A</button></span></div>';
    }
    h += P.corpo ? P.corpo() : "";
    h += P.acoes ? P.acoes() : "";
    h += '</div></details>';
  });
  alvo.innerHTML = h;
}
/* O cartao de uma prioridade. Se ela aponta para um trilho, o texto grande e
   o ESTAGIO REAL, lido agora, e a caixa e a mesma do trilho — marcar aqui e
   marcar la, pelo marcarDoHoje, sem nenhum mecanismo paralelo. */
function cartaoDePrioridade(p){
  var corpo = "", acoes = "";
  if(p.tipo === "trilho"){
    var et = estagioDoTrilho(p.painel, p.projId);
    var P = painelDef(p.painel);
    var legenda = escapeHtml(p.t || (et && et.projT) || p.projId);
    if(!et){
      corpo = '<div class="pr-t">' + legenda + '</div>' +
              '<div class="pr-vazio">este projeto n\u00e3o est\u00e1 mais no trilho</div>';
    } else if(et.concluido){
      corpo = '<div class="pr-t">' + legenda + '</div>' +
              '<div class="pr-vazio">trilho conclu\u00eddo</div>';
    } else {
      var selo = et.prova === "estrela"
        ? '<span class="pr-estrela" title="esta etapa depende de uma decis\u00e3o sua: o pipeline n\u00e3o a fecha sozinho">depende de voc\u00ea</span>' : "";
      corpo = '<div class="pr-t">' + legenda + '</div>' +
              '<div class="sub st-' + et.st + '" onclick="event.stopPropagation();marcarDoHoje(\''+p.painel+'\',\''+p.projId+'\',\''+et.subId+'\',true)">' +
                '<span class="st-dot" title="marcar como conclu\u00edda"></span>' +
                '<div class="sub-text">' + escapeHtml(et.subT) + '</div>' + selo +
              '</div>';
      acoes = '<button class="ptr" onclick="event.stopPropagation();irAoTrilho(\''+p.painel+'\',\''+p.projId+'\')">' +
              (P?escapeHtml(P.titulo):p.painel) + '<span class="seta">\u203a</span></button>';
    }
  } else {
    /* A conclusao vem da PRIORIDADE, e nao do `checks` do dia. Marcada hoje,
       ela aparece marcada; marcada antes de hoje, ela nem chega aqui — o
       prioridadesDoDia ja a tirou da tela. */
    var feito = !!p.feito_em && p.feito_em === dateKey;
    corpo = '<div class="pr-livre ' + (feito?"done":"") + '" onclick="togglePrioridadeFeita(\''+p.id+'\')">' +
              '<span class="box">' + CHK + '</span>' +
              '<div class="pr-t" contenteditable="true" onclick="event.stopPropagation()"' +
              ' onblur="editPrioridade(\''+p.id+'\',this.innerText)">' + escapeHtml(p.t) + '</div>' +
            '</div>';
  }
  return '<div class="pr-card">' +
    '<button class="pr-x" onclick="delPrioridade(\''+p.id+'\')" aria-label="Tirar das prioridades">&times;</button>' +
    corpo + acoes + '</div>';
}
/* O CARTAO DE UMA SUGESTAO. Tem de ser reconhecivel como sugestao NUM RELANCE,
   e nao depois de ler: borda tracejada, o rotulo "sugestão", a classe e o
   motivo. Voce precisa distinguir "eu escolhi isto" de "o sistema esta
   propondo isto" sem pensar.

   A acao mostrada continua sendo o ESTAGIO REAL do trilho, lido agora — a
   sugestao aponta para painel + projeto, e nunca para um texto. */
function cartaoDeSugestao(sg){
  var et = estagioDoTrilho(sg.painel, sg.projId);
  if(!et || et.concluido) return "";       /* fechou entre o calculo e o desenho */
  var P = painelDef(sg.painel);
  var selo = et.prova === "estrela"
    ? '<span class="pr-estrela" title="esta etapa depende de uma decis\u00e3o sua: o pipeline n\u00e3o a fecha sozinho">depende de voc\u00ea</span>' : "";
  /* Contexto ANOTA e nao rebaixa: o cartao continua onde esta, com o aviso. */
  var ctx = (getContexto() === "fora" && sg.pedeComputador)
    ? '<span class="ctx-aviso">pede computador</span>' : "";
  return '<div class="pr-card sugerida">' +
    '<div class="sug-cab"><span class="sug-tag">sugest\u00e3o</span>' +
      '<span class="sug-motivo">' + escapeHtml(sg.motivo) + '</span></div>' +
    '<div class="pr-t">' + escapeHtml(sg.projT || sg.projId) + '</div>' +
    '<div class="sub st-' + et.st + '" onclick="event.stopPropagation();marcarDoHoje(\''+sg.painel+'\',\''+sg.projId+'\',\''+et.subId+'\',true)">' +
      '<span class="st-dot" title="marcar como conclu\u00edda"></span>' +
      '<div class="sub-text">' + escapeHtml(et.subT) + '</div>' + selo +
    '</div>' + ctx +
    '<div class="sug-acoes">' +
      '<button class="carry-b" onclick="adotarSugestao(\''+sg.painel+'\',\''+sg.projId+'\')">adotar como prioridade</button>' +
      '<button class="carry-b" onclick="dispensarSugestao(\''+sg.painel+'\',\''+sg.projId+'\')">agora n\u00e3o</button>' +
      '<button class="ptr" onclick="event.stopPropagation();irAoTrilho(\''+sg.painel+'\',\''+sg.projId+'\')">' +
        (P?escapeHtml(P.titulo):sg.painel) + '<span class="seta">\u203A</span></button>' +
    '</div></div>';
}

function renderPrioridades(){
  var pr = prioridadesDoDia();
  /* MANUAIS SEMPRE ANTES, e em bloco separado. Concatenar as duas listas num
     array so foi o que a Fase 2 fez enquanto sugeridas era vazio; agora que o
     motor devolve coisas, misturar deixaria de ser seguro — bastaria uma
     ordenacao futura para uma sugestao subir acima de uma escolha sua. Dois
     blocos e uma garantia estrutural, e nao uma regra para lembrar. */
  var h = '<div class="shead prio-head">Prioridades da semana' +
          '<span class="prio-sem">' + semanaAtual.replace("-W", " \u00b7 semana ") + '</span></div>';
  if(!pr.manuais.length && !pr.sugeridas.length){
    h += '<div class="prio-vazio"><b>Nenhuma prioridade esta semana.</b>' +
         'O que voc\u00ea escolher aqui fica acima das rotinas, em todos os aparelhos.</div>';
  }
  if(pr.manuais.length){
    h += '<div class="prio-lista">' + pr.manuais.map(cartaoDePrioridade).join("") + '</div>';
  }
  if(pr.sugeridas.length){
    h += '<div class="sug-head">' + (pr.manuais.length ? "O sistema tamb\u00e9m sugere"
         : "O sistema sugere") + '<span>voc\u00ea decide se entra</span></div>' +
         '<div class="prio-lista">' + pr.sugeridas.map(cartaoDeSugestao).join("") + '</div>';
  }
  /* O seletor lista os projetos ATIVOS de todos os paineis. Escolher e um
     toque; nao ha formulario. */
  var ops = '<option value="">+ eleger um projeto do trilho\u2026</option>';
  PAINEIS.forEach(function(P){
    var ativos = projetosAtivos(P.id);
    if(!ativos.length) return;
    ops += '<optgroup label="' + escapeHtml(P.titulo) + '">';
    ativos.forEach(function(pj){
      ops += '<option value="' + P.id + '/' + pj.id + '">' + escapeHtml(pj.t || pj.id) + '</option>';
    });
    ops += '</optgroup>';
  });
  h += '<div class="prio-add">' +
       '<select onchange="addPrioridadeTrilho(this.value);this.value=\'\'">' + ops + '</select>' +
       '<button onclick="addPrioridadeLivre()">+ texto livre</button></div>';
  return h;
}
function renderRetomadas(){
  var r = retomadas();
  if(!r.length) return "";
  var aberto = LS("cron:retomadas-open", false);
  var h = '<details class="carry retomadas" ' + (aberto?"open":"") +
          ' ontoggle="save(\'cron:retomadas-open\', this.open)">' +
          /* O ESPACO E PARTE DO TEXTO. O .c-sub so vira bloco proprio quando a gaveta
             esta recolhida (ver .carry.recolhido > summary .c-sub); aberta, ele e um
             span inline e colava no que vinha antes — "sem avancoha 21 dias". */
          '<summary>' + r.length + ' projeto' + (r.length===1?'':'s') + ' sem avan\u00e7o ' +
          '<span class="c-sub">h\u00e1 ' + RETOMADA_DIAS + ' dias ou mais \u00b7 lembrete, n\u00e3o cobran\u00e7a</span>' +
          '</summary><div class="c-corpo">';
  r.forEach(function(o){
    h += '<div class="ret-i">' +
         '<div class="ret-cab"><span class="ret-dias">' + o.dias + ' dias</span>' +
         '<span class="ret-proj">' + escapeHtml(o.projT || o.projId) + '</span></div>' +
         '<div class="ret-sub">' + escapeHtml(o.subT) + '</div>' +
         '<div class="ret-acoes">' +
           '<button class="carry-b" onclick="promoverRetomada(\''+o.pid+'\',\''+o.projId+'\')">tornar prioridade</button>' +
           '<button class="carry-b" onclick="adiarRetomada(\''+o.pid+'\',\''+o.projId+'\')">agora n\u00e3o</button>' +
         '</div></div>';
  });
  return h + '</div></details>';
}
/* ============== REVISAO DOMINICAL — Fase 5 ==============
   DOMINGO E INFORMACAO. SEGUNDA E DECISAO. Esta tela mostra o que aconteceu,
   o que ficou aberto e o que merece atencao — e para por ai. Ela nao escolhe
   prioridade, nao cria tarefa, nao grava nada e nao diz o que fazer na semana
   que vem. Dizer "Patriotismo ficou 18 dias sem avanco" e informacao; dizer
   "trabalhe em Patriotismo" seria decidir por voce.

   E DERIVADA, INTEIRA. Nenhuma chave nova de localStorage, nenhum tipo de
   toque, nenhuma copia do resumo guardada em lugar nenhum. Calcular a revisao
   duas vezes seguidas nao muda um byte do aparelho — ha teste disso.

   CADA COISA VEM DA SUA FONTE DE VERDADE, e nao de uma heuristica nova:
     etapa de trilho  -> cron:registro (o diario) + st do subitem (o saldo)
     prioridade livre -> cron:checks, o mesmo mecanismo de sempre
     rotina           -> cron:checks, pelo atrasadas() que ja existia
     meta             -> a meta, com o seu proprio `done`
     processo         -> toeflFase(), o resumo que o processo ja publica
   ======================================================== */
/* JANELA DE 14 DIAS, e nao os 7 dias literais da semana seguinte. O bloco se
   chama "Proxima semana" porque e assim que se olha para a frente no domingo,
   mas catorze dias e o alcance que faz o aviso chegar a tempo: um prazo que cai
   na terca da semana DEPOIS ja precisa ser visto agora, e nao no domingo
   seguinte, quando faltariam dois dias. */

function _revLinha(txt, sub){
  return '<div class="rev-i"><span class="rev-t">'+txt+'</span>'+
         (sub ? '<span class="rev-s">'+sub+'</span>' : '')+'</div>';
}
function renderRevisao(){
  var R = revisaoDaSemana();
  var per = fmtData(R.seg) + " a " + fmtData(R.dom);
  var h = '<div class="shead">Revis\u00e3o da semana</div>'+
          '<p class="rev-per">Semana de '+per+
          (R.emCurso ? ' \u00b7 <i>em curso</i>' : '')+'</p>';
  var C = R.concluido, A = R.atras, T = R.atencao, F = R.frente;

  /* ---- CONCLUIDO ---- */
  h += '<div class="rev-b"><div class="rev-h">Conclu\u00eddo</div>';
  var nadaFeito = !C.etapas.length && !C.metas.length && !C.rotinas && !C.prioridades.length;
  if(nadaFeito){
    h += '<div class="rev-vazio">Nada registrado nesta semana.</div>';
  } else {
    C.prioridades.forEach(function(x){
      h += _revLinha('<b>Prioridade</b> \u00b7 '+escapeHtml(x.t),
                     x.concluido ? "trilho conclu\u00eddo" : "");
    });
    C.etapas.forEach(function(e){
      h += _revLinha(escapeHtml(e.projT), escapeHtml(e.subT));
    });
    C.metas.forEach(function(m){ h += _revLinha('<b>Meta</b> \u00b7 '+escapeHtml(m.t), ""); });
    if(C.rotinas){
      /* O rotulo "neste aparelho" saiu na Fase 9D.4, e nao por enxugar texto:
         a marca de rotina passou a viajar, entao o numero deixou de ser local.
         Manter a ressalva seria dizer ao leitor uma coisa que o programa nao
         faz mais. */
      h += '<div class="rev-local">'+C.rotinas+' rotina'+(C.rotinas===1?'':'s')+
           ' conclu\u00edda'+(C.rotinas===1?'':'s')+'</div>';
    }
  }
  h += '</div>';

  /* ---- FICOU PARA TRAS ---- */
  h += '<div class="rev-b"><div class="rev-h">Ficou para tr\u00e1s</div>';
  if(!A.prioridades.length && !A.rotinas.length && !A.sugeridas.length){
    h += '<div class="rev-vazio">Nada em aberto.</div>';
  } else {
    A.prioridades.forEach(function(x){
      h += _revLinha('<b>Prioridade</b> \u00b7 '+escapeHtml(x.t),
                     x.etapa ? escapeHtml(x.etapa) : "sem avan\u00e7o registrado");
    });
    if(A.rotinas.length){
      /* O NOME DA TAREFA, E NAO O DIA. A primeira versao mostrava "Qua 26 ·
         Qua 26 · Qua 26": o atrasadas() devolve uma linha por TAREFA, entao
         tres tarefas do mesmo dia viravam o mesmo rotulo tres vezes, dizendo
         nada. Nomes distintos dizem o que ficou. */
      var vistos = {}, nomes = [];
      A.rotinas.forEach(function(o){
        if(nomes.length >= 3 || vistos[o.t]) return;
        vistos[o.t] = true; nomes.push(escapeHtml(o.t));
      });
      h += _revLinha(A.rotinas.length+' rotina'+(A.rotinas.length===1?'':'s')+
                     ' n\u00e3o marcada'+(A.rotinas.length===1?'':'s'),
                     nomes.join(" \u00b7 ") + (A.rotinas.length>nomes.length ? " \u2026" : ""));
    }
    if(A.sugeridas.length){
      /* SUGESTAO NAO E ESCOLHA SUA, e a frase precisa deixar isso obvio. */
      h += _revLinha('O sistema sugeriu ' +
             A.sugeridas.map(function(x){ return escapeHtml(x.projT || x.projId); }).join(" e "),
             A.sugeridas.length===1 ? "n\u00e3o foi adotada" : "nenhuma foi adotada");
    }
  }
  h += '</div>';

  /* ---- ATENCAO ---- */
  h += '<div class="rev-b"><div class="rev-h">Aten\u00e7\u00e3o</div>';
  if(!T.paradas.length && !T.processos.length){
    h += '<div class="rev-vazio">Nada parado.</div>';
  } else {
    T.paradas.forEach(function(o){
      h += _revLinha(escapeHtml(o.projT || o.projId)+' \u00b7 '+o.dias+' dias sem avan\u00e7o',
                     escapeHtml(o.subT));
    });
    T.processos.forEach(function(o){
      h += _revLinha(escapeHtml(o.titulo)+' \u00b7 '+escapeHtml(o.fase),
                     o.falta ? o.falta+(o.falta===1?' item':' itens')+
                               ' do n\u00facleo pendente'+(o.falta===1?'':'s')
                             : 'n\u00facleo cumprido');
    });
  }
  h += '</div>';

  /* ---- PROXIMA SEMANA ----
     LISTA O QUE VEM, e nao o que fazer. Nenhuma frase aqui e imperativa: a
     decisao da semana que comeca continua sendo da segunda-feira, sua. */
  h += '<div class="rev-b"><div class="rev-h">Pr\u00f3xima semana</div>';
  var temFrente = F.eventos.length || F.prazos.length || (F.vagas && F.vagas.total);
  if(!temFrente){
    h += '<div class="rev-vazio">Nada marcado nos pr\u00f3ximos '+REVISAO_HORIZONTE+' dias.</div>';
  } else {
    F.eventos.forEach(function(e){
      h += _revLinha(escapeHtml(e.t) || '<i>sem nome</i>',
                     e.dias===0 ? "hoje" : "em "+e.dias+" dia"+(e.dias===1?"":"s"));
    });
    F.prazos.forEach(function(v){
      h += _revLinha(escapeHtml(v.titulo||""),
                     "prazo em "+(v.dias_ate_prazo!=null?v.dias_ate_prazo:"?")+" dias");
    });
    if(F.vagas && F.vagas.total){
      var partes = [];
      if(F.vagas.novas)   partes.push(F.vagas.novas+" nova"+(F.vagas.novas===1?"":"s")+" na semana");
      if(F.vagas.revisar) partes.push(F.vagas.revisar+" para revisar");
      h += '<div class="rev-local">Vagas \u00b7 '+
           (partes.join(" \u00b7 ") || "nada novo nesta semana")+'</div>';
    }
  }
  h += '</div>';
  return h;
}

/* OS DOIS BOTOES SAIRAM (10/09): em quase um mes de uso ninguem trocou de
   contexto a mao, e um controle que nao se usa ocupa a primeira tela por nada.
   O AVISO "pede computador" FICA — ele e o que tinha valor, e continua lendo o
   cron:contexto pelo getContexto(). A chave permanece com o padrao "casa", que
   e o estado em que a barra vivia; o setContexto tambem fica, para o dia em que
   houver um gatilho melhor do que um botao (a rede, a hora, o lugar). */
function renderContexto(){ return ""; }
function renderHoje(){
  const d=DIAS[todayIdx];
  const dateStr=now.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"});
  let html="";
  html+=`<p class="plate-eyebrow">Hoje</p>`;
  html+=`<h1 class="plate-day">${d.nome}</h1>`;
  html+=`<p class="plate-eixo">${d.eixo}</p>`;
  html+=`<p class="plate-date">${dateStr.charAt(0).toUpperCase()+dateStr.slice(1)}</p>`;
  d.anchors.forEach(a=>{html+=`<div class="anchor"><span class="t">${a.t}</span><span class="n">${a.n}</span></div>`;});
  html+=renderAvisosPerdidos();
  /* O banner FICA no Hoje: dias ate a prova, fase corrente e quanto falta no
     nucleo sao contexto de EXECUCAO — o que voce precisa saber para fazer a
     tarefa de hoje. A estrutura (nucleo, reforco, calendario, recalibragem,
     links) saiu para a aba Processos. */
  const temToefl = d.tasks.some(t=>t.processo==="toefl" && acaoDoDiaDoProcesso("toefl"));
  if(temToefl){ const f=toeflFase(); if(f){
    /* Com a prova sem dia marcado, a contagem e em semanas e diz que e aproximada. */
    const falta = f.provisoria ? `faltam cerca de ${f.sem} semanas`
                               : `faltam ${f.dias} dia${f.dias===1?"":"s"} (~${f.sem} sem)`;
    html+=`<div class="toefl-fase">TOEFL · ${falta} · <b>${f.fase}</b><span>${
      f.falta ? "faltam "+f.falta+" do núcleo para a fase avançar. "+f.foco : "núcleo cumprido. "+f.foco}</span></div>`;
  }}
  /* O aviso da esteira NAO vem aqui: o bloco de metas, que e desenhado dentro
     desta mesma aba, ja o traz. Duas vezes na mesma tela e uma vez a mais. */
  /* NO DOMINGO A REVISAO E A TELA. Ela vem antes de tudo porque o domingo nao
     tem trilho, nao tem TOEFL e tem tres rotinas — e porque o que importa no
     domingo e olhar para tras, nao executar. Nao ha caixa para marcar: a
     revisao acontece por existir. */
  if(todayIdx === 0) html+=renderRevisao();
  html+=renderContexto();
  /* PRIORIDADES ANTES DAS ROTINAS. A ordem no HTML e a garantia: o que voce
     elegeu aparece primeiro, e nenhum calculo pode empurra-lo para baixo
     porque nao ha calculo nenhum entre os dois blocos. */
  html+=renderPrioridades();
  html+=`<div class="shead">Rotinas de ${d.nome.toLowerCase()}</div>`;
  let rotinas="";
  const pc=pecaDoMes();
  d.tasks.forEach(t=>{
    const done=!!checks[t.id];
    let extra="";
    /* A rotina que voce criou se muda daqui mesmo. As fixas moram no codigo. */
    const mudar = t.minha ? `<button class="vida-btn" onclick="event.stopPropagation();abrirRotina('${t.id}')" title="mudar ou remover" aria-label="Mudar ou remover esta rotina">&#8943;</button>` : "";
    /* A ACAO CONCRETA VEM DO PROCESSO. A rotina so diz de qual processo o dia
       depende; o texto e resolvido agora, na fonte. O id NAO muda — e ele que
       o cron:checks: usa, e mudar o id apagaria a marcacao de hoje e o
       historico do "ficou para tras". */
    let titulo=t.t, nota=t.n;
    if(t.processo){
      const ac=acaoDoDiaDoProcesso(t.processo);
      if(!ac) return;                  /* processo nao pede nada neste dia */
      titulo=ac.t; nota=ac.n;
      extra+=`<button class="ptr" onclick="event.stopPropagation();setView('processos')">${
        escapeHtml(ac.titulo)}<span class="seta">\u203A</span></button>`;
    }
    extra+=avisoDeContexto(t);
    /* `painel` NAVEGA E NAO ESCOLHE. E o que sobrou das rotinas academicas
       depois da Fase 2: o botao continua levando ao trilho, mas quem diz em
       qual artigo trabalhar e a prioridade, la em cima. */
    const prox = estagioDaRotina(t), alvoPainel = prox ? prox.pid : painelDaRotina(t);
    if(alvoPainel){
      const P=painelDef(alvoPainel);
      /* `link` ainda desenha o estagio, mas so onde nao ha escolha a fazer.
         Com dois projetos ativos o trilhoSemEscolha devolve null e a rotina
         fica sendo rotina. Nas leituras, ver estagioDaRotina. */
      if(t.link==="pipeline" && pc){
        extra+=`<div class="task-live">${pc.proxima?"a seguir \u00b7 ":""}${escapeHtml(pc.curto)}</div>`;
      }
      if(prox && !prox.concluido){
        const selo = prox.vida && prox.vida!=="ativo"
          ? `<span class="sub-onde">${escapeHtml(VIDA_LBL[prox.vida]||prox.vida)}</span>` : "";
        extra+=`<div class="sub st-${prox.st}" onclick="event.stopPropagation();marcarDoHoje('${prox.pid}','${prox.projId}','${prox.subId}',true)">
          <span class="st-dot" title="marcar como conclu\u00edda"></span>
          <div class="sub-text">${escapeHtml(prox.subT)}</div>${selo}</div>`;
      }
      const alvo=(alvoPainel==="pipeline"&&pc)?`'${pc.id}'`:(prox?`'${prox.projId}'`:"null");
      extra+=`<button class="ptr" onclick="event.stopPropagation();irAoTrilho('${alvoPainel}',${alvo})">${P?P.titulo:alvoPainel}<span class="seta">\u203A</span></button>`;
    }
    /* A segunda porta (`tambem`, 27/12/2026): outro painel da mesma rotina. */
    const P2 = t.tambem && painelDef(t.tambem);
    if(P2) extra+=` <button class="ptr" onclick="event.stopPropagation();irAoTrilho('${P2.id}',null)">${P2.titulo}<span class="seta">\u203A</span></button>`;
    rotinas+=`<li class="task ${done?'done':''}" onclick="toggleCheck('${t.id}')">
      <span class="box">${CHK}</span>
      <div class="task-body"><div class="task-title">${escapeHtml(titulo)}</div>${nota?`<div class="task-note">${nota}</div>`:""}${extra}</div>
      ${tag(t.tag)}${mudar}</li>`;
  });
  /* DIA SEM ROTINA NENHUMA EXISTE desde a rampa do TOEFL: a sexta so tinha ele. A
     lista vazia parecia tela quebrada. */
  html+= rotinas ? `<ul class="tasks">${rotinas}</ul>` : `<div class="vazio">Nada fixo hoje.</div>`;
  html+=renderMinhasRotinas();
  html+=renderRetomadas();
  /* O PAINEL DE ROTINAS NAO MARCADAS SAIU DA TELA, e so da tela: renderAtrasadas,
     atrasadas, marcarAtrasada, dispensarAtrasada e podarDispensados continuam
     inteiros logo acima, e cron:hoje-dispensados continua sendo a mesma chave
     (desde a 9D.5 ela tambem viaja, pelo funil). Basta
     descomentar esta linha para o painel voltar.

     A implementacao fica porque atrasadas() NAO e so deste painel: a revisao
     dominical a usa para montar o bloco "Ficou para tras" (ver revisaoDaSemana,
     em 20-regras.js). Apagar a funcao levaria junto um pedaco do domingo. */
  /* html+=renderAtrasadas(); */
  /* O renderGuia() saiu daqui na Fase 4: ele e a ESTRUTURA do processo, e
     estrutura mora em Processos. O Hoje ficou com a execucao. */
  /* A LINHA "No Uber" SAIU DA TELA (10/09). O campo `uber` CONTINUA nos sete
     dias do DIAS: ele descreve a janela de trabalho de cada dia e nao e lixo —
     so deixou de merecer uma linha fixa no Hoje. Tirar o dado junto seria
     apagar informacao para resolver um problema de tela. */
  html+=`<div id="metas-wrap"></div>`;
  html+=`<div class="shead">Datas importantes</div><div id="eventos"></div>`;
  html+=renderVagasIndicador();
  document.getElementById("view-hoje").innerHTML=html;
  renderMetas(); renderEventos();
}
function renderMetas(){
  const wrap=document.getElementById("metas-wrap"); if(!wrap)return;
  const corrente = mesAtivo===monthKey;
  let h=`<div class="shead">Metas do mês
    <select class="mes-sel" onchange="trocarMes(this.value)">`;
  listaMeses().forEach(function(k){
    h+=`<option value="${k}" ${k===mesAtivo?"selected":""}>${mesLabel(k)}${k===monthKey?" (atual)":""}</option>`;
  });
  h+=`</select></div>`;
  if(!corrente) h+=`<div class="offmonth">Você está ${mesAtivo<monthKey?"revendo":"planejando"} ${mesLabel(mesAtivo)}. O mês atual é ${mesLabel(monthKey)}.
    <button class="voltar" onclick="trocarMes('${monthKey}')">voltar ao atual</button></div>`;
  /* MESMO PRINCIPIO DO TOEFL, aplicado a esteira que alimenta estas metas.
     A entrega do mes e a peca corrente; se ela ficou para tras, quem diz isso
     e um aviso — nao uma troca silenciosa de peca. O bloco de pendencias
     abaixo ja era assim desde o inicio: nenhuma meta atravessa o mes sozinha,
     e "trazer" continua sendo um ato seu. */
  if(corrente) h+=avisoDaEsteira();
  if(corrente) h+=renderPendencias();
  const metas=getMetas(); let g="";
  metas.forEach(function(m,i){
    g+=`<div class="goal ${m.done?'done':''}">
      <span class="box" onclick="toggleMeta(${i})">${CHK}</span>
      <div class="goal-text" contenteditable="true" onblur="editMeta(${i},this.innerText)">${escapeHtml(m.t)}</div>
      ${m.de?`<span class="tag-de">${escapeHtml(mesCurto(m.de))}</span>`:""}
      <button class="del" onclick="delMeta(${i})" aria-label="Remover">&times;</button></div>`;
  });
  if(!metas.length) g+=`<div class="vazio">Nenhuma meta para ${mesLabel(mesAtivo)}.</div>`;
  g+=`<button class="add-row" onclick="addMeta()">+ Nova meta para ${mesCurto(mesAtivo)}</button>`;
  wrap.innerHTML=h+g;
}
function renderPendencias(){
  const p=pendencias(); if(!p.length) return "";
  if(LS("cron:metas-aviso:"+monthKey,false)) return "";
  let h=`<div class="carry"><div class="carry-h">${p.length} meta${p.length>1?"s":""} em aberto de meses anteriores
    <button class="carry-x" onclick="dispensarAviso()" aria-label="Dispensar">&times;</button></div>`;
  p.forEach(function(o,i){
    h+=`<div class="carry-i"><span class="carry-m">${escapeHtml(mesCurto(o.mes))}</span>
      <span class="carry-t">${escapeHtml(o.meta.t)}</span>
      <button class="carry-b" onclick="trazerMeta(${i})">trazer</button></div>`;
  });
  h+=`<button class="carry-all" onclick="trazerTodas()">Trazer todas para ${mesCurto(monthKey)}</button></div>`;
  return h;
}
function trazerMeta(i){
  const o=pendencias()[i]; if(!o)return;
  const nova={id:"m"+Date.now(), t:o.meta.t, done:false, de:o.mes, em:new Date().toISOString()};
  const destino=getMetas(monthKey);
  destino.push(nova);
  setMetas(destino,monthKey);
  const origem=getMetas(o.mes).filter(function(m){return m.id!==o.meta.id;});
  setMetas(origem,o.mes);
  /* Trazer e mover: nasce uma no mes atual e morre a do mes de origem. Os
     dois toques saem juntos, senao o outro aparelho ficaria com as duas.
     A ORDEM E CRIAR ANTES DE APAGAR, e continua sendo: se so a primeira subir,
     o outro aparelho ve a meta duas vezes — visivel e corrigivel — em vez de
     nenhuma vez. A lapide da origem nao precisa de `em`: o item deixou de
     existir aqui. */
  nova.em=tocarMeta(monthKey,nova,false)||nova.em;
  setMetas(destino,monthKey);
  tocarMeta(o.mes,o.meta,true);
  renderMetas();
}
function trazerTodas(){
  const p=pendencias(); const destino=getMetas(monthKey); const porMes={};
  const agora=new Date().toISOString(); const novas=[];
  p.forEach(function(o,n){
    const nova={id:"m"+Date.now()+"-"+n, t:o.meta.t, done:false, de:o.mes, em:agora};
    destino.push(nova); novas.push(nova);
    (porMes[o.mes]=porMes[o.mes]||[]).push(o.meta.id);
  });
  setMetas(destino,monthKey);
  Object.keys(porMes).forEach(function(k){
    setMetas(getMetas(k).filter(function(m){return porMes[k].indexOf(m.id)<0;}),k);
  });
  /* UM `em` POR META, e nao o `agora` compartilhado acima. Este laco e o pior
     caso da divergencia que a 9C-0 corrige: N metas nascendo no mesmo
     milissegundo, todas com o mesmo `agora`, enquanto o relogio monotonico da
     a cada toque um instante proprio. Da segunda em diante, o `em` local
     ficava ATRAS do que subiu. */
  novas.forEach(function(m){ m.em = tocarMeta(monthKey, m, false) || m.em; });
  setMetas(destino,monthKey);
  p.forEach(function(o){ tocarMeta(o.mes, o.meta, true); });
  renderMetas();
}
/* FECHAR O AVISO VALE EM TODOS OS APARELHOS (28/12/2026). Ate aqui valia so onde voce o
   fechava. E uma dispensa como a da rotina: sem lapide, porque nao ha como desfechar, e
   com validade, porque em 90 dias ninguem mais pergunta por aquele mes. */
function dispensarAviso(){
  save("cron:metas-aviso:"+monthKey, true);
  try{
    if(typeof SYNC !== "undefined" && SYNC.guarda())
      SYNC.salvarAlteracao("dispensa", "meta-aviso/" + monthKey, {}, {expira_em: rotinaExpira(monthKey + "-01")});
  }catch(e){ try{ console.error("sync: o aviso de metas nao subiu:", e); }catch(e2){} }
  renderMetas();
}
function trocarMes(k){mesAtivo=k;renderMetas();}
/* UMA META VIAJA POR ID, nao pela lista do mes. Se o mes inteiro viajasse,
   duas metas criadas em aparelhos diferentes no mesmo mes se apagariam: a
   ultima lista a chegar levaria a outra junto. E `del` e a lapide de uma meta
   removida — sem ela, quem apaga no celular veria a meta voltar do Mac no
   carregamento seguinte, porque ausencia nao se distingue de desconhecimento. */
/* DEVOLVE O INSTANTE QUE SUBIU, e o `quandoISO` existe para o botao do acervo.
   Ate a Fase 9C-0 esta funcao nao devolvia nada e cada caller carimbava o `em`
   com `new Date()` por conta propria. Os dois relogios coincidem quase sempre —
   e por isso o defeito era invisivel —, mas o instanteDoToque() e MONOTONICO:
   quando duas acoes caem no mesmo milissegundo, ele desempata somando 1ms e o
   `new Date()` do caller nao acompanha. Medido: a 1a acao de um milissegundo
   coincide, a 2a diverge +1ms, a 3a +2ms. E o caso REAL, porque trazerTodas()
   emite 2N toques num laco — e ali o codigo era pior ainda, com UM `agora`
   compartilhado por todas as metas novas.

   Enquanto so havia o caminho do GitHub isso era quase inocuo: a descida
   reescrevia o item com o mesmo conteudo. A partir do momento em que o `em`
   passa a decidir quem vence — que e o que a 9C fara —, um `em` local mais
   ANTIGO do que o instante publicado faz o proprio ato voltar como se fosse
   novidade de fora. E exatamente a razao pela qual o tocarPrioridade da 9B
   devolve o iso desde o primeiro dia. */
function tocarMeta(mes, m, apagada, quandoISO){
  if(!m || !m.id) return null;
  var d = {mes:mes, mid:m.id, t:m.t||"", done:!!m.done,
           de:m.de||null, del:!!apagada};
  var iso = instanteISO(quandoISO);
  /* ============ Fase 9C-2: o mesmo ato, no estado online ============
     O MESMO INSTANTE NOS DOIS CAMINHOS. E o `iso` que o toque acabou de usar,
     e nao um segundo relogio — foi para isto que a 9C-0 fez esta funcao
     devolve-lo. Sem essa igualdade, o mesmo ato poderia vencer por um caminho
     e perder pelo outro enquanto os dois convivem.

     O PAYLOAD SAI DO MESMO `d` que o toque leva, campo por campo. Montar um
     segundo objeto aqui repetiria o defeito do `dadosDoEvento` de 29/08: no dia
     em que um campo novo comecasse a viajar, um dos dois montadores ficaria
     para tras.

     `em` NAO ENTRA NO VALOR. Ele e coluna do cron_estado, e e por ela que o
     gatilho do relogio decide; duplica-lo dentro do jsonb criaria duas fontes
     para o mesmo fato. Mesma escolha da 9B.

     FORA DA CONTA TAMBEM ENTRA NA FILA (27/12/2026), para subir quando o aparelho
     entrar. Ver SYNC.guarda(), no 15-sync.js. */
  try{
    if(typeof SYNC !== "undefined" && SYNC.guarda()){
      SYNC.salvarAlteracao("meta", d.mes + "/" + d.mid,
        {t:d.t, done:d.done, de:d.de}, {em: iso, del: d.del});
    }
  }catch(e){ try{ console.error("sync: meta nao subiu:", e); }catch(e2){} }
  return iso;
}
/* Grava duas vezes, como o togglePrioridadeFeita: o instante so existe depois
   de enfileirar, e a primeira gravacao garante que a mudanca sobreviva mesmo se
   o enfileiramento falhar. */
function toggleMeta(i){const k=mesAtivo;const m=getMetas();if(!m[i])return;
  m[i].done=!m[i].done;setMetas(m);
  m[i].em=tocarMeta(k,m[i],false)||m[i].em;setMetas(m);renderMetas();}
/* Sai do onblur do contenteditable: so enfileira se o texto mudou de verdade,
   senao cada clique fora do campo viraria um toque. */
function editMeta(i,t){const k=mesAtivo;const m=getMetas();if(!m[i])return;
  const novo=t.trim()||m[i].t;if(novo===m[i].t)return;
  m[i].t=novo;setMetas(m);
  m[i].em=tocarMeta(k,m[i],false)||m[i].em;setMetas(m);}
function delMeta(i){const k=mesAtivo;const m=getMetas();const fora=m[i];if(!fora)return;m.splice(i,1);setMetas(m);tocarMeta(k,fora,true);renderMetas();}
/* Nasce sem texto, e por isso nao enfileira nada: o toque sai no primeiro
   editMeta, ja com o que voce escreveu. */
function addMeta(){const m=getMetas();m.push({id:"m"+Date.now(), t:"", done:false, em:new Date().toISOString()});setMetas(m);renderMetas();
  const b=document.querySelectorAll("#metas-wrap .goal-text");if(b.length)b[b.length-1].focus();}

function renderEventos(){
  const box=document.getElementById("eventos"); if(!box)return;
  const evts=getEventos().slice().sort((a,b)=>a.data<b.data?-1:1);
  const futuros=evts.filter(e=>diasAte(e.data)>=0);
  const passados=evts.filter(e=>diasAte(e.data)<0);
  const tudo=LS("cron:eventos-tudo", false);
  let h="";
  if(futuros.length){
    const nx=futuros[0], d=diasAte(nx.data);
    const nome = (nx.t||"").trim() ? escapeHtml(nx.t) : '<span class="sem-nome">sem nome</span>';
    h+=`<div class="count"><span class="num">${d}</span><div class="meta">
      <div class="c-t">${nome}</div>
      <div class="c-s">${fmtData(nx.data)} · faltam ${d} dia${d===1?"":"s"}</div></div></div>`;
  }
  /* Da mais proxima para a mais distante — que e a ordem em que `evts` ja
     esta, porque o sort e por data crescente. */
  const naTela = tudo ? evts : futuros.slice(0, EVENTOS_NA_TELA);
  naTela.forEach(e=>{ h+=linhaDeEvento(e); });
  const escondidos = evts.length - naTela.length;
  if(escondidos > 0 || tudo){
    h+=`<button class="ev-mais" onclick="save('cron:eventos-tudo',${!tudo});renderEventos()">`+
       (tudo ? "mostrar s\u00f3 as cinco pr\u00f3ximas"
             : "ver todas \u00b7 mais " + escondidos +
               (passados.length ? " (inclui " + passados.length + " que j\u00e1 " +
                 (passados.length===1?"passou":"passaram") + ")" : ""))+
       `</button>`;
  }
  h+=`<button class="add-row" onclick="addEv()">+ Nova data importante</button>`;
  box.innerHTML=h;
}
function linhaDeEvento(e){
  const d=diasAte(e.data), badge = d<0 ? "\u2014" : d;
  const priv = !!e.priv;
  return `<div class="ev">
      <span class="ev-d">${badge}</span>
      <button class="ev-priv${priv?" on":""}" onclick="privEv('${e.id}')"
        title="${priv?"cadeado fechado: esta data não entra nas notificações":"cadeado aberto: esta data pode entrar nas notificações"}"
        aria-label="${priv?"fora das notificações":"nas notificações"}">${priv?"\u{1F512}":"\u{1F513}"}</button>
      <div class="ev-t" contenteditable="true" onblur="editEv('${e.id}',this.innerText)">${escapeHtml(e.t)}</div>
      <input type="date" value="${e.data}" onchange="dateEv('${e.id}',this.value)">
      <button class="del" onclick="delEv('${e.id}')" aria-label="Remover">&times;</button></div>`;
}
/* sortedRef saiu na Fase 2. Ela existia para traduzir o indice da tela em
   evento, e o indice da tela deixou de ser confiavel no momento em que a lista
   passou a mostrar so cinco. Quem endereca um evento agora e o id dele. */
/* UM EVENTO VIAJA POR ID, E O TITULO VIAJA COM ELE — SALVO SE FOR PRIVADO.
   Primeira versao desta sessao nao publicava titulo nenhum. Estava errado, e o
   autor reverteu em 29/08: data sem nome nao e data importante, chega no outro
   aparelho como um numero solto. A maioria dos eventos nao e sensivel, e os
   titulos dos subitens de artigo ja sao publicos ha tempo — deixar a minoria
   decidir por todos custava caro e resolvia pouco.

   A MARCA E POR EVENTO, e nao um interruptor global, porque o risco tambem e
   por evento: um retiro de igreja e um compromisso pastoral nao correm o mesmo
   risco, e uma chave unica obrigaria a escolher o pior caso para os dois.

   O MOTIVO DA MARCA EXISTIR CONTINUA O MESMO: o `historico` nunca e podado.
   Um titulo publicado uma vez fica publico para sempre — inclusive depois de o
   evento ser apagado, porque a lapide tira da tela e nao do historico. Por
   isso marcar privado NAO e retroativo: tira o titulo do estado atual, nao
   desfaz o que ja subiu. E o que o aviso na interface diz, nas duas direcoes.

   `del` e a lapide: sem ela, quem apaga no celular veria o evento voltar do
   Mac no carregamento seguinte, porque ausencia nao se distingue de
   desconhecimento. */

/* Mesmo contrato do tocarMeta, e pela mesma razao — ver o comentario la. O
   `quandoISO` nasceu para o botao do acervo, que saiu na 9G-3; continua no
   contrato porque e por ele que as migracoes de uma vez por aparelho escrevem
   com piso antigo, em vez de com o relogio de parede. */
/* ============ O ESCRITOR DO EVENTO — Fase 9C-4 ============
   O QUE MUDA: o titulo de um evento PRIVADO passa a viajar pelo caminho online.
   O que NAO muda: ele continua fora do caminho legado, e a garantia continua
   sendo estrutural — o `d` do dadosDoEvento nao MONTA o campo `t` quando priv.

   POR QUE `cron_estado` E LUGAR SEGURO PARA ELE. Nao e "porque nao e o GitHub".
   Sao duas propriedades verificadas:

     1. Os dois canos sao DISJUNTOS. O estado.json e escrito pelo
        dobrar_toques.py a partir dos toques; nada em cron_estado alcanca o
        repositorio nem o entrada.json. O titulo privado nao entra no toque,
        logo nao existe caminho por onde chegar la. Desde a 9G-3 o aplicativo
        nem le mais o estado.json: so o pipeline o escreve, e ninguem o le de
        volta para dentro da pagina.

     2. A RLS de cron_estado exige `dono = auth.uid() AND cron_e_dono()`, e nao
        ha politica nenhuma para o papel `anon` — a chave publishable, que e
        publica e esta versionada, nao le uma linha. Provado contra o banco:
        uma conta autenticada fora da allowlist enxerga zero linhas.

   Portanto o titulo privado fica visivel para os aparelhos AUTENTICADOS COMO O
   DONO, e para mais ninguem. E exatamente o modelo de acesso que a 9A definiu.

   A LAPIDE NAO CARREGA CONTEUDO. Ao apagar, o valor sobe sem `t`: um evento
   removido nao deve deixar o titulo — muito menos um privado — parado na
   tabela. A lapide precisa dizer "isto foi apagado", e nada mais. */
function tocarEvento(ev, apagado, quandoISO){
  if(!ev || !ev.id) return null;
  var d = dadosDoEvento(ev, apagado);

  /* O INSTANTE VEM DO instanteDoToque(), e de mais lugar nenhum. Isso APOSENTA
     a excecao que a 9C-0 precisou documentar: nao ha mais nenhum caminho de
     escrita destes dominios carimbando o proprio `new Date()`.

     O PARAMETRO `opts.soOnline` SAIU NA 9G-3. Ele existia para NAO gerar toque
     quando so o titulo mudava — uma reconstrucao do Pages a toa. A subida
     legada saiu na 9G-2 e os dois ramos viraram o mesmo instante; o unico
     chamador que o passava decidia pelo eventoJaSubiu(), que lia a fotografia
     do estado.json e saiu junto com ela. Ficaria um parametro sem efeito e sem
     quem o produzisse. */
  var iso = instanteISO(quandoISO);

  try{
    if(typeof SYNC !== "undefined" && SYNC.guarda()){
      var valor = {data: d.data, priv: d.priv};
      /* O TITULO ENTRA AQUI MESMO QUANDO PRIVADO — e so aqui. Repare que ele e
         lido de `ev.t`, e nao de `d.t`: o `d` e o payload PUBLICO, e nele o
         campo nao existe quando priv. Sao dois payloads de proposito, e a
         diferenca entre eles e exatamente um campo, neste unico lugar. */
      if(!apagado) valor.t = ev.t || "";
      if(!apagado && ev.vd) valor.vd = ev.vd;
      SYNC.salvarAlteracao("evento", d.eid, valor, {em: iso, del: d.del});
    }
  }catch(e){ try{ console.error("sync: evento nao subiu:", e); }catch(e2){} }
  return iso;
}

/* A marca de privado e do EVENTO e atravessa como tudo o mais.

   O QUE O CADEADO FAZ HOJE (27/12/2026): fechado, a data fica fora das notificacoes
   (eventosNaJanela, no avisos/enviar.mjs). E so isso. O titulo nao vai mais para
   repositorio nenhum desde a 9G: aberto ou fechado, viaja pela base privada para os
   aparelhos da conta. As perguntas daqui ainda falavam em publicacao. */
function privEv(eid){
  const e=getEventos(); const j=e.findIndex(x=>x.id===eid);
  if(j<0) return;
  const ligando = !e[j].priv;
  const nome = (e[j].t||"").trim();
  if(ligando){
    if(!confirm("Fechar o cadeado de \u201c" + (nome||"esta data") + "\u201d?\n\n" +
      "A data deixa de entrar nas notifica\u00e7\u00f5es. Ela continua aqui e nos seus outros aparelhos.")) return;
  } else {
    if(!confirm("Abrir o cadeado de \u201c" + (nome||"esta data") + "\u201d?\n\n" +
      "Quando a data estiver perto, o nome dela volta a aparecer nas notifica\u00e7\u00f5es.")) return;
  }
  e[j].priv = ligando;
  setEventos(e);
  e[j].em = tocarEvento(e[j], false) || e[j].em;
  setEventos(e);
  renderEventos();
}
/* Sai do onblur do contenteditable: so grava se o texto mudou de verdade,
   senao cada clique fora do campo viraria um toque. O editMeta ja fazia esta
   guarda; o editEv nao fazia, e sem ela o tipo novo multiplicaria marcacao. */
function editEv(eid,t){const e=getEventos();const j=e.findIndex(x=>x.id===eid);
  if(j<0)return;const novo=t.trim();if(novo===e[j].t)return;
  e[j].t=novo;setEventos(e);
  /* RENOMEAR SEMPRE ESCREVE ONLINE, privado ou nao: o nome novo tem de chegar
     aos outros aparelhos do dono. Era a lacuna da 9C-3, fechada na 9C-4.

     Ate a 9G-3 havia aqui um ramo `soOnline`, que perguntava ao eventoJaSubiu()
     se o evento ja constava do estado.json publicado para decidir se valia um
     commit. Sem caminho do GitHub nao ha essa pergunta a fazer: toda escrita e
     online, e o instante vem do mesmo relogio monotonico nos dois casos. */
  e[j].em = tocarEvento(e[j], false) || e[j].em;
  setEventos(e);
  renderEventos();}
function dateEv(eid,v){const e=getEventos();const j=e.findIndex(x=>x.id===eid);
  if(j<0||!v||e[j].data===v)return;
  e[j].data=v;setEventos(e);
  e[j].em=tocarEvento(e[j],false)||e[j].em;setEventos(e);renderEventos();}
function delEv(eid){const fora=getEventos().find(x=>x.id===eid);if(!fora)return;
  if(!confirm("Remover \u201c"+((fora.t||"").trim()||"esta data")+"\u201d?"))return;
  setEventos(getEventos().filter(x=>x.id!==eid));tocarEvento(fora,true);renderEventos();}
/* Nasce sem nome e com a data de hoje, e por isso nao enfileira nada: o toque
   sai no primeiro editEv ou dateEv, ja com o que voce quis dizer. */
function addEv(){const e=getEventos();e.push({id:"e"+Date.now(),t:"",data:ymd(now)});setEventos(e);renderEventos();}
function marcarSub(pid, projId, subId, novoSt){
  var p = getProjs(pid), pi = -1, si = -1;
  for(var i=0;i<p.length && pi<0;i++){
    if(p[i].id !== projId) continue;
    for(var j=0;j<(p[i].subs||[]).length;j++){
      if(p[i].subs[j].id === subId){ pi = i; si = j; break; }
    }
  }
  if(pi < 0 || si < 0) return null;
  var x = normSub(p[pi].subs[si]), de = x.st;
  if(novoSt === de) return null;
  x.st = novoSt;
  tocarItem(pid, p[pi], x, de);
  setProjs(pid, p);
  return {pid:pid, pi:pi, si:si, de:de, para:x.st};
}

/* O FUNIL DO PROGRESSO (Fase 9E), e o unico ponto que carimba o `em` de um
   subitem. Eram dois — marcarSub e ciclarVida —, cada um com o seu
   `new Date().toISOString()`.

   E ESSE new Date() ERA UM DEFEITO, nao so uma duplicacao: o toque nasce do
   instanteDoToque(), o relogio monotonico, e o `x.em` nascia do relogio de
   parede. Duas mudancas no mesmo milissegundo recebiam o MESMO `x.em`, e a
   segunda perdia o desempate contra a primeira; pior, o aparelho e o toque
   passavam a discordar sobre quando aquilo aconteceu. E a mesma divergencia
   que a 9C-0 mediu em metas e eventos e a 9D.1 corrigiu no vgMarcar. Agora o
   instante vem do logar(), que e quem fala com o relogio.

   TRES CONSUMIDORES, UMA FONTE: o subitem no aparelho, o toque do caminho
   legado (que o pipeline tambem le e escreve) e a linha do cron_estado. */
/* A ESCRITA ONLINE DE UM SUBITEM — uma implementacao so.
   Extraida do tocarItem para que a republicacao das decisoes antigas
   (publicarDecisoesAntigas, em 10-nucleo.js) use o MESMO payload em vez de
   montar um proprio. Foi assim que o `dadosDoEvento` nasceu, e pela mesma
   razao: dois lugares montando o mesmo payload envelhecem em ritmos
   diferentes, e um dia um deles passa a mentir.

   ELA NAO CARIMBA TEMPO E NAO REGISTRA. Recebe o instante pronto de quem
   chama: no tocarItem e o instante da decisao de agora; na republicacao e o
   instante VERDADEIRO da decisao antiga, que e o que faz o relogio continuar
   decidindo direito. */
function escreverItemOnline(pid, projId, x, iso){
  try{
    if(typeof SYNC === "undefined" || !SYNC.guarda()) return false;
    SYNC.salvarAlteracao("item", pid + "/" + projId + "/" + x.id,
                         {st: x.st, vida: x.vida || "ativo",
                          /* O motivo VIAJA aqui, e nao no caminho do GitHub:
                             a razao do semMotivo() e o repositorio ser
                             publico, e esta base nao e. Mesma decisao da
                             9D.3 para o registro. */
                          motivo: x.motivo || "",
                          voltar_em: x.voltar_em || "",
                          vidaDesde: x.vidaDesde || ""},
                         {em: iso});
    return true;
  }catch(e){ try{ console.error("sync: item nao subiu:", e); }catch(e2){} return false; }
}
/* A estrutura que voce decide (19/11/2026): o nome de uma peca ou etapa, o
   arquivamento de uma peca, a submissao. Mesma forma do escreverItemOnline, com o
   instante que o aparelho ja usou. As chaves
   estao descritas no 10-nucleo.js, junto dos aplicadores. */
function escreverEstruturaOnline(dominio, chave, valor, iso){
  try{
    if(typeof SYNC === "undefined" || !SYNC.guarda()) return false;
    SYNC.salvarAlteracao(dominio, chave, valor, {em: iso});
    return true;
  }catch(e){ try{ console.error("sync: estrutura nao subiu:", e); }catch(e2){} return false; }
}
/* O que a linha do nome leva: o nome e, se o item foi feito a mao, a marca que
   autoriza o outro aparelho a cria-lo. */
function valorDoNome(x){ return x.origem === "manual" ? {t: x.t, origem: "manual"} : {t: x.t}; }
function tocarItem(pid, proj, x, de){
  var iso = logar(pid, proj, x, de, x.st);          /* registro datado */
  x.em = iso;                                        /* o MESMO instante */
  escreverItemOnline(pid, proj.id, x, iso);
  return iso;
}
function cycleSub(pid,projId,subId){
  var x=acharSub(getProjs(pid), projId, subId);
  if(!x) return;
  if(!marcarSub(pid, projId, subId, (x.st+1)%3)) return;
  /* renderArquivo tambem: a ultima etapa concluida tira a peca da esteira e a
     poe em "Encerrados", e reabrir uma etapa faz o caminho de volta. */
  renderPainel(pid); renderRegistro(); renderArquivo(); sincronizarHoje(pid);
}
/* A caixa que a aba Hoje mostra. Marcar conclui; desmarcar volta para "a
   fazer" — a caixa tem dois estados, e nao ha como ela adivinhar que o item
   estava "em andamento" antes. Quem precisa dos tres estados usa o ponto da
   aba Trilhos, que continua girando o ciclo inteiro. */
function marcarDoHoje(pid, projId, subId, concluir){
  if(!marcarSub(pid, projId, subId, concluir ? 2 : 0)) return;
  renderHoje();
  try{ if(!document.getElementById("view-trilhos").hidden) renderTrilhos(); }catch(e){}
}
/* A PROXIMA ACAO DE UM TRILHO: o primeiro subitem nao concluido, na ordem em
   que o trilho esta, dentro do primeiro projeto que ainda nao ficou pronto.
   Pula "nao se aplica" pela mesma razao que o pecaDoMes ja pulava: e uma etapa
   que o proprio trilho declarou que nao acontece, e mandar o dia para ela seria
   apontar para o nada. Hoje isso e o caso real do a00-3. */
/* ============ O UNICO ESCRITOR DA PRIORIDADE — Fase 9B ============
   As cinco operacoes (criar trilho, criar livre, apagar, marcar/desmarcar,
   editar) ja passavam todas por aqui. Por isso a 9B nao precisou de um segundo
   escritor: o caminho online entrou NESTA funcao, e nao em cinco lugares.

   O MESMO INSTANTE VAI NOS DOIS CAMINHOS, e isso nao e detalhe. O `iso` nasce
   do instanteDoToque(), o relogio monotonico do aparelho, e e ele que o toque
   leva. Passa-lo ao SYNC em vez de deixar o SYNC gerar outro garante que os
   dois caminhos digam a MESMA COISA sobre quando a decisao foi tomada — sem
   isso, a comparacao da Fase 9F (escrita dupla) nao teria sentido, e pior: o
   mesmo ato poderia vencer por um caminho e perder pelo outro.

   O PAYLOAD SAI DO dadosDaPrioridade, e nao de um objeto montado a mao aqui.
   Montar de novo seria repetir o defeito do `dadosDoEvento` de 29/08: o dia em
   que um campo novo comecar a viajar, um dos dois montadores ficaria para tras.

   FORA DA CONTA TAMBEM ENTRA NA FILA (27/12/2026), para subir quando o aparelho
   entrar. Ver SYNC.guarda(), no 15-sync.js. */
function tocarPrioridade(p, sem, apagada){
  var d = dadosDaPrioridade(p, sem, apagada);
  var iso = instanteISO();
  try{
    if(typeof SYNC !== "undefined" && SYNC.guarda()){
      SYNC.salvarAlteracao("prioridade", d.sem + "/" + d.prid,
        {tipo:d.tipo, painel:d.painel, projId:d.projId,
         t:d.t, feito_em:d.feito_em},
        {em: iso, del: d.del});
    }
  }catch(e){ try{ console.error("sync: prioridade nao subiu:", e); }catch(e2){} }
  return iso;
}
function addPrioridadeTrilho(valor){
  if(!valor) return;
  var corte = valor.indexOf("/");
  var painel = valor.slice(0, corte), projId = valor.slice(corte+1);
  var pr = vivos(getProjs(painel)).filter(function(x){ return x.id === projId; })[0];
  var lista = getPrio();
  if(lista.some(function(x){ return x.painel===painel && x.projId===projId; })) return;
  var p = {id:"pr"+Date.now(), tipo:"trilho", painel:painel, projId:projId,
           t:(pr&&pr.t)||"", em:new Date().toISOString()};
  lista.push(p); setPrio(lista);
  p.em = tocarPrioridade(p, semanaAtual, false) || p.em;
  setPrio(lista); renderHoje();
}
function addPrioridadeLivre(){
  var t = prompt("Prioridade da semana:", "");
  if(t === null) return;
  t = t.trim(); if(!t) return;
  var lista = getPrio();
  var p = {id:"pr"+Date.now(), tipo:"livre", painel:"", projId:"", t:t,
           em:new Date().toISOString()};
  lista.push(p); setPrio(lista);
  p.em = tocarPrioridade(p, semanaAtual, false) || p.em;
  setPrio(lista); renderHoje();
}
function delPrioridade(prid){
  var lista = getPrio(), j = -1;
  for(var i=0;i<lista.length;i++){ if(lista[i].id === prid){ j = i; break; } }
  if(j < 0) return;
  var fora = lista[j];
  lista.splice(j, 1); setPrio(lista);
  tocarPrioridade(fora, semanaAtual, true);   /* lapide: ausencia nao e desconhecimento */
  renderHoje();
}
/* MARCAR E DESMARCAR. Molde do editPrioridade, e pelas mesmas duas razoes: o
   `em` tem de virar o instante do toque, senao a descida seguinte — que compara
   `em` com o `quando` do estado — ignoraria a marca que acabou de ser feita; e
   a lista e gravada duas vezes porque o instante so existe depois de enfileirar.

   Desmarcar grava "" e tambem viaja: mudar de ideia e um fato, e um aparelho
   que so soubesse marcar deixaria a prioridade cumprida para sempre no outro. */
function togglePrioridadeFeita(prid){
  var lista = getPrio(), p = null;
  for(var i=0;i<lista.length;i++){ if(lista[i].id === prid){ p = lista[i]; break; } }
  if(!p) return;
  p.feito_em = (p.feito_em === dateKey) ? "" : dateKey;
  p.em = new Date().toISOString(); setPrio(lista);
  p.em = tocarPrioridade(p, semanaAtual, false) || p.em;
  setPrio(lista);
  renderHoje();
}
function editPrioridade(prid, texto){
  var lista = getPrio(), p = null;
  for(var i=0;i<lista.length;i++){ if(lista[i].id === prid){ p = lista[i]; break; } }
  if(!p) return;
  var novo = (texto||"").trim();
  if(!novo || novo === p.t) return;
  p.t = novo; p.em = new Date().toISOString(); setPrio(lista);
  p.em = tocarPrioridade(p, semanaAtual, false) || p.em;
  setPrio(lista);
}

/* A ORDEM E A GARANTIA. `manuais` primeiro, sempre; `sugeridas` existe vazia
   de proposito, para que a Fase 3 preencha sem que ninguem precise lembrar da
   regra de precedencia — ela ja esta na forma do retorno. */
/* A DESCIDA DAS PRIORIDADES. Isolada de proposito: quem busca depende de rede,
   e esta parte precisa poder ser testada sem ela — e e ela que prova que o
   computador e o celular veem a mesma prioridade.

   Molde da meta, linha por linha: chave "periodo/id", lapide `del`, e o
   relogio decidindo item a item. Mais novo manda; empate fica como esta. */
function dispensarSugestao(painel, projId){ adiarRetomada(painel, projId); }
function adotarSugestao(painel, projId){ addPrioridadeTrilho(painel + "/" + projId); }

/* A ORDEM E A GARANTIA. `manuais` primeiro, sempre. O motor recebe as manuais
   para saber quantas vagas sobraram e o que NAO repetir — e nao tem como
   devolve-las diferentes, porque nao as toca. */
/* ============ O UNICO ESCRITOR DA RETOMADA — Fase 9D.2 ============
   Molde do tocarTriagem. O `quandoISO` existe para a migracao das entradas
   antigas, que publica com o piso RETOMADA_EM.

   O `em` JA VINHA CERTO AQUI, ao contrario do vgMarcar da 9D.1: o adiarRetomada
   sempre gravou o instante devolvido pelo toque. Nao havia divergencia de
   relogio a corrigir neste dominio — o que faltava era o caminho online e o
   escritor unico.

   NAO HA LAPIDE: nao existe operacao de dessilenciar. Ver mesclarRetomada. */
function tocarRetomada(pid, projId, ate, quandoISO){
  if(!pid || !projId || !ate) return null;
  var chave = pid + "/" + projId;
  var iso = instanteISO(quandoISO);                  /* legado: intacto */
  try{
    if(typeof SYNC !== "undefined" && SYNC.guarda()){
      /* SO O `ate` VIAJA. O titulo e o estagio do projeto sao lidos do trilho
         no aparelho que desenha — regra da Fase 6B, que esta fase nao muda. */
      SYNC.salvarAlteracao("retomada", chave, {ate: ate}, {em: iso});
    }
  }catch(e){ try{ console.error("sync: retomada nao subiu:", e); }catch(e2){} }
  return iso;
}

function adiarRetomada(pid, projId){
  var m = retomadasAdiadas();
  var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14);
  var ate = ymd(d);
  /* O instante gravado e EXATAMENTE o que subiu no toque: guardar outro faria
     os dois lados discordarem sobre quando a decisao foi tomada. */
  var iso = tocarRetomada(pid, projId, ate);
  m[pid + "/" + projId] = {ate:ate, em:iso};
  save(RETOMADA_KEY, m);
  renderHoje();
}
function promoverRetomada(pid, projId){
  addPrioridadeTrilho(pid + "/" + projId);   /* decisao sua, num toque */
}

/* ==================== CONTEXTO — Fase 2 ====================
   DOIS ESTADOS, e so dois: casa e fora. Fora de casa quer dizer que o telefone
   e o que existe.

   ISTO NAO PONTUA NADA E NAO REORDENA NADA. Uma prioridade que voce escolheu
   continua no topo estando voce onde estiver — ela so ganha um aviso de que
   pede computador. Rebaixar a escolha do usuario por causa do lugar seria o
   sistema decidindo por ele, que e exatamente o que este Cronograma nao faz. */
function setContexto(c){ save("cron:contexto", c); renderHoje(); }
function renderVagasIndicador(){
  var c = contagemDeVagas();
  if(!c.total) return "";
  var partes = [];
  if(c.novas)    partes.push(c.novas + " nova" + (c.novas===1?"":"s"));
  if(c.revisar)  partes.push(c.revisar + " para revisar");
  if(c.marcadas) partes.push(c.marcadas + " selecionada" + (c.marcadas===1?"":"s"));
  if(!partes.length) partes.push("nada novo");
  return '<button class="hoje-vagas" onclick="setView(\'vagas\')">' +
         '<span class="hv-t">Vagas</span>' +
         '<span class="hv-n">' + partes.join(" \u00b7 ") + '</span>' +
         '<span class="seta">\u203a</span></button>';
}


/* Ciclo de vida: ativo -> adiado -> abandonado -> ativo. Pede motivo, e
   no caso de adiar pergunta também para quando voltar. O progresso (st)
   não é tocado: uma peça 60% escrita e adiada continua 60% escrita. */
function ciclarVida(pid,projId,subId){
  var p=getProjs(pid), pr=acharProj(p,projId), x=pr && acharSub(p,projId,subId);
  if(!pr || !x) return;
  /* Sair de "nao se aplica" e decisao, nao passo do ciclo: sem esta pergunta,
     um toque no lugar errado transformaria em "ativa" uma etapa que o pipeline
     ja disse que nao cabe neste artigo. */
  if(x.vida==="inaplicavel"){
    if(!confirm("Esta etapa esta marcada como \u201cn\u00e3o se aplica\u201d"+(x.motivo?" ("+x.motivo+")":"")+".\n\nVoltar para ativa?")) return;
    x.vida="ativo"; x.motivo=""; x.voltar_em=""; x.vidaDesde=ymd(now);
    tocarItem(pid, pr, x, x.st);
    setProjs(pid,p);
    renderPainel(pid); renderRegistro(); sincronizarHoje(pid); return;
  }
  var prox=VIDA_ORDEM[(VIDA_ORDEM.indexOf(x.vida)+1)%VIDA_ORDEM.length];
  if(prox==="ativo"){
    x.vida="ativo"; x.motivo=""; x.voltar_em="";
  } else {
    var m=prompt(prox==="adiado" ? "Por que adiar?" : "Por que abandonar?", x.motivo||"");
    if(m===null) return;
    x.vida=prox; x.motivo=(m||"").trim();
    if(prox==="adiado"){
      var v=prompt("Voltar em (AAAA-MM-DD). Deixe vazio se não souber.", x.voltar_em||"");
      if(v===null) return;
      x.voltar_em=(v||"").trim();
    } else { x.voltar_em=""; }
  }
  x.vidaDesde=ymd(now);
  tocarItem(pid, pr, x, x.st);
  setProjs(pid,p);
  renderPainel(pid); renderRegistro(); sincronizarHoje(pid);
}




/* ============ A TELA DO ESTADO ONLINE — Fase 9B ============
   O 15-sync.js tinha SYNC.entrar() desde a Fase 9A e nada o chamava: a camada
   estava no ar e era inalcancavel de dentro do aplicativo. Num PWA de iPhone
   nao ha console para digitar, entao "existe a funcao" nao e o mesmo que
   "da para ligar".

   A FRASE DIZ O QUE ESTA ACONTECENDO, e nao um rotulo. Cada situacao tem uma
   consequencia diferente para quem le, e a diferenca entre "nao entrei" e
   "entrei com a conta errada" e exatamente o caso que a allowlist cron_dono
   cria — sem a frase, os dois pareceriam a mesma coisa na tela. */
function renderSincroniaOnline(){
  var el = document.getElementById("sync-online"); if(!el) return;
  var s, fora;
  try{ s = SYNC.situacao(); fora = SYNC.foraDaConta(); }catch(e){ el.textContent = ""; return; }
  var fila = !s.fila ? "" : s.fila === 1 ? " 1 altera\u00e7\u00e3o esperando envio."
                                         : " " + s.fila + " altera\u00e7\u00f5es esperando envio.";
  var frases = {
    "fora":       ["Fora da conta. O que voc\u00ea fizer aqui fica guardado e sobe quando entrar." + fila, "velho"],
    "conectando": ["Conectando\u2026", ""],
    "pronto":     ["Na conta. O que voc\u00ea marca aqui chega aos outros aparelhos em segundos." + fila, ""],
    "offline":    ["Na conta, mas sem conex\u00e3o agora." + fila +
                   " Nada se perde: sobe quando a rede voltar.", "velho"],
    "sem-dono":   ["Esta conta n\u00e3o \u00e9 dona deste Cronograma. Entre com a outra." + fila, "velho"],
    "erro":       ["N\u00e3o foi poss\u00edvel falar com o estado online." + fila, "velho"]
  };
  /* "desligado" com a conta ligada e so o comeco: o iniciar() ainda nao respondeu. */
  var qual = fora === "dono" ? "sem-dono" : fora ? "fora"
           : s.situacao === "desligado" ? "conectando" : s.situacao;
  var f = frases[qual] || frases["conectando"];
  el.textContent = f[0];
  el.className = "backup-aviso" + (f[1] ? " " + f[1] : "");
  /* Os campos so aparecem para quem esta fora, e o "Sair" para quem esta na conta: com
     os dois sempre na tela, o aparelho ligado parecia pedir a senha. */
  var campos = document.getElementById("sync-campos"), sair = document.getElementById("sync-sair");
  if(campos) campos.hidden = !fora;
  if(sair) sair.hidden = !!fora;
}

/* ============ O AVISO DE QUEM ESTA FORA DA CONTA (27/12/2026) ============
   ACIMA DAS ABAS, E NAO SO NO HOJE. Num aparelho fora da conta a aba que engana e a
   dos Trilhos e a dos Processos: elas mostram o artigo pronto como se faltasse tudo,
   porque as marcas moram na conta. O rodape dizia isso num bloco fechado. */
function renderForaDaConta(){
  var el = document.getElementById("fora-da-conta"); if(!el) return;
  var fora = "";
  try{ fora = SYNC.foraDaConta(); }catch(e){}
  el.hidden = !fora;
  if(!fora){ el.innerHTML = ""; return; }
  el.innerHTML = '<b>' + (fora === "dono" ? "Esta conta n\u00e3o \u00e9 a do Cronograma."
                                          : "Este aparelho est\u00e1 fora da conta.") + '</b>' +
    '<span>O que voc\u00ea marcou nos outros n\u00e3o aparece aqui. ' +
    'O que fizer aqui fica guardado e sobe quando voc\u00ea entrar.</span>' +
    '<button class="avisos" onclick="abrirEntrada()">Entrar</button>';
}
function renderConta(){ renderForaDaConta(); renderSincroniaOnline(); }
/* Abre o bloco do rodape no campo do e-mail. O foco vai no mesmo toque: no iPhone, o
   teclado so abre assim. */
function abrirEntrada(){
  var bloco = document.getElementById("sync"), campo = document.getElementById("sync-email");
  if(bloco) bloco.open = true;
  renderSincroniaOnline();
  if(!campo) return;
  try{ campo.focus({preventScroll:true}); campo.scrollIntoView({block:"center"}); }catch(e){}
}
/* A biblioteca responde em ingles. */
/* Cada falha com a sua frase: "sem conexao" para um endereco barrado manda procurar o
   problema na internet, que esta funcionando. */
function erroDaEntrada(erro){
  var t = String(erro || ""), semInternet = false;
  try{ semInternet = navigator.onLine === false; }catch(e){}
  if(/invalid login credentials/i.test(t)) return "e-mail ou senha n\u00e3o conferem.";
  if(/SDK|fetch|load failed|network|sem resposta/i.test(t)){
    if(semInternet) return "este aparelho est\u00e1 sem internet.";
    if(/SDK/.test(t)) return "uma parte do Cronograma n\u00e3o carregou. Confira a internet, recarregue a p\u00e1gina e tente de novo.";
    return "o servidor da conta n\u00e3o respondeu. Tente de novo. Se repetir, o navegador pode estar bloqueando supabase.co.";
  }
  return t || "conta ou senha recusada.";
}

/* A SENHA NAO FICA NO CAMPO depois de entrar, e nem em caso de erro: o campo e
   limpo nos dois caminhos. Um PWA de iPhone fica aberto por dias. */
function entrarSincronia(){
  var e = document.getElementById("sync-email");
  var p = document.getElementById("sync-senha");
  var email = (e && e.value || "").trim(), senha = (p && p.value) || "";
  if(!email || !senha){ alert("Preencha o e-mail e a senha."); return; }
  /* Com o Enter, o foco ficaria no campo da senha, e nada se redesenha enquanto ha campo
     em uso (SYNC.editando). No iPhone, isto tambem recolhe o teclado. */
  try{ document.activeElement.blur(); }catch(e2){}
  var el = document.getElementById("sync-online");
  if(el){ el.textContent = "Entrando\u2026"; el.className = "backup-aviso"; }
  SYNC.entrar(email, senha).then(function(r){
    if(p) p.value = "";
    if(!r.ok){
      renderForaDaConta();
      if(el){ el.textContent = "N\u00e3o entrou: " + erroDaEntrada(r.erro);
              el.className = "backup-aviso velho"; }
      return;
    }
    if(e) e.value = "";
    return SYNC.iniciar().then(function(){
      renderConta(); renderHoje();
      try{ window.scrollTo(0, 0); }catch(e2){}      /* o que mudou esta la em cima */
    });
  }).catch(function(err){
    if(p) p.value = "";
    if(el){ el.textContent = "N\u00e3o entrou: " + erroDaEntrada(err && err.message || err);
            el.className = "backup-aviso velho"; }
  });
}

/* SAIR NAO APAGA A FILA, e a diferenca importa: o que voce decidiu continua
   guardado e sobe quando entrar de novo. Sair e parar de sincronizar, nao
   desistir do que foi decidido. */
function sairSincronia(){
  if(!confirm("Sair da conta neste aparelho?\n\nOs outros continuam na conta. O que voc\u00ea fizer aqui " +
              "fica guardado e sobe quando voc\u00ea entrar de novo.")) return;
  SYNC.sair().then(renderConta);
}

/* O toque sobe para repositório público. O motivo é texto livre e não sobe;
   o toque leva apenas a marca de que existe um, para o estado.json saber que
   há uma razão registrada no aparelho. */
function renderRegistro(){
  var box=document.getElementById("registro"); if(!box) return;
  var r=getReg();
  if(!r.length){ box.innerHTML='<div class="vazio">Nada registrado ainda. Cada etapa que voc\u00ea fechar entra aqui com a data.</div>'; return; }
  var porMes={}, ordem=[];
  r.slice().reverse().forEach(function(o){
    var mk=o.d.slice(0,7);
    if(!porMes[mk]){porMes[mk]=[];ordem.push(mk);}
    porMes[mk].push(o);
  });
  var h="";
  ordem.forEach(function(mk){
    h+='<div class="reg-mes">'+mesLabel(mk)+'</div>';
    porMes[mk].forEach(function(o){
      h+='<div class="reg-i"><span class="reg-d">'+Number(o.d.slice(8,10))+'</span>'+
         '<span class="reg-t">'+escapeHtml(o.projT||o.p||"")+
         '<span>'+escapeHtml(o.subT||o.s||"")+' \u00b7 '+rotuloReg(o)+'</span></span></div>';
    });
  });
  var ant = LS("cron:registro-antigo", []) || [];
  if(ant.length){
    h+='<div class="reg-mes">Hist\u00f3rico antigo \u00b7 '+ant.length+' linha'+(ant.length===1?'':'s')+'</div>'+
       '<div class="vazio">Linhas que a migra\u00e7\u00e3o n\u00e3o conseguiu casar com nenhum item atual '+
       '\u2014 provavelmente de itens renomeados ou removidos. Guardadas inteiras, nada foi descartado.</div>';
    ant.slice().reverse().forEach(function(o){
      h+='<div class="reg-i"><span class="reg-d">'+Number(String(o.d||"").slice(8,10)||0)+'</span>'+
         '<span class="reg-t">'+escapeHtml(o.p||"")+
         '<span>'+escapeHtml(o.s||"")+' \u00b7 '+(o.st===2?'conclu\u00edda':'<i>em andamento</i>')+'</span></span></div>';
    });
  }
  box.innerHTML=h;
}
/* R\u00f3tulo de uma linha do registro. O recuo (voltar para "a fazer") era
   invis\u00edvel no esquema antigo; aqui ele aparece. */
function rotuloReg(o){
  if(o.vida==="adiado")     return '<i>adiada</i>'+(o.motivo?' \u00b7 '+escapeHtml(o.motivo):'');
  if(o.vida==="abandonado") return '<i>abandonada</i>'+(o.motivo?' \u00b7 '+escapeHtml(o.motivo):'');
  if(o.vida==="inaplicavel") return '<i>n\u00e3o se aplica</i>'+(o.motivo?' \u00b7 '+escapeHtml(o.motivo):'');
  var p = (o.para===undefined||o.para===null) ? o.st : o.para;
  if(p===2) return 'conclu\u00edda';
  if(p===1) return '<i>em andamento</i>';
  return (o.de>0) ? '<i>voltou para a fazer</i>' : '<i>a fazer</i>';
}
/* ---- Encerrados: o que saiu da fila, concluido ou arquivado, com a data ----

   ERA A SECAO "ARQUIVO", e so mostrava o arquivado, com o dia do mes sem o mes.
   Desde 18/11/2026 ela se chama "Encerrados" e junta as duas saidas da fila:
   a peca CONCLUIDA (dos paineis com `concluidosSaem`, hoje so a esteira), com a
   data em que ficou pronta, e o item ARQUIVADO, de qualquer painel, com a data
   em que foi arquivado. Os ids do HTML e a chave cron:painel-open:arquivo nao
   mudaram, para nao perder o aberto/fechado de cada aparelho.

   AS DUAS SAO VISOES, e nao gavetas. A arquivada e vida='arquivado' e volta pelo
   botao restaurar, POR ID. A concluida e o projConcluido(), calculado do
   andamento: volta para a esteira quando uma etapa e reaberta, e por isso ela
   mostra as etapas com o mesmo ponto do painel. */
/* O MARCADOR DE SUBMISSAO (19/11/2026). "Concluida" quer dizer pronta para
   submeter; a submissao e outra decisao, e e ela que o projeto mede. Cada peca
   concluida diz se ja foi submetida e, se ainda nao e tiver mes, ate quando: o mes
   da peca e o da submissao. Viaja pela linha `painel/projeto#submetida`. */
function marcarSubmetida(pid, projId, sim){
  var p=getProjs(pid), pr=acharProj(p, projId); if(!pr) return;
  var nova = sim ? ymd(now) : "";
  if((pr.submetida || "") === nova) return;
  pr.submetida = nova; setProjs(pid, p);
  escreverEstruturaOnline("estrutura_proj", pid + "/" + projId + "#submetida", {submetida: nova}, instanteISO());
  renderArquivo();
}
function resumoEncerrados(){
  var nA = arquivados().length, c = concluidas(), nC = c.length, partes = [];
  var nNS = c.filter(function(it){ return !it.submetida; }).length;
  if(nC) partes.push(nC + (nC===1 ? " concluída" : " concluídas") +
                     (nNS ? ", " + nNS + (nNS===1 ? " não submetida" : " não submetidas") : ""));
  if(nA) partes.push(nA + (nA===1 ? " arquivado" : " arquivados"));
  return partes.length ? partes.join(" · ") : "nada encerrado";
}
function renderArquivo(){
  var box=document.getElementById("arquivo"); if(!box) return;
  var cab=document.querySelector("#painel-arquivo .tb-sub"); if(cab) cab.textContent=resumoEncerrados();
  var a=arquivados(), c=concluidas();
  if(!a.length && !c.length){ box.innerHTML='<div class="vazio">Nada encerrado. A peça concluída e o item que você remover de um painel vêm parar aqui, com a data — e podem voltar.</div>'; return; }
  var itens=[];
  c.forEach(function(it){ itens.push({tipo:"concluida", quando:String(it.quando||""), it:it}); });
  /* O arquivado mais recente vinha primeiro (reverse); a ordem por data mantem
     isso, e o sort estavel guarda a ordem antiga no empate. Sem data, no fim. */
  a.slice().reverse().forEach(function(it){ itens.push({tipo:"arquivado", quando:String(it.vidaDesde||""), it:it}); });
  itens.sort(function(x,y){ return x.quando===y.quando ? 0 : (x.quando > y.quando ? -1 : 1); });
  var h="";
  itens.forEach(function(e){
    var it=e.it, P=painelDef(it.pid), painel=escapeHtml(P?P.titulo:it.pid);
    var titulo = it.t || "(sem título)";
    if(e.tipo==="concluida"){
      var pr=acharProj(getProjs(it.pid), it.projId); if(!pr) return;
      var quando = e.quando ? "concluída em "+dataCurta(e.quando) : "concluída";
      var prazo = mesAbrev(pr.mes);
      var marca = pr.submetida
        ? '<b class="enc-sub">submetida em '+dataCurta(pr.submetida)+'</b>'
        : '<i>não submetida</i>'+(prazo ? ' · submeter até '+escapeHtml(prazo) : '');
      var botao = pr.submetida
        ? '<button class="add-row enc-volta" onclick="marcarSubmetida(\''+it.pid+'\',\''+pr.id+'\',false)">desfazer a submissão</button>'
        : '<button class="add-row enc-volta" onclick="marcarSubmetida(\''+it.pid+'\',\''+pr.id+'\',true)">marcar como submetida hoje</button>';
      h+='<details class="enc-proj"><summary class="reg-i"><span class="reg-t">'+escapeHtml(titulo)+
         '<span>'+quando+' · '+marca+'</span><span>'+painel+'</span></span><span class="enc-ver">etapas</span></summary>'+
         '<div class="enc-corpo"><div class="enc-acao">'+botao+'</div>'+
         '<div class="enc-dica">Para reabrir, toque no ponto de uma etapa: a peça volta para a esteira.</div>';
      vivos(pr.subs).forEach(function(x){
        normSub(x);
        if(x.vida==="inaplicavel") return;
        h+='<div class="sub st-'+x.st+'">'+
           '<span class="st-dot" onclick="cycleSub(\''+it.pid+'\',\''+pr.id+'\',\''+x.id+'\')" title="'+ST_LBL[x.st]+'"></span>'+
           '<div class="sub-text">'+escapeHtml(x.t)+'</div></div>';
      });
      h+='</div></details>';
      return;
    }
    var contexto = it.tipo==="subtarefa" && it.de ? " · de “"+it.de+"”" : "";
    var volta = it.tipo==="projeto"
      ? "restaurarProj('"+it.pid+"','"+it.projId+"')"
      : "restaurarSub('"+it.pid+"','"+it.projId+"','"+it.subId+"')";
    var rot = it.tipo==="projeto" ? "arquivado" : "arquivada";
    h+='<div class="reg-i"><span class="reg-t">'+escapeHtml(titulo)+
       '<span>'+(e.quando ? rot+" em "+dataCurta(e.quando) : rot)+' · '+(it.tipo==="projeto"?"item":"subtarefa")+' · '+painel+escapeHtml(contexto)+'</span></span>'+
       '<button class="add-row enc-volta" onclick="'+volta+'">restaurar</button></div>';
  });
  box.innerHTML=h;
}
/* ---- Navegação: da tarefa do dia para o item certo do trilho ---- */
function irAoTrilho(pid, projId){
  save("cron:painel-open:"+pid, true);
  if(projId) setProjAberto(pid, projId, true);
  setView("trilhos");
  setTimeout(function(){
    var sel = projId ? '#view-trilhos [data-proj="'+pid+'/'+projId+'"]' : '#painel-'+pid;
    var alvo = document.querySelector(sel) || document.getElementById("painel-"+pid);
    if(!alvo) return;
    try{ alvo.scrollIntoView({behavior:"smooth", block:"center"}); }catch(e){ alvo.scrollIntoView(); }
    alvo.classList.add("realce");
    setTimeout(function(){ alvo.classList.remove("realce"); }, 1700);
  }, 80);
}
/* POR ID, E NAO POR POSICAO (Fase 9G-0 B2). Com as pecas arquivadas ficando no
   array e saindo so da TELA, a posicao que o render emite deixou de ser a
   posicao no armazenamento — editar pelo indice passaria a editar a peca
   errada. O `acharProj`/`acharSub` sao o unico endereco daqui em diante. */
function acharProj(p, projId){
  for(var i=0;i<(p||[]).length;i++){ if(p[i].id === projId) return p[i]; }
  return null;
}
function acharSub(p, projId, subId){
  var pr = acharProj(p, projId); if(!pr) return null;
  for(var j=0;j<(pr.subs||[]).length;j++){ if(pr.subs[j].id === subId) return normSub(pr.subs[j]); }
  return null;
}
/* A TELA MOSTRA O TITULO SEM O MES (tituloDaPeca), e o onblur devolve o que a
   tela mostra. Sem esta guarda, so tocar no titulo e sair gravaria a versao sem
   o prefixo como se fosse uma edicao sua — e o merge de tres vias passaria a
   ve-la como mudanca local. Igual ao que a tela mostra e nao mudar nada. */
function editProj(pid,projId,t){var p=getProjs(pid);var pr=acharProj(p,projId);if(!pr)return;
  var novo=t.trim();
  if(!novo||novo===tituloDaPeca(pr)||novo===pr.t)return;
  /* O NOME VIAJA (19/11/2026), com o instante que a guarda do outro aparelho
     compara (tEm). */
  var iso=instanteISO();
  pr.t=novo;pr.tEm=iso;setProjs(pid,p);
  escreverEstruturaOnline("estrutura_proj", pid+"/"+projId, valorDoNome(pr), iso);}
function editSub(pid,projId,subId,t){var p=getProjs(pid);var pr=acharProj(p,projId);if(!pr)return;
  var x=null;(pr.subs||[]).forEach(function(s){if(s.id===subId)x=s;});if(!x)return;
  var novo=t.trim();
  if(!novo||novo===x.t)return;
  var iso=instanteISO();
  x.t=novo;x.tEm=iso;setProjs(pid,p);
  escreverEstruturaOnline("estrutura_sub", pid+"/"+projId+"/"+subId, valorDoNome(x), iso);}
/* Remover deixa de destruir: vai para Encerrados e pode voltar. */
/* ARQUIVAR E RESTAURAR VIRARAM MUDANCA DE CAMPO. A peca fica onde esta; o que
   muda e `vida`. Restaurar nao depende de posicao nenhuma — e o mesmo campo de
   volta para 'ativo'.

   SUBITEM ATRAVESSA desde a 9E: `vida` ja e campo do dominio `item`, e o
   tocarItem ja o publica. PROJETO ATRAVESSA desde 19/11/2026, pela linha
   `painel/projeto#vida` do dominio `estrutura_proj` (ver 10-nucleo.js). */
function tocarVidaProj(pid,pr){
  escreverEstruturaOnline("estrutura_proj", pid+"/"+pr.id+"#vida",
                          {vida: pr.vida, vidaDesde: pr.vidaDesde || ""}, instanteISO());
}
function delProj(pid,projId){if(!confirm("Arquivar este item e tudo o que est\u00e1 dentro dele?\n\nNada \u00e9 apagado \u2014 ele vai para Encerrados, no fim da aba Trilhos, e pode ser restaurado."))return;
  arquivarProj(pid,projId);}
/* Sem pergunta: e o que a lista de leitura usa para voltar a reserva, com um toque e
   sem perder marca nenhuma (28/12/2026). */
function arquivarProj(pid,projId){
  var p=getProjs(pid);var pr=acharProj(p,projId);if(!pr)return;
  pr.vida="arquivado";pr.vidaDesde=ymd(now);
  setProjs(pid,p);tocarVidaProj(pid,pr);renderPainel(pid);renderArquivo();renderTrilhos();sincronizarHoje(pid);}
function restaurarProj(pid,projId){
  var p=getProjs(pid);var pr=acharProj(p,projId);if(!pr)return;
  pr.vida="ativo";pr.vidaDesde=ymd(now);
  setProjs(pid,p);tocarVidaProj(pid,pr);renderPainel(pid);renderArquivo();renderTrilhos();sincronizarHoje(pid);}
function delSub(pid,projId,subId){arquivarSub(pid,projId,subId,"arquivado");}
function restaurarSub(pid,projId,subId){arquivarSub(pid,projId,subId,"ativo");}
/* UM funil para os dois sentidos, e ele e o tocarItem — o mesmo que ja carrega
   st e vida. Arquivar no Mac arquiva no celular; restaurar tambem. */
function arquivarSub(pid,projId,subId,vida){
  var p=getProjs(pid);var pr=acharProj(p,projId);if(!pr)return;
  var x=acharSub(p,projId,subId);if(!x)return;
  if(x.vida===vida)return;
  x.vida=vida;x.vidaDesde=ymd(now);
  tocarItem(pid, pr, x, x.st);
  setProjs(pid,p);
  renderPainel(pid);renderArquivo();renderTrilhos();sincronizarHoje(pid);}
function addProj(pid){var p=getProjs(pid);p.push(normProj({id:"p"+Date.now(),t:"",subs:[],origem:"manual"}));setProjs(pid,p);renderPainel(pid);
  var b=document.querySelectorAll('[data-painel="'+pid+'"] .proj-name');if(b.length)b[b.length-1].focus();}
function addSub(pid,projId){var p=getProjs(pid);var pr=acharProj(p,projId);if(!pr)return;
  pr.subs.push(normSub({id:"s"+Date.now(),t:"",st:0,origem:"manual"}));setProjs(pid,p);renderPainel(pid);
  var b=document.querySelectorAll('[data-painel="'+pid+'"] .proj[data-proj="'+pid+'/'+projId+'"] .sub-text');if(b.length)b[b.length-1].focus();}
/* A FICHA DE UMA CHAMADA (27/12/2026). No painel que tem `modelo`, o item novo nasce com
   os passos do modelo. E um item feito a mao como os outros: renomeia-se, arquiva-se e
   viaja do mesmo jeito. O NOME VEM ANTES, porque item sem nome nao viaja, e assim o item
   e os passos sobem juntos, nessa ordem.

   O `id` vem de quem chama. A chamada da aba Vagas tem sempre o mesmo: abrir a ficha no
   celular e no Mac da uma ficha so. Ficha que ja existe so e mostrada; a arquivada volta. */
function abrirFicha(pid, id, nome){
  var P = painelDef(pid), t = String(nome || "").trim();
  if(!P || !P.modelo || !id) return;
  var p = getProjs(pid), pr = acharProj(p, id);
  if(pr){
    if(estaArquivado(pr)) restaurarProj(pid, id);
  } else {
    if(!t) return;
    pr = normProj({id:id, t:t, origem:"manual", tEm:instanteISO(), subs:P.modelo.passos.map(function(passo, k){
      return {id:id+"-"+(k+1), t:passo, st:0, origem:"manual", tEm:instanteISO()};
    })});
    p.push(pr); setProjs(pid, p);
    escreverEstruturaOnline("estrutura_proj", pid+"/"+id, valorDoNome(pr), pr.tEm);
    pr.subs.forEach(function(x){ escreverEstruturaOnline("estrutura_sub", pid+"/"+id+"/"+x.id, valorDoNome(x), x.tEm); });
  }
  irAoTrilho(pid, id);
}
function novaChamada(pid){
  var t = prompt("Nome da chamada e prazo:", "");
  if(t !== null && t.trim()) abrirFicha(pid, "p"+Date.now(), t);
}
/* Antes so a esteira alimentava o Hoje, entao so ela precisava avisar. Agora
   qualquer trilho pode estar mostrando a proxima acao dele la, e um `if` por
   painel seria uma lista para alguem esquecer de atualizar. */
function sincronizarHoje(pid){ renderHoje(); }
function renderPainel(pid){
  var alvos=document.querySelectorAll('[data-painel="'+pid+'"]');
  if(!alvos.length) return;
  /* A TELA MOSTRA OS VIVOS. As arquivadas continuam no armazenamento — e por
     isso o filtro e aqui, e nao no getProjs(). Na esteira, tambem as
     concluidas saem da tela (naFila): elas estao em "Encerrados". */
  var projs=naFila(pid, getProjs(pid)), h="";
  projs.forEach(function(p,pi){
    var subsVivos=vivos(p.subs);
    var contam=subsVivos.filter(function(x){return x.vida!=="inaplicavel";});
    var total=contam.length, feitas=contam.filter(function(x){return x.st===2;}).length;
    var emAnd=subsVivos.some(function(x){return x.st===1;});
    var ab=projAberto(pid,p.id,emAnd);
    /* No lugar do mes, a peca do banco de ideias diz o que ela e. */
    var selo=mesAbrev(p.mes)||(ideiaGuardada(p)?"ideia":"");
    h+='<details class="proj'+(emAnd?" ativo":"")+'" data-proj="'+pid+'/'+p.id+'" '+(ab?"open":"")+
       ' ontoggle="setProjAberto(\''+pid+'\',\''+p.id+'\',this.open)">'+
       '<summary class="proj-head">'+
       '<div class="proj-name" contenteditable="true" onclick="event.stopPropagation()" '+
       'onblur="editProj(\''+pid+'\',\''+p.id+'\',this.innerText)">'+escapeHtml(tituloDaPeca(p))+'</div>'+
       '<span class="proj-meta">'+(selo?'<span class="proj-prog proj-mes">'+selo+'</span>':'')+
       '<span class="proj-prog">'+feitas+'/'+total+'</span></span></summary><div class="proj-body">';
    if(p.n) h+='<div class="proj-note">'+escapeHtml(p.n)+'</div>';
    subsVivos.forEach(function(x,si){
      normSub(x);
      var vClass = x.vida && x.vida!=="ativo" ? " vida-"+x.vida : "";
      var selo = "";
      if(x.vida==="adiado")     selo='<span class="vida-selo v-adiado" title="'+escapeHtml(x.motivo||"")+'">adiada'+(x.voltar_em?" · volta "+escapeHtml(x.voltar_em):"")+'</span>';
      if(x.vida==="abandonado") selo='<span class="vida-selo v-abandonado" title="'+escapeHtml(x.motivo||"")+'">abandonada</span>';
      if(x.vida==="inaplicavel") selo='<span class="vida-selo v-inaplicavel" title="'+escapeHtml(x.motivo||"")+'">n\u00e3o se aplica</span>';
      var med = (x.medida && typeof x.medida.total==="number")
              ? '<span class="sub-medida">'+(x.medida.feito||0)+'/'+x.medida.total+'</span>' : '';
      var ondeT = x.onde ? '<span class="sub-onde">'+escapeHtml(x.onde)+'</span>' : '';
      h+='<div class="sub st-'+x.st+vClass+'">'+
         '<span class="st-dot" onclick="cycleSub(\''+pid+'\',\''+p.id+'\',\''+x.id+'\')" title="'+ST_LBL[x.st]+'"></span>'+
         '<div class="sub-text" contenteditable="true" onblur="editSub(\''+pid+'\',\''+p.id+'\',\''+x.id+'\',this.innerText)">'+escapeHtml(x.t)+'</div>'+
         selo+med+ondeT+
         '<button class="vida-btn" onclick="ciclarVida(\''+pid+'\',\''+p.id+'\',\''+x.id+'\')" title="adiar, abandonar ou reativar">&#8943;</button>'+
         '<button class="del" onclick="delSub(\''+pid+'\',\''+p.id+'\',\''+x.id+'\')" aria-label="Arquivar subtarefa">&times;</button></div>';
    });
    h+='<button class="add-sub" onclick="addSub(\''+pid+'\',\''+p.id+'\')">+ subtarefa</button>'+
       (p.reserva ? '<button class="del-proj" onclick="arquivarProj(\''+pid+'\',\''+p.id+'\')">guardar na reserva</button>'
                  : '<button class="del-proj" onclick="delProj(\''+pid+'\',\''+p.id+'\')">remover este item</button>')+
       '</div></details>';
  });
  /* AS LISTAS EM RESERVA (28/12/2026): no fim do painel, so para ver, com o botao que
     abre. Tracejadas como o modelo da ficha: ainda nao pedem nada. */
  (getProjs(pid)||[]).forEach(function(p){
    if(!p.reserva || !estaArquivado(p)) return;
    var ls=vivos(p.subs), lidas=ls.filter(function(x){return x.st===2;}).length;
    h+='<details class="proj modelo" data-proj="'+pid+'/'+p.id+'" '+(projAberto(pid,p.id,false)?"open":"")+
       ' ontoggle="setProjAberto(\''+pid+'\',\''+p.id+'\',this.open)">'+
       '<summary class="proj-head"><div class="proj-name">'+escapeHtml(p.t)+'</div><span class="proj-meta">'+
       '<span class="proj-prog">reserva</span><span class="proj-prog">'+(lidas?lidas+"/":"")+ls.length+'</span></span></summary>'+
       '<div class="proj-body"><div class="proj-note">'+escapeHtml(p.reserva)+'</div><ul class="modelo-passos">'+
       ls.map(function(x){ return '<li>'+escapeHtml(x.t)+(x.st===2?" \u00b7 lida":"")+'</li>'; }).join("")+'</ul>'+
       '<button class="add-row" onclick="restaurarProj(\''+pid+'\',\''+p.id+'\')">Abrir esta lista</button></div></details>';
  });
  var M=(painelDef(pid)||{}).modelo;
  if(M){
    var kM=pid+"/modelo";
    h+='<details class="proj modelo" data-proj="'+kM+'" '+(projAberto(pid,"modelo",false)?"open":"")+
       ' ontoggle="setProjAberto(\''+pid+'\',\'modelo\',this.open)">'+
       '<summary class="proj-head"><div class="proj-name">'+escapeHtml(M.t)+'</div></summary>'+
       '<div class="proj-body"><div class="proj-note">'+escapeHtml(M.n)+'</div><ol class="modelo-passos">'+
       M.passos.map(function(x){ return '<li>'+escapeHtml(x)+'</li>'; }).join("")+'</ol></div></details>'+
       '<button class="add-row" onclick="novaChamada(\''+pid+'\')">+ Nova chamada</button>';
  }
  else h+='<button class="add-row" onclick="addProj(\''+pid+'\')">+ Novo item</button>';
  alvos.forEach(function(el){el.innerHTML=h;});
  var cab=document.querySelector("#painel-"+pid+" .tb-sub"); if(cab) cab.textContent=subDoPainel(painelDef(pid));
}
function renderTecnico(){renderPainel("tecnico");}
/* Uma peca esta pronta quando toda etapa que CONTA esta concluida. "Nao se
   aplica" nao conta — e a mesma regra que o contador do painel ja usava. */
function renderTrilhos(){
  var h='<p class="plate-eyebrow">Trilhos</p>'+
        '<h1 class="plate-day" style="font-size:30px;margin-bottom:6px;">A esteira</h1>'+
        '<p class="plate-eixo">Os artigos, na ordem da fila</p>'+
        '<p class="plate-date">S\u00f3 tem m\u00eas a pe\u00e7a com data para submeter. No fim da fila ficam as ideias guardadas.</p>';
  var pc=pecaDoMes();
  h+=avisoDaEsteira();
  /* Peca sem mes nao tem calendario a dizer: ela e a proxima da fila. */
  if(pc) h+='<div class="anchor"><span class="t">'+((pc.proxima||!pc.mes)?"a seguir":mesCurto(pc.mes))+'</span>'+
            '<span class="n">'+escapeHtml(pc.curto)+'<br><span style="color:#B9C0CE;font-size:12px;">'+escapeHtml(pc.etapa)+'</span></span></div>';
  h+='<div class="trilho-nota"><b>Como usar.</b> Toque no ponto para girar a etapa entre a fazer, em andamento e conclu\u00edda. '+
     'Mantenha no m\u00e1ximo duas pe\u00e7as em andamento ao mesmo tempo.</div>';
  PAINEIS.forEach(function(P){
    var ab=LS("cron:painel-open:"+P.id, P.aberto);
    h+='<details class="tecbloco" id="painel-'+P.id+'" '+(ab?"open":"")+' ontoggle="save(\'cron:painel-open:'+P.id+'\', this.open)">'+
       '<summary><span class="tb-t">'+P.titulo+'</span><span class="tb-sub">'+escapeHtml(subDoPainel(P))+'</span></summary>'+
       '<div class="tb-body"><div data-painel="'+P.id+'"></div></div></details>';
  });
  h+='<details class="tecbloco" id="painel-registro" '+(LS("cron:painel-open:registro",false)?"open":"")+
     ' ontoggle="save(\'cron:painel-open:registro\', this.open)">'+
     '<summary><span class="tb-t">Registro</span><span class="tb-sub">o que voc\u00ea fechou, por data</span></summary>'+
     '<div class="tb-body"><div id="registro"></div></div></details>';
  h+='<details class="tecbloco" id="painel-arquivo" '+(LS("cron:painel-open:arquivo",false)?"open":"")+
     ' ontoggle="save(\'cron:painel-open:arquivo\', this.open)">'+
     '<summary><span class="tb-t">Encerrados</span><span class="tb-sub">'+resumoEncerrados()+'</span></summary>'+
     '<div class="tb-body"><div id="arquivo"></div></div></details>';
  document.getElementById("view-trilhos").innerHTML=h;
  PAINEIS.forEach(function(P){renderPainel(P.id);});
  renderRegistro();
  renderArquivo();
}
/* ================== A ABA SEMANA VIROU PAINEL ==================
   Ela repetia a grade fixa dos sete dias — a mesma que esta no DIAS, a mesma
   que ele sabe de cor. Uma tela que so repete o que voce ja sabe nao informa
   nada: gasta a aba inteira para nao dizer nada sobre hoje.

   Agora ela responde com NUMERO. Cada um sai de dado que ja existe no
   aparelho: nenhuma chave nova, nenhum registro novo, nada para alimentar a
   mao. A grade continua ali, recolhida no rodape, para conferir a forma da
   semana quando for o caso.
   ============================================================== */

/* Segunda-feira desta semana: a semana do app comeca na segunda, que e a
   ordem do ORDEM_SEMANA e o eixo de cada dia. */
function renderSemana(){
  const alvo=document.getElementById("view-semana"); if(!alvo) return;
  let html=`<p class="plate-eyebrow">Visão geral</p>`+
           `<h1 class="plate-day" style="font-size:30px;margin-bottom:4px;">A semana</h1>`+
           `<p class="plate-date">Desde ${fmtData(segundaDaSemana())} · onde as coisas estão.</p>`;

  const dias = diasAte(TOEFL_PLANO.prova);
  const art = entregaDosArtigos();
  const rit = ritmoDoRegistro();
  const pz = prazosProximos(5);
  const fase = toeflFase();

  html+=`<div class="nums">`;
  html+=`<div class="num-c largo${(dias>=0&&dias<=30)?" atencao":""}"><div class="n">${
    dias>=0?dias:"—"}<small> dia${dias===1?"":"s"}</small></div>
    <div class="t">até ${fmtData(TOEFL_PLANO.prova)} — ${TOEFL_PLANO.janela
      ? "data provisória da prova do TOEFL" : "a prova do TOEFL"}</div>
    <div class="s">${fase ? escapeHtml(fase.fase)+(fase.falta?" · "+fase.falta+" no núcleo":" · núcleo fechado")
                          : "a prova já passou"}</div></div>`;

  const emAberto = art.previstos - art.entregues;
  html+=`<div class="num-c${emAberto>0?" atencao":""}"><div class="n">${art.entregues}<small> de ${art.previstos}</small></div>
    <div class="t">artigos entregues contra previstos</div>
    <div class="s">${emAberto>0 ? emAberto+" em aberto · "+art.total+" na esteira"
                                : "em dia · "+art.total+" na esteira"}</div></div>`;

  if(rit && rit.semanas >= 2){
    const dif = Math.round((rit.semana - rit.media)*10)/10;
    html+=`<div class="num-c"><div class="n">${rit.semana}<small> / ${rit.media}</small></div>
      <div class="t">marcações nesta semana contra a média</div>
      <div class="s">${dif===0?"na média":(dif>0?"+"+dif+" acima":dif+" abaixo")} · ${rit.total} em ${rit.semanas} semanas</div></div>`;
  } else if(rit){
    /* MEDIA DE UMA SEMANA SO NAO E MEDIA. Medido: com o registro comecando em
       26/08, as 14 linhas do Mac caem todas na semana corrente e o cartao dizia
       "14 / 14 · na media" — verdadeiro e vazio, porque a media E esta semana.
       Enquanto nao houver duas semanas, o cartao diz o que tem: a contagem. */
    html+=`<div class="num-c"><div class="n">${rit.semana}</div>
      <div class="t">marcações nesta semana</div>
      <div class="s">a média chega quando houver duas semanas de registro</div></div>`;
  } else {
    html+=`<div class="num-c"><div class="n">—</div>
      <div class="t">marcações nesta semana contra a média</div>
      <div class="s">o registro ainda está vazio</div></div>`;
  }

  html+=`<div class="num-c largo${phase!=="livre"?" atencao":""}"><div class="n">Semana ${ROMANOS[wom-1]}</div>
    <div class="t">a fase do mês — ${FASE_LBL[phase]}</div>
    <div class="s">${escapeHtml(mesLabel(monthKey))}</div></div>`;
  html+=`</div>`;

  html+=`<div class="shead">Prazos mais próximos<span class="sub">${
    pz.temFeed ? pz.total+" em aberto"+(pz.coletado?" · coleta de "+fmtData(pz.coletado):"")
               : "carregando o feed…"}</span></div>`;
  if(pz.lista.length){
    pz.lista.forEach(i=>{
      const d = diasAte(i.prazo);
      const marca = vgEstado(i.id)===VG_ST.SIM ? ' · <i>marcada</i>' : '';
      html+=`<div class="reg-i"><span class="reg-d">${d}</span>
        <span class="reg-t">${escapeHtml(i.titulo||"(sem título)")}
        <span>${escapeHtml(i.instituicao||i.fonte||"")} · ${fmtData(i.prazo)}${marca}</span></span></div>`;
    });
  } else {
    html+=`<div class="vazio">${pz.temFeed ? "Nenhum prazo em aberto na lista."
                                           : "Abrindo o feed de vagas e chamadas…"}</div>`;
  }

  /* A grade fixa continua existindo, recolhida. Ele sabe de cor, mas conferir
     a forma da semana ainda tem uso — e ela nao custa nada estando fechada. */
  html+=`<details class="tecbloco" ${LS("cron:grade-open", false)?"open":""}
    ontoggle="save('cron:grade-open', this.open)">
    <summary><span class="tb-t">A grade fixa</span><span class="tb-sub">os sete dias, como sempre</span></summary>
    <div class="tb-body">`;
  /* A data de cada dia desta semana: o processo responde por data (a rampa). */
  const datas={}; _diasDaSemana(segundaDaSemana()).forEach(x=>{ datas[x.idx]=x.dia; });
  ORDEM_SEMANA.forEach(idx=>{
    const d=DIAS[idx], isToday=idx===todayIdx?1:0, linhas=[];
    d.anchors.forEach(a=>linhas.push(`<b>${a.t}</b> — ${a.n}`));
    /* A rotina de processo nao tem texto proprio: quem diz e o processo, como no
       Hoje. Sem isto a linha do TOEFL saia "undefined". */
    d.tasks.forEach(t=>{
      const ac=t.processo?acaoDoDiaDoProcesso(t.processo, datas[idx]):null, texto=t.processo?(ac&&ac.t):t.t;
      if(texto) linhas.push(escapeHtml(texto));
    });
    html+=`<details class="wday" data-today="${isToday}" ${isToday?"open":""}>
      <summary><span class="w-day">${d.nome}${isToday?" · hoje":""}</span><span class="w-eixo">${d.eixo}</span></summary>
      <div class="w-body">${linhas.map(l=>`<div>${l}</div>`).join("")}</div></details>`;
  });
  html+=`</div></details>`;
  alvo.innerHTML=html;

  /* O feed so e buscado com a aba NA FRENTE. renderSemana roda tambem no boot,
     com a aba escondida: sem esta guarda, todo carregamento da pagina baixaria
     vagas.json e chamadas.json — cerca de 340 KB — mesmo de quem nunca abre
     nem a Semana nem as Vagas. No celular, isso e a rede do bolso. Aberta a
     aba, o setView chama renderSemana de novo e a busca acontece ali. */
  if(!pz.temFeed && !VG_BUSCOU && !alvo.hidden){
    vgCarregar().then(function(){ try{ if(!alvo.hidden) renderSemana(); }catch(e){} });
  }
}
/* ============ A VISTA DAS VAGAS — Fase 9D ============
   Mesmo molde do renderVistaRevisao, e pela mesma razao: so redesenha se a aba
   estiver na frente. Escondida nao ha o que atualizar — e o vgRender le
   VG_VAGAS/VG_CHAMADAS, que so estao carregados depois de a aba ter sido
   aberta uma vez. E a regra que a descida pelo estado.json ja seguia; aqui ela
   ganha nome para poder ser pedida pelo SYNC.pedirRender. */
function renderVistaVagas(){
  try{
    var alvo = document.getElementById("view-vagas");
    if(!alvo || alvo.hidden) return;
    if(typeof vgRender === "function") vgRender();
  }catch(e){}
}

/* ============ A VISTA DA REVISAO — Fase 9C-1 ============
   O renderRevisao() DEVOLVE html; quem o pintava era o setView, e so ele. A
   consequencia: com a aba Revisao aberta, uma prioridade marcada no outro
   aparelho chegava, entrava no cron:prioridades e nao aparecia — a tela so
   mudava ao sair e voltar da aba. O aplicador remoto da 9B pedia renderHoje,
   e o renderHoje escreve em view-hoje, que naquele momento esta `hidden`.

   POR QUE `renderSemana` NAO ENTRA NESTA CORRECAO. A auditoria da 9C dizia que
   a revisao morava tambem no renderSemana; nao mora — a linha estava dentro do
   setView. Verificado: renderSemana nao le getPrio, getMetas nem getEventos, e
   nao tem o que atualizar quando um deles muda. Acrescenta-lo seria desenho a
   toa, e a regra da 9C-1 e a MENOR repercussao correta.

   SO REDESENHA SE ESTIVER NA FRENTE. Fora isso nao ha o que atualizar: o
   setView repinta ao entrar, como sempre fez. */
function renderVistaRevisao(forcar){
  var alvo = document.getElementById("view-revisao");
  if(!alvo) return;
  if(!forcar && alvo.hidden) return;
  alvo.innerHTML = '<p class="plate-eyebrow">Revis\u00e3o</p>' + renderRevisao();
}
function setView(v){
  /* A SEMANA CONTINUA NA LISTA, sem botao na barra. A guarda do `if(b)` e o
     que permite isso: uma view alcancavel so pelo rodape nao tem aba para
     acender, e antes da Fase 4 esta linha teria estourado. */
  ["hoje","processos","revisao","semana","trilhos","vagas"].forEach(function(k){
    var el = document.getElementById("view-"+k);
    if(el) el.hidden = (k!==v);
    var b = document.getElementById("tab-"+k);
    if(b) b.classList.toggle("active", k===v);
  });
  if(v==="processos") renderProcessos();
  if(v==="revisao") renderVistaRevisao(true);
  if(v==="trilhos") renderTrilhos();
  if(v==="semana") renderSemana();   /* os numeros mudam a cada marcacao */
  if(v==="vagas") vgAbrir();
  try{window.scrollTo(0,0);}catch(e){}}
/* O AVISO PEDE UMA ABA PELO ENDERECO: o de vagas e das chamadas aponta para
   `index.html#vagas`. Ate aqui o app nao lia o `#`, e o toque abria sempre o
   Hoje. Vale na abertura, no `hashchange` e na mensagem que o service worker
   manda quando o app ja estava aberto. So aceita as abas que existem. */
function abrirPeloEndereco(u){
  var h = String(u || "").split("#")[1] || "";
  if(["hoje","processos","revisao","semana","trilhos","vagas"].indexOf(h) >= 0) setView(h);
}
/* LIMPAR E DESMARCAR UMA A UMA, e nao esvaziar a gaveta. Zerar o objeto
   apagava as marcas sem dizer a ninguem que elas cairam: o outro aparelho
   continuaria mostrando o dia cheio, e a proxima descida traria tudo de volta.
   Cada id vira `{feito:false}`, que e o estado que atravessa. Para quem le
   (`if(ck[id])`) `false` e ausencia sao a mesma coisa — nada muda na tela. */
function limparHoje(){
  Object.keys(checks || {}).forEach(function(id){
    if(checks[id]) tocarRotina(dateKey, id, false);
  });
  renderHoje();
}

/* ==================== PAINEL VAGAS — Passo 4 ====================
   O ARQUIVO DESCREVE, O APARELHO DECIDE. dados/vagas.json e dados/chamadas.json
   dizem o que a oportunidade E; a triagem mora separada, em cron:triagem,
   indexada por id. Nenhuma coleta sobrescreve uma decisao sua — a mesma
   invariante do esquema v2, sem precisar do mesclarEntrada(), que foi feito
   para objetivos com sub-itens e nao para um feed.

   ADITIVO: nao le nem escreve nenhuma chave que ja existia.
   =============================================================== */
/* ============ O UNICO ESCRITOR DA TRIAGEM — Fase 9D ============
   Molde do tocarMeta e do tocarEvento. O `quandoISO` existe para a migracao das
   marcacoes antigas, que publica com o instante da marcacao original.

   O MESMO INSTANTE NOS DOIS CAMINHOS. Antes da 9D o vgMarcar carimbava o `em`
   com `new Date()` e o toque usava o instanteDoToque() — a mesma divergencia
   que a 9C-0 mediu e corrigiu em meta e evento, e que aqui ainda existia. No
   caminho feliz os dois coincidem; na segunda marcacao dentro do mesmo
   milissegundo o monotonico desempata e o relogio de parede nao acompanha.
   Marcar varias vagas em sequencia e exatamente esse caso.

   NAO HA LAPIDE: descartar uma vaga nao a apaga do lote. Ver mesclarTriagem. */
/* A ESCRITA ONLINE DE UMA TRIAGEM — uma implementacao so, como no item.
   Recebe o instante PRONTO: o tocarTriagem pede um ao relogio, a republicacao
   das decisoes antigas passa o instante verdadeiro que a decisao ja tem.

   SO A DECISAO VIAJA. O veredicto do coletor, o texto da vaga e tudo o mais que
   dados/vagas.json carrega ficam de fora: aquilo e do pipeline e e reescrito a
   cada coleta. Aqui vai `st` e, quando ha, o porque dele (`r`, ver vgValor) —
   que e seu, e nao do pipeline. */
function escreverTriagemOnline(vid, st, iso, r){
  try{
    if(typeof SYNC === "undefined" || !SYNC.guarda()) return false;
    SYNC.salvarAlteracao("triagem", vid, vgValor(st, r), {em: iso});
    return true;
  }catch(e){ try{ console.error("sync: triagem nao subiu:", e); }catch(e2){} return false; }
}
function tocarTriagem(vid, st, quandoISO, r){
  if(!vid) return null;
  var iso = instanteISO(quandoISO);
  escreverTriagemOnline(vid, st, iso, r);
  return iso;
}

/* A ORDEM AQUI E DIFERENTE DA DO tocarMeta, e de proposito: o payload da
   triagem nao le o objeto guardado — leva `{vid, st}`, que ja estao em mao.
   Entao o instante e obtido ANTES e a gravacao acontece uma vez so, com o
   valor definitivo. Nao ha janela em que o `em` esteja provisorio. */
function vgMarcar(id, st){
  var t = vgTriagem();
  if((t[id] && t[id].st) === st) st = VG_ST.NOVO;   /* tocar de novo desmarca */
  var iso = tocarTriagem(id, st);
  /* `quando` continua sendo o dia, que e o que a tela mostra, e agora e o dia
     DO INSTANTE que subiu — nao um segundo relogio. O `em` e quem decide quem
     venceu quando o Mac e o celular marcam a mesma vaga no mesmo dia. */
  var quando = iso ? new Date(iso) : new Date();
  t[id] = {st:st, quando:ymd(quando), em: iso || quando.toISOString()};
  vgSalvarTriagem(t);
  vgDataDaMarca(id, st);
  vgRender();
}
/* A MARCA CRIA A DATA, E SAIR DELA A TIRA (29/12/2026). So quem marca escreve: o outro
   aparelho recebe a marca e a data, cada uma na sua linha. Desmarcar, descartar,
   arquivar, enviar ou desistir tiram a data, mesmo editada: a pergunta dela acabou. */
function vgGravarEvento(ev, quandoISO){
  var evs = getEventos(), j = evs.findIndex(function(e){ return e.id === ev.id; });
  if(j < 0) evs.push(ev); else evs[j] = ev;
  ev.em = tocarEvento(ev, false, quandoISO) || ev.em;
  setEventos(evs);
}
function vgDataDaMarca(id, st){
  var ev = vgEventoDe(id);
  if(st !== VG_ST.SIM){
    if(!ev) return;
    setEventos(getEventos().filter(function(e){ return e.id !== ev.id; }));
    tocarEvento(ev, true);
  } else {
    var i = vgAchar(id), alvo = vgDataAlvo(i);
    if(ev || !alvo) return;
    vgGravarEvento({id:vgIdDaFicha(id), t:vgTituloDaData(i, alvo.plena), data:alvo.data, vd:alvo.data, priv:false});
  }
  renderEventos();
}
/* A data que voce poe na vaga sem prazo. Sem `vd`: o dia e seu, e o app nao o muda. */
function vgDataAMao(id, v){
  var i = vgAchar(id);
  if(!i || !/^\d{4}-\d{2}-\d{2}$/.test(v || "") || vgEventoDe(id)) return;
  vgGravarEvento({id:vgIdDaFicha(id), t:vgTituloDaData(i, false), data:v, priv:false});
  renderEventos();
  vgRender();
}
/* DUAS CORRECOES QUE NINGUEM TOCOU, quando a lista de vagas chega:

     1. a marcada sem data ganha a sua: a que foi marcada antes de isto existir, e a que
        so agora teve o prazo lido;
     2. o prazo que mudou no anuncio leva a data junto, se o dia ainda for o que o app
        escreveu (`vd`). O dia que voce mudou fica como esta.

   A DATA QUE VOCE APAGOU NAO VOLTA: a lapide fica no cache da sincronia, e quem tem linha
   ali, viva ou morta, nao nasce de novo. A que nasce leva o INSTANTE DA MARCA, e nao o de
   agora: se o outro aparelho ja a editou ou apagou, a decisao dele e mais nova e vence.

   SO COM A CONTA EM DIA, porque antes da primeira leitura este aparelho nao sabe o que
   ja foi apagado no outro. */
function acertarDatasDasVagas(){
  if(typeof SYNC === "undefined" || !SYNC.pronto() || SYNC_SITUACAO !== "pronto") return 0;
  var tri = vgTriagem(), cache = syncCache(), n = 0;
  (VG_VAGAS.itens || []).concat(VG_CHAMADAS.itens || []).forEach(function(i){
    var r = i && tri[i.id], alvo = r && r.st === VG_ST.SIM ? vgDataAlvo(i) : null;
    if(!alvo) return;
    var eid = vgIdDaFicha(i.id), ev = vgEventoDe(i.id);
    if(!ev){
      if(cache[SYNC.chave("evento", eid)]) return;
      vgGravarEvento({id:eid, t:vgTituloDaData(i, alvo.plena), data:alvo.data, vd:alvo.data, priv:false}, r.em);
      n++;
    } else if(ev.vd && ev.data === ev.vd && ev.data !== alvo.data){
      /* O nome so muda se ainda for o do app: "consideracao plena" pode virar prazo. */
      if(ev.t === vgTituloDaData(i, !alvo.plena)) ev.t = vgTituloDaData(i, alvo.plena);
      ev.data = ev.vd = alvo.data;
      vgGravarEvento(ev);
      n++;
    }
  });
  if(n) renderEventos();
  return n;
}
/* No cartao marcado: o dia que esta no Hoje ou, sem prazo nenhum, onde po-lo. */
function vgLinhaDaData(i, st){
  if(st !== VG_ST.SIM || vgVencida(i)) return "";
  var ev = vgEventoDe(i.id);
  if(ev) return '<div class="vg-porque"><span>nas Datas importantes: ' + vgEsc(fmtData(ev.data)) + '</span></div>';
  if(vgDataAlvo(i)) return "";
  return '<div class="vg-porque"><label>sem prazo: ponha a data \u00e0 m\u00e3o ' +
         '<input type="date" min="' + ymd(now) + '" onchange="vgDataAMao(\'' + i.id + '\',this.value)"></label></div>';
}
/* O PORQUE DE UM DESCARTE OU DE UMA DESISTENCIA. Mesmo funil e mesma ordem do
   vgMarcar — o instante antes, uma gravacao so —, e por isso o motivo chega ao
   outro aparelho na mesma linha que a decisao, e nao numa segunda.

   MUDAR DE ESTADO APAGA O MOTIVO (o vgMarcar grava sem ele); escolher motivo
   nao muda o estado. A excecao e o `st` explicito: "nao deu tempo", no cartao
   vencido, decide a desistencia e o porque num toque so. `mot` vazio e
   "trocar": o motivo sai, e os botoes voltam. "outro" pede o texto, como o
   ciclarVida pede o porque de adiar uma etapa. */
function vgMotivo(id, mot, st){
  var t = vgTriagem(), atual = t[id] || {};
  if(st === undefined) st = atual.st || VG_ST.NOVO;
  if(!vgPedeMotivo(st)) return;
  var r = {mot: mot || ""};
  if(mot === "outro"){
    var m = prompt("Qual foi o motivo?", atual.mot === "outro" ? (atual.nota || "") : "");
    if(m === null) return;
    r.nota = (m || "").trim();
  }
  var iso = tocarTriagem(id, st, null, r);
  var quando = iso ? new Date(iso) : new Date();
  t[id] = Object.assign({st:st, quando:ymd(quando), em: iso || quando.toISOString()},
                        vgMotivoDe(st, r));
  vgSalvarTriagem(t);
  vgDataDaMarca(id, st);
  vgRender();
}
function vgEsc(s){ return String(s==null?"":s)
  .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }

/* Os criterios_*.json sao ASCII de proposito — lidos por Python, editados a
   mao, comparados sem acento. O que aparece na tela e portugues, entao a
   traducao acontece aqui, na borda. */
function vgL(s){ return VG_LBL[s] || s; }
function vgGrupo(i){ return i.bloco || i.forma; }

function vgBotao(id, st, txt, cls){
  return '<button'+(cls?' class="'+cls+'"':'')+' onclick="vgMarcar(\''+id+'\','+st+')">'+txt+'</button>';
}

/* AS ACOES DE CADA ESTADO. A regra que vale para todos: O BOTAO ACESO DESFAZ O
   ULTIMO PASSO. Era assim com "vou me candidatar" e "descartada", e continua:
   o aceso de "me candidatei" e de "desisti" volta para "vou me candidatar", e
   nao para o comeco — desfazer o envio nao e desfazer a escolha da vaga.

   A VENCIDA MARCADA PERGUNTA. Ate 15/10/2026 o cartao vencido trocava todos os
   botoes por "Arquivar", e a sua marcacao sumia sem ninguem perguntar se a
   candidatura tinha saido. Agora ela pergunta, e "nao deu tempo" ja vem com o
   motivo. Arquivar continua la, para quem nao quer responder.

   O QUE JA VENCEU NUNCA VOLTA A "NAO MARCADA" (28/12/2026): a vencida nao marcada
   nao aparece em lista nenhuma, e o cartao sumiria sem caminho de volta. Desfazer,
   nela, leva a "vou me candidatar", que e onde ela pergunta. Por isso a
   descartada vencida nao tem botao. */
function vgAcoes(i, st, ehChamada){
  var id = i.id;
  var passou = vgVencida(i);
  var simTxt = ehChamada ? "Vou submeter" : "Vou me candidatar";
  var envTxt = ehChamada ? "Submeti" : "Me candidatei";
  if(st === VG_ST.ENV) return vgBotao(id, VG_ST.SIM, "✓ " + envTxt.toLowerCase(), "on-env");
  if(st === VG_ST.DES) return vgBotao(id, VG_ST.SIM, "desisti", "on-nao");
  if(st === VG_ST.NAO) return passou ? "" : vgBotao(id, VG_ST.NAO, "descartada", "on-nao");
  if(st === VG_ST.ARQ) return vgBotao(id, passou ? VG_ST.SIM : VG_ST.ARQ, "Desarquivar");
  if(st === VG_ST.SIM && passou)
    return vgBotao(id, VG_ST.ENV, "Sim, " + envTxt.toLowerCase()) +
      '<button onclick="vgMotivo(\''+id+'\',\'prazo\','+VG_ST.DES+')">Não deu tempo</button>' +
      vgBotao(id, VG_ST.ARQ, "Arquivar");
  if(st === VG_ST.SIM)
    return vgBotao(id, VG_ST.SIM, "✓ " + simTxt.toLowerCase(), "on-sim") +
      vgBotao(id, VG_ST.ENV, envTxt) + vgBotao(id, VG_ST.DES, "Desisti");
  if(passou) return vgBotao(id, VG_ST.ARQ, "Arquivar");
  return vgBotao(id, VG_ST.SIM, simTxt) + vgBotao(id, VG_ST.NAO, "Descartar");
}

/* A CHAMADA DE FORA ABRE A PROPRIA FICHA (27/12/2026). "Vou me candidatar" era uma marca
   que nao levava a lugar nenhum. No pos-doc fora do Brasil, o cartao marcado leva aos
   passos, com o nome, a instituicao e o prazo do anuncio. Sem pais no anuncio, sem botao:
   ele pode ser daqui, e a ficha e a de fora. */
function vgIdDaFicha(id){ return "vg-" + String(id).replace(/[^A-Za-z0-9_-]/g, "-"); }
function vgFicha(i, st){
  if(st !== VG_ST.SIM || vgVencida(i) || i.tipo !== "pos-doc" || !i.pais || i.pais === "Brasil") return "";
  var tem = acharProj(vivos(getProjs(PAINEL_DAS_CHAMADAS)), vgIdDaFicha(i.id));
  return '<button class="ptr" onclick="vgAbrirFicha(\''+i.id+'\')">'+(tem ? "Ver a ficha" : "Abrir a ficha, com os passos")+
         '<span class="seta">\u203A</span></button>';
}
function vgAbrirFicha(id){
  var i = (VG_VAGAS.itens || []).filter(function(x){ return x.id === id; })[0];
  if(!i) return;
  var nome = [i.titulo, i.instituicao].filter(Boolean).join(", ") + (i.prazo ? " \u00b7 at\u00e9 " + dataCurta(i.prazo) : "");
  abrirFicha(PAINEL_DAS_CHAMADAS, vgIdDaFicha(id), nome);
}

/* O porque, debaixo dos botoes. Sem motivo, a lista curta para escolher —
   ignora-la nao custa nada. Com motivo, a frase, e "trocar". A lista muda com
   o estado e com o tipo: descartar uma chamada nao e por "nivel", e desistir
   de uma vaga nao e por "fora da area". */
function vgPorque(i, st, r, ehChamada){
  if(!vgPedeMotivo(st)) return "";
  var id = i.id;
  if(r && r.mot){
    return '<div class="vg-porque">motivo: <b>' +
      vgEsc(VG_MOTIVOS[r.mot] || r.mot) + '</b>' + (r.nota ? ' — ' + vgEsc(r.nota) : '') +
      '<button onclick="vgMotivo(\''+id+'\',\'\')">trocar</button></div>';
  }
  var lista = VG_MOTIVOS_DE[ehChamada ? "chamada" : "vaga"][st === VG_ST.DES ? "desiste" : "descarte"];
  return '<div class="vg-porque"><span>por quê?</span>' + lista.map(function(m){
    return '<button onclick="vgMotivo(\''+id+'\',\''+m+'\')">' + vgEsc(VG_MOTIVOS[m]) + '</button>';
  }).join("") + '</div>';
}

function vgCard(i){
  /* Uma leitura da gaveta por cartao, e nao duas: o vgEstado(i.id) relia o
     cron:triagem inteiro so para devolver o mesmo `st` que esta aqui. */
  var r = vgTriagem()[i.id] || {}, st = r.st || 0;
  /* Prazo so alarma o que ainda esta em aberto. Uma candidatura enviada que
     venceu nao "venceu": ela saiu a tempo, e o vermelho ali seria mentira. */
  var aberta = vgEmAberto(st), passou = vgVencida(i);
  var cls = "vg-card st-" + st + (passou && aberta ? " vencida" : "")
            + (i.veredicto==="rejeitado" ? " rejeitado" : "");
  /* Chamada nao tem pais nem esforco: dossie de periodico nao tem geografia, e
     chamada nao se candidata — se submete. O verbo do botao muda junto. O item
     do historico nao tem `forma`, e diz de onde veio por `_chamada`. */
  var ehChamada = !!i.forma || !!i._chamada;
  var tags = [];
  if(st === VG_ST.ENV && /^\d{4}-\d{2}-\d{2}$/.test(r.quando || ""))
                                      tags.push('<span class="vg-tag enviada">'+
                                        (ehChamada?"submetida":"enviada")+' em '+vgEsc(fmtData(r.quando))+'</span>');
  if(passou && aberta)                tags.push('<span class="vg-tag venceu">'+(i.encerrada?"encerrada":"venceu")+'</span>');
  else if(i.urgente && aberta)        tags.push('<span class="vg-tag urgente">⚠ '+
                                        (i.dias_ate_prazo===0?"hoje":i.dias_ate_prazo+" dia"+(i.dias_ate_prazo===1?"":"s"))+'</span>');
  else if(i.prazo)                    tags.push('<span class="vg-tag prazo">'+vgEsc(i.prazo)+
                                        (i.prazo_brando?" · brando":"")+'</span>');
  else if(i.em_fluxo)                 tags.push('<span class="vg-tag prazo">em fluxo</span>');
  else                                tags.push('<span class="vg-tag duvida">sem prazo</span>');
  /* A outra data do PhilJobs: ate ela a candidatura e lida com prioridade. Ela
     nao encerra a vaga, e por isso nunca e o prazo. */
  if(i.consideracao_plena && !passou) tags.push('<span class="vg-tag" title="At\u00e9 esta data a candidatura \u00e9 lida com prioridade; a vaga continua aberta depois dela">considera\u00e7\u00e3o plena at\u00e9 '+
                                        vgEsc(i.consideracao_plena)+'</span>');
  if(i.novo && st===VG_ST.NOVO)       tags.push('<span class="vg-tag novo">novo</span>');
  if(i.relevancia==="nicho")          tags.push('<span class="vg-tag nicho">núcleo</span>');
  if(i.relevancia==="nao confirmada") tags.push('<span class="vg-tag duvida">área não confirmada</span>');
  if(i.relevancia==="aberto")         tags.push('<span class="vg-tag">AOS aberto</span>');
  /* Vagas 2 — o veredicto da MAQUINA, que e outro eixo da sua triagem: o
     arquivo descreve, o aparelho decide. Item coletado antes desta versao nao
     tem o campo, e nesse caso nada muda na tela. */
  if(i.veredicto==="revisar")         tags.push('<span class="vg-tag duvida" title="'+
                                        vgEsc(i.porque_veredicto||"")+'">revisar</span>');
  if(i.veredicto==="rejeitado")       tags.push('<span class="vg-tag" title="'+
                                        vgEsc(i.porque_veredicto||"")+'">rejeitado</span>');
  if(i.tipo)                          tags.push('<span class="vg-tag">'+vgEsc(vgL(i.tipo))+'</span>');
  if(i.esforco)                       tags.push('<span class="vg-tag">esforço '+vgEsc(vgL(i.esforco))+'</span>');
  if(i.elegibilidade && i.elegibilidade!=="Aberto")
                                      tags.push('<span class="vg-tag duvida">'+vgEsc(vgL(i.elegibilidade))+'</span>');
  if(i.idioma)                        tags.push('<span class="vg-tag">'+vgEsc(i.idioma)+'</span>');
  (i.marcas||[]).forEach(function(m){
    if(m.indexOf("alemao")>=0)        tags.push('<span class="vg-tag urgente">exige alemão fluente</span>');
    if(m.indexOf("texto pronto")>=0)  tags.push('<span class="vg-tag urgente">só com texto pronto</span>');
  });

  var subtitulo = ehChamada ? (i.periodico || i.instituicao || "")
                            : [i.instituicao, i.uf, i.pais].filter(Boolean).join(" · ");
  var pergunta = (st === VG_ST.SIM && passou)
    ? '<div class="vg-pergunta">'+(i.encerrada ? 'A vaga foi encerrada' : 'O prazo passou')+'. Você ' + (ehChamada ? "submeteu" : "se candidatou") + '?</div>' : '';
  var acoes = vgAcoes(i, st, ehChamada);

  return '<div class="'+cls+'">'+
    '<div class="vg-t"><a href="'+vgEsc(i.url)+'" target="_blank" rel="noopener">'+vgEsc(i.titulo)+'</a></div>'+
    '<div class="vg-inst">'+vgEsc(subtitulo)+(i.link_e_da_lista?' · <i>link da lista</i>':'')+'</div>'+
    '<div class="vg-tags">'+tags.join("")+'</div>'+
    pergunta +
    (acoes ? '<div class="vg-acoes">'+acoes+'</div>' : '')+
    vgLinhaDaData(i, st) +
    vgFicha(i, st) +
    vgPorque(i, st, r, ehChamada) +
  '</div>';
}

/* A lista das enviadas e plana, e nao por bloco: o item do historico nao tem
   `bloco` nem `forma`, e a pergunta aqui e "a que me candidatei", nao "de que
   tipo e". Quando falta alguma, a tela diz por que. */
function vgListaEnviadas(env){
  var h = "";
  if(env.lista.length){
    h += '<div class="vg-bloco"><h3>Candidaturas e submissões<span>'+env.lista.length+'</span></h3>'+
         env.lista.map(vgCard).join("") + '</div>';
  } else if(!env.total){
    h += '<div class="vg-vazio"><b>Nenhuma enviada ainda.</b>Depois de se candidatar, toque em '+
         '“Me candidatei” no cartão: ele vem para cá e fica, mesmo depois que o prazo passar.</div>';
  }
  return h + vgNotaFalta(env, "enviada");
}
/* Decisao sua que a tela nao consegue mostrar e contada, e nunca escondida. */
function vgNotaFalta(t, nome){
  var falta = t.total - t.lista.length;
  if(!falta) return "";
  return '<div class="vg-nota">' + (VG_HIST.estado === "buscando" ? "Carregando o histórico…"
      : falta + " " + nome + (falta === 1 ? " não aparece" : "s não aparecem") + " aqui: " +
        (VG_HIST.estado === "falhou" ? "o histórico não carregou." : "a vaga já saiu da coleta e do histórico.")) +
      '</div>';
}
/* As vencidas do filtro aberto, num bloco so delas: a do historico antigo nao
   tem `bloco` nem `forma`, e cairia fora de todos os grupos. */
function vgBlocoVencidas(lista, titulo){
  if(!lista.length) return "";
  return '<div class="vg-bloco"><h3>'+titulo+'<span>'+lista.length+'</span></h3>'+
         lista.map(vgCard).join("") + '</div>';
}

function vgRender(){
  var alvo = document.getElementById("view-vagas");
  if(!alvo) return;
  /* O historico so e buscado com o filtro aberto — ver vgCarregarHistorico. */
  var comHist = VG_FILTROS_COM_HISTORICO.indexOf(VG_FILTRO) >= 0;
  if(comHist && VG_HIST.estado === "nunca")
    vgCarregarHistorico().then(function(m){
      if(m && VG_FILTROS_COM_HISTORICO.indexOf(VG_FILTRO) >= 0) vgRender(); });
  var itens = (VG_VAGAS.itens||[]).concat(VG_CHAMADAS.itens||[]);
  var env = vgEnviadas();
  var doFiltro = {sim:[VG_ST.SIM], nao:[VG_ST.NAO, VG_ST.DES], arquivadas:[VG_ST.ARQ]}[VG_FILTRO];
  var tri = doFiltro ? vgTriadas(doFiltro) : null;
  /* No filtro de decisao, as vivas ficam na ordem da coleta, e as vencidas vao a
     parte. Nos outros, so as vivas. */
  var vencidas = tri ? tri.lista.filter(vgVencida) : [];
  var vivasNoFiltro = itens.filter(function(i){ return !vgVencida(i) && vgVisivel(i); });
  var mostrar = VG_FILTRO === "enviadas" ? env.lista : vivasNoFiltro.concat(vencidas);
  itens = itens.filter(function(i){ return !vgVencida(i); });
  var nUrg = itens.filter(function(i){return i.urgente && vgEmAberto(vgEstado(i.id));}).length;
  var nNovo = itens.filter(function(i){return i.novo && vgEstado(i.id)===VG_ST.NOVO;}).length;
  /* Pela triagem, e nao pela lista: a marcada que venceu ainda espera resposta. */
  var nSim = vgTriadas([VG_ST.SIM]).total;
  var quando = [VG_VAGAS._gerado_em, VG_CHAMADAS._gerado_em].filter(Boolean).sort().pop() || "";

  var h = '<div class="vg-topo">'+
    '<span class="vg-titulo">Vagas</span>'+
    '<span class="vg-resumo">'+mostrar.length+' na lista'+
      (nUrg?' · '+nUrg+' urgente'+(nUrg===1?'':'s'):'')+
      (nSim?' · '+nSim+' marcada'+(nSim===1?'':'s'):'')+'</span>'+
    '<span class="vg-atualizado">coletado em '+vgEsc(quando.slice(0,10)||"—")+'</span>'+
  '</div>';
  var nRev = itens.filter(function(i){
    return i.veredicto==="revisar" && vgEmAberto(vgEstado(i.id)); }).length;
  var fs = [["abertas","Em aberto"],["novas","Novas ("+nNovo+")"],
            ["revisar","Revisar ("+nRev+")"],
            ["sim","Vou me candidatar ("+nSim+")"],["enviadas","Enviadas ("+env.total+")"],
            ["nao","Descartadas"],["arquivadas","Arquivadas"],["tudo","Tudo"]];
  h += '<div class="vg-filtros">' + fs.map(function(f){
    return '<button class="'+(VG_FILTRO===f[0]?"on":"")+'" onclick="VG_FILTRO=\''+f[0]+'\';vgRender()">'+f[1]+'</button>';
  }).join("") + '</div>';

  if(VG_FILTRO === "enviadas"){
    h += vgListaEnviadas(env);
  } else if(!itens.length && !mostrar.length && !(tri && tri.total)){
    h += '<div class="vg-vazio"><b>Nada coletado ainda.</b>'+
         'O Actions roda toda segunda às 8h e grava <code>dados/vagas.json</code> e '+
         '<code>dados/chamadas.json</code>.<br>Este painel enche sozinho na primeira rodada.</div>';
  } else if(!mostrar.length && !(tri && tri.total)){
    h += '<div class="vg-vazio"><b>Nada neste filtro.</b>Toque em “Tudo” para ver a lista inteira.</div>';
  } else {
    if(VG_FILTRO === "sim") h += vgBlocoVencidas(vencidas, "O prazo passou: falta responder");
    VG_ORDEM.forEach(function(g){
      var doGrupo = vivasNoFiltro.filter(function(i){return vgGrupo(i)===g;});
      if(!doGrupo.length) return;
      h += '<div class="vg-bloco"><h3>'+VG_GRUPOS[g]+'<span>'+doGrupo.length+'</span></h3>'+
           doGrupo.map(vgCard).join("") + '</div>';
    });
    if(tri){
      if(VG_FILTRO !== "sim") h += vgBlocoVencidas(vencidas, "Prazo encerrado");
      h += vgNotaFalta(tri, {sim:"marcada", nao:"descartada", arquivadas:"arquivada"}[VG_FILTRO]);
    }
  }
  alvo.innerHTML = h;
}
function vgAbrir(){
  var pronto = vgCarregar();
  vgRender();
  pronto.then(function(mudou){ if(mudou) vgRender(); });
}
function renderBackupAviso(){
  var el=document.getElementById("backup-aviso"); if(!el) return;
  var u=LS("cron:ultimo-backup", null);
  if(!u){ el.textContent="Voc\u00ea ainda n\u00e3o exportou nenhum backup."; el.className="backup-aviso velho"; return; }
  var dias=-diasAte(u);
  el.textContent = dias<=0 ? "Backup exportado hoje." : "\u00daltimo backup h\u00e1 "+dias+" dia"+(dias===1?"":"s")+".";
  el.className = "backup-aviso"+(dias>30?" velho":"");
}

/* ==================== AVISOS — o botao (Fase 8) ====================
   Um botao so, que liga e desliga, e que diz sempre em que estado esta. Ele
   nao aparece quando o aparelho nao suporta (numa aba comum do iOS o
   PushManager nem existe) nem quando as chaves nao foram preenchidas. */
/* O Hoje DIZ quando os avisos pararam (ver curarInscricao, no 10-nucleo.js).
   Um toque religa — e o toque e obrigatorio: no iPhone, inscrever pede gesto. */
function renderAvisosPerdidos(){
  if(!AVISOS_PERDIDOS) return "";
  return '<div class="avisos-perdidos"><b>Os avisos pararam neste aparelho.</b>' +
    '<span>O navegador descartou a inscri\u00e7\u00e3o. Um toque religa.</span>' +
    '<button class="avisos" onclick="religarAvisos()">Religar os avisos</button></div>';
}
function religarAvisos(){
  inscreverAvisos().then(function(){ AVISOS_PERDIDOS = false; }, function(e){
    alert("N\u00e3o deu certo: " + ((e && e.message) || e));
  }).then(function(){ renderHoje(); renderAvisos(); });
}
function renderAvisos(){
  var b = document.getElementById("btn-avisos");
  var nota = document.getElementById("avisos-estado");
  if(!b) return;
  if(!temPush() || !avisosConfigurados()){
    b.hidden = true;
    if(nota) nota.textContent = !avisosConfigurados()
      ? "Avisos ainda nao configurados neste Cronograma."
      : "Este aparelho nao aceita avisos. No iPhone, adicione o app \u00e0 Tela de In\u00edcio.";
    return;
  }
  b.hidden = false;
  b.className = "avisos";
  if(Notification.permission === "denied"){
    b.className = "avisos bloqueado";
    b.textContent = "avisos bloqueados nos Ajustes do aparelho";
    b.disabled = true;
    return;
  }
  b.disabled = false;
  inscricaoAtual().then(function(sub){
    if(sub){ b.className = "avisos ligado"; b.textContent = "\u2713 avisos ligados neste aparelho"; }
    else   { b.textContent = "Avisar neste aparelho"; }
  });
}
function alternarAvisos(){
  var b = document.getElementById("btn-avisos");
  var nota = document.getElementById("avisos-estado");
  var diz = function(m){ if(nota) nota.textContent = m; };
  if(Notification.permission === "denied"){
    diz("Libere as notifica\u00e7\u00f5es nos Ajustes do aparelho, para o Cronograma."); return;
  }
  if(b) b.disabled = true;
  inscricaoAtual().then(function(jaTem){
    if(jaTem) return desinscreverAvisos().then(function(){ diz("Avisos desligados neste aparelho."); });
    return inscreverAvisos().then(function(){ diz("Pronto. Os avisos chegam neste aparelho."); });
  }).catch(function(e){
    diz("N\u00e3o deu certo: " + ((e && e.message) || e));
  }).then(function(){
    if(b) b.disabled = false;
    renderAvisos();
  });
}
