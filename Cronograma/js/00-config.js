/* CRONOGRAMA — 00-config.js
   Constantes, configuracoes e estruturas estaticas. Nada aqui executa logica:
   sao os dados que descrevem as pecas (DIAS, PAINEIS, as sementes dos paineis,
   o TOEFL) e os nomes das chaves de localStorage.

   A ORDEM DE CARGA E PARTE DA ARQUITETURA: este arquivo vem primeiro porque
   todos os outros leem daqui. Ver index.html. */
/* ==================== AVISOS — Fase 8 ====================
   As tres coisas publicas do Web Push. Nenhuma delas e segredo:

   - a URL e a chave PUBLISHABLE so dizem "sou um visitante deste projeto".
     Ela e o modelo atual do Supabase e substitui a antiga anon key, com as
     MESMAS baixas permissoes: quem decide o que se pode fazer continua sendo a
     RLS, em sql/cron_push.sql, que permite APENAS inserir. Ler, atualizar e
     apagar inscricao e da chave SECRET, que mora em GitHub Secrets e roda so
     no Actions;
   - a chave VAPID publica e publica por desenho: e ela que o navegador usa
     para amarrar a inscricao a este emissor. A PRIVADA nunca entra aqui.

   ENQUANTO ESTIVEREM VAZIAS o botao de avisos nao aparece — avisosConfigurados()
   e quem decide, e a ausencia de configuracao nao pode quebrar tela nenhuma. */
const AVISOS = {
  URL:   "https://mcwgiqwbbgdltzqgopcq.supabase.co",
  CHAVE: "sb_publishable_-k508GkeJm6-5fFp0KhBTg_7r0P8vTT",
  /* A publica do par gerado em 04/09. A PRIVADA nao esta aqui e nunca estara:
     ela mora no Secret VAPID_PRIVATE_KEY e so o Actions a ve. */
  VAPID: "BFtj6rzJSQXtACGAi-aX4-o8K-Ezr7GqIx6qz3zYuTjmGPhbaERTyxWHi3SotPKvBVVB71nMslj-cqTOmjKURJM"
};

const APP_VERSION = "2026-12-29-candidaturas";
/* `link` e `painel` NAO sao a mesma coisa, e a diferenca e a Fase 2 inteira.

   `painel` e so o botao: leva ao trilho e nao escolhe nada.
   `link`  e o botao MAIS um estagio desenhado ao vivo — e ele so sobrevive
           onde nao ha escolha a fazer (ver trilhoSemEscolha).
   `depois` (27/12/2026) e o painel que assume quando nao sobra o que ler no do
           `link`. So a rotina de leitura usa: primeiro a lista do artigo, e
           quando ela acaba, o religious studies (ver painelDaRotina).
   `tambem` (27/12/2026) e a segunda porta: mais um botao, para outro painel, ao
           lado do primeiro. So a rotina do pos-doc usa, que e uma no dia e tem
           dois paineis.
   `fixa` (28/12/2026) e a leitura que e so daquela rotina: Taylor, nas noites de
           sabado e domingo. A rotina a mostra ate ela acabar, e depois segue a
           lista; as outras rotinas a pulam (ver estagioDaRotina). O titulo dessas
           duas diz o autor da vez, porque o aviso e o widget so mostram o titulo.
   `desde` (27/12/2026) e o dia em que a rotina passa a contar. Antes dele ela
           aparece no Hoje e se marca, mas a revisao de domingo nao a cobra.

   A SEMANA DE 2027 (27/12/2026). Escrever na segunda e na terca; ler na quarta,
   na quinta e nas noites de sabado e domingo. A escrita de sexta (sex-esc) e o
   "Livre a partir das 16h" da quinta (qui-rec) sairam. As leituras contam a
   partir de 08/01/2027, quando o plano do ano comeca. Em semana apertada cai
   primeiro a leitura de quinta, depois a de quarta; segunda e terca ficam. Se a
   grade de aulas mudar os dias, a regra e: ler em dia de aula ou de preparo,
   escrever em dia livre.

   AS FERIAS DO JOEL (27/12/2026). O horario de 2027 so sai no planejamento, no
   inicio de fevereiro, e ate la nao ha aula nem preparo. Sairam daqui, na
   quarta, "Preparar aulas" (qua-aula), "Preparar e revisar avaliacoes"
   (qua-aval) e "Revisar EM1 / EM2 se houver" (qua-outras); e as horas de aula,
   7h-14h30 na quinta e 7h-10h30 na sexta. Quando o horario sair, as rotinas
   voltam com os MESMOS ids: e por eles que a marca de cada dia e guardada.

   O que saiu daqui em 2026-09-01, e por que:

   · "Planejar a semana" (seg-plan) foi removida. Planejar nao e tarefa: e o
     que o bloco de PRIORIDADES faz. Uma caixa que voce marca por ter pensado
     na semana nao move a semana.
   · seg-acad, ter-art, sex-esc e sab-consol perderam o `link`. Eram rotinas
     academicas que apontavam para um painel com DOZE artigos dentro, e o
     Hoje escolhia o primeiro do array — sempre o mesmo, para sempre. A rotina
     continua dizendo O QUE fazer ("Escrita academica"); QUAL artigo e decisao
     sua, e ela mora nas Prioridades.
   · `ctx:"computador"` marca a rotina que o telefone nao resolve. Fora de
     casa isso vira um aviso, nunca um rebaixamento.
   · `processo:"toefl"` (Fase 4) e a inversao: a rotina nao carrega mais o
     texto do que fazer — ela diz de QUE PROCESSO o dia depende, e o texto e
     pedido ao processo na hora de desenhar. Os cinco textos do TOEFL saem
     daqui e vao para a TOEFL_FILA, letra por letra. E o mesmo movimento do
     `link`/`painel`: quem sabe o conteudo e quem e dono dele. */
const DIAS = {
  1:{nome:"Segunda", eixo:"Abertura ministerial & planejamento", anchors:[],
     tasks:[
       {id:"seg-min", t:"Manutenção ministerial", n:"Pendências da igreja, mensagens, o que ficou aberto"},
       {id:"seg-acad", t:"Artigo, 2 h", n:"No computador. Até março, revisar e submeter a consciência e o patriotismo. A terceira hora conta", painel:"pipeline", ctx:"computador"},
       {id:"seg-toefl", processo:"toefl", tag:"pulverizado"}
     ], uber:"Cowork quando der, nas duas janelas (~6–7h e ~14h30)"},
  2:{nome:"Terça", eixo:"Internacionalização — produção", anchors:[],
     tasks:[
       {id:"ter-art", t:"Artigo, 2 h", n:"No computador. Até março, revisar e submeter a consciência e o patriotismo. A terceira hora conta", painel:"pipeline", ctx:"computador"},
       {id:"ter-phd", t:"PhD no exterior", n:"Alvos por polo, SOP, writing sample, cartas, contato com docentes", link:"candidatura"},
       {id:"ter-pos", t:"Pós-doutorado", n:"De dezembro a janeiro, a FAPERJ. No resto do ano, os projetos em inglês e as chamadas de fora", link:"posdoc", tambem:"posdocfora"},
       {id:"ter-toefl", processo:"toefl", tag:"pulverizado"}
     ], uber:"Cowork quando der. Na fase de sprint: Momento 1 da EBD aqui"},
  3:{nome:"Quarta", eixo:"Leitura", anchors:[],
     tasks:[
       {id:"qua-leit", t:"Leitura, 2 h", n:"A lista da politeia, com Herdt logo depois de Laffin. Quando ela terminar, o núcleo de religious studies", link:"filosofia", depois:"leituras", desde:"2027-01-08"},
       {id:"qua-toefl", processo:"toefl", tag:"pulverizado"}
     ], uber:"Cowork quando der."},
  4:{nome:"Quinta", eixo:"Leitura", anchors:[],
     tasks:[
       {id:"qui-leit", t:"Leitura, 2 h", n:"Na última quinta do mês, os sumários de JAAR, MTSR, Religion e JRE. Em semana apertada, é a primeira a cair", link:"filosofia", depois:"leituras", desde:"2027-01-08"},
       {id:"qui-toefl", processo:"toefl", tag:"pulverizado"}
     ], uber:"Cowork quando der."},
  5:{nome:"Sexta", eixo:"Dia livre", anchors:[],
     tasks:[
       {id:"sex-toefl", processo:"toefl", tag:"pulverizado"}
     ], uber:"Cowork quando der."},
  6:{nome:"Sábado", eixo:"Consolidação, pós-doc & técnico", anchors:[], tecnico:true,
     tasks:[
       {id:"sab-agentes", t:"Processar o que os agentes trouxeram", n:"Chamadas de publicação, vagas de pós-doc e concursos da semana", link:"concursos"},
       {id:"sab-consol", t:"Consolidar a semana", n:"O que andou, o que fica para a próxima", painel:"pipeline"},
       {id:"sab-tec", t:"Bloco técnico", n:"Dar andamento a 1 projeto: Sites, Canais dark, Ordo App, Workshop", link:"tecnico", ctx:"computador"},
       {id:"sab-leit", get t(){ return tituloDaLeitura("Leitura à noite", this); }, n:"Perto de 1 h. Taylor até terminar; depois, a próxima leitura da lista", link:"leituras", fixa:"rs1-3", desde:"2027-01-08"}
     ], uber:"Cowork quando der, nas duas janelas"},
  0:{nome:"Domingo", eixo:"EBD, igreja & descanso",
     anchors:[{t:"9h00", n:"Escola Bíblica Dominical — IBFC"}],
     tasks:[
       {id:"dom-igreja", t:"Igreja", n:"Culto, ministério, presença"},
       {id:"dom-desc", t:"Descanso", n:"Domingo já traz a revisão da semana; aqui é só descanso."},
       {id:"dom-leit", get t(){ return tituloDaLeitura("Leitura à noite", this); }, n:"Perto de 1 h. Taylor até terminar; depois, a próxima leitura da lista", link:"leituras", fixa:"rs1-3", desde:"2027-01-08"}
     ], uber:"Descanso. Sem Uber, sem TOEFL"}
};
const ORDEM_SEMANA = [1,2,3,4,5,6,0];
const EVENTOS_DEFAULT = [{id:"e1", t:"Projeto Acolher — evento de casais", data:"2026-08-22"},{id:"e-toefl", t:"Prova TOEFL", data:"2026-11-30"}];
const METAS_DEFAULT = [
  {id:"m1", t:"Artigo \"Patriotismo Cristão\": ajustar e expandir páginas", done:false},
  {id:"m2", t:"Pós-doc: enviar 1 candidatura", done:false},
  {id:"m3", t:"Construir o agente de chamadas de publicação", done:false},
  {id:"m4", t:"Construir o agente de vagas e concursos", done:false},
  {id:"m5", t:"TOEFL: completar 1 simulado no formato 2026", done:false},
  {id:"m6", t:"TOEFL: subir Reading e Writing para 24+", done:false}
];
// Bloco técnico: projetos de médio/longo prazo. Estado persiste entre dias (chave sem data).
// Cada subtarefa tem st: 0=a fazer, 1=em andamento, 2=concluída.
const TECNICO_DEFAULT = [
  {id:"p1", t:"Sites", subs:[
    {id:"s11", t:"Revisar índex principal", st:0},
    {id:"s12", t:"Revisar cronograma", st:0},
    {id:"s13", t:"Revisar Joel de Oliveira", st:0},
    {id:"s14", t:"Criar novos", st:0}
  ]},
  {id:"p2", t:"Canais dark (YouTube)", subs:[
    {id:"s21", t:"Definir linha editorial do Canal 1", st:0},
    {id:"s22", t:"Primeiro roteiro-piloto", st:0}
  ]},
  {id:"p3", t:"Ordo App", subs:[
    {id:"s31", t:"Liberar espaço em disco (~15–20 GB livres)", st:0},
    {id:"s32", t:"Instalar ferramentas base (Node.js + pnpm) e criar a pasta", st:0},
    {id:"s33", t:"Criar contas gratuitas (GitHub, Supabase, Vercel)", st:0},
    {id:"s34", t:"Montar o esqueleto (Next.js) e publicar \"olá mundo\" no ar", st:0},
    {id:"s35", t:"Criar o banco de dados com isolamento (RLS)", st:0},
    {id:"s36", t:"Login e cadastro de instituto (multi-tenant)", st:0},
    {id:"s37", t:"Configurações do instituto (critérios ajustáveis)", st:0},
    {id:"s38", t:"Cadastros — alunos, disciplinas, professores", st:0},
    {id:"s39", t:"Presença — link público + registro", st:0},
    {id:"s3a", t:"Fechar aula e consolidar frequência", st:0},
    {id:"s3b", t:"Notas e situação/resultado final", st:0},
    {id:"s3c", t:"Arquivar disciplina e histórico do aluno", st:0},
    {id:"s3d", t:"Dashboard", st:0},
    {id:"s3e", t:"Testar de ponta a ponta simulando um instituto real", st:0}
  ]},
  {id:"p4", t:"Workshop (estudos bíblicos com IA)", subs:[
    {id:"s41", t:"Definir plataforma (pagamento + Meet + Forms)", st:0},
    {id:"s42", t:"Escrever texto de divulgação", st:0},
    {id:"s43", t:"Montar kit de prompts (PDF 1 página)", st:0},
    {id:"s44", t:"Montar checklist de verificação doutrinária", st:0},
    {id:"s45", t:"Montar folha do aluno", st:0},
    {id:"s46", t:"Definir data e abrir inscrições (turma piloto)", st:0}
  ]}
];
/* ====== A ESTEIRA E UMA FILA, E SO TRES PECAS TEM MES (27/12/2026) ======

   QUEM VEM ANTES E QUEM ESTA ANTES NA LISTA: os dois artigos ja escritos, os oito
   do projeto (PDR-10), na ordem dele, e no fim o banco de ideias. Mes, so a peca
   com data marcada tem, e e o mes da SUBMISSAO: a01 e a00 em marco de 2027, a a13
   em dezembro. As outras levam `mes: ""`.

   O "mes N" DAS NOTAS e o do projeto, contado do inicio dele: serve de ordem, e
   nao de data. Quando ele comecar, ganha mes aqui a peca que ganhar data.

   O BANCO DE IDEIAS SE RECONHECE PELA NOTA, que comeca com "Banco de ideias"
   (ver ideiaGuardada, no 20-regras.js). A peca sai dele quando a nota muda.

   Para publicar uma mudanca feita aqui: scripts/gerar_entrada_esteira.js. Ver
   README, "A esteira e uma fila". */
/* As seis etapas da semente, a convencao de sempre: a entrada renomeia e
   insere a 4b (README, "A esteira nova na semente"). */
function etapasDaSemente(id){
  return ["Tese em 1 par\u00e1grafo + peri\u00f3dico-alvo",
          "Bibliografia (3 prim\u00e1rias \u00b7 3 comentadores \u00d7 2 \u00b7 6 tem\u00e1ticas)",
          "Janela 1 \u00b7 argumento e estrutura de se\u00e7\u00f5es",
          "Janelas 2 e 3 \u00b7 reda\u00e7\u00e3o",
          "Revis\u00e3o de estilo + ABNT NBR 10520",
          "Pronto para submeter"].map(function(t, i){ return {id:id + "-" + (i + 1), t:t, st:0}; });
}
const PIPELINE_DEFAULT = [
  /* Os dois ja escritos. A PRIMEIRA ETAPA DA a00 NASCE CONCLUIDA, como a publicacao
     sempre disse e como os aparelhos a receberam em setembro: com ela por fazer, o
     notificador e o widget, que partem daqui, davam por comecar um artigo pronto. */
  {id:"a01", t:"Uma categoria órfã: a dupla fundação heterônoma da liberdade de consciência em Lutero e Spinoza", mes:"2027-03", n:"Ponto de partida do PDR-10, fora das metas. JAAR ou MTSR. É também o texto da segunda linha de pesquisa. Obriga Asad, Mahmood, Sullivan e Hurd.", subs:etapasDaSemente("a01")},
  {id:"a00", t:"Confusão de reinos: o patriotismo cristão brasileiro à luz da teologia política de Lutero", mes:"2027-03", n:"Ponto de partida do PDR-10, fora das metas. Vai como está, para a Horizonte (PUC Minas, A1) ou o Journal of Church and State; a versão de filosofia é a a17. Artigo pré-existente, de nov/2025, importado como equivalente ao draft_1.1 — as Janelas de Brainstorm e o 1.0-FIL não se aplicam. Ordem de submissão em aberto: ela define APA 7 ou Chicago 17.", subs:[
    {id:"a00-1", t:"Brainstorm", st:2},
    {id:"a00-2", t:"Janela 0 · planilha de corpus", st:0},
    {id:"a00-3", t:"Janela 0 · 1.0-FIL · mapa argumentativo", st:0, vida:"inaplicavel", motivo:"artigo importado de nov/2025; nasceu escrito, não houve 1.0-FIL"},
    {id:"a00-4", t:"Janela 1 · 1.1-FIL até 1.3-APL · draft e aparato", st:0},
    {id:"a00-4b", t:"NotebookLM · 2.0 a 2.3 · verificação de fontes", st:0},
    {id:"a00-5", t:"Janela 2 · 1.3b até 3.4-APL · calibração e auditoria", st:0},
    {id:"a00-6", t:"Janela 2 · .docx", st:0}
  ]},

  /* Os oito do projeto, na ordem dele, e a a08 em terceiro, fora das metas: quis o autor
     (27/12/2026). So o primeiro tem data. */
  {id:"a13", t:"A politeia antes da queda", mes:"2027-12", n:"PDR-10: artigo 1 (mês 6, frente 1). Submeter depois do início da bolsa. Sem bolsa, em dezembro. Introduz a tese de que, em Lutero, a política é constitutiva desde a criação. Periódico em aberto. A tese mais elogiada no parecer sobre o capítulo de Lutero da tese: a política tem dimensão pré e pós-lapsária, contra a leitura, apoiada no De civitate Dei, da politeia como medida de emergência depois da queda; a política é parte da boa criação, e depois da queda os dois reinos lhe dão esperança de transformação. Corpus: Von weltlicher Obrigkeit (1523), Comentário ao Salmo 82 (1530), Preleções sobre o Gênesis; categoria de paradoxo (lei natural universal e pré-lapsária × reino temporal). Material da tese: pouca leitura nova. Salmo 82 (ideia incorporada aqui): o parecer elogiou a ampliação do \"cânone\" luterano; ver no brainstorm se pede seção própria e se faz par com o a03 (Salmo 127). Fonte: comentários do parecer.", subs:etapasDaSemente("a13")},
  {id:"a14", t:"O uso civil da lei como categoria política", mes:"", n:"PDR-10: artigo 2 (mês 10, frente 1). Periódico em aberto. O parecer chama o foco na lei civil de \"huge contribution\": a tradição olha só para a função acusatória da lei e trata a lei civil como irrelevante para a teologia. Nas tradições medievais, lei natural equivale à lei civil; interlocutor: Antti Raunio. A lei civil como consequência da justificação, não meio de merecê-la; o evangelho contém a possibilidade de transformação social. Ressalva do parecer: perguntar se não cristãos obedecem à lei civil é anacrônico para Lutero, que via judeus e muçulmanos como pagãos, mas é valioso para o pluralismo atual; tratar como transposição. Fonte: comentários do parecer.", subs:etapasDaSemente("a14")},
  {id:"a08", t:"Aspectos ético-políticos do comentário aos Gálatas", mes:"", n:"Fora das metas do PDR-10. Journal of Religious Ethics. Herdt, Stout e Schweiker. Embrião do pós-doc. Absorve \"a questão ética no luteranismo\". Parecer sobre o capítulo de Lutero da tese: os estudiosos de Lutero leem o Comentário maior aos Gálatas como negação de qualquer progresso moral, porque o foco seria só a graça; o parecer aplaude você mostrar que há progresso, que \"aprofunda a vida\" no espaço da fé, o que aproxima Lutero dos medievais, e uma justiça ativa compatível com as visões de justiça de não cristãos. Pergunta 2 do parecer: como o amor, que \"cumpre todas as leis\", se relaciona com a justiça, dado o peso da lei civil no capítulo? Sua resposta preliminar: amor e justiça pensados juntos, pelos dois reinos (interior e exterior); objeção que você mesmo deixou anotada: leis ou políticas teocráticas por se fundarem em conceitos bíblico-teológicos. Fonte: comentários do parecer.", subs:etapasDaSemente("a08")},
  {id:"a06", t:"Tolerância e libertas philosophandi", mes:"", n:"PDR-10: artigo 3 (mês 18, frente 2), periódico estrangeiro. Leva a análise da liberdade de consciência ao plano político-jurídico. Intellectual History Review antes de JAAR. Crítica da liberdade religiosa.", subs:etapasDaSemente("a06")},
  {id:"a16", t:"Fundamento involuntarista e meios indiretos (título a definir)", mes:"", n:"PDR-10: artigo 4 (mês 22, frente 2). Desenvolve o fundamento involuntarista da incoercibilidade do foro interno e responde à objeção dos meios indiretos (objetivo 2): é o centro normativo do projeto. O fecho de \"Uma categoria órfã\" anuncia este trabalho. Título e periódico em aberto.", subs:etapasDaSemente("a16")},
  {id:"a05", t:"Interpretação bíblica em Lutero e Spinoza", mes:"", n:"PDR-10: artigo 5 (mês 30, frente 3), periódico estrangeiro. Journal of Early Modern Studies antes de Religion. A metade luterana usa o material da a04. Obriga Sheehan.", subs:etapasDaSemente("a05")},
  {id:"a15", t:"Imanência e transcendência: teologia política em Spinoza e Lutero", mes:"", n:"PDR-10: artigo 6 (mês 34, frente 3). É nele que se decide a contraprova (objetivo 3). Entra no lugar da a07, que saiu do projeto em 06/11. Periódico em aberto.", subs:etapasDaSemente("a15")},
  {id:"a09", t:"A crítica da teologia da glória como crítica da ideologia", mes:"", n:"PDR-10: artigo 7 (mês 42, frente 4). Periódico em aberto. Pergunta 1 do parecer: com o domínio do pecado, como o cristão decide quais visões de justiça promovem melhor o bem na sociedade? Uma doutrina robusta do pecado parece impedir o discernimento do bem, ou deixar as motivações cristãs sujeitas a autoengano, crueldade e até mal (o parecer cita o nacionalismo cristão americano). Sua resposta preliminar: pela teologia da cruz; quem promove crueldade e mal em nome do cristianismo não a aceitou nem a compreendeu. Fonte: comentários do parecer.", subs:etapasDaSemente("a09")},
  {id:"a17", t:"Nacionalismo cristão e idolatria política: uma análise conceitual", mes:"", n:"PDR-10: artigo 8 (mês 46, frente 4). Versão de filosofia do tema do artigo do patriotismo: aplica o critério ao discurso público brasileiro e o põe à prova contra as invocações de Deus de qualquer orientação política (objetivo 4). Periódico em aberto.", subs:etapasDaSemente("a17")},

  /* O banco de ideias. */
  {id:"a03", t:"Como se Deus não existisse: Lutero, o Salmo 127 e a forma luterana do secular", mes:"", n:"Banco de ideias. Bloco de brainstorm pronto. Antes de retomar: Raines (1970) e o original alemão do salmo. Lê na exposição do Salmo 127 a regra de agir no ofício como se não houvesse Deus. Periódico em aberto.", subs:etapasDaSemente("a03")},
  {id:"a04", t:"O método exegético em Lutero", mes:"", n:"Banco de ideias. Argumento de entrevista. MTSR ou Síntese. Parecer sobre o capítulo de Lutero da tese: Lutero não se reduz ao \"sola scriptura\", anacronismo que achata sua interpretação e projeta no fim da Idade Média um individualismo pietista do séc. XVII; ele está mergulhado nos Padres e na exegese medieval, às vezes usa alegoria (contra Ebeling) e muitas vezes usa a doutrina para ler o texto. O parecer destaca sua fórmula da \"organic hermeneutics\", em que teologia, ética e política formam o mesmo tecido, e diz que o método serve também contra o literalismo da política e das redes. Fonte: comentários do parecer (01_ACADEMICO/02_PRODUCAO/TESE_DOUTORADO/TESE).", subs:etapasDaSemente("a04")},
  {id:"a12", t:"Spinoza, um filósofo do processo (E1p34)", mes:"", n:"Banco de ideias. Volta se um supervisor ou concurso pedir. Cadernos Espinosanos ou Journal of Early Modern Studies. Absorve \"conatus e agência\".", subs:etapasDaSemente("a12")},
  {id:"a10", t:"Ebeling: a palavra como evento e os atos de fala", mes:"", n:"Banco de ideias. Volta com um dossiê sobre o tema. Síntese ou Estudos Teológicos. Absorve a ideia de \"proclamação\".", subs:etapasDaSemente("a10")},
  {id:"a11", t:"As faculdades da alma de Aristóteles em Lutero", mes:"", n:"Banco de ideias. Volta com um dossiê ou concurso. Cadernos de Filosofia Alemã ou Analytica.", subs:etapasDaSemente("a11")},

  /* As que ja estao arquivadas nascem assim, para o aparelho novo ficar igual aos
     outros. Arquivar e decisao sua, feita no aplicativo, e a semente nao a toma. */
  {id:"a02", t:"Set · A categoria de \"religião\" e a primeira modernidade", mes:"2026-09", n:"MTSR ou Numen (Brill). Spinoza e Hobbes. Obriga Nongbri, Masuzawa, Harrison e J. Z. Smith.", vida:"arquivado", vidaDesde:"2026-11-19", subs:etapasDaSemente("a02")},
  {id:"a07", t:"Abr · Spinoza, eco do luteranismo?", mes:"2027-04", n:"JAAR ou Kriterion. Em chave genealogica, não de influência. Schmitt, Blumenberg e Löwith.", vida:"arquivado", vidaDesde:"2026-11-19", subs:etapasDaSemente("a07")}
];
/* ====== AS LEITURAS DE RELIGIOUS STUDIES: O NUCLEO E A RESERVA (28/12/2026) ======

   Eram seis blocos com 29 leituras, todos abertos: um mapa do campo, e nao uma lista
   do que ler. Agora ha uma lista aberta, a do nucleo, e quatro em reserva, cada uma
   para uma situacao. As 29 leituras tem todas um lugar aqui, menos os sumarios das
   revistas, que sao da ultima quinta do mes (ver a rotina qui-leit).

   A LISTA EM RESERVA nasce fechada (`vida:"arquivado"`) e diz, no `reserva`, quando
   abrir. Ela aparece no fim do painel, so para ver, com o botao que a abre: e o mesmo
   restaurar das outras pecas, e por isso ja atravessa aparelhos. `abreCom` e o artigo
   da esteira que a abre sozinho, quando chega a vez dele (ver abrirListasDoArtigo).

   A ORDEM AQUI E A DA LEITURA: a lista que voce abriu por um motivo vem antes do
   nucleo. `apos` e a leitura que vem logo depois de outra, de outra lista: Herdt,
   depois de Laffin (ver estagioDaRotina). */
const LEITURAS_DEFAULT = [
  {id:"rs2", t:"Teoria e método", n:"", vida:"arquivado", reserva:"Abra quando um programa ou uma vaga pedir teoria e método da religião.", subs:[
    {id:"rs2-1", t:"Masuzawa · The invention of world religions", st:0},
    {id:"rs2-2", t:"McCutcheon · Manufacturing religion; Critics, not caretakers", st:0},
    {id:"rs2-3", t:"J. Z. Smith · Map is not territory", st:0},
    {id:"rs2-4", t:"W. C. Smith · The meaning and end of religion", st:0},
    {id:"rs2-5", t:"Harrison · The territories of science and religion", st:0},
    {id:"rs2-6", t:"Mahmood · Politics of piety; Religious difference in a secular age", st:0}
  ]},
  {id:"rs3", t:"Ética religiosa", n:"", vida:"arquivado", abreCom:"a08", reserva:"Abre sozinha quando chegar a vez do artigo de Gálatas, na esteira. Se precisar antes, abra você.", subs:[
    {id:"rs3-1", t:"Stout · Ethics after Babel", st:0},
    {id:"rs3-2", t:"Schweiker · ética teológica comparada", st:0},
    {id:"rs3-3", t:"Stalnaker · Overcoming our evil", st:0}
  ]},
  {id:"rs4", t:"Introdução à religião", n:"", vida:"arquivado", reserva:"Abra quando aparecer uma vaga para ensinar introdução à religião.", subs:[
    {id:"rs4-1", t:"Durkheim · As formas elementares da vida religiosa", st:0},
    {id:"rs4-2", t:"Weber · A ética protestante; Sociologia da religião", st:0},
    {id:"rs4-3", t:"Otto · O sagrado", st:0},
    {id:"rs4-4", t:"W. James · As variedades da experiência religiosa", st:0},
    {id:"rs4-5", t:"Eliade · O sagrado e o profano, e por que é criticado", st:0},
    {id:"rs4-6", t:"Douglas e Turner · vocabulário ritual básico", st:0},
    {id:"rs4-7", t:"Braun e McCutcheon (org.) · Guide to the study of religion", st:0},
    {id:"rs4-8", t:"Mark C. Taylor (org.) · Critical terms for religious studies", st:0},
    {id:"rs4-9", t:"Sharpe · Comparative religion: a history", st:0}
  ]},
  {id:"rs5", t:"Sociologia e antropologia", n:"", vida:"arquivado", reserva:"Abra quando um programa trouxer sociologia ou antropologia da religião.", subs:[
    {id:"rs5-1", t:"Casanova · Public religions in the modern world", st:0},
    {id:"rs5-2", t:"Orsi · religião vivida", st:0},
    {id:"rs5-3", t:"Morgan · cultura material e visual da religião", st:0},
    {id:"rs5-4", t:"Boyer · Religion explained", st:0},
    {id:"rs5-5", t:"Chidester e Richard King · crítica pós-colonial do campo", st:0}
  ]},
  {id:"rs1", t:"Núcleo de religious studies", n:"Seis leituras. Taylor é a das noites de sábado e domingo, e Herdt vem logo depois de Laffin. As outras começam quando a lista da politeia terminar. Se um texto não estiver à mão, adie-o no botão ⋯.", subs:[
    {id:"rs1-1", t:"Asad · Genealogies of religion, cap. 1, e introdução de Formations of the secular; com Geertz, Religion as a cultural system", st:0},
    {id:"rs1-2", t:"Herdt · Putting on virtue, cap. 6", st:0, apos:"filosofia/a13/a13-l1"},
    {id:"rs1-3", t:"Taylor · A secular age, introdução e partes I e V", st:0},
    {id:"rs1-4", t:"J. Z. Smith · Imagining religion, introdução e cap. 3", st:0},
    {id:"rs1-5", t:"Nongbri · Before religion, cap. 5", st:0},
    {id:"rs1-6", t:"Stout · Democracy and tradition, cap. 3", st:0}
  ]}
];
/* ====== AS LEITURAS DA FILOSOFIA: UMA LISTA POR ARTIGO (27/12/2026) ======

   A lista abre com o artigo e se fecha com ele. Em 2027 so a da politeia fica
   aberta; as outras entram aqui quando a peca abrir. O BLOCO LEVA O ID DA PECA na
   esteira (a13), para a lista e o artigo se acharem; o id da leitura e
   `<peca>-l<n>`, que nao se confunde com o da etapa (`<peca>-<n>`).

   A LISTA DIZ O QUE LER, E NAO O QUE FALTA OBTER. Se a vez cair num texto que nao
   esta a mao, a leitura e ADIADA, e a vez passa a seguinte (ver estagioDoTrilho). */
const FILOSOFIA_DEFAULT = [
  {id:"a13", t:"A politeia antes da queda", n:"A lista do artigo de mesmo nome na esteira. Se um texto não estiver à mão, adie-o no botão ⋯, e a vez passa ao seguinte.", subs:[
    {id:"a13-l1", t:"Laffin · The promise of Martin Luther's political theology, cap. 5", st:0},
    {id:"a13-l2", t:"Lutero · Preleções sobre o Gênesis, cap. 2 (LW 1)", st:0},
    {id:"a13-l3", t:"Bayer · Nature and institution", st:0},
    {id:"a13-l4", t:"Brock · On generating categories in theological ethics (Tyndale Bulletin, 2010)", st:0},
    {id:"a13-l5", t:"Althaus · The ethics of Martin Luther, p. 47-48", st:0},
    {id:"a13-l6", t:"Cargill Thompson · The political thought of Martin Luther, p. 66-67", st:0},
    {id:"a13-l7", t:"Lutero · Da autoridade secular (OS v. 6) e Salmos 82 e 101 (LW 13)", st:0}
  ]}
];
const CANDIDATURA_DEFAULT = [
  {id:"c1", t:"Alvos e fit", n:"A decisão não é do comitê, é dos docentes da área. Fit é correspondência concreta, não retórica.", subs:[
    {id:"c1-1", t:"Montar lista de 5 a 8 alvos, marcando a linha de pesquisa de cada um", st:0},
    {id:"c1-2", t:"Identificar a área ou subcampo correto em cada programa", st:0},
    {id:"c1-3", t:"Listar 2 a 4 docentes por área e ler 2 a 3 textos recentes de cada", st:0},
    {id:"c1-4", t:"Identificar o tema transversal que clica com vários docentes ao mesmo tempo", st:0}
  ]},
  {id:"c2", t:"Statement of Purpose", n:"Documento decisivo. Coerência entre biografia e interesse acadêmico, com pergunta fresh.", subs:[
    {id:"c2-1", t:"Reduzir a uma pergunta central nítida, no primeiro terço da carta", st:0},
    {id:"c2-2", t:"Reforçar o enquadramento \"expansão, não repetição\"", st:0},
    {id:"c2-3", t:"Garantir what + why para cada docente citado", st:0},
    {id:"c2-4", t:"Revisar as menções a autores na carta", st:0},
    {id:"c2-5", t:"Derivar a segunda versão da carta, para a outra linha de pesquisa", st:0}
  ]},
  {id:"c3", t:"Writing sample", n:"Quase tão decisivo quanto a SOP. Precisa tratar do mesmo tema da carta.", subs:[
    {id:"c3-1", t:"Texto da primeira linha de pesquisa, coerente com a carta", st:0},
    {id:"c3-2", t:"Texto da segunda linha de pesquisa", st:0},
    {id:"c3-3", t:"Revisão profissional nativa de inglês (eliminário na prática)", st:0}
  ]},
  {id:"c4", t:"Cartas de recomendação", n:"De quem pode avaliar capacidade de pesquisa, não vocação ministerial.", subs:[
    {id:"c4-1", t:"Solicitar a carta principal com antecedência", st:0},
    {id:"c4-2", t:"Selecionar mais 2 que atestem pesquisa", st:0},
    {id:"c4-3", t:"Evitar que o conjunto dependa de cartas eclesiásticas", st:0}
  ]},
  {id:"c5", t:"Contato prévio", n:"É você, candidato, quem toma a iniciativa de escrever.", subs:[
    {id:"c5-1", t:"Escrever a docentes-alvo mencionando os vínculos de pesquisa", st:0},
    {id:"c5-2", t:"Avaliar visita a campus onde for viável", st:0}
  ]},
  {id:"c6", t:"Itens formais", n:"Confirmar programa a programa. Nada aqui é genérico.", subs:[
    {id:"c6-1", t:"Confirmar exigência e nota mínima de TOEFL por programa", st:0},
    {id:"c6-2", t:"Verificar CV, transcripts, número de cartas e taxas em cada portal", st:0},
    {id:"c6-3", t:"Revisão profissional final de todos os textos submetidos", st:0}
  ]},
  {id:"c7", t:"Entrevista", n:"Falta formulação ensaiada, não conteúdo.", subs:[
    {id:"c7-1", t:"Ensaiar em inglês a defesa da candidatura, com a versão de uma frase", st:0},
    {id:"c7-2", t:"Preparar 2 a 3 leituras para discutir a fundo", st:0},
    {id:"c7-3", t:"Formular o programa coerente que reúne artigo, pós-doc e Lutero–Spinoza", st:0},
    {id:"c7-4", t:"Preparar 2 a 3 perguntas para fazer aos entrevistadores", st:0}
  ]}
];
const CONCURSOS_DEFAULT = [
  {id:"k1", t:"Provas", n:"Prontidão contínua, não calendário: os editais surgem em datas imprevisíveis.", subs:[
    {id:"k1-1", t:"Treinar dissertação cronometrada de 4h (a escrita é o portão eliminatório)", st:0},
    {id:"k1-2", t:"Montar 3 a 4 aulas de 50 a 60 min nas subareas (didática, peso 3)", st:0},
    {id:"k1-3", t:"Preparar a arguição: defender memorial e plano de trabalho", st:0}
  ]},
  {id:"k2", t:"Documentação", n:"Títulos têm peso 3, e a produção dos últimos 8 anos tem peso 4, o mais alto do edital.", subs:[
    {id:"k2-1", t:"Montar memorial em PDF único (o edital não aceita links alteráveis)", st:0},
    {id:"k2-2", t:"Organizar a documentação integral de títulos", st:0},
    {id:"k2-3", t:"Documentar vínculos a grupos e eventos (Colóquio UERJ; Leibniz e Spinoza UFRJ)", st:0}
  ]},
  {id:"k3", t:"Plano de trabalho", n:"O conteúdo muda a cada edital; o que se reaproveita é a estrutura.", subs:[
    {id:"k3-1", t:"Montar a versão-base, seções 2 a 5", st:0},
    {id:"k3-2", t:"Deixar a seção 1 e as ementas para re-sintonizar por edital", st:0},
    {id:"k3-3", t:"Enviar o modelo detalhado para refinar o template", st:0}
  ]},
  {id:"k4", t:"Livro da tese", n:"O edital pontua livros e capítulos, e a tese já é a matéria-prima.", subs:[
    {id:"k4-1", t:"Avaliar a conversão da tese em livro", st:0},
    {id:"k4-2", t:"Definir editora e prazo", st:0}
  ]}
];
const POSDOC_DEFAULT = [
  {id:"pd1", t:"FAPERJ · Pós-doutorado Nota 10 (PDR-10)", n:"Via principal. Chamada anual: em 2025 o lançamento foi em 10/12, com submissão até 19/01/26 e resultado final a partir de 21/05/26. Bolsa de R$ 6.500 mais R$ 1.000 de bancada, 12 meses renováveis. Elegibilidade conferida no edital de 2025.", subs:[
    {id:"pd1-1", t:"Conferir o edital novo quando sair (dezembro): datas e limite de titulação", st:0},
    {id:"pd1-2", t:"Identificar supervisor elegível: vínculo no RJ, PPG conceito 4 a 7, e PQ 1, 2 ou Sênior do CNPq ou Cientista do Nosso Estado", st:0},
    {id:"pd1-3", t:"Fechar acordo com o supervisor (é ele quem submete no SisFAPERJ)", st:0},
    {id:"pd1-4", t:"Separar os dois artigos de primeiro autor e anotar os DOI", st:0},
    {id:"pd1-5", t:"Atualizar o Lattes (a avaliação cobre os últimos 5 anos)", st:0},
    {id:"pd1-6", t:"Redigir o projeto no formato do edital: resumo, abstract, introdução, justificativa, objetivos, método, resultados esperados, bibliografia", st:0},
    {id:"pd1-7", t:"Carta de anuência do coordenador do PPG", st:0},
    {id:"pd1-8", t:"Termo de anuência do dirigente máximo da instituição (Anexo 4)", st:0},
    {id:"pd1-9", t:"Declaração de responsabilidade (Anexo 3), marcando o tipo de vínculo", st:0},
    {id:"pd1-10", t:"Cadastro no SisFAPERJ atualizado", st:0},
    {id:"pd1-11", t:"Ata de defesa ou diploma digitalizado", st:0},
    {id:"pd1-12", t:"Submeter dentro da janela", st:0}
  ]},
  {id:"pd2", t:"FAPESP · Bolsa de Pós-Doutorado (condicional)", n:"Fluxo contínuo o ano todo, análise de cerca de 75 dias. Mas a bolsa exige dedicação exclusiva sem vínculo empregatício, e supervisor e instituição sede em São Paulo. Só é viável com licença e mudança de estado. Decida a viabilidade antes de escrever qualquer coisa.", subs:[
    {id:"pd2-1", t:"Decidir se licença e mudança de estado são viáveis (porta de entrada)", st:0},
    {id:"pd2-2", t:"Identificar supervisor com vínculo empregatício em instituição de São Paulo", st:0},
    {id:"pd2-3", t:"Escolher grupo distinto do da UFRJ (conta como prioridade no desempate)", st:0},
    {id:"pd2-4", t:"Súmula curricular no modelo FAPESP", st:0},
    {id:"pd2-5", t:"Histórico escolar oficial do doutorado", st:0},
    {id:"pd2-6", t:"Plano de Gestão de Dados (até 2 páginas)", st:0},
    {id:"pd2-7", t:"Plano de desenvolvimento do pós-doutorado (modelo do SAGe)", st:0},
    {id:"pd2-8", t:"Prever estágio BEPE no exterior (quesito positivo)", st:0},
    {id:"pd2-9", t:"Cadastro no SAGe atualizado", st:0}
  ]},
  {id:"pd4", t:"Documentos comuns", n:"Servem à FAPERJ, à FAPESP e ao memorial de concurso. Os de fora do Brasil estão no painel do pós-doc no exterior.", subs:[
    {id:"pd4-1", t:"Lattes atualizado e revisado", st:0},
    {id:"pd4-3", t:"Ata de defesa e diploma digitalizados", st:0},
    {id:"pd4-5", t:"Lista de publicações com DOI", st:0}
  ]}
];
/* O POS-DOC NO EXTERIOR TEM PAINEL PROPRIO (27/12/2026). No Brasil ha uma chamada por
   ano, um projeto so, e quem submete e o supervisor. La fora, quem manda e a chamada:
   ela diz o tema, o tamanho e a duracao, e o projeto se adapta. Dai o desenho, que e do
   autor: dois caminhos fixos e um variavel.

   OS FIXOS SAO PROJETOS QUE FICAM PRONTOS, e nao candidaturas: acabam quando o texto em
   ingles existe e ha a quem mandar. O VARIAVEL E A CHAMADA QUE SURGIR, e cada uma vira
   uma ficha (ver `modelo`, abaixo). A candidatura acontece sempre na ficha.

   A amostra de escrita e as cartas ficam onde ja estavam, no painel do PhD: uma coisa
   num lugar so. */
const POSDOC_FORA_DEFAULT = [
  {id:"pf1", t:"Fixo · O projeto do Brasil, em inglês", n:"É o projeto da FAPERJ levado para fora. Uma bolsa no exterior costuma durar um ou dois anos: aqui ele ganha um recorte menor e a versão em inglês.", subs:[
    {id:"pf1-1", t:"Escolher o recorte para um ou dois anos", st:0},
    {id:"pf1-2", t:"Deixar prontos em inglês o resumo (400 palavras) e o projeto curto (até 6 páginas)", st:0},
    {id:"pf1-3", t:"Listar programas em filosofia política, filosofia da religião e religião e política, com o mês em que cada um abre", st:0},
    {id:"pf1-4", t:"Escolher possíveis supervisores e escrever a um deles", st:0}
  ]},
  {id:"pf2", t:"Fixo · Gálatas: amor, lei e justiça", n:"O projeto já está escrito. Três artigos da esteira o alimentam: a politeia, o uso civil da lei e Gálatas. A cada artigo pronto, ele melhora.", subs:[
    {id:"pf2-1", t:"Reunir as versões em português e em inglês", st:0},
    {id:"pf2-2", t:"Guardar uma versão-base, sem tema, instituição ou datas de uma chamada", st:0},
    {id:"pf2-3", t:"Pôr o projeto em diálogo com o debate atual sobre amor e justiça", st:0},
    {id:"pf2-4", t:"Deixar prontos em inglês o resumo (400 palavras) e o projeto curto (até 6 páginas)", st:0},
    {id:"pf2-5", t:"Listar programas em ética religiosa, com o mês em que cada um abre", st:0},
    {id:"pf2-6", t:"Escolher possíveis supervisores e escrever a um deles", st:0}
  ]},
  {id:"pf3", t:"Documentos para fora", n:"Servem a qualquer chamada. A amostra de escrita e as cartas de recomendação são as do painel do doutorado no exterior.", subs:[
    {id:"pf3-1", t:"Currículo em inglês, até quatro páginas", st:0},
    {id:"pf3-2", t:"Modelo de carta de apresentação, para adaptar a cada chamada", st:0},
    {id:"pf3-3", t:"Modelo de proposta de divulgação para o público (só algumas chamadas pedem)", st:0}
  ]}
];
/* O MODELO DA FICHA. Nao e peca do painel, e receita: nao se marca, nao entra em conta
   nenhuma nem vira sugestao. Quem o usa e o abrirFicha(), que copia os passos para um
   item novo, feito a mao — e item feito a mao ja viaja com nome, etapas e andamento. */
const PAINEL_DAS_CHAMADAS = "posdocfora";
const CHAMADA_DE_FORA = {
  t:"Variável · A chamada que surgir",
  n:"Cada chamada vira uma ficha neste painel, já com os passos abaixo. A maior parte dos prazos cai entre setembro e janeiro.",
  passos:[
    "Ler o anúncio inteiro: quem pode concorrer, tema, duração e valor",
    "Escolher a base: o projeto do Brasil, o de Gálatas ou um novo",
    "Pôr o prazo em Datas importantes",
    "Pedir as cartas de recomendação, com o anúncio e o prazo",
    "Adaptar o projeto e a carta de apresentação ao tema e ao tamanho pedidos",
    "Juntar o currículo, a amostra de escrita e o que mais pedirem",
    "Enviar e guardar o comprovante"
  ]
};
/* O `peso` entrou na Fase 3 e e A UNICA coisa que o motor de prioridades nao
   conseguiu deduzir do dado que ja existia.

   A auditoria de 2026-09-01 procurou importancia estrategica em todo lugar:
   nao ha campo de importancia em projeto nenhum, em painel nenhum. Ha prazo
   (so no pipeline, pelo `mes`), ha atividade (`sub.em`), ha ciclo de vida
   (`vida`), ha travamento por decisao do autor (`prova: "estrela"`) — e nada
   sobre o que importa mais.

   Em vez de criar uma segunda base de dados, uma palavra por painel, aqui, na
   mesma constante que ja define os paineis. E declarativo, cabe na tela, e e o
   unico botao que voce precisa girar se discordar do que o motor sugere.

   ALTO   o que decide os proximos dois anos: sair do pais, o pos-doc, e a
          esteira de artigos, que e o que sustenta os dois.
   MEDIO  o que precisa estar pronto quando a janela abrir.
   BAIXO  o que pode esperar sem que nada se perca.

   O peso NAO e o unico caminho para uma sugestao: um projeto de painel medio
   ou baixo continua podendo aparecer por prazo, por decisao travada ou por
   inatividade. O peso decide a classe ESTRATEGICO e desempata o resto. */
const PAINEIS = [
  /* `concluidosSaem`: a peca pronta sai do painel e vai para "Encerrados". O
     subtitulo da esteira e calculado (subDoPainel); o `sub` fica como reserva. */
  {id:"pipeline",   key:"cron:pipeline",   titulo:"Esteira de artigos",   sub:"esteira de artigos", seed:PIPELINE_DEFAULT,   aberto:true,  peso:"alto", concluidosSaem:true},
  /* `leitura`: a lista de leitura nao e uma sequencia de etapas. O item adiado
     nao tranca a fila (ver estagioDoTrilho). */
  {id:"filosofia",  key:"cron:filosofia",  titulo:"Leituras · filosofia", sub:"uma lista por artigo", seed:FILOSOFIA_DEFAULT, aberto:false, peso:"medio", leitura:true},
  {id:"leituras",   key:"cron:leituras",   titulo:"Leituras · religious studies", sub:"o núcleo e as listas em reserva", seed:LEITURAS_DEFAULT,   aberto:false, peso:"medio", leitura:true},
  {id:"candidatura",key:"cron:candidatura",titulo:"Doutorado no exterior (PhD)", sub:"dossê, cartas e entrevista", seed:CANDIDATURA_DEFAULT, aberto:false, peso:"alto"},
  {id:"posdoc",     key:"cron:posdoc",     titulo:"Pós-doc no Brasil",   sub:"FAPERJ e FAPESP", seed:POSDOC_DEFAULT, aberto:false, peso:"alto"},
  /* `modelo`: neste painel o item novo e a ficha de uma chamada, e nasce com os passos. */
  {id:"posdocfora", key:"cron:posdocfora", titulo:"Pós-doc no exterior", sub:"dois projetos e a chamada que surgir", seed:POSDOC_FORA_DEFAULT, aberto:false, peso:"alto", modelo:CHAMADA_DE_FORA},
  {id:"concursos",  key:"cron:concursos",  titulo:"Concursos no Brasil",  sub:"prontidão contínua", seed:CONCURSOS_DEFAULT,  aberto:false, peso:"medio"},
  {id:"tecnico",    key:"cron:tecnico",    titulo:"Bloco técnico",       sub:"projetos", seed:TECNICO_DEFAULT,    aberto:false, peso:"baixo"}
];
const SCHEMA_VERSAO = 2;
const REG_TETO = 600;
const VIDA_ORDEM = ["ativo","adiado","abandonado"];
const VIDA_LBL = {ativo:"", adiado:"adiada", abandonado:"abandonada", arquivada:"arquivada",
                  arquivado:"arquivada", inaplicavel:"n\u00e3o se aplica"};
/* "inaplicavel" NAO entra em VIDA_ORDEM de proposito: e estado que so chega pela
   entrada (cron:entrada), nunca por toque. Existe para a peca que nasce de um
   texto ja escrito, onde etapas do pipeline (brainstorm, mapa argumentativo) nao
   tem o que fazer. Nao e "abandonada": ninguem abandonou nada, a etapa e que nao
   cabe. Um item inaplicavel sai da conta de progresso e nao vira "proxima etapa". */
const ATRASO_DIAS = 7;
/* VIDA DA MARCA DE ROTINA NO ESTADO ONLINE (Fase 9D.4), em dias. Espelha o
   `expira_em` que o cron_podar() usa: atrasadas() le ATRASO_DIAS para tras e a
   revisao le a semana corrente, entao marca com mais de 90 dias nao e lida por
   ninguem. Podar o rastro de uma rotina que morreu de velha nao contraria
   "nada se perde" — aquilo vale para decisao, e a marca do dia nao e uma. */
const ROTINA_VIDA_DIAS = 90;
/* A ABERTURA DO DIA (28/12/2026) dura mais: os dias seguidos com ela sao o numero que o
   cartao da tela bloqueada mostra. Ver marcarAbertura(), no 40-app.js. */
const ABERTURA_VIDA_DIAS = 400;
/* AS ROTINAS QUE VOCE CRIA PELO APP (28/12/2026). A lista mora aqui e no estado online;
   a marca de cada dia continua em cron:checks, como a das fixas. O id comeca por `rot-`:
   e o que diz que a marca foi de uma rotina sua, mesmo depois de ela mudar de dia ou
   sair. Ver getRotinas(), no 10-nucleo.js. */
const ROTINAS_KEY = "cron:rotinas";
const ROTINA_ID = /^rot-[a-z0-9-]+$/;
const DIA_CURTO = ["dom", "seg", "ter", "qua", "qui", "sex", "s\u00e1b"];
const ATRASO_KEY = "cron:hoje-dispensados";
/* A chave de dispensa so precisa viver os sete dias da janela: passado isso o
   item ja saiu por conta propria e a marca vira lixo. Podar na escrita evita
   que o mapa cresca para sempre por causa de um bloco cujo proposito e
   justamente esquecer. */
const CHK='<svg viewBox="0 0 24 24"><polyline points="4 12 10 18 20 6"/></svg>';
/* Plano TOEFL — as datas previstas. NAO SAO GATILHO.
   Ate 30/08 elas decidiam a fase: passou de 17/08, voce estava na Fase 2,
   tivesse feito o diagnostico ou nao. Isso mentia nos dois sentidos —
   empurrava para a frente quem estava atrasado e nao servia para nada de
   quem estava adiantado. Agora quem decide a fase e o NUCLEO cumprido, e
   estas datas viram AVISO: "o calendario previa X desde Y".

   REFEITO EM 27/12/2026: a prova saiu de 30/11/2026 para outubro ou novembro de
   2027, sem dia marcado. A conta precisa de um dia, entao `prova` e o sabado do
   meio dessa janela, e `janela` e o que a tela diz enquanto ele for provisorio.
   Prova marcada: o dia certo vai em `prova` e a linha `janela` sai. */
const TOEFL_PLANO = {
  fase2:  "2027-04-05",   // o calendário prevê a Fase 2 aqui
  fase3:  "2027-08-30",   // e a Fase 3 aqui
  prova:  "2027-10-30",   // provisório, ver `janela`
  janela: "outubro ou novembro de 2027"
};
/* ============== EM QUE DIAS O TOEFL APARECE — a rampa (27/12/2026) ==============
   Ate a prova de 2026 ele pedia uma sessao em cada dia util. Com a prova no fim
   de 2027 a semana comeca com dois dias e ganha um a cada etapa, ate voltar aos
   cinco nas ultimas semanas.

   Quarta e sexta vem primeiro porque segunda e terca sao do artigo. A segunda
   entra em abril, depois do prazo de revisar e submeter; a quinta, em julho; a
   terca, a mais cheia, so na etapa final.

   CADA ETAPA COMECA NUMA SEGUNDA: a semana nunca muda no meio, e e dali que a
   fila dos exercicios recomeca (toeflDoDia, no 20-regras.js). `dias` usa o numero
   do dia da semana, como o DIAS (1 e segunda), em ordem. As rotinas *-toefl
   continuam nos cinco dias uteis: elas sao o lugar, e a rampa diz quando ele e
   usado. */
const TOEFL_RAMPA = [
  {de:"2027-01-04", dias:[3,5]},
  {de:"2027-04-05", dias:[1,3,5]},
  {de:"2027-07-05", dias:[1,3,4,5]},
  {de:"2027-08-30", dias:[1,2,3,4,5]}
];
/* ============== O QUE O TOEFL MANDA FAZER EM CADA SESSAO — Fase 4 ==============
   OS CINCO TEXTOS ABAIXO SAO OS QUE JA EXISTIAM, LETRA POR LETRA. Eles moravam
   dentro do DIAS, um em cada dia da semana, e foram MOVIDOS para ca — nao
   reescritos. Nenhuma palavra de conteudo pedagogico mudou nesta fase.

   POR QUE MUDARAM DE ENDERECO: a separacao da Fase 4 e que PROCESSOS guarda a
   estrutura e HOJE executa. Enquanto o texto da tarefa morava no DIAS, o Hoje
   sabia sozinho o que o TOEFL faz na terca — ou seja, a rotina carregava uma
   decisao que e do processo. Agora o Hoje PERGUNTA, e o processo responde.
   Sem isto, mover o guia de aba teria sido mudar HTML de lugar.

   A COMPETENCIA E DA FILA, e nao da fase nem do dia da semana. Era do dia da
   semana ate a rampa: com dois dias por semana, tres competencias ficariam meses
   sem treino. Agora cada sessao pede a proxima da lista, e com cinco dias a conta
   volta a ser a de antes, segunda Reading e sexta Speaking. Tornar a acao
   sensivel a fase (simulado na Fase 3, fundamentos na Fase 1) seria conteudo
   novo, e fica registrado como possibilidade, nao como promessa. */
const TOEFL_FILA = [
  {comp:"Reading",
   t:"TOEFL · Reading: exercício + revisão dos erros",
   n:"TestReady, seção Reading Practice. Fazer o exercício e revisar cada erro. ~20 min"},
  {comp:"Listening",
   t:"TOEFL · Listening: prática + 4 quadrantes",
   n:"TestReady, seção Listening Practice, com o método dos 4 quadrantes. ~20 min"},
  {comp:"Vocabulário",
   t:"TOEFL · Vocabulário (Anki) + shadowing",
   n:"Baralho Academic Word List no Anki, depois shadowing de um áudio em inglês. ~15 min"},
  {comp:"Writing",
   t:"TOEFL · Writing: um texto completo",
   n:"TestReady, seção Writing Practice, alternando Write an Email e Academic Discussion. ~20 min"},
  {comp:"Speaking",
   t:"TOEFL · Speaking (PREP) ou 1 simulado",
   n:"TestReady, seção Speaking Practice, esqueleto PREP. A cada 2–3 semanas, troque por um simulado completo no Magoosh. ~30 min"}
];

const TOEFL_FASES = ["f1","f2","f3"];
const TOEFL_ROTULO = {
  f1:{fase:"Fase 1 · Fundamentos", foco:"Formato 2026, diagnóstico, vocabulário, notas e templates."},
  f2:{fase:"Fase 2 · Drilagem dirigida", foco:"Reading e Writing (técnica) e firmar Listening, sempre cronometrado."},
  f3:{fase:"Fase 3 · Simulados & refino", foco:"Provas completas no formato 2026, ritmo e feedback em Speaking."}
};
const TOEFL_GUIA = {
  f1:{
    titulo:"Fase 1 · Fundamentos",
    meta:"Dominar o formato 2026, ter um template por tarefa (Speaking e Writing), um método de notas de Listening, o Anki rodando e saber quais 2 seções puxam a nota para baixo.",
    itens:[
      {id:"f1-conta", t:"Criar conta gratuita no TestReady", n:true},
      {id:"f1-sample40", t:"Fazer a experiência oficial de 40 min (formato 2026)", n:false},
      {id:"f1-rubricas", t:"Ler as rubricas de Speaking e Writing", n:false},
      {id:"f1-diagnostico", t:"Simulado-diagnóstico completo e cronometrado (anotar as 4 notas)", n:true},
      {id:"f1-anki", t:"Instalar o Anki + baralho Academic Word List", n:false},
      {id:"f1-tpl-writing", t:"Montar template de Writing: Write an Email + Academic Discussion", n:true},
      {id:"f1-notas-listening", t:"Definir o método de notas de Listening", n:true},
      {id:"f1-rot-speaking", t:"Montar roteiro de Speaking: Listen and Repeat + Take an Interview", n:false}
    ],
    links:[
      {t:"TestReady — portal oficial da ETS", u:"https://testready.ets.org"},
      {t:"Sample oficial de 40 min", u:"https://www.ets.org/toefl/test-takers/ibt/prepare/sample-test.html"},
      {t:"Simulado grátis no formato 2026 (Magoosh)", u:"https://magoosh.com/toefl/toefl-practice-test/"},
      {t:"PDF de prova 2026 (TST Prep)", u:"https://tstprep.com/articles/toefl/complete-practice-test-for-the-toefl-test/"}
    ]
  },
  f2:{
    titulo:"Fase 2 · Drilagem dirigida",
    meta:"Volume focado nas 2 seções mais fracas — as que o diagnóstico apontou. Alvo: subir Reading e Writing para 24+ e firmar Listening.",
    itens:[
      {id:"f2-reading", t:"Reading: drills cronometrados + revisar cada erro por tipo", n:true},
      {id:"f2-writing", t:"Writing: 2 tarefas por semana, cronometradas, com feedback", n:true},
      {id:"f2-listening", t:"Listening: 1 set por dia com notas ativas", n:true},
      {id:"f2-speaking", t:"Speaking: gravar e comparar com exemplares (sábado)", n:false},
      {id:"f2-simulado", t:"1 simulado a cada 2–3 semanas", n:true},
      {id:"f2-anki", t:"Anki diário", n:false}
    ],
    links:[
      {t:"TestReady — Section Practice (feedback + exemplos)", u:"https://testready.ets.org"},
      {t:"Simulado grátis 2026 (Magoosh)", u:"https://magoosh.com/toefl/toefl-practice-test/"},
      {t:"Estratégias por seção (TST Prep)", u:"https://tstprep.com/articles/toefl/complete-practice-test-for-the-toefl-test/"}
    ]
  },
  f3:{
    titulo:"Fase 3 · Simulados & refino",
    meta:"Provas completas, ritmo e feedback. Reserve a última semana para taper (revisão leve e descanso).",
    itens:[
      {id:"f3-simulado", t:"1 simulado completo por semana no formato 2026", n:true},
      {id:"f3-revisao", t:"Revisar cada simulado por tipo de erro", n:true},
      {id:"f3-tutor", t:"Speaking e Writing: buscar feedback externo (tutor)", n:false},
      {id:"f3-timing", t:"Fixar o timing de cada seção", n:true},
      {id:"f3-taper", t:"Semana final: revisão leve + descanso (sem simulado pesado na véspera)", n:false}
    ],
    links:[
      {t:"TestReady — provas oficiais (TPO)", u:"https://testready.ets.org"},
      {t:"Simulado grátis 2026 (Magoosh)", u:"https://magoosh.com/toefl/toefl-practice-test/"}
    ]
  }
};
/* ---- O progresso do guia atravessa aparelhos (Fase 6A) ----
   MAPA PLANO, endereçado pelo `id` do item: {iid:{feito, em}}. O `em` e o
   instante da ultima mudanca feita NESTE aparelho, e e contra ele que o
   estado.json e comparado na descida — a mesma regra de relogio dos outros
   cinco tipos, item a item.

   A chave antiga (cron:toefl-guia:<fase>) NAO e apagada: a migracao le dela
   uma vez e a deixa onde esta, como rede de segurança. */
const TOEFL_GUIA_KEY = "cron:toefl-guia";
const TOEFL_MIGRADO_KEY = "cron:toefl-migrado";
/* Piso fixo da migracao, no molde do ACERVO_EM: a marca antiga sobe com um
   instante bem no passado, para nunca vencer uma marca feita de verdade depois
   que a sincronizacao passou a existir. */
const TOEFL_EM = "2026-01-01T00:00:00.000Z";
const RECALIBRE_KEY = "cron:toefl-recalibrado";
const PROCESSOS = [
  {id:"toefl", titulo:"TOEFL",
   resumo:    function(){ return toeflFase(); },        /* fase, dias, foco */
   acaoDoDia: function(dia){ return toeflDoDia(dia); },  /* dia: "aaaa-mm-dd" */
   corpo:     function(){ return renderGuia(); },
   /* As tres linhas de cabecalho SAIRAM do renderProcessos e vieram para ca,
      sem uma palavra mudada. Elas sempre foram do TOEFL — objetivo, fase e
      foco — e ficar no laco obrigaria todo processo novo a ter prova, fase e
      foco, que um artigo nao tem. */
   linhas:    function(r){
     if(!r) return "";
     return '<div class="proc-linha"><span class="pl-r">Objetivo</span>'+
           /* O ano aparece SO aqui. O fmtData do resto do app omite o ano de
              proposito — datas proximas nao precisam dele —, mas o objetivo do
              processo e a unica data dura do TOEFL, e uma prova sem ano nao e
              um objetivo. Nao e formato novo: e o mesmo fmtData com o ano
              colado, na frase em portugues. */
           '<span class="pl-v">Prova em '+(TOEFL_PLANO.janela
             ? TOEFL_PLANO.janela+', data a marcar. A contagem vai at\u00e9 '+fmtData(TOEFL_PLANO.prova)
             : fmtData(TOEFL_PLANO.prova)+' de '+TOEFL_PLANO.prova.slice(0,4))+'</span></div>'+
           '<div class="proc-linha"><span class="pl-r">Ritmo</span>'+
           '<span class="pl-v">'+escapeHtml(toeflRitmo())+'</span></div>'+
           '<div class="proc-linha"><span class="pl-r">Fase</span>'+
           '<span class="pl-v">'+escapeHtml(r.fase)+' \u00b7 '+
             (r.falta ? r.falta+" no n\u00facleo faltando" : "n\u00facleo cumprido")+'</span></div>'+
           '<div class="proc-linha"><span class="pl-r">Foco</span>'+
           '<span class="pl-v">'+escapeHtml(r.foco)+'</span></div>';
   },
   acoes:     function(){
     return '<button class="g-acao" onclick="recalibrarToefl()">Recalibrar o que falta at\u00e9 ' +
            fmtData(TOEFL_PLANO.prova) + '</button>'; }}
];
var TRILHO_PROVA = {estrela:"depende de voc\u00ea", maquina:"pelo pipeline"};
var REVISAO_HORIZONTE = 14;   /* dias de "proxima semana" para datas e prazos */
/* ---- Metas: navegação por mês, meses novos nascem vazios ---- */
const MES_INICIO = "2026-07";
/* O ACERVO SAIU NA 9G-3. O ACERVO_EM (piso de 1o de janeiro de 2026) e o
   ACERVO_LA_FORA_KEY ("cron:la-fora", a fotografia do que o estado.json ja
   continha) moravam aqui. Os dois serviam ao botao "Publicar o acervo deste
   aparelho", que existia para levar ao estado.json as metas e as datas
   escritas ANTES de a sincronia existir — as que nao tem instante proprio e
   por isso nao viajariam sozinhas. Com o acervo dos dois aparelhos publicado e
   o caminho do GitHub aposentado, nao ha mais o que migrar nem onde ler a
   fotografia: toda escrita nasce online, com instante do relogio monotonico.
   O TOEFL_EM e o RETOMADA_EM, que citam o molde do ACERVO_EM, continuam — sao
   migracoes de uma vez por aparelho e nao dependem de fotografia nenhuma. */
const EVENTOS_NA_TELA = 5;
const ST_LBL=["A fazer","Em andamento","Concluída"];
var MOTOR_TETO_TOTAL = 3;      /* manuais + sugeridas, nunca mais que isto */
var MOTOR_TETO_SUGESTOES = 2;  /* sugestao e curta e seletiva, ou vira lista */
var MOTOR_PRAZO_DIAS = 45;     /* dentro disto o mes-alvo ja aperta */

/* A ordem E a regra. Primeira que casar vence, e nenhuma soma com a seguinte. */
var MOTOR_CLASSES = ["URGENTE", "DECISAO", "RETOMADA", "ESTRATEGICO", "EM CURSO"];
var MOTOR_PESO_ORDEM = {alto: 0, medio: 1, baixo: 2};

/* Ultimo dia do mes-alvo. O `mes` do pipeline ("2026-09") e a unica data dura
   que existe num projeto de trilho, e desde 27/12/2026 so a tem a peca com data
   marcada: e o mes em que ela sai para o periodico. */
var RETOMADA_DIAS = 14;
var RETOMADA_KEY = "cron:retomadas-adiadas";
/* ---- O SILENCIO ATRAVESSA APARELHOS (Fase 6B) ----
   Dispensar uma retomada era a ultima decisao sua sobre um objeto duravel que
   nao viajava: silenciar no celular e ser cobrado no Mac pelo mesmo projeto.

   A forma mudou de {chave: "AAAA-MM-DD"} para {chave: {ate, em}}. O `ate` e a
   data ate quando calar; o `em` e o instante da ultima mudanca FEITA AQUI, e e
   contra ele que o estado.json e comparado — a mesma regra de relogio dos
   outros tipos.

   O `ate` E DATA ABSOLUTA, e nao duracao, de proposito: um toque que chega tres
   dias depois carrega a data que foi decidida, e nao "+14 dias" recontados na
   chegada. Se fosse duracao, a latencia da rede mudaria o resultado.

   NAO EXISTE DESSILENCIAR, e por isso nao ha lapide: a entrada morre pela data
   que ela mesma carrega. */
var RETOMADA_MIGRADO_KEY = "cron:retomadas-migrado";
/* Piso fixo da migracao, no molde do TOEFL_EM: a silenciada antiga sobe bem no
   passado, para nunca vencer uma decisao tomada depois que isto passou a
   existir. */
var RETOMADA_EM = "2026-01-01T00:00:00.000Z";
/* A PRIORIDADE FEITA NAO E UMA MARCA DO DIA. Ate 04/09 a prioridade livre era
   marcada no `cron:checks:AAAA-MM-DD`, o mecanismo das ROTINAS — e a rotina e
   por dia de proposito: amanha e outra rotina, e quando a semana gira aquela
   volta, porque ela e uma rotina. A prioridade nao: ela e da SEMANA, mora no
   `cron:prioridades:AAAA-Wnn`, e cumprida uma vez. Guardada no cron:checks, a
   marca de ontem era procurada na chave de hoje e nao era achada: a prioridade
   cumprida reaparecia por cumprir todo dia.

   Agora a conclusao mora NA PROPRIA PRIORIDADE, no campo `feito_em` — a data
   em que voce a marcou. Nao e uma marca do dia: e um fato dela.

   Esta chave marca a mudanca de lugar, uma vez por aparelho. A migracao NAO
   publica toque: `cron:checks:` sempre foi local por decisao (ver a ressalva
   "neste aparelho" da revisao dominical), e uma marca que nunca atravessou
   aparelho nao pode passar a atravessar retroativamente. Ela so muda de
   gaveta, aqui dentro. */
var PRIO_MIGRADO_KEY = "cron:prio-feito-migrado";
/* AS DECISOES ANTERIORES AO ESTADO ONLINE, publicadas uma vez por aparelho.
   Ate a 9G-3 uma decisao de triagem ou de subitem viajava pelo GitHub: o funil
   carimbava `em` e o toque subia para o estado.json. Cortado esse caminho, as
   decisoes tomadas ANTES do corte ficaram com instante e sem linha online —
   existem so no aparelho que as tomou, e nenhum outro as ve.

   O migrarTriagemUmaVez nao as alcanca: ele pula quem tem `em`, tratando o
   instante como prova de que a marca "ja viaja". Era verdade enquanto havia
   dois caminhos; deixou de ser quando sobrou um. */
var PUBLICADO_ONLINE_KEY = "cron:publicado-online";
/* A publicacao unica da estrutura que estava so neste aparelho (19/11/2026):
   pecas arquivadas e itens feitos a mao. Ver publicarEstruturaAntiga(). */
var ESTRUTURA_PUBLICADA_KEY = "cron:estrutura-publicada";
const RELOGIO_KEY = "cron:relogio";
/* Um relogio de aparelho errado, e depois corrigido, deixaria a marca gravada
   no futuro — e dali em diante todo toque daqui venceria todo toque do outro
   aparelho, para sempre. Passando desta folga, a marca e descartada. */
const RELOGIO_FOLGA = 86400000;   /* 24h */
/* AS BASES TAMBEM MORAM NO DISCO, e nao so em memoria.
   Ficaram em memoria ate 29/08 e isso era um furo no proprio principio deste
   relogio: recarregar a pagina zerava o contador, e a migracao seguinte sobre
   o MESMO piso regenerava os ids ja gastos pela anterior. Medido: o acervo de
   metas gastou 2026-01-01T00:00:00.000Z ate .006Z; a publicacao dos eventos,
   depois de um recarregamento, saiu com .000Z e .001Z outra vez, e a dobra
   descartou os dois como "ja vistos". Os eventos nunca teriam viajado.
   O mapa e pequeno por construcao: so ganha chave quem pede instante EXPLICITO
   ao relogio, e isso e a migracao da triagem (uma vez, uma base por dia de
   marcacao) e o botao do acervo (uma base, o piso). */
const RELOGIO_BASES_KEY = "cron:relogio-bases";
const GH_PASTA = "Cronograma/toques";
const TOQUES_POR_ARQUIVO = "lote";   /* "lote" | "um" */

/* btoa não aceita acento. UTF-8 -> bytes -> base64 é o caminho que não corrompe
   "Prolegômenos" nem "Espírito". */
const ENVIO_TIMEOUT = 20000;
const FASE_LBL = {livre:"produção livre", ebd1:"sprint EBD · Momento 1", ebd2:"sprint EBD · Momento 2"};
const ROMANOS = ["I","II","III","IV"];
/* OS NUMEROS SAO DADO GRAVADO, e nao enumeracao interna: cada `st` ja mora no
   cron_estado. Estado novo entra no fim, e nenhum muda de numero.

   ENV e DES sao as duas saidas de "vou me candidatar", que ate 15/10/2026 nao
   existiam: a vaga marcada so podia ser desmarcada (voltava como nova),
   descartada (misturava com o que nunca interessou) ou esperar vencer.

   DES NAO E NAO, e a diferenca e o motivo de existirem dois. Descartar na
   triagem quer dizer "isto nao e para mim" — e o sinal que um dia vai calibrar
   o coletor (Vagas 3). Desistir depois de marcar quer dizer "era para mim, e
   nao deu": tempo, dossie, custo. Juntar os dois ensinaria o filtro a esconder
   justamente as vagas boas. */
var VG_ST = {NOVO:0, SIM:1, NAO:2, ARQ:3, ENV:4, DES:5};
/* O MOTIVO E OPCIONAL, e por isso nao ha janela: o cartao descartado mostra
   os botoes e quem quiser toca em um. Codigos em ASCII, como os criterios_*.json;
   o portugues e posto aqui, na borda. `idioma` e `texto` casam com as marcas
   que o coletor ja poe ("exige alemao fluente", "so com texto pronto"), e e
   isso que vai permitir medir se a marca previu a desistencia. */
var VG_MOTIVOS = {
  area:"fora da área", nivel:"nível", elegib:"elegibilidade", idioma:"idioma",
  local:"local", condicoes:"condições", escopo:"fora do escopo",
  prazo:"não deu tempo", docs:"faltou documento", texto:"sem texto pronto",
  custo:"custo", prioridade:"outra prioridade", outro:"outro"
};
var VG_MOTIVOS_DE = {
  vaga:    {descarte:["area","nivel","elegib","idioma","local","condicoes","outro"],
            desiste: ["prazo","docs","custo","prioridade","elegib","condicoes","outro"]},
  chamada: {descarte:["area","escopo","idioma","outro"],
            desiste: ["prazo","texto","prioridade","outro"]}
};
var VG_LBL = {
  "pos-doc":"pós-doc", "senior":"sênior",
  "Alto":"alto", "Medio":"médio", "Baixo":"baixo",
  "Aberto":"aberto", "Restrito":"restrito",
  "Provavel c/ patrocinio":"provável c/ patrocínio",
  "dossie":"dossiê", "periodico":"periódico"
};

var VG_GRUPOS = {
  A:"Brasil — efetivo e pós-doc",
  B:"Brasil — substituto e visitante",
  C:"Internacional",
  publicacao:"Chamadas — dossiês, special issues, volumes",
  evento:"Chamadas — eventos com publicação"
};
var VG_ORDEM = ["A","B","C","publicacao","evento"];
const TEC_SEED = "2026-07-28-limpa";
const METAS_SEED = "2027-12-fila-pdr10";
/* AS ENTREGAS DO MES SAO AS PECAS COM DATA, e a entrega e SUBMETER (27/12/2026).
   Sao tres, e por isso estao escritas, e nao calculadas. Os indices sao os de
   sempre: o id da meta e `art-<mes>-<indice>`. */
const ROTEIRO = {
  "2027-03":["Entrega de março: submeter Confusão de reinos",
             "Entrega de março: submeter Uma categoria órfã"],
  "2027-12":["Entrega de dezembro: submeter A politeia antes da queda"]
};
/* O ROTEIRO ANTERIOR: o de 19/11, nos meses que mudam, com os textos exatos dele. O
   seed reconhece por aqui a entrega semeada que ninguem tocou: a que tem EXATAMENTE
   este texto, nao concluida e nao trazida de outro mes. Se o mes ganhou outra
   entrega no mesmo indice, ela e trocada; se o indice ficou vazio, ela e RETIRADA
   (com lapide, para atravessar aparelhos). A editada, a concluida e a trazida ficam.

   QUANDO O ROTEIRO MUDAR, este objeto passa a ser o ROTEIRO de agora, e o METAS_SEED
   ganha outro nome. */
const ROTEIRO_ANTERIOR = {
  "2026-08":["Entrega de agosto: A consciência em Lutero e Spinoza, pronta para submeter (JAAR/MTSR)"],
  "2026-09":["Entrega de setembro: A categoria de \"religião\" e a primeira modernidade, pronta para submeter (MTSR/Numen)"],
  "2026-10":["Entrega de outubro: A genealogia do secular e a Reforma, pronta para submeter (Religion/JAAR)"],
  "2027-03":["Entrega de março: submeter Confusão de reinos (PROFIX, meta 1)",
             "Entrega de março: submeter Uma categoria órfã (PROFIX, meta 1)"],
  "2027-04":[null, "Ensaio Berggruen: escrever e submeter"],
  "2027-06":["Entrega de junho: submeter A politeia antes da queda (PROFIX, meta 2)",
             "Entrega de junho: submeter O uso civil da lei como categoria política (PROFIX, meta 2)"],
  "2027-09":["Entrega de setembro: submeter Como se Deus não existisse (PROFIX, meta 3)"],
  "2027-12":["Entrega de dezembro: submeter Aspectos ético-políticos do comentário aos Gálatas (PROFIX, meta 4)"],
  "2028-06":["Entrega de junho: submeter Tolerância e libertas philosophandi (PROFIX, meta 5)"],
  "2028-12":["Entrega de dezembro: submeter Fundamento involuntarista e meios indiretos (título a definir) (PROFIX, meta 6)"],
  "2029-06":["Entrega de junho: submeter Interpretação bíblica em Lutero e Spinoza (PROFIX, meta 7)"],
  "2029-12":["Entrega de dezembro: submeter Imanência e transcendência (PROFIX, meta 8)"],
  "2030-06":["Entrega de junho: submeter A crítica da teologia da glória como crítica da ideologia (PROFIX, meta 9)"],
  "2030-12":["Entrega de dezembro: submeter Nacionalismo cristão e idolatria política (PROFIX, meta 10)"]
};

/* ================== SINCRONIA ONLINE — Fase 9A ==================
   A infraestrutura do estado compartilhado. Quando este bloco nasceu nenhum
   domínio estava conectado e o caminho toques -> GitHub -> estado.json era a
   verdade operacional; desde a 9G-3 ele é a única sincronia do aplicativo, e o
   estado.json ficou sendo só o artefato que o pipeline publica. Ver README,
   "Fase 9".

   O PROJETO SUPABASE É COMPARTILHADO com o CONTAS_CASA. A URL e a chave são as
   mesmas dos avisos — é o mesmo projeto —, e o isolamento NÃO vem de separar
   projetos: vem da RLS e do prefixo cron_ nas tabelas. Ver sql/cron_estado.sql.

   A CHAVE PUBLISHABLE CONTINUA PÚBLICA e continua sem poder nada: as tabelas da
   Fase 9 não têm política nenhuma para o papel `anon`. Quem abre a porta é o
   login, e só depois dele o papel vira `authenticated`. */
const SINCRONIA = {
  URL:   AVISOS.URL,
  CHAVE: AVISOS.CHAVE,
  /* O SDK entra por injeção, e SÓ quando a sincronia está ligada — nunca por
     uma tag no index.html: são 220 KB que não podem atrasar a abertura, e o widget
     baixa e executa tudo o que o HTML declara.

     ELE MORA NO PRÓPRIO SITE DESDE 27/12/2026. Vinha do cdn.jsdelivr.net, e bastava um
     bloqueador, a rede ou o CDN barrar aquele endereço para ninguém entrar na conta:
     "não foi possível carregar o SDK". Daqui, ou o app abre inteiro ou não abre. É
     também um terceiro a menos executando código na página que guarda a sessão.
     O arquivo é o do pacote npm, sem alteração; para atualizar, ver o README, "9A". */
  SDK: "js/lib/supabase-2.121.0.js",

  TABELA:          "cron_estado",
  TABELA_REGISTRO: "cron_registro",
  TABELA_BASE:     "cron_estrutura_base",
  TABELA_DONO:     "cron_dono",

  /* Os onze domínios do esquema. A lista existe para RECUSAR domínio
     desconhecido antes da rede — o CHECK do Postgres já recusaria, mas um erro
     que só aparece depois do round-trip é um erro que aparece tarde. */
  DOMINIOS: ["item", "estrutura_proj", "estrutura_sub", "triagem", "meta",
             "evento", "prioridade", "toefl", "retomada", "rotina", "dispensa"],

  /* SOBREPOSIÇÃO DO CATCH-UP, em ms. O delta pergunta "o que mudou desde a
     minha marca", e a marca é um servidor_em. Mas ordem de COMMIT não é ordem
     de servidor_em: uma transação que começou antes e terminou depois pode ter
     servidor_em MENOR do que uma já lida — e cairia no buraco entre as duas
     leituras. Reler 30s a mais fecha o buraco, e reler não custa nada porque a
     aplicação é idempotente: o relógio recusa o que já foi aplicado. */
  SOBREPOSICAO: 30000,

  RENDER_ESPERA: 250,    /* agrupa rajadas de eventos num render só */
  /* Mesmo desenho do ENVIO_ESPERA dos toques, e pela mesma razão: marcar dez
     itens seguidos é UMA subida, não dez. Curto porque aqui não há commit no
     GitHub por trás — o custo de uma subida é um upsert, não uma reconstrução
     do Pages. */
  DRENAGEM_ESPERA: 800,
  RECOMECO_ESPERA: 30000, /* o app abriu sem rede: de quanto em quanto tempo tenta de novo */
  FILA_TETO:     2000,   /* o excedente vai para cron:sync-fila-excedente */
  LOTE:          500     /* linhas por página na leitura inicial */
};
const SYNC_FILA_KEY   = "cron:sync-fila";
const SYNC_CACHE_KEY  = "cron:sync-cache";
const SYNC_MARCA_KEY  = "cron:sync-marca";
/* MARCA PROPRIA DO REGISTRO (Fase 9D.3). Duas tabelas, dois relogios de
   entrega: o servidor_em de cron_registro e o de cron_estado sao sequencias
   independentes. Uma marca so faria a entrega de uma tabela adiantar o
   ponto de partida da outra, e o catch-up da segunda pularia o que ficou
   entre as duas leituras. */
const SYNC_MARCA_REG_KEY = "cron:sync-marca-reg";
/* A BASELINE DA ESTRUTURA, em copia local (Fase 9G-0 B1). A cron_estrutura_base
   e a terceira via do merge de entrada, e o merge roda no carregamento — antes
   de a sincronia ter sequer conectado. Sem uma copia local ela chegaria tarde
   demais para servir. Chave -> {tipo, valor, gerado_em}. */
const BASE_ESTRUTURA_KEY = "cron:estrutura-base";
/* Conflito real entre a sua edicao e a publicacao do pipeline. Nao pode ser
   silencioso: o merge escreve, e aqui fica o que foi sobrescrito. */
const BASE_CONFLITOS_KEY = "cron:estrutura-conflitos";
const BASE_CONFLITOS_TETO = 200;
/* A versao do codigo que ja repassou o cache da sincronia (27/12/2026). Ver
   reaplicarDoCache(), no 10-nucleo.js. */
const CACHE_REAPLICADO_KEY = "cron:cache-reaplicado";
const SYNC_LIGADO_KEY = "cron:sync-ligado";
/* FORA DO PREFIXO cron:, de proposito — ver o comentario no 15-sync.js. O
   backup exportado varre tudo que comeca com "cron:", e a sessao nao pode ir
   junto. Mesma razao e mesmo lugar do TOKEN_KEY. */
const SYNC_SESSAO_KEY = "sync:sessao";
