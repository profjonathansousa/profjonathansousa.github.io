/* CRONOGRAMA — 15-sync.js
   Fase 9A: a camada de estado compartilhado online. UMA infraestrutura de
   sincronização, que os painéis passarão a usar — e não uma sincronização por
   painel. Ver README, "Fase 9 — Estado compartilhado online".

   QUANDO ESTE ARQUIVO NASCEU ELE NÃO LIGAVA NADA: a Fase 9A entregou a
   infraestrutura, e 9B em diante conectou um domínio de cada vez, pelo
   assinarDominio(). O caminho toques -> GitHub -> estado.json foi a verdade
   operacional até a 9G, que o desligou dos dois lados; hoje é este arquivo que
   sincroniza o aplicativo, e o estado.json ficou sendo só o artefato do
   pipeline.

   E ESTÁ DESLIGADO POR PADRÃO. Sem cron:sync-ligado, iniciar() devolve na
   primeira linha: entrar na conta é uma decisão, não um efeito colateral de
   atualizar. Desde 27/12/2026 o aparelho que está fora diz isso no topo da tela e
   guarda na fila o que se decide nele, para subir quando entrar. Ver "FORA DA
   CONTA", abaixo.

   Carrega depois de 10-nucleo.js — de onde vêm LS, save, ymd, aparelhoId e o
   instanteDoToque — e antes de 20-regras.js. NÃO tem código de topo: quem
   inicia é o 40-app.js, como todo o resto. */

/* Estado do módulo. Tudo começa desligado e vazio: um aparelho que nunca
   entrou é indistinguível de um que não tem rede. */
var SYNC_CLI         = null;   /* cliente do SDK, ou null */
var SYNC_CANAL       = null;   /* canal Realtime, ou null */
var SYNC_DONO        = null;   /* uuid do usuário autenticado */
var SYNC_APLICADORES = {};     /* dominio -> function(linha) -> [nomes de render] */
var SYNC_APLICADOR_REG = null; /* function(linha do cron_registro) -> [renders] */
var SYNC_PEDIDOS     = {};     /* nomes de render acumulados */
var SYNC_TIMER       = null;
var SYNC_DRENANDO    = false;
var SYNC_SITUACAO    = "desligado";  /* desligado|conectando|sem-dono|pronto|offline|erro */
var SYNC_ULTIMO_ERRO = "";
var SYNC_ESPERANDO_FOCO = false;
var SYNC_FORA        = "";     /* "" | "sessao" | "dono": ver SYNC.foraDaConta() */
var SYNC_ABRINDO     = true;   /* ate o 40-app.js acabar o que grava sozinho: ver SYNC.guarda() */
var SYNC_INICIANDO   = 0;      /* quando comecou o iniciar() em curso; 0 = nenhum */

var SYNC = {};

/* ==================== ARMAZENAMENTO LOCAL ====================
   Três chaves, e cada uma tem um papel que as outras não têm:

     cron:sync-fila   — o que este aparelho decidiu e ainda não foi persistido.
                        É a garantia de que uma alteração feita sem rede não se
                        perde. Só sai daqui depois de confirmada.
     cron:sync-cache  — a última verdade conhecida, item a item, com o `em` de
                        cada uma. É contra ele que o relógio decide, e é o que
                        permite abrir offline mostrando o que se sabia.
     cron:sync-marca  — até onde as entregas já chegaram (um servidor_em). É o
                        ponto de partida do catch-up.

   NENHUMA DELAS É ESTADO DE DOMÍNIO. O cache guarda o que veio do servidor; o
   estado que a tela desenha continua morando onde sempre morou (cron:pipeline,
   cron:metas:..., etc.). Quem faz a ponte entre os dois é o aplicador de cada
   domínio, e ele só existe a partir da Fase 9B. */
function syncFila(){ var v = LS(SYNC_FILA_KEY, []); return (v && v.forEach) ? v : []; }
function syncSalvarFila(f){ save(SYNC_FILA_KEY, f); }
function syncCache(){ var v = LS(SYNC_CACHE_KEY, {}); return (v && typeof v === "object") ? v : {}; }
function syncSalvarCache(c){ save(SYNC_CACHE_KEY, c); }
function syncMarca(){ return LS(SYNC_MARCA_KEY, "") || ""; }
function syncSalvarMarca(m){ if(m && m > syncMarca()) save(SYNC_MARCA_KEY, m); }
function syncMarcaReg(){ return LS(SYNC_MARCA_REG_KEY, "") || ""; }
function syncSalvarMarcaReg(m){ if(m && m > syncMarcaReg()) save(SYNC_MARCA_REG_KEY, m); }

/* O ␟ é o mesmo separador do chaveTitulo() no 10-nucleo.js, e pela mesma razão:
   não aparece em id nenhum, então a chave composta nunca é ambígua. */
SYNC.chave = function(dominio, chave){ return dominio + "␟" + chave; };

SYNC.dominioValido = function(d){ return SINCRONIA.DOMINIOS.indexOf(d) >= 0; };

/* ==================== O RELÓGIO ====================
   A regra inteira da Fase 9, numa função. Vale a pena ela ser UMA:

     · mais novo manda;
     · empate fica como está;
     · mais antigo é ignorado.

   Até aqui essa regra vivia reescrita em oito lugares do buscarEstado(), cada
   um com o seu `if((x.em||"") >= r.quando) return;`. Um deles com o comparador
   trocado passaria meses despercebido. Agora há um comparador só — e o
   servidor guarda o mesmo invariante, no gatilho cron_estado_relogio.

   COMPARAÇÃO DE TEXTO, e não de Date: os dois lados são ISO-8601 em UTC, que é
   ordenável lexicograficamente. Sem parse, sem fuso, sem NaN. */
SYNC.venceRemoto = function(emLocal, emRemoto){
  if(!emRemoto) return false;             /* sem instante não vence nada */
  return String(emRemoto) > String(emLocal || "");
};

/* Toque meu não desce. "Receber não é tocar" já era regra do buscarEstado(); o
   Realtime a torna mais urgente, porque a volta agora fecha em milissegundos e
   um eco vira laço, não incômodo.

   DUAS CAMADAS, de propósito. Esta é a primeira e é explícita. A segunda é o
   próprio relógio: a escrita otimista já gravou o mesmo `em` no cache, então o
   eco também não seria mais novo. Uma protege quando a outra falha — se o
   aparelho perder o cron:aparelho, o relógio ainda segura. */
SYNC.ecoProprio = function(linha){
  try{ return !!(linha && linha.aparelho && linha.aparelho === aparelhoId()); }
  catch(e){ return false; }
};

/* ==================== A DESCIDA ====================
   O único caminho pelo qual estado externo entra neste aparelho. Devolve
   sempre {aplicou, motivo} — nunca lança —, porque ele roda dentro de um
   ouvinte de WebSocket, e exceção ali derruba o canal em silêncio.

   A ORDEM DOS SEIS PASSOS É A CORREÇÃO. Em particular, a marca de entrega
   avança ANTES das recusas de eco e de relógio: uma linha recusada por ser
   minha, ou por ser velha, foi ENTREGUE do mesmo jeito. Se a marca só
   avançasse no caminho feliz, ela ficaria para trás e o catch-up rebuscaria
   para sempre o mesmo trecho. */
SYNC.aplicarRemoto = function(linha){
  if(!linha || !linha.dominio || !linha.chave) return {aplicou:false, motivo:"linha sem endereço"};

  /* 1. É minha? O filtro do Realtime e a RLS já garantem, mas confiar em um
        filtro remoto para decidir o que entra no armazenamento local seria
        confiar em quem está do outro lado do cabo. */
  if(SYNC_DONO && linha.dono && linha.dono !== SYNC_DONO) return {aplicou:false, motivo:"dono alheio"};
  if(!SYNC.dominioValido(linha.dominio)) return {aplicou:false, motivo:"domínio desconhecido"};

  /* 2. A entrega chegou, seja qual for o destino dela. */
  syncSalvarMarca(linha.servidor_em);

  /* 3. Eco do próprio aparelho. */
  if(SYNC.ecoProprio(linha)) return {aplicou:false, motivo:"eco do próprio aparelho"};

  /* 4. O relógio. */
  var k = SYNC.chave(linha.dominio, linha.chave);
  var cache = syncCache(), atual = cache[k];
  if(atual && !SYNC.venceRemoto(atual.em, linha.em)) return {aplicou:false, motivo:"não é mais novo"};

  /* 5. O cache passa a conhecer. A lápide é GUARDADA, não apagada: ausência não
        é desconhecimento, e um aparelho que só reabre daqui a um mês precisa
        saber que aquilo foi apagado — senão ele o recria na subida seguinte. */
  cache[k] = {valor: linha.valor || {}, del: !!linha.del,
              em: linha.em, aparelho: linha.aparelho || ""};
  syncSalvarCache(cache);

  /* 6. O domínio, se já tiver dono. Até a Fase 9B nenhum tem: a linha fica no
        cache esperando quem a consuma, e a tela não se mexe. O aplicador NÃO
        enfileira toque e NÃO reescreve online — receber não é tocar. */
  var aplicador = SYNC_APLICADORES[linha.dominio];
  if(aplicador){
    try{
      var renders = aplicador(linha) || [];
      if(renders.length) SYNC.pedirRender(renders);
    }catch(e){
      try{ console.error("sync: aplicador de " + linha.dominio + " falhou:", e); }catch(e2){}
      return {aplicou:false, motivo:"aplicador falhou"};
    }
  }
  return {aplicou:true, motivo:""};
};

/* Como um domínio entra na Fase 9B em diante. A função recebe a linha e devolve
   a lista de renders que a mudança exige — é assim que uma alteração em Trilhos
   pode pedir renderTrilhos() E renderHoje(), que é o cruzamento entre painéis
   que a Fase 9 promete. */
SYNC.assinarDominio = function(dominio, fn){
  if(!SYNC.dominioValido(dominio)) throw new Error("domínio desconhecido: " + dominio);
  SYNC_APLICADORES[dominio] = fn;
};

/* ==================== A SUBIDA ====================
   A FILA ANTES DA REDE, SEMPRE. Grava-se primeiro, tenta-se depois. É o que
   torna "offline" indistinguível de "online" do ponto de vista de quem usa: a
   decisão está guardada no instante em que foi tomada, e a rede é problema do
   aplicativo.

   O INSTANTE VEM DO instanteDoToque(), o mesmo relógio monotônico dos toques.
   Não é conveniência: é o que permite à Fase 9F comparar os dois caminhos item
   a item. Dois relógios diferentes tornariam a comparação sem sentido. */
SYNC.salvarAlteracao = function(dominio, chave, valor, opts){
  opts = opts || {};
  if(!SYNC.dominioValido(dominio)) throw new Error("domínio desconhecido: " + dominio);
  if(chave === undefined || chave === null || chave === "") throw new Error("alteração sem chave");

  var em = opts.em || new Date(instanteDoToque(opts.quando)).toISOString();
  var item = {
    id: em.replace(/[:.]/g, "-") + "-" + aparelhoId() + "-" + dominio,
    dominio: dominio,
    chave: String(chave),
    valor: valor || {},
    del: !!opts.del,
    em: em,
    aparelho: aparelhoId(),
    expira_em: opts.expira_em || null
  };
  if(opts.fato) item.fato = true;       /* ver drenarFila */

  /* Cache otimista: quem decidiu vê a própria decisão na hora, e o relógio já
     passa a recusar qualquer eco dela. */
  var cache = syncCache();
  cache[SYNC.chave(dominio, item.chave)] =
    {valor:item.valor, del:item.del, em:em, aparelho:item.aparelho};
  syncSalvarCache(cache);

  syncEnfileirar(item);
  return item;
};

/* UMA FILA, e por isso um lugar só onde se entra nela. O estado corrente e o
   registro datado vão para tabelas diferentes, mas a garantia de que uma
   decisão tomada sem rede não se perde é a MESMA garantia — e duas
   implementações dela seriam duas, das quais só uma estaria testada. */
function syncEnfileirar(item){
  var fila = syncFila();
  fila.push(item);
  /* O que passa do teto não é descartado — mesmo desenho do teto que a fila
     de toques tinha, antes de ela sair na 9G-2. */
  if(fila.length > SINCRONIA.FILA_TETO){
    var sobra = fila.slice(0, fila.length - SINCRONIA.FILA_TETO);
    fila = fila.slice(-SINCRONIA.FILA_TETO);
    save("cron:sync-fila-excedente", (LS("cron:sync-fila-excedente", []) || []).concat(sobra));
  }
  syncSalvarFila(fila);
  SYNC.agendarDrenagem();
  return item;
}

/* AGENDAR, E NAO DRENAR NA HORA. Duas razões:

   · marcar dez itens seguidos tem de ser UMA subida, não dez — é o mesmo
     motivo do agendarEnvio() dos toques, e a mesma forma: um agendamento novo
     adia o anterior;
   · drenar de dentro do salvarAlteracao() deixava uma promessa solta que
     ninguém aguardava, e quem chamasse drenarFila() logo depois pegava a trava
     SYNC_DRENANDO levantada e recebia "já drenando" — sem ter drenado. Uma
     corrida silenciosa entre a decisão e o envio dela. */
var SYNC_DRENAGEM_TIMER = null;
SYNC.agendarDrenagem = function(){
  try{
    if(SYNC_DRENAGEM_TIMER) clearTimeout(SYNC_DRENAGEM_TIMER);
    SYNC_DRENAGEM_TIMER = setTimeout(function(){
      SYNC_DRENAGEM_TIMER = null;
      SYNC.drenarFila();
    }, SINCRONIA.DRENAGEM_ESPERA);
  }catch(e){ SYNC.drenarFila(); }
};

/* Um upsert por item pendente, em ordem, parando na primeira falha — o que não
   subiu continua na fila, na ordem em que aconteceu.

   CORTA POR ID, NUNCA POR POSIÇÃO. É a lição que a fila de toques já aprendeu
   (era a licao do enviarToques, que saiu na 9G-2): cortar os N primeiros supõe que a fila
   não mudou durante o envio, e ela muda — outra aba, um toque novo no meio.

   RECUSA DO RELÓGIO NÃO É FALHA. Se o servidor já tem valor mais novo, o
   gatilho descarta o nosso e devolve sucesso sem linha. Está certo: a nossa
   alteração perdeu por ser mais velha, que é a regra. Ela sai da fila.

   FATO NÃO É DECISÃO (28/12/2026). "O app foi aberto hoje" não disputa com nada do
   servidor, e por isso não espera a leitura: `soFatos` manda só eles, na frente (ver
   iniciar). Quem abre o app só para apagar o cartão da tela bloqueada fecha em
   segundos. Na drenagem comum eles vão no FIM, e um fato que não suba não segura as
   suas decisões nem diz que a conexão caiu. */
SYNC.drenarFila = function(soFatos){
  if(SYNC_DRENANDO) return Promise.resolve({enviados:0, motivo:"já drenando"});
  var fila = syncFila(), fatos = fila.filter(function(it){ return it.fato; });
  fila = soFatos ? fatos : fila.filter(function(it){ return !it.fato; }).concat(fatos);
  if(!fila.length) return Promise.resolve({enviados:0, motivo:"fila vazia"});
  if(!SYNC.pronto()) return Promise.resolve({enviados:0, motivo:"sem sessão: a fila espera"});

  SYNC_DRENANDO = true;
  var subiram = [], falha = null;
  var cadeia = Promise.resolve();
  fila.forEach(function(it){
    cadeia = cadeia.then(function(){
      if(falha) return;
      return SYNC.persistir(it).then(function(r){
        if(r && r.ok) subiram.push(it.id); else if(!it.fato) falha = r || {erro:"desconhecido"};
      });
    });
  });

  /* O DESENHO QUE ESPERAVA A SUBIDA (27/12/2026). O podeRenderizar() adia enquanto a
     fila sobe, e quem retomava era o campo perder o foco: sem ninguem escrevendo, a
     mudanca chegava e a tela ficava velha. Sobe mais quem entra com coisas na fila. */
  var terminar = function(){
    SYNC_DRENANDO = false;
    if(Object.keys(SYNC_PEDIDOS).length) SYNC.pedirRender([]);
  };
  return cadeia.then(function(){
    if(subiram.length){
      var vistos = {};
      subiram.forEach(function(id){ vistos[id] = 1; });
      syncSalvarFila(syncFila().filter(function(x){ return !vistos[x.id]; }));
    }
    terminar();
    if(falha){
      SYNC_SITUACAO = "offline";
      SYNC_ULTIMO_ERRO = String((falha && falha.erro) || "");
    }
    return {enviados:subiram.length, falha:falha};
  }, function(e){
    terminar();
    SYNC_SITUACAO = "offline";
    SYNC_ULTIMO_ERRO = String((e && e.message) || e);
    return {enviados:subiram.length, falha:{erro:SYNC_ULTIMO_ERRO}};
  });
};

SYNC.persistir = function(it){
  if(!SYNC.pronto()) return Promise.resolve({ok:false, erro:"sem sessão"});
  if(it && it.tabela === "registro") return SYNC.persistirRegistro(it);
  return SYNC_CLI.from(SINCRONIA.TABELA).upsert({
    dono: SYNC_DONO, dominio: it.dominio, chave: it.chave,
    valor: it.valor, del: it.del, em: it.em,
    aparelho: it.aparelho, expira_em: it.expira_em || null
  }, {onConflict: "dono,dominio,chave"}).then(function(r){
    if(r && r.error) return {ok:false, erro:r.error.message || String(r.error)};
    return {ok:true};
  }, function(e){
    return {ok:false, erro:String((e && e.message) || e)};
  });
};

/* ==================== A LEITURA ====================
   Página a página, porque uma conta com anos de uso não cabe num pedido só. */
SYNC.carregarEstado = function(dominios){
  if(!SYNC.pronto()) return Promise.resolve({lidas:0, motivo:"sem sessão"});
  var alvo = (dominios && dominios.length) ? dominios : SINCRONIA.DOMINIOS;
  var lidas = 0, aplicadas = 0;
  var pagina = function(de){
    var q = SYNC_CLI.from(SINCRONIA.TABELA).select("*")
      .eq("dono", SYNC_DONO).in("dominio", alvo)
      .order("servidor_em", {ascending:true})
      .range(de, de + SINCRONIA.LOTE - 1);
    return q.then(function(r){
      if(r && r.error) throw new Error(r.error.message || String(r.error));
      var linhas = (r && r.data) || [];
      linhas.forEach(function(l){ lidas++; if(SYNC.aplicarRemoto(l).aplicou) aplicadas++; });
      if(linhas.length === SINCRONIA.LOTE) return pagina(de + SINCRONIA.LOTE);
      return null;
    });
  };
  return pagina(0).then(function(){
    return {lidas:lidas, aplicadas:aplicadas};
  }, function(e){
    SYNC_SITUACAO = "offline";
    SYNC_ULTIMO_ERRO = String((e && e.message) || e);
    return {lidas:lidas, aplicadas:aplicadas, erro:SYNC_ULTIMO_ERRO};
  });
};

/* O DELTA, e por que ele existe. Nunca se deve confiar só no Realtime para não
   perder evento: no iPhone, o Safari mata o WebSocket assim que o app vai para
   segundo plano, e o caso NORMAL ali não é "recebe o evento" — é "reconecta e
   descobre o que perdeu". O delta é o caminho principal, não o remendo.

   A SOBREPOSIÇÃO NÃO É PARANOIA. A marca é um servidor_em, mas ordem de COMMIT
   não é ordem de servidor_em: uma transação que começou antes e terminou depois
   pode ter servidor_em menor do que uma já lida, e cairia no buraco entre duas
   leituras. Reler alguns segundos a mais fecha o buraco, e reler não custa
   nada — aplicarRemoto é idempotente, o relógio recusa o que já foi aplicado. */
SYNC.buscarDelta = function(){
  if(!SYNC.pronto()) return Promise.resolve({lidas:0, motivo:"sem sessão"});
  var marca = syncMarca();
  if(!marca) return SYNC.carregarEstado();
  var desde = new Date(new Date(marca).getTime() - SINCRONIA.SOBREPOSICAO).toISOString();
  var lidas = 0, aplicadas = 0;
  return SYNC_CLI.from(SINCRONIA.TABELA).select("*")
    .eq("dono", SYNC_DONO).gte("servidor_em", desde)
    .order("servidor_em", {ascending:true})
    .then(function(r){
      if(r && r.error) throw new Error(r.error.message || String(r.error));
      ((r && r.data) || []).forEach(function(l){
        lidas++; if(SYNC.aplicarRemoto(l).aplicou) aplicadas++;
      });
      return {lidas:lidas, aplicadas:aplicadas, desde:desde};
    }, function(e){
      SYNC_SITUACAO = "offline";
      SYNC_ULTIMO_ERRO = String((e && e.message) || e);
      return {lidas:lidas, aplicadas:aplicadas, erro:SYNC_ULTIMO_ERRO};
    });
};

/* ==================== O REGISTRO DATADO (Fase 9D.3) ====================
   Segunda tabela, e não um domínio a mais — porque o registro NÃO É ESTADO
   CORRENTE. Não existe "vence o mais recente" para ele: cada linha vale por si
   e a lista só cresce. Por isso ele não passa pelo relógio, não passa pelo
   cache e não tem lápide: as três coisas existem para decidir entre versões do
   MESMO fato, e aqui não há versões. Fechar a mesma etapa duas vezes são dois
   fatos, e os dois ficam.

   O QUE ELE COMPARTILHA COM O ESTADO, de propósito: a MESMA fila, a mesma
   drenagem, o mesmo corte por id e o mesmo teto. Uma decisão tomada sem rede
   tem de sobreviver do mesmo jeito nos dois casos, e duas filas seriam dois
   mecanismos de offline — o segundo sendo o que ninguém exercita.

   A CHAVE É O ID DO TOQUE, o mesmo que o caminho do GitHub grava em `tid`
   quando recebe pelo `historico`. É isso, e só isso, que faz os dois caminhos
   conviverem até a Fase 9G sem duplicar linha: o que desceu por aqui já está
   visto quando o estado.json trouxer o mesmo toque, e vice-versa. */
SYNC.assinarRegistro = function(fn){ SYNC_APLICADOR_REG = fn; };

/* A subida. Recebe a MESMA linha que o logar() acabou de gravar em
   cron:registro — uma fonte, três consumidores agora (o armazenamento, o toque
   e a tabela) — e o id do toque que a acompanha. */
SYNC.registrar = function(linha, opts){
  opts = opts || {};
  if(!linha || !linha.subId) throw new Error("registro sem subitem");
  if(!opts.id) throw new Error("registro sem id de toque");
  var item = {
    id: String(opts.id),
    tabela: "registro",
    d: linha.d,
    pid: linha.pid, proj_id: linha.projId, sub_id: linha.subId,
    proj_t: linha.projT || "", sub_t: linha.subT || "",
    de: (linha.de === undefined || linha.de === null) ? null : linha.de,
    para: linha.para,
    vida: linha.vida || "ativo",
    /* O MOTIVO VIAJA, e só por aqui. O semMotivo() do caminho do GitHub existe
       porque AQUELE repositório é público e nunca podado — a razão é do
       repositório, não do registro. Esta base é privada e a coluna foi feita
       para isto (ver sql/cron_estado.sql). Não mandá-lo custaria informação: o
       caminho legado ao menos avisa que existe um motivo do outro lado, e o
       online, sem a coluna, avisaria menos do que o legado. */
    motivo: linha.motivo || "",
    aparelho: aparelhoId()
  };
  syncEnfileirar(item);
  return item;
};

/* ON CONFLICT DO NOTHING, e não um upsert de verdade. Duas razões, e as duas
   são de correção:
     · a tabela dá ao aplicativo `select, insert` e mais nada (ver o grant no
       sql/cron_estado.sql). Um upsert que caísse no UPDATE seria negado;
     · linha de histórico não se reescreve. Reenviar a mesma, depois de uma
       drenagem que caiu no meio, tem de ser silêncio — e não erro, senão a
       fila trava para sempre no mesmo item. */
SYNC.persistirRegistro = function(it){
  return SYNC_CLI.from(SINCRONIA.TABELA_REGISTRO).upsert({
    id: it.id, dono: SYNC_DONO, d: it.d,
    pid: it.pid, proj_id: it.proj_id, sub_id: it.sub_id,
    proj_t: it.proj_t, sub_t: it.sub_t,
    de: it.de, para: it.para, vida: it.vida,
    motivo: it.motivo, aparelho: it.aparelho
  }, {onConflict:"dono,id", ignoreDuplicates:true}).then(function(r){
    if(r && r.error) return {ok:false, erro:r.error.message || String(r.error)};
    return {ok:true};
  }, function(e){
    return {ok:false, erro:String((e && e.message) || e)};
  });
};

/* A descida. Mesma forma do aplicarRemoto e pela mesma razão — roda dentro de
   um ouvinte de WebSocket e não pode lançar —, mas com três passos a menos: não
   há relógio a consultar nem cache a atualizar, e a lápide não existe.

   A MARCA AVANÇA ANTES DA RECUSA DE ECO, exatamente como lá: uma linha
   recusada por ser minha foi ENTREGUE do mesmo jeito, e uma marca que não
   avançasse deixaria o catch-up rebuscando o mesmo trecho para sempre. */
SYNC.aplicarRegistroRemoto = function(linha){
  if(!linha || !linha.id) return {aplicou:false, motivo:"linha sem id"};
  if(SYNC_DONO && linha.dono && linha.dono !== SYNC_DONO) return {aplicou:false, motivo:"dono alheio"};

  syncSalvarMarcaReg(linha.servidor_em);

  /* TOQUE MEU NÃO DESCE NUNCA — a regra que o caminho do GitHub já tinha, aqui
     pela mesma razão: quem escreveu a linha já a tem em cron:registro, por
     construção do logar(). A dedupe por id no aplicador segura o resto; esta é
     a primeira das duas camadas, como no estado. */
  if(SYNC.ecoProprio(linha)) return {aplicou:false, motivo:"eco do próprio aparelho"};

  if(!SYNC_APLICADOR_REG) return {aplicou:false, motivo:"sem aplicador"};
  try{
    var renders = SYNC_APLICADOR_REG(linha) || [];
    if(!renders.length) return {aplicou:false, motivo:"já conhecida"};
    SYNC.pedirRender(renders);
    return {aplicou:true, motivo:""};
  }catch(e){
    try{ console.error("sync: aplicador do registro falhou:", e); }catch(e2){}
    return {aplicou:false, motivo:"aplicador falhou"};
  }
};

/* A leitura inicial, página a página — anos de histórico não cabem num pedido
   só, e este é justamente o domínio que mais cresce. */
SYNC.carregarRegistro = function(){
  if(!SYNC.pronto()) return Promise.resolve({lidas:0, motivo:"sem sessão"});
  var lidas = 0, aplicadas = 0;
  var pagina = function(de){
    return SYNC_CLI.from(SINCRONIA.TABELA_REGISTRO).select("*")
      .eq("dono", SYNC_DONO)
      .order("servidor_em", {ascending:true})
      .range(de, de + SINCRONIA.LOTE - 1)
      .then(function(r){
        if(r && r.error) throw new Error(r.error.message || String(r.error));
        var linhas = (r && r.data) || [];
        linhas.forEach(function(l){ lidas++; if(SYNC.aplicarRegistroRemoto(l).aplicou) aplicadas++; });
        if(linhas.length === SINCRONIA.LOTE) return pagina(de + SINCRONIA.LOTE);
        return null;
      });
  };
  return pagina(0).then(function(){
    return {lidas:lidas, aplicadas:aplicadas};
  }, function(e){
    SYNC_SITUACAO = "offline";
    SYNC_ULTIMO_ERRO = String((e && e.message) || e);
    return {lidas:lidas, aplicadas:aplicadas, erro:SYNC_ULTIMO_ERRO};
  });
};

/* O catch-up do registro, com a mesma sobreposição de 30s e pela mesma razão:
   ordem de commit não é ordem de servidor_em. Reler não custa — o aplicador
   reconhece pelo id o que já entrou. */
SYNC.buscarDeltaRegistro = function(){
  if(!SYNC.pronto()) return Promise.resolve({lidas:0, motivo:"sem sessão"});
  var marca = syncMarcaReg();
  if(!marca) return SYNC.carregarRegistro();
  var desde = new Date(new Date(marca).getTime() - SINCRONIA.SOBREPOSICAO).toISOString();
  var lidas = 0, aplicadas = 0;
  return SYNC_CLI.from(SINCRONIA.TABELA_REGISTRO).select("*")
    .eq("dono", SYNC_DONO).gte("servidor_em", desde)
    .order("servidor_em", {ascending:true})
    .then(function(r){
      if(r && r.error) throw new Error(r.error.message || String(r.error));
      ((r && r.data) || []).forEach(function(l){
        lidas++; if(SYNC.aplicarRegistroRemoto(l).aplicou) aplicadas++;
      });
      return {lidas:lidas, aplicadas:aplicadas, desde:desde};
    }, function(e){
      SYNC_SITUACAO = "offline";
      SYNC_ULTIMO_ERRO = String((e && e.message) || e);
      return {lidas:lidas, aplicadas:aplicadas, erro:SYNC_ULTIMO_ERRO};
    });
};

/* ============ A BASELINE DA ESTRUTURA (Fase 9G-0 B1) ============
   SO LEITURA, e a tabela nao da outra coisa ao app. Quem escreve a base e o
   publicador da estrutura, e essa assimetria e o que impede o aplicativo de
   forjar "o pipeline nunca mudou isso".

   GUARDA EM COPIA LOCAL porque o mesclarEntrada() roda no carregamento, antes
   de a sincronia conectar: a base tem de ja estar aqui quando ele perguntar. */
SYNC.carregarBase = function(){
  if(!SYNC.pronto()) return Promise.resolve({lidas:0, motivo:"sem sessão"});
  var lidas = 0, mapa = {};
  var pagina = function(de){
    return SYNC_CLI.from(SINCRONIA.TABELA_BASE).select("*")
      .eq("dono", SYNC_DONO)
      .order("chave", {ascending:true})
      .range(de, de + SINCRONIA.LOTE - 1)
      .then(function(r){
        if(r && r.error) throw new Error(r.error.message || String(r.error));
        var linhas = (r && r.data) || [];
        linhas.forEach(function(l){
          if(!l || !l.chave) return;
          lidas++;
          mapa[l.chave] = {tipo: l.tipo || "", valor: l.valor || {},
                           gerado_em: l.gerado_em || ""};
        });
        if(linhas.length === SINCRONIA.LOTE) return pagina(de + SINCRONIA.LOTE);
        return null;
      });
  };
  return pagina(0).then(function(){
    /* E SO GRAVA SE ESTE APARELHO JA APLICOU A PUBLICACAO QUE A BASE REGISTRA
       (30/10/2026). A base e a terceira via: "o que o pipeline publicou da
       ultima vez" — da ultima vez que ESTE aparelho recebeu. O
       --publicar-estrutura a grava no ato, e o entrada.json so chega depois do
       commit e do Pages. Copiada nessa janela, ela chegava ao merge seguinte
       IGUAL a entrada nova, e a regra concluia "o pipeline nao mexeu": medido no
       codigo de 30/10, o `t` e o `n` de peca existente paravam ali, e o `mes`
       pararia junto.

       Enquanto a base do servidor estiver a frente de cron:entrada-aplicada, a
       copia anterior fica, e a entrada nova e mesclada contra ela, que e a base
       certa. Aparelho que nunca aplicou entrada nao guarda base nenhuma: a
       primeira mesclagem dele e de duas vias, como deve ser. */
    var aplicada = Date.parse(LS("cron:entrada-aplicada", "") || "");
    var publicada = -Infinity;
    Object.keys(mapa).forEach(function(k){
      var g = Date.parse(mapa[k].gerado_em || "");
      if(g > publicada) publicada = g;
    });
    var aFrente = isNaN(aplicada) || publicada > aplicada;
    /* SO GRAVA SE VEIO ALGUMA COISA. Uma leitura que falhou no meio devolveria
       um mapa parcial, e um mapa parcial diz "o pipeline nunca publicou isto"
       sobre o que faltou — que e a mentira que esta fase existe para evitar. */
    if(lidas && !aFrente) save(BASE_ESTRUTURA_KEY, mapa);
    /* NAO REMESCLA AGORA, de proposito: o mesclarEntrada() ja rodou neste
       carregamento, e refaze-lo aqui repintaria os Trilhos no meio da sessao.
       A baseline entra no proximo carregamento, que e quando o merge pergunta. */
    return {lidas:lidas, guardada: !!(lidas && !aFrente)};
  }, function(e){
    SYNC_SITUACAO = "offline";
    SYNC_ULTIMO_ERRO = String((e && e.message) || e);
    return {lidas:lidas, erro:SYNC_ULTIMO_ERRO};
  });
};

/* ==================== REALTIME ==================== */
SYNC.assinarMudancas = function(){
  if(!SYNC.pronto()) return Promise.resolve({assinado:false, motivo:"sem sessão"});
  var anterior = SYNC_CANAL;
  SYNC_CANAL = null;
  try{ if(anterior) SYNC_CLI.removeChannel(anterior); }catch(e){}
  var canal = SYNC_CANAL = SYNC_CLI.channel("cron-estado-" + SYNC_DONO);
  canal
    .on("postgres_changes",
        {event:"*", schema:"public", table:SINCRONIA.TABELA, filter:"dono=eq." + SYNC_DONO},
        function(msg){
          /* DELETE não traz `new`. Não usamos DELETE (a lápide é uma coluna),
             mas a poda de rotina/dispensa usa — e ali o certo é ignorar: o item
             expirou de velho, não foi decidido por ninguém. */
          var l = msg && (msg.new || msg.record);
          if(!l) return;
          SYNC.aplicarRemoto(l);
        })
    /* Fase 9D.3: a segunda tabela entra no MESMO canal. Um canal por tabela
       seriam dois WebSockets a manter de pé, dois a cair no segundo plano do
       Safari e dois a reconectar — e nada a ganhar: o Realtime já entrega
       eventos de tabelas diferentes pelo mesmo. */
    .on("postgres_changes",
        {event:"*", schema:"public", table:SINCRONIA.TABELA_REGISTRO, filter:"dono=eq." + SYNC_DONO},
        function(msg){
          var l = msg && (msg.new || msg.record);
          if(!l) return;
          SYNC.aplicarRegistroRemoto(l);
        })
    .subscribe(function(status){
      /* SÓ O CANAL DE AGORA FALA (27/12/2026). Trocar de canal fecha o anterior, e o
         fechamento dele chegava aqui como se a rede tivesse caído: agendava outra
         reconexão, que trocava de canal de novo. Bastava voltar ao app uma vez para
         ele refazer a conexão a cada 5 segundos enquanto ficasse aberto. */
      if(canal !== SYNC_CANAL) return;
      if(status === "SUBSCRIBED"){
        SYNC_SITUACAO = "pronto";
        /* O BURACO ENTRE A LEITURA E A ASSINATURA. Entre carregarEstado() e o
           canal ficar de pé há uma janela em que uma mudança do outro aparelho
           não é nem lida nem recebida. Um delta logo após assinar a fecha. */
        SYNC.buscarDelta();
        SYNC.buscarDeltaRegistro();
      } else if(status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED"){
        SYNC_SITUACAO = "offline";
        SYNC.agendarReconexao();
      }
    });
  return Promise.resolve({assinado:true});
};

/* ==================== RECONEXÃO ====================
   A ordem importa e é esta:
     1. o canal de pé outra vez;
     2. o que se perdeu, pelo delta;
     3. o que este aparelho decidiu e ainda não subiu.
   Só então o aparelho está sincronizado. Drenar antes de buscar faria uma
   decisão local vencer, por acidente de ordem, uma decisão remota mais nova. */
var SYNC_RECONEXAO_TIMER = null;
var SYNC_ULTIMA_RECONEXAO = 0;
SYNC.reconectar = function(forcar){
  if(!SYNC.pronto()) return SYNC.recomecar();
  var agora = Date.now();
  if(!forcar && agora - SYNC_ULTIMA_RECONEXAO < 5000) return Promise.resolve({motivo:"recente"});
  SYNC_ULTIMA_RECONEXAO = agora;
  return SYNC.assinarMudancas()
    .then(function(){ return SYNC.buscarDelta(); })
    .then(function(d){ return SYNC.buscarDeltaRegistro().then(function(){ return d; }); })
    .then(function(d){
      return SYNC.drenarFila().then(function(f){
        if(!d.erro && !f.falha) SYNC_SITUACAO = "pronto";
        return {delta:d, fila:f};
      });
    });
};
/* O APP QUE ABRIU SEM REDE (27/12/2026). O iniciar() só rodava no carregamento: sem
   rede naquela hora, o aparelho ficava sem sincronia até ser reaberto, e no iPhone o
   app passa dias aberto. Agora a volta da rede, a volta ao app
   e um relógio de 30 segundos tentam de novo. Uma tentativa por vez, e a que passou de
   um minuto sem resposta não segura a seguinte. */
SYNC.recomecar = function(){
  if(!SYNC.ligado() || Date.now() - SYNC_INICIANDO < 60000) return Promise.resolve({motivo:"sem sessão"});
  return SYNC.iniciar().then(function(r){ SYNC.pedirRender(["renderConta"]); return r; });
};
SYNC.agendarReconexao = function(ms){
  try{
    if(SYNC_RECONEXAO_TIMER) clearTimeout(SYNC_RECONEXAO_TIMER);
    SYNC_RECONEXAO_TIMER = setTimeout(function(){
      SYNC_RECONEXAO_TIMER = null;
      SYNC.reconectar(true);
    }, ms || 5000);
  }catch(e){}
};

/* ==================== RENDER SEGURO ====================
   Uma mudança externa NÃO pode destruir o que se está fazendo. Metade da edição
   deste app é contenteditable com onblur (o título do projeto, o da meta, o do
   evento, o da prioridade): um renderTrilhos() disparado no meio de uma
   digitação troca o nó sob o cursor, e o onblur lê o texto que já não existe.

   Enquanto a descida era o buscarEstado(), isso não acontecia: ele só rodava no
   boot, no online e no visibilitychange. Com Realtime, passa a poder acontecer
   a qualquer segundo — e desde a 9G-3 o Realtime é a única descida que há.

   O QUE ADIA E O QUE NÃO ADIA. Adia enquanto houver foco num campo editável, e
   enquanto uma drenagem estiver em curso. NÃO adia por fila cheia: uma fila
   parada por falta de rede congelaria a tela para sempre, o que troca um
   problema raro por um permanente. */
SYNC.editando = function(){
  try{
    if(typeof document === "undefined" || !document.activeElement) return false;
    var el = document.activeElement;
    if(el.isContentEditable) return true;
    var t = String(el.tagName || "").toLowerCase();
    return t === "input" || t === "textarea" || t === "select";
  }catch(e){ return false; }
};

SYNC.podeRenderizar = function(){ return !SYNC.editando() && !SYNC_DRENANDO; };

SYNC.pedirRender = function(nomes){
  if(typeof nomes === "string") nomes = [nomes];
  (nomes || []).forEach(function(n){ if(n) SYNC_PEDIDOS[n] = true; });
  try{
    if(SYNC_TIMER) clearTimeout(SYNC_TIMER);
    SYNC_TIMER = setTimeout(function(){
      SYNC_TIMER = null;
      SYNC.descarregarRender();
    }, SINCRONIA.RENDER_ESPERA);
  }catch(e){ SYNC.descarregarRender(); }
  return Object.keys(SYNC_PEDIDOS);
};

SYNC.descarregarRender = function(forcar){
  var nomes = Object.keys(SYNC_PEDIDOS);
  if(!nomes.length) return {renderizados:[], adiado:false};
  if(!forcar && !SYNC.podeRenderizar()){
    SYNC.esperarFoco();
    return {renderizados:[], adiado:true, pendentes:nomes};
  }
  SYNC_PEDIDOS = {};
  var feitos = [];
  nomes.forEach(function(n){
    var fn = null;
    try{ fn = (typeof globalThis !== "undefined" ? globalThis : this)[n]; }catch(e){}
    if(typeof fn === "function"){
      try{ fn(); feitos.push(n); }
      catch(e){ try{ console.error("sync: render " + n + " falhou:", e); }catch(e2){} }
    }
  });
  return {renderizados:feitos, adiado:false};
};

/* Um ouvinte só, rearmado, e não um por adiamento: sem a trava, dez eventos
   adiados pendurariam dez ouvintes no mesmo focusout. */
SYNC.esperarFoco = function(){
  if(SYNC_ESPERANDO_FOCO) return;
  try{
    if(typeof document === "undefined" || !document.addEventListener) return;
    SYNC_ESPERANDO_FOCO = true;
    var solta = function(){
      document.removeEventListener("focusout", solta);
      SYNC_ESPERANDO_FOCO = false;
      setTimeout(function(){ SYNC.descarregarRender(); }, SINCRONIA.RENDER_ESPERA);
    };
    document.addEventListener("focusout", solta);
  }catch(e){ SYNC_ESPERANDO_FOCO = false; }
};

/* ==================== SESSÃO ====================
   O SDK entra por injeção e só aqui. Falhar em carregá-lo é um resultado
   possível e previsto: devolve null, a sincronia não liga, e o aplicativo
   segue inteiro pelo caminho de sempre. */
SYNC.configurado = function(){
  return !!(typeof SINCRONIA !== "undefined" && SINCRONIA.URL && SINCRONIA.CHAVE);
};
SYNC.ligado = function(){ return !!LS(SYNC_LIGADO_KEY, false); };

/* ==================== FORA DA CONTA (27/12/2026) ====================
   DUAS PERGUNTAS QUE ERAM UMA SÓ. O ligado() respondia "este aparelho entrou?" e
   decidia também "o que se faz aqui entra na fila?". Um aparelho fora da conta não
   guardava nada: a decisão ficava só nele, e a tela só avisava no rodapé, dentro de
   um bloco fechado.

   foraDaConta() é o que a TELA pergunta: "" (na conta, ou ainda sem saber), "sessao"
   (não entrou, ou a sessão acabou) ou "dono" (entrou com uma conta que não é a deste
   Cronograma). FALTA DE REDE NÃO É ESTAR FORA: a sessão continua guardada, e o
   aparelho volta sozinho. */
SYNC.foraDaConta = function(){
  if(!SYNC.configurado()) return "";
  if(!SYNC.ligado()) return "sessao";
  return SYNC_FORA;
};

/* guarda() é o que os ESCRITORES perguntam. Com a conta ligada, sempre. Fora dela
   também: a fila espera, cada decisão com a hora em que foi tomada, e sobe quando o
   aparelho entrar. A trava antiga existia para a fila não crescer para sempre num
   aparelho que nunca entra, e disso já cuida o FILA_TETO.

   A EXCEÇÃO É A ABERTURA DO APP. O que ele grava sozinho ao abrir (a troca e a
   retirada das metas semeadas) leva a hora de agora sem ser decisão de ninguém: na
   fila de quem está fora, venceria na volta uma marca feita antes no outro aparelho.
   Na conta, sobe como sempre subiu. Quem encerra a abertura é o 40-app.js. */
SYNC.guarda = function(){
  return SYNC.ligado() || (SYNC.configurado() && !SYNC_ABRINDO);
};
SYNC.pronto = function(){ return !!(SYNC_CLI && SYNC_DONO); };
SYNC.situacao = function(){
  return {situacao:SYNC_SITUACAO, dono:SYNC_DONO, ligado:SYNC.ligado(),
          fila:syncFila().filter(function(it){ return !it.fato; }).length,   /* o que VOCÊ decidiu */
          marca:syncMarca(), erro:SYNC_ULTIMO_ERRO,
          aparelho:(function(){ try{ return aparelhoId(); }catch(e){ return ""; } })()};
};

SYNC.carregarSDK = function(){
  try{
    if(typeof globalThis !== "undefined" && globalThis.supabase && globalThis.supabase.createClient){
      return Promise.resolve(globalThis.supabase);
    }
    if(typeof document === "undefined" || !document.createElement) return Promise.resolve(null);
  }catch(e){ return Promise.resolve(null); }
  return new Promise(function(resolve){
    try{
      var s = document.createElement("script");
      s.src = SINCRONIA.SDK;
      s.async = true;
      s.onload = function(){ resolve(globalThis.supabase || null); };
      s.onerror = function(){ resolve(null); };
      document.head.appendChild(s);
    }catch(e){ resolve(null); }
  });
};

SYNC.conectar = function(){
  if(SYNC_CLI) return Promise.resolve(SYNC_CLI);
  return SYNC.carregarSDK().then(function(sdk){
    if(!sdk || !sdk.createClient){
      SYNC_SITUACAO = "offline";
      SYNC_ULTIMO_ERRO = "SDK indisponível";
      return null;
    }
    /* A CHAVE DA SESSAO MORA FORA DO PREFIXO cron:, e isso e seguranca, nao
       estilo. O coletarDados() varre TODA chave que comece com "cron:" para
       dentro do backup exportado, excluindo so o que casa com /token/i. Uma
       sessao guardada em "cron:sync-sessao" — como esta ate a Fase 9B — seria
       varrida junto: o JWT e o refresh token iriam para um arquivo .json que
       se baixa, se guarda e as vezes se manda por e-mail.
       E era exatamente a razao pela qual o token do GitHub ficava fora do
       prefixo cron: — ele saiu na 9G-2, e
       nao "cron:token". A sessao segue a mesma regra. */
    SYNC_CLI = sdk.createClient(SINCRONIA.URL, SINCRONIA.CHAVE, {
      auth: {persistSession:true, autoRefreshToken:true, storageKey:SYNC_SESSAO_KEY}
    });
    /* A SESSÃO PODE ACABAR COM O APP ABERTO (27/12/2026), encerrada em outro lugar. O
       SDK avisa, e ninguém ouvia: a tela seguia dizendo "Ligada" e nada mais subia. O
       setTimeout é exigência dele, que avisa segurando uma trava. */
    try{
      SYNC_CLI.auth.onAuthStateChange(function(evento){
        if(evento === "SIGNED_OUT") setTimeout(SYNC.sessaoAcabou, 0);
      });
    }catch(e){}
    return SYNC_CLI;
  });
};

/* SÓ ESTAR AUTENTICADO NÃO BASTA. Este projeto Supabase é compartilhado com o
   CONTAS_CASA, que já tem os seus próprios usuários. Uma conta de lá que
   entrasse aqui teria auth.uid() válido e, sem esta verificação, veria um
   Cronograma vazio e começaria a criá-lo. Quem decide é a cron_dono, e a
   verificação é do servidor: a RLS recusa mesmo se este código mentir.

   TRÊS RESPOSTAS, e não duas (27/12/2026): true, false e null, que é "não consegui
   perguntar". Uma falha de rede nesta hora virava "esta conta não é dona". */
SYNC.souDono = function(){
  if(!SYNC_CLI || !SYNC_DONO) return Promise.resolve(false);
  return SYNC_CLI.from(SINCRONIA.TABELA_DONO).select("uid").eq("uid", SYNC_DONO).limit(1)
    .then(function(r){ return (!r || r.error) ? null : !!(r.data && r.data.length); },
          function(){ return null; });
};

SYNC.entrar = function(email, senha){
  return SYNC.conectar().then(function(cli){
    if(!cli) return {ok:false, erro:"não foi possível carregar o SDK"};
    return cli.auth.signInWithPassword({email:email, password:senha}).then(function(r){
      if(r && r.error) return {ok:false, erro:r.error.message};
      save(SYNC_LIGADO_KEY, true);
      return SYNC.retomarSessao().then(function(s){ return {ok:!!s.dono, erro:s.erro || ""}; });
    });
  });
};

/* SAIR É SÓ DESTE APARELHO (27/12/2026). Sem o escopo, a biblioteca encerra a conta em
   TODOS: um "Sair" no celular derrubava o Mac, o widget e o Contas da Casa. O
   "local" vale também sem rede, porque apaga a sessão daqui antes de avisar o
   servidor; sem o SDK carregado, quem apaga é a linha do removeItem. */
SYNC.sair = function(){
  save(SYNC_LIGADO_KEY, false);
  SYNC.largarSessao();
  if(!SYNC_CLI){
    try{ localStorage.removeItem(SYNC_SESSAO_KEY); }catch(e){}
    return Promise.resolve({ok:true});
  }
  return SYNC_CLI.auth.signOut({scope:"local"})
    .then(function(){ return {ok:true}; }, function(){ return {ok:true}; });
};

/* Larga o canal e o dono, nesta ordem: sem canal corrente, o fechamento dele não
   chega ao ouvinte como queda de rede. A fila fica: é o que sobe na volta. */
SYNC.largarSessao = function(){
  var canal = SYNC_CANAL;
  SYNC_CANAL = null; SYNC_DONO = null;
  SYNC_SITUACAO = "desligado"; SYNC_FORA = "sessao";
  try{ if(canal && SYNC_CLI) SYNC_CLI.removeChannel(canal); }catch(e){}
};
SYNC.sessaoAcabou = function(){
  if(!SYNC_DONO) return;              /* saiu por aqui mesmo, ou nem chegou a entrar */
  SYNC.largarSessao();
  SYNC.pedirRender(["renderConta"]);
};

SYNC.retomarSessao = function(){
  if(!SYNC_CLI) return Promise.resolve({dono:null, erro:"sem cliente"});
  return SYNC_CLI.auth.getSession().then(function(r){
    var s = r && r.data && r.data.session, er = r && r.error;
    /* SEM REDE, O SDK TAMBÉM DEVOLVE SESSÃO NULA (27/12/2026): a chave de acesso dura
       uma hora, e renovar a vencida precisa do servidor. A sessão continua guardada,
       e o nome do erro é o que distingue uma coisa da outra. */
    if((!s || !s.user) && er && er.name === "AuthRetryableFetchError") return SYNC.semResposta(er.message);
    if(!s || !s.user){ SYNC_SITUACAO = "desligado"; SYNC_FORA = "sessao"; return {dono:null}; }
    SYNC_DONO = s.user.id;
    return SYNC.souDono().then(function(sim){
      if(sim === null){ SYNC_DONO = null; return SYNC.semResposta("sem resposta do estado online"); }
      if(!sim){
        SYNC_DONO = null;
        SYNC_SITUACAO = "sem-dono"; SYNC_FORA = "dono";
        SYNC_ULTIMO_ERRO = "esta conta não é dona de um Cronograma";
        return {dono:null, erro:SYNC_ULTIMO_ERRO};
      }
      SYNC_SITUACAO = "conectando"; SYNC_FORA = "";
      return {dono:SYNC_DONO};
    });
  }, function(e){
    SYNC_SITUACAO = "erro";
    SYNC_ULTIMO_ERRO = String((e && e.message) || e);
    return {dono:null, erro:SYNC_ULTIMO_ERRO};
  });
};

SYNC.semResposta = function(erro){
  SYNC_SITUACAO = "offline";
  SYNC_ULTIMO_ERRO = String(erro || "sem rede");
  return {dono:null, erro:SYNC_ULTIMO_ERRO, semRede:true};
};

/* ==================== O CICLO ====================
   DESLIGADO POR PADRÃO, e a primeira linha é o que garante isso. Quando este
   bloco nasceu, um aparelho que atualizasse continuava no caminho de toques até
   alguém entrar de propósito.

   O GITHUB SAIU DOS DOIS LADOS: a subida legada na 9G-2, a descida na 9G-3.
   Este ciclo é agora a única sincronia do aplicativo, e a trava continua onde
   estava — um aparelho que não entrou não sincroniza nada; o que se decide nele
   espera na fila (ver SYNC.guarda).

   OS OUVINTES VÊM ANTES DA CONEXÃO (27/12/2026): é a volta da rede que faz tentar de
   novo o que não conectou. */
SYNC.iniciar = function(){
  if(!SYNC.configurado()) return Promise.resolve({ligado:false, motivo:"não configurado"});
  if(!SYNC.ligado())      return Promise.resolve({ligado:false, motivo:"desligado neste aparelho"});
  SYNC.ouvir();
  /* Esta e a tentativa: a que estava marcada para depois nao precisa mais acontecer. */
  if(SYNC_RECONEXAO_TIMER){ clearTimeout(SYNC_RECONEXAO_TIMER); SYNC_RECONEXAO_TIMER = null; }
  SYNC_INICIANDO = Date.now();
  return SYNC.conectar().then(function(cli){
    if(!cli){ SYNC.agendarReconexao(SINCRONIA.RECOMECO_ESPERA); return {ligado:false, motivo:SYNC_ULTIMO_ERRO || "sem SDK"}; }
    return SYNC.retomarSessao().then(function(s){
      if(s.semRede) SYNC.agendarReconexao(SINCRONIA.RECOMECO_ESPERA);
      if(!s.dono) return {ligado:false, motivo:s.erro || "sem sessão"};
      return SYNC.drenarFila(true)
        .then(function(){ return SYNC.carregarEstado(); })
        .then(function(){ return SYNC.carregarRegistro(); })
        .then(function(){ return SYNC.carregarBase(); })
        .then(function(){ return SYNC.assinarMudancas(); })
        .then(function(){ return SYNC.drenarFila(); })
        .then(function(){
          if(SYNC_SITUACAO === "conectando") SYNC_SITUACAO = "pronto";
          return {ligado:true, situacao:SYNC.situacao()};
        });
    });
  }).then(function(r){ SYNC_INICIANDO = 0; return r; },
          function(e){ SYNC_INICIANDO = 0; throw e; });
};

/* Ouvintes PRÓPRIOS. Nasceram acrescentados aos do 40-app.js, que eram do
   caminho do GitHub; desde a 9G-3 os de lá cuidam do entrada.json e da versão,
   e o progresso é todo daqui. O `offline` é próprio deste arquivo — no
   aplicativo só havia `online`. */
var SYNC_OUVINDO = false;
SYNC.ouvir = function(){
  if(SYNC_OUVINDO) return;
  try{
    if(typeof window === "undefined" || !window.addEventListener) return;
    SYNC_OUVINDO = true;
    window.addEventListener("online",  function(){ SYNC.reconectar(true); });
    window.addEventListener("offline", function(){ SYNC_SITUACAO = "offline"; });
    if(typeof document !== "undefined" && document.addEventListener){
      document.addEventListener("visibilitychange", function(){
        if(document.visibilityState === "visible") SYNC.reconectar();
      });
    }
  }catch(e){ SYNC_OUVINDO = false; }
};
