# Cronograma

Hub pessoal de rotina, trabalho acadêmico, projetos e oportunidades.

O objetivo **não** é uma agenda rígida. É um sistema que acompanha uma vida
dinâmica sem deixar desaparecer o que importa.

> **O usuário define o que importa. O sistema organiza, acompanha o estado,
> recupera o que ficou para trás e reduz a fricção para voltar.**

Usado principalmente pelo celular. Qualquer alteração preserva isso.

---

## A regra que organiza tudo

**O ARQUIVO DESCREVE, O APARELHO DECIDE.**

Os arquivos dizem o que as coisas *são*. O que você *decidiu* nasce no aparelho, sobe
para o banco e desce nos outros. Os dois eixos convivem e nunca se sobrescrevem.

```
00-config.js e entrada.json ──► estrutura (quais peças, quais etapas, os títulos)
                                    │
                                    ▼
                          o aparelho (localStorage) ──► a tela
                                    ▲ │
                      o que desce   │ │   o que você decide
                                    │ ▼
                          cron_estado (Supabase) ◄── o Cowork, quando fecha uma etapa
```

Até setembro de 2026 o caminho era o GitHub (`toques/` e `estado.json`). Ele saiu na
Fase 9G e não volta.

---

## As abas

| Aba | O que é |
|---|---|
| **Hoje** | execução do dia: prioridades, rotinas, retomadas, metas do mês, datas, indicador de vagas |
| **Processos** | a estrutura completa dos trabalhos complexos em curso: o TOEFL e os projetos de Trilho já iniciados |
| **Trilhos** | estruturas de longo prazo: esteira de artigos, leituras, PhD, pós-doc no Brasil, pós-doc no exterior, concursos, técnico |
| **Vagas** | triagem de oportunidades acadêmicas coletadas semanalmente |

A **revisão dominical** não tem aba: no domingo ela abre dentro do Hoje, e nos
outros dias fica no rodapé ("Revisão da semana").

A **Semana** continua existindo inteira, com toda a sua lógica — ela apenas
perdeu o lugar na barra para Processos, porque cinco abas não cabem num
telefone. A revisão dominical é o digest de revisão; o acesso à antiga Semana
permanece no rodapé como "A semana em números".

---

## Hoje

Seis blocos, nesta ordem:

### 1. Prioridades

> **Fonte de verdade (Fase 9B).** A prioridade continua morando em
> `cron:prioridades:AAAA-Wnn` no aparelho, mas o estado **compartilhado** passou
> a ser o `cron_estado` do Supabase, domínio `prioridade`, chave
> `AAAA-Wnn/prid`. Quando a sincronia está ligada, uma alteração aparece no
> outro aparelho em segundos, sem recarregar. O caminho de toques foi cortado
> na 9G. Ver *Fase 9 — Estado compartilhado online*.
O que **você** elegeu para a semana. Sempre no topo. Duas formas:

- **de trilho** — aponta para um projeto; o texto exibido é o **estágio real do
  Trilho**, lido a cada desenho;
- **livre** — um texto seu, com caixa.

Chave ISO por semana (`2026-W36`): você elege na segunda e vale até domingo.

**Cumprir é um fato da prioridade, e não do dia.** A conclusão mora no campo
`feito_em` da própria prioridade — a data em que você a marcou —, e não no
`cron:checks:AAAA-MM-DD` das rotinas. A diferença não é de arrumação:

- a **rotina** é por dia de propósito. Amanhã é outra rotina, e quando a semana
  gira aquela volta a aparecer, porque ela é uma rotina;
- a **prioridade** é da semana e se cumpre uma vez. Guardada no `cron:checks`,
  a marca de ontem era procurada na chave de hoje e não era achada: a prioridade
  cumprida reaparecia por cumprir todo dia.

**Na tela**: sem `feito_em`, aparece normal; `feito_em` **de hoje**, aparece
marcada — ver algo sumir no instante do toque é perder a confirmação de que o
toque valeu; `feito_em` **anterior a hoje**, sai do Hoje. *Sair da tela não é
sumir*: ela continua na semana e continua contada como cumprida na revisão de
domingo. O que muda é só o que disputa a sua atenção hoje.

**A prioridade de trilho não entra nessa regra.** Ela é o projeto da semana:
fechar uma etapa a faz avançar para a seguinte, não sair. Ela deixa a tela
quando a semana acaba.

**Atravessa aparelhos** pelo domínio `prioridade` do `cron_estado`, `feito_em`
incluído: cumprir no computador aparece cumprido no celular.

**Precedência**: `prioridadesDoDia()` devolve `{manuais, sugeridas}` e os dois
blocos são desenhados separados, manuais primeiro. Ver *Motor de prioridades*.

### 2. Rotinas
As tarefas fixas do dia (`DIAS[diaDaSemana].tasks`) e, depois delas, as que você cria
pelo app. Marcação por data (`cron:checks:AAAA-MM-DD`), e desde a 9D.4 ela atravessa
aparelhos pelo domínio `rotina` do `cron_estado`.

Duas regras duras:

- **Não existe "Planejar a semana" como tarefa.** Planejar é o que o bloco de
  Prioridades faz.
- **A rotina não escolhe um Trilho.** Ela diz *o que* fazer; a prioridade diz
  *em qual projeto*. Um painel com mais de um projeto ativo nunca tem estágio
  escolhido automaticamente (`trilhoSemEscolha`).

**A semana de 2027 (27/12/2026).** Escrever na segunda e na terça; ler na
quarta, na quinta e nas noites de sábado e domingo. Em semana apertada cai
primeiro a leitura de quinta, depois a de quarta; segunda e terça ficam. Se a
grade de aulas mudar os dias, a regra é: ler em dia de aula ou de preparo,
escrever em dia livre. Dois campos novos da rotina servem a isso:

- **`depois`** — o painel que assume quando não sobra o que ler no do `link`. A
  leitura de quarta e quinta aponta para a lista do artigo e, quando ela acaba,
  para o religious studies. Quem decide o painel é `painelDaRotina(t)`.
- **`desde`** — o dia em que a rotina passa a contar. Antes dele ela aparece no
  Hoje e se marca, mas a revisão de domingo não a cobra. As leituras contam a
  partir de 08/01/2027.
- **`fixa`** (27/12/2026) — a leitura que é só daquela rotina: Taylor, nas noites
  de sábado e domingo. Ela aparece ali até terminar, e nos outros dias a vez passa
  por cima dela. O título dessas duas rotinas diz o autor da vez (`tituloDaLeitura`),
  porque o aviso e o widget só mostram o título.

**Qual leitura a rotina mostra** (`estagioDaRotina`): a `fixa` dela; senão, a que vem
logo depois de outra já lida (`apos`, na própria leitura: Herdt, depois de Laffin);
senão, a da vez na lista. O texto adiado cede a vez nos três casos. O Hoje e o motor
de prioridades perguntam a esta função, nunca ao `link` direto.

A rotina do pós-doc, na terça, serve a dois painéis, e por isso tem **`tambem`**: a
segunda porta, um botão ao lado do `link`. Serve só para levar até lá. Quem escolhe
a leitura da vez e as sugestões continua olhando o `link` e o `depois`.

**As férias do Joel (27/12/2026).** O horário de 2027 só sai no planejamento, no
início de fevereiro. Até lá a semana não tem aula nem preparo: saíram as três
rotinas de quarta (`qua-aula`, `qua-aval`, `qua-outras`) e as horas de aula de
quinta (7h–14h30) e de sexta (7h–10h30). Quando o horário sair, as rotinas voltam
com os **mesmos ids**, porque é por eles que a marca de cada dia é guardada.

**As rotinas que você cria (27/12/2026).** As fixas moram no código, porque levam ligação
com os trilhos, e mudar uma pede publicação. As suas têm só nome e dias da semana, e são
dado: ficam em `cron:rotinas` (`[{id, t, dias, desde, em}]`, domingo em 0) e atravessam
aparelhos. O botão "+ Nova rotina" fica embaixo da lista do Hoje. Para mudar ou remover,
os três pontos na própria rotina ou a gaveta "Rotinas que você criou".

- **Elas entram no `DIAS`** (`montarRotinas`), nos dias delas e depois das fixas. É por
  isso que o Hoje, a grade da Semana, a revisão, o aviso do telefone e o widget as
  mostram: todos já liam essa lista. As fixas ficam no lugar, sem cópia, porque há
  título calculado na hora da leitura.
- **`desde` é o dia em que ela passou a valer nesses dias.** Nasce no dia da criação e
  recomeça quando os dias mudam, para a revisão não cobrar o que ainda não existia.
  Trocar só o nome não mexe nele.
- **Um domínio, duas chaves.** A marca é `AAAA-MM-DD/id`, como a das fixas. A rotina é
  `def/<id>`, com `{t, dias, desde}`. Remover é lápide, sem o nome; e essa linha não
  tem `expira_em`, porque a rotina dura até você tirar. Quem escreve é só o
  `tocarMinhaRotina`; quem recebe, o `mesclarRotina`.
- **O `id` começa por `rot-`** e é conferido na chegada, porque vai parar num `onclick`.
  É também o que diz, na revisão da semana, que a marca foi de uma rotina sua: ela conta
  mesmo depois de a rotina mudar de dia ou sair.
- **O nome é texto livre.** Onde ele aparece, passa pelo `escapeHtml`.
- **O formulário fica numa variável** (`ROTINA_FORM`), e não só na tela, porque o Hoje é
  redesenhado inteiro a cada marca, sua ou do outro aparelho.
- **Versão que não conhece a forma `def/`** a guarda no cache sem usar. A primeira
  abertura da versão nova a repassa, junto com a do aviso de metas, e só essas duas: a
  marca do dia toda versão conhece (`reaplicarDoCache`).

O aviso das 12h e das 18h lista até seis rotinas em aberto, para as suas não caírem no
"e mais 1" do sábado, que já tem quatro fixas.

Testes: `teste_sync.js`, seções 87 e 88; `teste_hoje.js`, seção 48d; `teste_avisos.mjs`.

#### Rotinas não marcadas — fora da tela

Havia aqui um `<details>` recolhido com as rotinas dos últimos sete dias que
ficaram sem marca, com botões de marcar e dispensar. **Ele não é mais desenhado
no Hoje**: a chamada `renderAtrasadas()` está comentada em `js/30-render.js`.

**A implementação continua inteira** — `renderAtrasadas`, `atrasadas`,
`marcarAtrasada`, `dispensarAtrasada`, `podarDispensados`, `ATRASO_DIAS` e a
chave `cron:hoje-dispensados` —, e voltar é descomentar uma linha.

Ela fica por uma razão que não é sentimental: **`atrasadas()` não pertence só a
esse painel.** A revisão dominical a chama para montar o bloco *Ficou para trás*
(`revisaoDaSemana`, em `js/20-regras.js`), e apagá-la levaria junto um pedaço do
domingo. Retirar o painel da tela não muda nada disso: nenhuma rotina, nenhuma
marcação, nenhum dado.

### 2b. Motor de prioridades

Quando você não preencheu as três vagas, o sistema **sugere** — no máximo duas,
e nunca ultrapassando três no total.

```
0 manuais → 2 sugestões      2 manuais → 1 sugestão
1 manual  → 2 sugestões      3 manuais → 0
```

**Classifica, não pontua.** Nenhuma soma, nenhum corte numérico — a primeira
regra que casa vence, e a classe vai para a tela junto do motivo:

| # | Classe | Quando | Motivo exibido |
|---|---|---|---|
| 1 | URGENTE | mês-alvo (`proj.mes`) vencido ou a ≤45 dias | "atrasado 1 mês" |
| 2 | DECISÃO | etapa atual é `prova: estrela` | "depende de uma decisão sua" |
| 3 | RETOMADA | ≥14 dias sem avanço (`sub.em`) | "18 dias sem avanço" |
| 4 | ESTRATÉGICO | painel `peso: alto` **e já começado**, ou priorizado nas últimas 4 semanas | "prioridade estratégica" |
| 5 | EM CURSO | etapa atual com `st: 1` | "começado e não terminado" |
| — | NORMAL | o resto | não é sugerido |

Desempate: classe → prazo (asc) → dias parado (desc) → peso do painel →
`painel/projId` alfabético. A última chave garante resultado **estável**: nada
aleatório, nada dependente da hora.

Fora sempre: concluído · sem etapa aberta · adiado com `voltar_em` futuro ·
abandonado · inaplicável · já é prioridade manual · dispensado · já visível numa
rotina · peça do banco de ideias (ver "A esteira é uma fila").

**Peso alto não elege sozinho.** Um painel estratégico com doze projetos dentro
não diz qual importa hoje. Exige-se vínculo real: o projeto já começou, ou você
já o escolheu à mão recentemente.

**Sugestão não é decisão.** É derivada a cada desenho e nunca gravada. "Adotar"
chama `addPrioridadeTrilho()` — o mecanismo e o toque que já existiam. "Agora
não" grava em `cron:retomadas-adiadas`, a mesma chave das retomadas: dispensar
num lugar silencia nos dois.

`sinaisDeProcesso()` devolve `[]` — é por ali que os Processos (Fase 4) entram,
sem tocar no núcleo do motor.

O único botão a girar se você discordar: `peso` em `PAINEIS`, uma palavra por
painel.

### 3. Retomadas
Projeto importante sem avanço há 14 dias ou mais. **Lembrete, não cobrança** — e
nunca vira prioridade sozinha.

A data vem de `sub.em`, que já atravessa aparelhos. Cinco filtros evitam o
falso abandono: só projeto já começado; `vida` adiado/abandonado/inaplicável
fica de fora; `voltar_em` no futuro é respeitado; concluído sai; a peça do banco
de ideias espera de propósito e também sai.

O texto é sempre "N dias sem avanço" + **o estágio real do Trilho**.

### 4. Metas do mês
Uma lista por mês, sua. O app semeia só as entregas da esteira, que em 2027 caem em
março e em dezembro. Meta em aberto não atravessa o mês sozinha: aparece um aviso com o
botão de trazer, e fechá-lo num aparelho o fecha nos outros.

### 5. Datas importantes
Cinco eventos futuros na primeira tela, da mais próxima para a mais distante,
com o contador grande. As demais ficam atrás de "ver todas" e **nunca são
apagadas** de `cron:eventos`.

Cada evento é endereçado pelo **id**, nunca pelo índice da tela.

**A candidatura vira data (29/12/2026).** Marcar "vou me candidatar" ou "vou
submeter" cria uma data importante com o prazo e um título curto.

- **O dia** é o prazo. Sem prazo final, é a consideração plena, e o título diz. Sem
  nenhum dos dois, o cartão da vaga oferece um campo para pôr a data à mão.
- **Sair da marca tira a data:** desmarcar, descartar, arquivar, enviar ou desistir.
- **O prazo que muda no anúncio leva a data junto**, quando a lista de vagas é
  carregada (abas Vagas e Semana). O campo `vd` do evento guarda o dia que o app
  escreveu. Se a data não é mais a do `vd`, o autor a mudou, e o app não mexe.
- **A data apagada não volta.** A vaga continua marcada. O `acertarDatasDasVagas()` só
  cria para quem não tem linha nenhuma no cache da sincronia, viva ou apagada, e só
  com a conta em dia. A que ele cria leva o instante da marca, e por isso perde para
  qualquer edição feita em outro aparelho.
- **O id é `vg-<id da vaga>`**: dois aparelhos chegam à mesma data, e não a duas.

O nome das datas importantes não vai ao log do Actions, que é público
(`textoDoLog`, em `avisos/enviar.mjs`). Ao telefone vai inteiro.

**A caixa do Sprint EBD saiu do topo (29/12/2026)**, a pedido do autor. Era texto
fixo, escolhido pela semana do mês. As linhas da fase do mês continuam no rodapé.

### 6. Indicador de Vagas
Uma linha (`6 novas · 2 para revisar`). A triagem inteira continua na aba Vagas.

---

## Revisão dominical

**Domingo é informação. Segunda é decisão.**

No domingo o Hoje abre com a revisão da semana que termina. Ela mostra o que
aconteceu, o que ficou aberto e o que merece atenção — e para aí. **Não escolhe
prioridade, não cria tarefa e não diz o que fazer na semana que vem.**

> "Patriotismo ficou 18 dias sem avanço" é informação.
> "Trabalhe em Patriotismo" seria decidir por você.

Quatro blocos, uma tela de celular:

| Bloco | O que traz |
|---|---|
| **Concluído** | etapas de trilho fechadas, metas, prioridades cumpridas, rotinas marcadas |
| **Ficou para trás** | prioridades sem avanço, rotinas não marcadas, sugestões não adotadas |
| **Atenção** | projetos parados (`retomadas()`) e o resumo dos processos |
| **Próxima semana** | datas, prazos e oportunidades nos próximos 14 dias — **lista o que vem, não o que fazer** |

### Cada coisa na sua fonte de verdade

Nenhuma heurística nova. O digest pergunta a quem já sabe:

| Item | Fonte |
|---|---|
| etapa de trilho | `cron:registro` (o diário) **+** `st` do subitem (o saldo) |
| prioridade livre | `feito_em`, na própria prioridade |
| rotina | `cron:checks`, pelo `atrasadas()` que já existia |
| meta | a própria meta, com o seu `done` |
| processo | `toeflFase()`, o resumo que o processo já publica |

**A regra das três condições** para "concluído nesta semana", e cada uma existe
por um caso real: o `cron:registro` grava os dois sentidos, e nas linhas reais
de 30/08 há `de=1 para=2` seguido de `de=2 para=0` no mesmo subitem, no mesmo
dia. Contar `para===2` ingenuamente diria duas etapas concluídas; a verdade é
zero. Então:

1. existe linha com `para===2` dentro da semana;
2. ela é o **último** movimento daquele subitem na semana;
3. o subitem está com `st===2` **agora**.

A 3 é o saldo, a 2 é o diário. Manter as duas preserva a distinção entre
registro histórico e estado atual: se discordarem, o item não entra.

### Manual, sugestão e rotina não se confundem

O digest rotula as três origens. Uma sugestão do motor aparece como *"o sistema
sugeriu X; não foi adotada"* — **nunca** como escolha sua. Sugestão adotada
some da lista por construção: o motor já exclui o que virou manual.

### As rotinas marcadas contam as de todos os aparelhos

`cron:checks:` foi local até a Fase 9D.4, e por isso a linha dizia *"neste aparelho"*.
Desde então a marca da rotina viaja como as etapas, as metas, as prioridades e os
eventos, e a ressalva saiu da tela.

### Nada é gravado

A revisão é **inteiramente derivada**: nenhuma chave nova de `localStorage`,
nenhum tipo de toque, nenhuma cópia do resumo. Calcular e desenhar duas vezes
não muda um byte do aparelho — há teste disso. E **não existe caixa para marcar
a revisão**: nada de `dom-revisao` ou `dom-planejar`. Ela acontece por existir.

---

## Processos

**Processo é a estrutura completa de um trabalho complexo. Hoje é a ação que
precisa ser feita agora.** Até a Fase 4 as duas coisas moravam na mesma tela: o
guia inteiro do TOEFL abria numa gaveta dentro do Hoje.

### TOEFL

A aba responde: em que fase estou · o que falta para fechá-la · o que é núcleo e
o que é reforço · qual o objetivo · em que ritmo · se estou atrasado em relação
ao calendário previsto · se preciso recalibrar · qual é a ação concreta agora.

Três decisões do modelo, todas anteriores à Fase 4 e todas preservadas:

- **A fase anda pelo núcleo, não pelo calendário.** `currentFaseId()` devolve a
  primeira fase cujo núcleo não fechou. As datas do `TOEFL_PLANO` viraram aviso.
- **Núcleo × reforço.** `n:true` trava a fase seguinte; `n:false` vale a pena e
  não congela nada — é onde mora o que depende de terceiros.
- **Recalibrar não reescreve o plano.** `TOEFL_PLANO` é a memória do que se
  previu; a recalibragem acrescenta uma leitura, e ela vale para a prova em que
  foi feita: mudou a data da prova, a guardada deixa de aparecer.

**A prova é em outubro ou novembro de 2027** (refeito em 27/12/2026; era
30/11/2026). Sem dia marcado, a conta usa 30/10/2027, o sábado do meio da janela,
e a tela diz que a data é provisória. Quando a prova for marcada: o dia certo vai
em `TOEFL_PLANO.prova`, e a linha `janela` sai.

**O ritmo sobe até a prova** (`TOEFL_RAMPA`). Antes era uma sessão em cada dia
útil, o ano todo:

| a partir de | dias por semana | quais | fase prevista |
|---|---|---|---|
| 04/01/2027 | 2 | quarta e sexta | 1 · Fundamentos |
| 05/04/2027 | 3 | segunda, quarta e sexta | 2 · Drilagem dirigida |
| 05/07/2027 | 4 | segunda, quarta, quinta e sexta | 2 · Drilagem dirigida |
| 30/08/2027 | 5 | segunda a sexta | 3 · Simulados & refino |

Toda etapa começa numa segunda. Fora do plano (antes do começo, e do dia da prova
em diante) o TOEFL não pede nada, e o domingo só cobra os dias em que ele pediu.

> **O `id` de cada item do `TOEFL_GUIA` não pode mudar** — nem ser reaproveitado
> em outro item. Até a Fase 6A as marcações moravam em `cron:toefl-guia:<fase>`
> indexadas por **posição**, e o intocável era a ordem: reordenar moveria as
> marcações para os itens errados, em silêncio. Agora elas moram em
> `cron:toefl-guia` endereçadas pelo `id`, e o risco mudou de lugar — a ordem e
> o texto ficaram livres, o `id` é que é a identidade.

### A ponte Processo → Hoje

O Hoje não sabe o que o TOEFL faz na terça: **ele pergunta**, por data.

```
TOEFL_RAMPA (o dia pede?) + TOEFL_FILA (qual exercício)
      ──► toeflDoDia("2027-01-06") ──► acaoDoDiaDoProcesso("toefl") ──► a linha do Hoje
```

Cada sessão pede o próximo exercício da fila (Reading, Listening, Vocabulário,
Writing, Speaking), e a fila recomeça a cada etapa. A posição sai da **data**, e
não das marcas: iPhone, Mac, aviso e widget chegam ao mesmo exercício, e a sessão
que falhou não empurra as outras. Com cinco dias por semana, a conta volta a ser a
de antes: segunda Reading, sexta Speaking.

As rotinas em `DIAS` carregam `processo:"toefl"` e nenhum texto. O `id` não
mudou — é dele que `cron:checks:` depende. Sem essa inversão, mover o guia de
aba teria sido só mudar HTML de lugar.

### Duas fontes, um contrato

`PROCESSOS` é uma lista com as funções de cada entrada (`resumo`, `acaoDoDia`,
`linhas`, `corpo`, `acoes`), todas já existentes no caso do TOEFL. Ela deixou de
ser *a* lista e passou a ser a lista dos processos **escritos à mão**. O que a
aba desenha é `processosVisiveis()`:

```
PROCESSOS (à mão: o TOEFL)        ──┐
                                     ├──► processosVisiveis() ──► aba Processos
projetos de Trilho iniciados       ──┘     (TOEFL primeiro, depois painel/projeto)
```

Um projeto de trilho vira processo por `processoDeTrilho(pid, pr)`, que adapta
**dados que já existiam**: `pr.t`, `pr.n`, os `subs` com `t`, `st`, `vida`, `em`,
`onde` e `prova`, mais o `estagioDoTrilho()` de sempre. **Nenhum metadado novo,
nenhum cadastro paralelo, nenhuma chave de `localStorage`, nenhum tipo de toque.**

**Iniciado é uma definição só.** `projetoComecou(pr)` — alguma etapa em andamento ou
feita (`st > 0`) — é a mesma regra do motor de prioridades e das retomadas. Nomeá-la
é o que impede a aba de discordar do motor sobre o mesmo projeto. Concluído fica de
fora. Até 27/12/2026 bastava a data (`em`): uma etapa marcada e logo desmarcada punha
o bloco em Processos, e ele era cobrado como parado. Adiar também não inicia. O número
à direita do cartão são os dias do calendário desde a última mudança ("hoje", se foi hoje).

**O processo derivado é somente leitura.** `acaoDoDia()` devolve `null` e
`acoes()` devolve vazio, as duas por decisão:

- um artigo não tem semana como a `TOEFL_RAMPA`, e inventar uma seria inventar
  metadado. Por isso **Processos nunca cria tarefa diária**;
- concluir etapa continua sendo do Trilho, do Hoje e do pipeline, pelo toque
  `registro`. Um segundo lugar de marcar seria um segundo mecanismo de conclusão.

**A medida honesta é "X de Y etapas".** O campo `sub.medida` (`{feito, total}`)
existe no esquema e já é desenhado nos Trilhos, mas está **vazio em todos os
subitens** — usá-lo aqui seria inventar tamanho. Ele continua opcional e vazio;
preenchê-lo é trabalho do Cowork, não desta tela. Subitem `inaplicavel` sai da
conta: não é etapa que falta, é etapa que não existe para aquele projeto.

O texto de cada etapa é **verbatim** o do trilho. `prova: "estrela"` aparece como
*depende de você* e `prova: "maquina"` como *pelo pipeline*; `onde` aparece com o
valor que tem (escrivaninha, celular, cowork). A ordem da lista é estável —
painel e projeto, sem heurística de "estágio mais avançado" que mudaria a tela a
cada marcação.

---

## Contexto: casa / fora de casa

Só dois estados. Fora de casa significa que o telefone é o que existe. Os dois botões
saíram da tela em 10/09/2026, porque ninguém trocava de lugar à mão: o valor ficou em
"casa", e a regra abaixo espera um gatilho melhor do que um botão.

**Restringe, não pontua.** Uma prioridade sua continua no topo esteja você onde
estiver — só ganha o aviso "pede computador". Rebaixar a escolha do usuário por
causa do lugar seria o sistema decidindo por ele.

---

## Trilhos

Estruturas de longo prazo. `estagioDoTrilho(painel, projeto)` devolve o primeiro
subitem não concluído, pulando "não se aplica".

**O Hoje nunca inventa o estágio de um projeto.** O texto exibido é o do
subitem, verbatim. Nunca "trabalhar no artigo".

**Na lista de leitura, o adiado não tranca a fila (27/12/2026).** Os painéis com
`leitura: true` (as leituras da filosofia e as de religious studies) não são uma
sequência de etapas: se o texto da vez não está à mão, lê-se o seguinte. O item
adiado e o abandonado passam a vez, e o adiado a retoma quando chega a data de
voltar. Se só resta o que foi adiado, ele aparece com o selo, e nunca um
"concluído". Na esteira nada mudou: a etapa adiada segura as seguintes.

**O pós-doc são dois painéis (27/12/2026).** No Brasil (`posdoc`) há um projeto e um
edital por ano. No exterior (`posdocfora`) a chamada decide o tema, o tamanho e o
prazo, e por isso ele tem duas partes fixas, os projetos que ficam prontos em inglês
(`pf1`, `pf2`) com os documentos (`pf3`), e uma variável: cada chamada é uma ficha.
O bloco `pd3`, que juntava os dois, saiu.

- **O modelo** (`CHAMADA_DE_FORA`, campo `modelo` do painel) aparece no fim do painel,
  tracejado, com os sete passos. Não é uma peça: não se marca, não conta no total e
  nunca é sugerido.
- **A ficha** é um item feito à mão (`origem: "manual"`) com os passos do modelo, e por
  isso atravessa aparelhos sem nada novo no banco. Quem a cria é o `abrirFicha`: o
  nome sobe primeiro, os passos depois. O botão "+ Nova chamada" pergunta o nome; o da
  aba Vagas o tira do anúncio (ver "Vagas").
- **Mudar o modelo** muda as fichas seguintes. As já abertas ficam como estão.

**A etapa pode chegar antes do item.** O banco entrega as linhas por hora de chegada.
Se o nome da ficha é trocado, a linha dele passa para o fim da fila, e um aparelho
novo recebe os passos quando a ficha ainda não existe. Por isso, ao criar um item, o
`aplicarEstruturaProjOnline` aplica as etapas dele que já estavam no cache.

**O painel guardado em que ninguém mexeu se renova** (`renovarIntocado`, no
`10-nucleo.js`). O que sai da semente não sai do aparelho: a cópia guardada continua
com o bloco antigo. Na primeira abertura da versão, antes do `mesclarEntrada`, cada
bloco do `posdoc` e das `leituras` sem nenhum sinal seu (etapa marcada ou adiada, item
seu, nome trocado, arquivo, ou decisão recebida de outro aparelho) dá lugar à semente.
O bloco com sinal fica como está; se já saiu da semente, vai para o fim do painel. A
marca desfeita não é sinal: só deixou a data. Um painel publicado no `entrada.json` não
deve passar por aqui: os textos dele não vêm da semente.

Testes: `teste_sync.js`, seção 85; `teste_hoje.js`, seção 48b (as duas portas).

**As leituras da filosofia são uma lista por artigo.** O bloco leva o id da peça
na esteira (`a13`, a politeia), e o id da leitura é `<peça>-l<n>`, para não se
confundir com o da etapa. Em 2027 só a lista da politeia fica aberta; as outras
entram no `FILOSOFIA_DEFAULT` quando a peça abrir. A lista diz o que ler, e não o
que falta obter.

**As de religious studies são um núcleo e quatro listas em reserva (27/12/2026).** Eram
seis blocos abertos com 29 leituras. Agora só o núcleo (`rs1`, seis leituras) está
aberto; teoria e método, ética religiosa, introdução à religião, e sociologia e
antropologia (`rs2` a `rs5`) esperam a situação que pede cada uma.

- **A lista em reserva** tem o campo `reserva`, com o texto que diz quando abrir, e
  nasce `vida: "arquivado"`. Aparece no fim do painel, tracejada e sem ponto para
  marcar, com o botão "Abrir esta lista". Abrir é o `restaurarProj` de sempre, e
  guardar é o `arquivarProj`, sem pergunta: as duas decisões atravessam aparelhos pelo
  `estrutura_proj`, e as leituras feitas ficam.
- **Ela não encerrou.** Não entra em "Encerrados" nem na conta dele, e o
  `publicarEstruturaAntiga` não a manda ao banco: nascer fechada é desenho, e não
  decisão.
- **`abreCom`** é a peça da esteira que abre a lista sozinha, quando chega a vez dela ou
  quando ela é iniciada (`abrirListasDoArtigo`, em cada abertura do app). A de ética
  religiosa abre com a `a08`. Isso não escreve no banco e só vale enquanto não houver
  decisão sua sobre a lista.
- **A ordem do painel é a da leitura.** Com mais de uma lista aberta, a que você abriu
  vem antes do núcleo.

Testes: `teste_hoje.js`, seções 48 e 48c; `teste_sync.js`, seção 86.

### Conclusão automática

```
pipeline de produção do texto, no Cowork
   └─► etapa concluída
        └─► cron_pipeline_marcar('painel/projeto/etapa'), pelo conector do Supabase
             └─► cron_estado ──► Hoje e Trilhos, em segundos
```

Você não precisa voltar ao Cronograma para marcar o que o pipeline fechou. O detalhe
está em *A marcação instantânea pelo Cowork*.

**`prova: "estrela"`** marca a etapa cuja conclusão é decisão sua. A função
**recusa** essas etapas, porque o relógio do Cowork venceria a sua decisão e a
apagaria. O Hoje mostra o selo "depende de você" nelas.

Nunca criar um segundo mecanismo de conclusão.

---

## Sincronização pelo GitHub (a antiga)

> **Este caminho não existe mais.** Os toques, a dobra e o `estado.json` saíram na
> Fase 9G. O de hoje está em *Fase 9 — Estado compartilhado online*, e o resumo, em
> *Estado atual*, no fim dela. A seção fica porque explica decisões que continuam
> valendo: por que o TOEFL não tem lápide, por que o silêncio da retomada é uma data,
> por que a recalibragem não viaja. Só o que ela diz das rotinas mudou: a marca do dia
> e a dispensa, aqui locais, viajam desde a 9D.

Sete coisas atravessavam aparelhos, cada uma com um tipo de toque:

| Tipo | Vai para | Chave |
|---|---|---|
| `registro` | `itens` | `painel/projeto/subitem` |
| `triagem` | `triagem` | id da vaga |
| `meta` | `metas` | `AAAA-MM/id` |
| `evento` | `eventos` | id do evento |
| `prioridade` | `prioridades` | `AAAA-Wnn/id` |
| `toefl` | `toefl` | `id` do item do guia |
| `retomada` | `retomadas` | `painel/projeto` |

**O progresso do TOEFL atravessa aparelhos desde a Fase 6A.** Fechar o núcleo
no computador avança a fase no celular. O mapa é `cron:toefl-guia`, plano e
endereçado pelo `id`: `{iid: {feito, em}}`. O toque leva o mínimo —
`{iid, feito}` —, sem fase, sem texto e sem índice: os dois primeiros moram no
`TOEFL_GUIA`, que é estrutura da página, e o aparelho que desenha os lê de lá.

**Não há lápide `del` aqui**, e a exceção tem razão: o item do guia não é coisa
que você cria, é estrutura — não pode ser apagado, só marcado ou desmarcado.
Desmarcar viaja como `feito:false` com instante próprio. **Ausência não é
`false`**: é "nunca decidido".

*Migração.* As marcas antigas por posição sobem uma vez por aparelho, guardadas
por `cron:toefl-migrado`, com o instante-piso `TOEFL_EM` — bem no passado, para
nunca vencerem uma marca feita depois. **Só o que é exatamente `true` sobe**: se
a ausência viajasse como `false`, um aparelho que migrasse mais tarde apagaria
marca legítima de outro. Como só sobem as verdadeiras, dois aparelhos migrando
em ordens diferentes produzem **união**, nunca subtração. As chaves antigas
`cron:toefl-guia:<fase>` **não são apagadas**: ficam como rede de segurança.

**O silêncio da retomada atravessa desde a Fase 6B.** Dispensar uma retomada
no celular cala no Mac. O mapa é `cron:retomadas-adiadas`, agora
`{painel/projeto: {ate, em}}`, e o toque leva só `{pid, projId, ate}` — sem
título, sem estágio, sem texto: o projeto é lido do trilho no aparelho que
desenha.

O `ate` é **data absoluta, não duração**. Um toque que chega três dias depois
carrega a data que foi decidida; se viajasse "+14 dias", a latência da rede
mudaria o resultado.

**Não há lápide aqui**, e a razão é própria: não existe operação de
dessilenciar. A entrada morre pela data que ela mesma carrega, e vencida ela
some dos dois leitores — `retomadas()` e `motorDePrioridades()` — sem toque
nenhum. A chave é compartilhada com o "agora não" das sugestões do motor, como
sempre foi: silenciar num lugar silencia nos dois, agora entre aparelhos também.

*Migração.* Converter e publicar são coisas diferentes: **toda** entrada vira
`{ate, em}` e continua no aparelho, mas **só as que ainda calam viram toque** —
publicar uma silenciada vencida seria história pública permanente por nada.
Guardada por `cron:retomadas-migrado`, com o piso `RETOMADA_EM`.

*Migração das prioridades cumpridas (04/09).* As marcas que ficaram no
`cron:checks` da semana corrente viram `feito_em` na própria prioridade, uma vez
por aparelho, guardada por `cron:prio-feito-migrado`. **Não publica toque**, e
essa é a diferença em relação às duas migrações acima: `cron:checks:` sempre foi
local *por decisão* — é a ressalva "neste aparelho" da revisão dominical —, e
uma marca que nunca atravessou aparelho não pode passar a atravessar
retroativamente. Ela só muda de gaveta, dentro do aparelho. A chave antiga
**não é apagada**, pela mesma razão da migração do TOEFL.

**A recalibragem continua local.** `cron:toefl-recalibrado` é cache de uma
derivação — `calcularRecalibragem()` a refaz a partir do plano, da fase corrente
e do que falta, e as duas últimas agora sincronizam. Sincronizar a leitura seria
sincronizar valor derivado. Não existe tipo de toque `recalibrado`.

`cron:checks:` (**só rotinas**, desde 04/09), `cron:hoje-dispensados` e
`cron:contexto` (casa/fora) seguem locais, cada um pela sua razão. O lugar onde você está é um fato físico
do aparelho. O dia marcado é do aparelho por decisão — a revisão dominical
exibe a ressalva "neste aparelho". E `cron:hoje-dispensados` **não é equivalente
à retomada adiada**: ela endereça um projeto durável e vale até uma data; ele
endereça a ocorrência de uma rotina numa data passada, vale sete dias, é podado
na escrita e **depende de `cron:checks:`** — dispensar só faz sentido sobre uma
rotina não marcada, e "não marcada" é fato local. Sincronizar algo projetado
para ser esquecido em sete dias custaria histórico permanente, em repositório
público, por um valor que morre numa semana.

Regras invioláveis:

- a página **enfileira toques**; nunca escreve em `estado.json`;
- `estado.json` é escrito **só** por `scripts/dobrar_toques.py`;
- vence o relógio, item a item — toque atrasado entra no histórico mas não
  manda no estado;
- apagar deixa **lápide** (`del: true`): ausência não é desconhecimento;
- toque de tipo desconhecido não é descartado — vai para o histórico;
- **nada** se perde: o histórico nunca é podado.

**A prioridade de trilho não carrega o texto da etapa** — carrega o endereço
(`painel` + `projId`). O estágio é lido no aparelho que desenha. Se o texto
viajasse, o celular mostraria a etapa de quando a prioridade foi criada.

**`feito_em` viaja como data, e não como booleano.** A regra de tela depende de
*quando* a prioridade foi cumprida; um booleano obrigaria cada aparelho a
adivinhar o dia, e o aparelho que recebesse a marca no dia seguinte a exibiria
como se fosse de hoje. Vazio é "não cumprida" — é o valor de quem nunca foi
marcada e o de quem foi desmarcada, que para a tela são a mesma coisa.

> O repositório é público. Só suba o que pode ser público. O histórico nunca é
> podado: um título publicado uma vez fica público para sempre.

---

## Fase 9 — Estado compartilhado online

> **Isto é um registro.** Cada etapa está escrita como era no dia dela, e o que uma
> deixou em aberto outra resolveu depois. O resumo do que vale hoje está em *Estado
> atual*, no fim. Quando duas partes discordam, vale a de data mais nova.

A Fase 8 fechou o ciclo de notificação. A Fase 9 muda a coisa de baixo: **o
estado do Cronograma deixa de pertencer ao aparelho e passa a pertencer à
conta.** Qualquer alteração feita em qualquer aba, em qualquer aparelho, chega
aos outros quase imediatamente — não porque cada painel ganhou sincronização
própria, mas porque passa a existir *uma* infraestrutura de estado que todos os
painéis usam.

O desenho até aqui era:

```
GitHub  →  toques/  →  dobrar_toques.py  →  estado.json  →  aparelhos
```

O desenho da Fase 9 é:

```
                      Supabase / PostgreSQL
                    estado · registro · base
                              │
                 ┌────────Realtime─────────┐
                 │            │            │
              iPhone         Mac         Cowork
               cache        cache       (pipeline)
```

### Por que não bastava consertar Prioridades

O sintoma que abriu a fase foi uma prioridade marcada no Mac e não vista no
iPhone. O diagnóstico foi outro: **o problema não é de nenhum painel, é da
forma como todos sincronizam.** A auditoria contou

- **13 pontos de escrita** chamando `enfileirarToque()` em três arquivos;
- **8 blocos aplicadores** escritos à mão dentro de `buscarEstado()`.

São **dois caminhos cabeados à mão por domínio**, e cada domínio novo custa mais
dois. Consertar Prioridades teria sido um nono bloco.

Mas a auditoria achou também a boa notícia: **os sete domínios que já viajavam
obedeciam à mesma regra, letra por letra** — chave por id, valor com `em`, vence
o relógio item a item, empate fica como está, lápide onde há remoção, "receber
não é tocar". A abstração já existia de fato; só não existia em código. A Fase 9
não inventa um contrato de sincronização: **extrai** um que sete domínios já
cumprem. E o `estado.json` atual é o oráculo contra o qual verificá-la.

### A auditoria do estado mutável

Todo dado do Cronograma, com o seu escritor, o seu destino e a decisão da fase.

**Atravessa aparelhos hoje** — vira domínio de `cron_estado`:

| Dado | Chave local | Escritor | Domínio na Fase 9 |
|---|---|---|---|
| progresso do subitem (`st`, `vida`, `motivo`) | `cron:<painel>` | `logar()` | `item` |
| triagem de vagas | `cron:triagem` | `vgMarcar` | `triagem` |
| metas do mês | `cron:metas:AAAA-MM` | `editMeta` | `meta` |
| datas importantes | `cron:eventos` | `editEv` | `evento` |
| prioridades da semana | `cron:prioridades:AAAA-Wnn` | `editPrioridade` | `prioridade` |
| guia do TOEFL | `cron:toefl-guia` | `marcarGuia` | `toefl` |
| retomadas silenciadas | `cron:retomadas-adiadas` | `adiarRetomada` | `retomada` |
| registro datado | `cron:registro` | `logar()` | tabela `cron_registro` |

**Não atravessa hoje, e deveria** — a lacuna que a fase fecha:

| Dado | Chave local | Escritor | Por que não viajava |
|---|---|---|---|
| criar / renomear projeto e subitem | `cron:<painel>` | `addProj`, `addSub`, `editProj`, `editSub` | nunca emitiu toque: a estrutura era do `entrada.json` |
| abrir a ficha de uma chamada | `cron:posdocfora` | `abrirFicha` | nasceu em 27/12/2026, já online: `estrutura_proj` e `estrutura_sub` |
| arquivar / restaurar | `cron:arquivo` | `delProj`, `delSub`, `restaurarArquivo` | mecanismo próprio, fora do toque |
| rotinas marcadas | `cron:checks:AAAA-MM-DD` | `toggleCheck` | histórico público permanente por um valor semanal |
| rotinas criadas pelo app | `cron:rotinas` | `tocarMinhaRotina` | nasceram em 27/12/2026, já online: `rotina`, na chave `def/<id>` |
| avisos dispensados | `cron:hoje-dispensados`, `cron:metas-aviso:AAAA-MM` | `dispensarAtrasada`, `dispensarAviso` | idem; o de metas, só em 27/12/2026 |

**Continua local, e a razão sobrevive:**

| Dado | Razão |
|---|---|
| `cron:contexto` (casa/fora) | é um fato **físico** do aparelho. Sincronizá-lo faria o Mac em casa achar que saiu |
| `cron:aparelho` | é a identidade do aparelho; compartilhá-la a destruiria |
| `sync:token` | é segredo, e nunca sai daqui |

**Não sincroniza porque é derivado ou cache** — sincronizar valor derivado é
sincronizar consequência em vez de causa: `cron:toefl-recalibrado`,
`cron:feed-cache`, `cron:entrada`, `cron:entrada-aplicada`. (`cron:la-fora`
estava nesta lista até a 9G-3, que a aposentou junto com o acervo.)

**Não sincroniza porque é estado de tela:** `cron:paineis-open`,
`cron:painel-open:*`, `cron:processo-open:*`, `cron:toefl-guia-open`,
`cron:grade-open`, `cron:atrasadas-open`, `cron:retomadas-open`,
`cron:eventos-tudo`.

**Não sincroniza porque é maquinaria local:** `cron:schema-versao`, os
`cron:*-migrado`, `cron:*-seed`, `cron:relogio`, `cron:relogio-bases`,
`cron:ultimo-backup` e os arquivos de registro excedente. (`cron:toques`, a fila
de subida, saiu na 9G-2.)

### As quatro decisões

**1. Conta única, autenticada — e-mail e senha, cadastro público desligado.**

A Fase 8 pôde usar a chave *publishable* — pública por desenho, versionada em
`js/00-config.js`, num repositório público — porque a RLS de
`cron_push_inscricao` permite **apenas INSERT** e não devolve linha nenhuma.
Não há o que ler.

A Fase 9 é o oposto: existe para ser lida e reescrita. Com uma política aberta
ao `anon`, essa mesma chave versionada daria o Cronograma inteiro a qualquer
pessoa. Por isso **nada em `cron_estado.sql` é acessível ao `anon`**: toda
política exige `authenticated` **e** `dono = auth.uid()`.

Senha, e não magic link: o link exige SMTP e o e-mail embutido do plano
gratuito é limitado a poucos envios por hora — você descobriria isso sem sessão
no iPhone, no pior momento. Senha é uma chamada, a sessão persiste e se renova,
e a conta é criada à mão uma vez.

**2. O relógio continua sendo o do aparelho.**

Com um Postgres na frente, a tentação é usar `now()` como relógio do LWW. Seria
um erro: uma marcação feita **offline** às 9h e enviada às 18h venceria a
marcação legítima das 17h no outro aparelho — a fila offline passaria a
corromper o estado em vez de preservá-lo. É a mesma razão pela qual as migrações
da Fase 6 publicaram com instante **antigo**.

`em` é o instante monotônico do aparelho, gerado por `instanteDoToque()`, e é ele
que decide. `servidor_em` existe e é **auditoria**: nunca decide nada.

A diferença em relação ao que havia é que "vence o relógio" deixa de ser uma
promessa cumprida por oito trechos de JavaScript e passa a ser **recusada pelo
servidor**: um `UPDATE` cujo `em` não seja estritamente mais novo é descartado
em silêncio por um gatilho — que é literalmente a regra escrita.

**3. A base privada muda o que pode viajar.**

Três remendos existiam só porque o repositório é público e o histórico nunca é
podado, e nenhuma dessas razões sobrevive a uma base privada:

- o **`motivo` volta a viajar**. O `semMotivo()` e o rótulo *"motivo registrado
  no outro aparelho"* saem;
- o **título de evento privado volta a viajar**. O campo `priv` deixa de ser
  uma amputação e vira preferência de exibição;
- **`cron:checks:` e os avisos dispensados passam a viajar.** A ressalva
  *"neste aparelho"* da revisão dominical **sai da tela**: ela nunca foi um
  objetivo de produto, era a racionalização de um limite técnico. Marcar uma
  rotina no Mac e o iPhone mostrar o dia incompleto é exatamente a discordância
  que faz alguém deixar de confiar no app.

Consequência que vale registrar: com as rotinas viajando, o motor de prioridades
passa a divergir entre aparelhos **apenas** por contexto e por relógio — que é a
divergência correta e desejada. **Sincronizam-se as fontes de verdade; os
derivados continuam sendo recalculados em cada aparelho**, como já eram.

**4. Uma linha por item, nunca um JSON gigante.**

Marcar uma etapa não pode reescrever todos os trilhos — nem no tráfego, nem no
Realtime, nem no conflito. `cron_estado` é genérica na **forma**
(`dominio` + `chave` + `valor`), mas a granularidade é a do **item**: cada
subitem, cada meta, cada vaga é uma linha própria, com relógio próprio e evento
Realtime próprio.

A forma genérica é o que permite **um** aplicador em vez de oito, e é uma
tradução mecânica do `estado.json` — o que torna a etapa de escrita dupla
verificável linha a linha. Onde a estrutura justificar tabela própria, ela ganha
tabela própria: é o caso do registro e da base da estrutura.

### Os dois escritores dos Trilhos

O pipeline e você escrevendo nos mesmos Trilhos era o risco arquitetural da
fase. A auditoria o dividiu em dois, e só um deles é problema.

**Marcar já é de dois escritores hoje, e funciona.** O
`dobrar_toques.py --registrar` publica com `aparelho: "cowork"` e entra pela
mesma porta que o iPhone — o pipeline **é um aparelho como os outros**, sem
caminho privilegiado, e o LWW resolve. E a fronteira do que a máquina pode
afirmar já está no dado: `--registrar` **recusa** subitem de `prova: "estrela"`,
que é como o `mapa_portal.json` marca as etapas cuja conclusão é decisão do
autor e não artefato. Nada disso muda na Fase 9.

**Estruturar é onde o conflito mora**, e havia ali um defeito latente:

```
10-nucleo.js:104   if(novo.t && novo.t!==alvo.t){ alvo.t=novo.t; mudou=true; }
```

O `mesclarEntrada()` conclui que discordância significa desatualização. Mas
discordância também pode significar **que você editou**: hoje, renomear um
projeto à mão é desfeito pela próxima publicação do pipeline, em silêncio. Isso
não é consequência da Fase 9 — é verdade desde a Fase 4; a Fase 9 apenas o torna
visível, ao dar ao rename um caminho de sincronização.

A causa é o merge ser de **duas vias**. A correção é uma terceira, e ela já
existe pela metade: o `entrada.json` publicado *é* a base do pipeline, e o app já
guarda a marca da última versão aplicada (`cron:entrada-aplicada`). Falta
guardar os **valores**, e é o que a tabela `cron_estrutura_base` faz:

```
o campo mudou no entrada.json desde a última publicação?
   não  → não escreve. O que você editou à mão sobrevive.
   sim  → você também mudou esse campo depois?
          não → escreve. É atualização legítima do pipeline.
          sim → conflito real: vence o relógio, e fica registrado.
```

**Não há hierarquia entre escritores. Cada um manda no que efetivamente mexeu.**
E quem escreve a base é só o pipeline: a RLS dá ao app apenas `SELECT`. Se o app
pudesse reescrevê-la, poderia forjar *"o pipeline nunca mudou isso"* e o merge de
três vias viraria de duas outra vez.

`item` e `estrutura_sub` são **linhas separadas do mesmo subitem** por isso: o
pipeline escreve estrutura, você escreve progresso, e no caso comum eles nem
tocam na mesma linha.

### O que deixou de ser caso especial

Apagar um projeto ou subitem tinha mecanismo próprio: `splice` do array mais uma
gaveta paralela (`cron:arquivo`) indexada por **posição** — que se desloca. Era,
a rigor, um segundo mecanismo de remoção, e não viajava.

O esquema v2 já declarava `arquivado` como valor de `vida` desde a reforma, e
nunca o usava: em produção só apareciam `ativo`, `adiado`, `abandonado` e
`inaplicavel`. Unificar os dois — **arquivar é `vida = "arquivado"`, restaurar é
`vida = "ativo"`** — converte apagamento e restauração em atualizações de campo
comuns, que o LWW já sabe resolver e que já viajam pelo toque `registro`. A aba
Arquivo passa a ser um **filtro**, não uma gaveta.

Somem o `cron:arquivo`, a fragilidade dos índices e um caso especial da
sincronização. É migração de dado existente, com a disciplina de sempre:
versionada, nada descartado, chave antiga preservada como rede de segurança.

### O esquema

`sql/cron_estado.sql`. Três tabelas; `cron_push_inscricao` fica intocada.

| Tabela | O quê | Escrita por |
|---|---|---|
| `cron_estado` | estado corrente, uma linha por item, onze domínios | app e pipeline |
| `cron_registro` | histórico datado, append-only, chaveado pelo id do toque | app e pipeline |
| `cron_estrutura_base` | o que o pipeline publicou por último (merge de três vias) | **só** o pipeline |

Os onze domínios de `cron_estado`, com a chave de cada um:

| Domínio | Chave | Valor |
|---|---|---|
| `item` | `painel/projeto/subitem` | `{st, vida, motivo, voltar_em, vidaDesde}` |
| `estrutura_proj` | `painel/projeto` | `{t, n, mes}` |
| `estrutura_sub` | `painel/projeto/subitem` | `{t, n, onde, prova, medida, ordem}` |
| `triagem` | id da vaga | `{st}` |
| `meta` | `AAAA-MM/id` | `{t, done, de}` |
| `evento` | id do evento | `{t, data, priv}` |
| `prioridade` | `AAAA-Wnn/id` | `{tipo, painel, projId, t, feito_em}` |
| `toefl` | id do item do guia | `{feito}` |
| `retomada` | `painel/projeto` | `{ate}` |
| `rotina` | `AAAA-MM-DD/idDaRotina`, a marca, ou `def/idDaRotina`, a rotina que você criou | `{feito}` ou `{t, dias, desde}` |
| `dispensa` | `rotina/AAAA-MM-DD/id`, `meta-aviso/AAAA-MM` ou `abriu/AAAA-MM-DD` | `{}` |

A lista é fechada por um `CHECK`, e a rigidez é de propósito: acrescentar
domínio é uma migração de uma linha, e o arquivo passa a ser a documentação
executável do que atravessa aparelhos.

**A lápide fica.** `del` é uma coluna, não um `DELETE`: um aparelho que só volta
a abrir daqui a um mês precisa saber que a meta foi **apagada**, e não que nunca
a viu — senão ele a recria na próxima subida. Ausência não é desconhecimento,
como sempre.

**A poda existe agora, e é limitada.** `rotina` e `dispensa` têm `expira_em`;
`cron_podar()` as remove, chamada pelo Actions com a chave *secret*.
`atrasadas()` lê no máximo `ATRASO_DIAS` para trás e a revisão dominical lê a
semana corrente — marcação de rotina com 90 dias não é lida por ninguém. **O
registro e as lápides continuam sem poda**: "nada se perde" vale para decisão,
não para o rastro de uma rotina que morreu de velha.

### Duas exigências que só aparecem com Realtime

**O catch-up não é robustez opcional — é o caminho principal.** O Safari do
iPhone mata o WebSocket em segundo plano. O caso real ali não é "recebe o
evento", é "reconecta e busca o delta ao voltar". É para isso que existe o
índice `cron_estado_delta` sobre `servidor_em`, e é a única coisa para que
`servidor_em` serve.

**O render precisa esperar o campo em foco.** Metade da edição do app é
`contenteditable` com `onblur`. Hoje isso é seguro porque `buscarEstado()` só
roda no boot, no `online` e no `visibilitychange`. Com Realtime, uma mudança
remota dispararia `renderTrilhos()` no meio de você digitar, e o `innerText` que
o `onblur` leria já teria sido substituído. A camada de sincronização adia o
render enquanto houver foco em campo editável.

### Ordem de implementação

| Etapa | O quê |
|---|---|
| **9A** | infraestrutura: autenticação, RLS, esquema, leitura, escrita, Realtime, reconexão, catch-up por delta, fila offline, guarda de foco no render |
| **9B** | **Prioridades** ponta a ponta — ver *9B, implementada*, abaixo |
| **9C** | prioridades, metas e eventos: lápide, períodos, `feito_em` e a repercussão entre painéis |
| **9D** | vagas, retomadas, registro, rotinas e dispensas |
| **9E** | trilhos: progresso e estrutura, com o merge de três vias e a unificação do arquivamento |
| **9F** | **escrita dupla e prova de equivalência**: os dois caminhos ativos, com comparação diária entre `estado.json` e as tabelas |
| **9G** | desativação do caminho GitHub, só depois de 9F limpa em dois ou mais aparelhos |

**O plano previa TOEFL como 9B, e foi trocado por Prioridades**, por decisão de
09/09. O argumento a favor do TOEFL era o mínimo de domínio em volta; o que
decidiu contra ele foi que Prioridades é o domínio cuja falta de sincronia
imediata abriu a Fase 9 — e é o único que exercita **os cinco verbos** (criar,
editar, marcar, desmarcar, apagar), a lápide e a chave composta de uma vez. A
infraestrutura ficou provada por um domínio difícil em vez de um fácil.

**9F é a etapa que mais reduz risco**, e é a que faltava no desenho original.
"Comprovadamente correto" não é uma impressão: é a comparação diária entre o
`estado.json` produzido pelo caminho antigo e as tabelas produzidas pelo novo.
O arnês já existe — `scripts/teste_sincronia.py` já atravessa a fronteira dos
dois aparelhos com o código de verdade dos dois lados.

**O caminho do GitHub não é desligado antes da 9G.** Ele funciona, contém muita
lógica de reconciliação testada, e é o registro de auditoria. Ele sai quando o
novo estiver provado, não quando estiver pronto.

### O que a Fase 9 aposenta

Quando 9G fechar, saem: o PAT do GitHub guardado no `localStorage` de cada
aparelho (`sync:token`), a fila `cron:toques` e o teto de reconstruções do Pages
que ditava o lote, o `semMotivo()`, a regra "toque meu não desce nunca" (toda
linha do registro passa a ter chave primária, por construção), a gaveta
`cron:arquivo` e a ressalva *"neste aparelho"*.

### 9A — a infraestrutura, implementada

`js/15-sync.js`, entre o núcleo e as regras. **Nenhum domínio está conectado** —
esse é o critério de parada de 9A — e **nada aqui desliga o GitHub**.

**Está desligada por padrão.** Sem `cron:sync-ligado`, `SYNC.iniciar()` devolve
na primeira linha e o aparelho segue exatamente como sempre foi. É o que torna
esta fase acrescentável a um aplicativo em uso: ligar é uma decisão, não efeito
colateral de atualizar.

**O SDK entra por injeção**, e só quando a sincronia está ligada — nunca por uma
tag no `index.html`: são 220 KB que não podem atrasar a abertura, e o widget baixa e
executa tudo o que o HTML declara.

**Ele mora no próprio site desde 27/12/2026**, em `js/lib/supabase-2.121.0.js`: o
`dist/umd/supabase.js` do pacote npm, sem alteração, com duas linhas de cabeçalho.
Vinha do `cdn.jsdelivr.net`, e bastava um bloqueador, a rede ou o CDN barrar aquele
endereço para ninguém entrar na conta. Para atualizar:

```bash
npm pack @supabase/supabase-js@2      # conferir a versão e o que mudou
tar xzf supabase-supabase-js-*.tgz    # o arquivo é package/dist/umd/supabase.js
```

e então gravar como `js/lib/supabase-<versão>.js`, apontar `SINCRONIA.SDK` para ele e
apagar o anterior. A versão no nome é o que faz o navegador buscar o novo.

A superfície:

| Função | O quê |
|---|---|
| `SYNC.iniciar()` | o ciclo: sessão → carga → assinatura → drenagem |
| `SYNC.entrar(email, senha)` / `SYNC.sair()` | sessão, com `persistSession`; sair é só deste aparelho |
| `SYNC.foraDaConta()` / `SYNC.guarda()` | o que a tela pergunta / o que os escritores perguntam |
| `SYNC.salvarAlteracao(dominio, chave, valor, opts)` | a subida: fila primeiro, rede depois |
| `SYNC.aplicarRemoto(linha)` | a descida: o único caminho de entrada |
| `SYNC.assinarDominio(dominio, fn)` | **é por aqui que a Fase 9B entra** |
| `SYNC.assinarMudancas()` | o canal Realtime |
| `SYNC.reconectar()` / `SYNC.buscarDelta()` | recuperação |
| `SYNC.drenarFila()` / `SYNC.agendarDrenagem()` | a fila offline |
| `SYNC.pedirRender(nomes)` | o render centralizado, com guarda de foco |
| `SYNC.venceRemoto(emLocal, emRemoto)` | **o relógio, numa função só** |

Três chaves locais novas, e cada uma tem um papel que as outras não têm:

| Chave | Papel |
|---|---|
| `cron:sync-fila` | o que este aparelho decidiu e ainda não foi persistido |
| `cron:sync-cache` | a última verdade conhecida, item a item, com o `em` de cada uma |
| `cron:sync-marca` | até onde as entregas chegaram — o ponto de partida do catch-up |

**Nenhuma delas é estado de domínio.** O cache guarda o que veio do servidor; o
que a tela desenha continua em `cron:pipeline`, `cron:metas:…` e companhia. A
ponte entre os dois é o aplicador de cada domínio, e ele só existe a partir de 9B.

#### O fluxo

```
aparelho A                    Supabase                   aparelho B
   │                             │                            │
 decide                          │                            │
   │                             │                            │
 cache otimista                  │                            │
 cron:sync-fila  ──── upsert ───▶│                            │
   │                       gatilho do relógio                 │
   │                    (em <= old.em ? descarta)             │
   │                             │                            │
 confirmado                      ├──── Realtime ─────────────▶│
   │                             │                     aplicarRemoto
 sai da fila                     │                       1. é minha?
                                 │                       2. marca avança
                                 │                       3. eco próprio?
                                 │                       4. relógio
                                 │                       5. cache
                                 │                       6. aplicador (9B+)
                                 │                            │
                                 │                      pedirRender()
                                 │                            │
                                 │                    guarda de foco
                                 │                            │
                                 │                        renderX()
```

**A ordem dos seis passos da descida é a correção**, e o passo 2 em especial: a
marca de entrega avança **antes** das recusas de eco e de relógio. Uma linha
recusada por ser minha, ou por ser velha, foi entregue do mesmo jeito — se a
marca só avançasse no caminho feliz, ela ficaria para trás e o catch-up
rebuscaria o mesmo trecho para sempre.

#### Offline e reconexão

Grava-se primeiro, tenta-se depois. A decisão está guardada no instante em que
foi tomada, e a rede é problema do aplicativo. A fila **só é cortada depois da
persistência confirmada**, e é cortada **por id, nunca por posição** — a mesma
lição que a fila de toques já aprendeu, porque cortar os N primeiros supõe que a
fila não mudou durante o envio, e ela muda.

**Recusa do relógio não é falha.** Se o servidor já tem valor mais novo, o
gatilho descarta o nosso e devolve sucesso. Está certo: a nossa alteração perdeu
por ser mais velha, que é a regra — e ela sai da fila.

A reconexão tem ordem, e a ordem é o ponto:

1. o canal de pé outra vez;
2. o que se perdeu, pelo **delta**;
3. o que este aparelho decidiu e ainda não subiu.

Drenar antes de buscar faria uma decisão local vencer, **por acidente de ordem**,
uma decisão remota mais nova.

**Nunca se confia só no Realtime.** No iPhone o Safari mata o WebSocket quando o
app vai para segundo plano: ali o caso normal não é "recebe o evento", é
"reconecta e descobre o que perdeu". O delta é o caminho principal, não o
remendo. E ele relê com **sobreposição** de 30s, porque ordem de *commit* não é
ordem de `servidor_em`: uma transação que começou antes e terminou depois pode
ter `servidor_em` menor do que uma já lida, e cairia no buraco entre duas
leituras. Reler não custa nada — `aplicarRemoto` é idempotente.

#### O render não destrói o que se está digitando

Metade da edição deste app é `contenteditable` com `onblur`. Um `renderTrilhos()`
disparado no meio de uma digitação troca o nó sob o cursor, e o `onblur` lê um
texto que já não existe. Hoje isso não acontece porque `buscarEstado()` só roda
no boot, no `online` e no `visibilitychange`; com Realtime, passa a poder
acontecer a qualquer segundo.

`SYNC.pedirRender()` acumula os pedidos e descarrega quando é seguro. **Adia
enquanto houver foco em campo editável e enquanto uma drenagem estiver em
curso. Não adia por fila cheia** — uma fila parada por falta de rede congelaria
a tela para sempre, o que troca um problema raro por um permanente.

#### O isolamento em relação ao CONTAS_CASA

O projeto Supabase é **o mesmo**, e deve continuar sendo. O isolamento não vem de
separar projetos; vem de três coisas:

1. **Espaço de nomes.** Todo objeto do Cronograma nasce com o prefixo `cron_`.
   O CONTAS_CASA tem `push_inscricao`; o Cronograma tem `cron_push_inscricao`.
   Nenhuma colisão, e nenhum objeto da casa é lido, alterado ou referenciado.
2. **RLS presa ao dono.** Toda política do Cronograma exige
   `dono = auth.uid() and cron_e_dono()`, e nenhuma é do papel `anon`.
3. **A allowlist `cron_dono`.** A autenticação é compartilhada no nível do
   projeto — **mas estar autenticado não faz de ninguém dono de um Cronograma**.
   Sem ela, `dono = auth.uid()` daria isolamento de leitura correto e ainda assim
   deixaria qualquer conta do projeto *criar* linhas de Cronograma. Isolamento
   por acidente não é isolamento.

O Realtime é **acrescentado**, nunca recriado: o CONTAS_CASA já publica
`lancamento` e `modelo`, e um `drop publication` os derrubaria.

O bloco 14 do `teste_sync.js` verifica isso mecanicamente contra a lista real de
objetos da casa, em vez de confiar em ter lido o arquivo com atenção.

#### O que ainda é do GitHub

**Tudo.** `enviarToques`, `gravarNoGitHub`, `buscarEstado`, `buscarEntrada`,
`checkUpdate` e o workflow `dobrar-toques.yml` continuam intactos e continuam
sendo a verdade operacional. Os ouvintes de `online`, `visibilitychange` e
`pagehide` do `40-app.js` não foram tocados: a camada nova acrescentou os seus
próprios, incluindo um `offline`, que o aplicativo não tinha.

### 9B — Prioridades online, implementada

O primeiro domínio a usar a camada. **Uma prioridade criada, editada, marcada,
desmarcada ou apagada num aparelho aparece no outro sem recarregar**, e sem
passar pelo GitHub.

#### Um escritor, e ele já existia

As cinco operações — `addPrioridadeTrilho`, `addPrioridadeLivre`,
`editPrioridade`, `togglePrioridadeFeita`, `delPrioridade` — **já passavam todas
por `tocarPrioridade()`**. Foi ali, e só ali, que o caminho online entrou. A 9B
não criou um segundo escritor porque não precisou de um.

**O mesmo instante vai nos dois caminhos.** O `iso` nasce do
`instanteDoToque()`, o relógio monotônico do aparelho, e é o que o toque já
levava; passá-lo ao `SYNC` em vez de deixá-lo gerar outro garante que os dois
digam a mesma coisa sobre *quando* a decisão foi tomada. Sem isso a comparação
da Fase 9F não teria sentido — e, pior, o mesmo ato poderia vencer por um
caminho e perder pelo outro.

**O payload sai do `dadosDaPrioridade()`**, e não de um objeto montado à mão.
Montar de novo repetiria o defeito do `dadosDoEvento` de 29/08: no dia em que um
campo novo começasse a viajar, um dos dois montadores ficaria para trás.

#### Um merge, usado pelas duas descidas

A 9B deu às prioridades uma **segunda** descida (o Realtime) ao lado da que já
existia (o `estado.json`). Duas descidas para o mesmo dado são exatamente o
defeito que este repositório já pagou uma vez — então o merge foi extraído para
`mesclarPrioridade(lista, prid, r)`, em `10-nucleo.js`, e **as duas o chamam**:
`aplicarPrioridadesDoEstado` num laço, `aplicarPrioridadeOnline` uma vez. Se a
regra mudar, muda para os dois no mesmo ato.

Isso importa por um caso concreto do período de convivência: o caminho legado
pode aplicar algo mais novo **por fora** do cache do `SYNC`. O relógio do `SYNC`
não veria; o `em` do item local vê. **Duas guardas, e a segunda não é lógica
paralela — é a mesma função.**

#### Por registro, nunca por semana

A chave é `AAAA-Wnn/prid`, e a identidade lógica da prioridade é `sem + prid`: o
mesmo `prid` pode existir em semanas diferentes, e a lista local é por semana.
**Só o item alterado é tocado** — duas prioridades da mesma semana, alteradas em
dois aparelhos, não se atropelam. O servidor guarda duas linhas, não um retrato
da semana.

| Verbo | O que viaja |
|---|---|
| criar | a linha inteira, com `tipo`, `painel`, `projId`, `t` |
| editar | a linha, com o `t` novo |
| marcar | `feito_em` com a **data**, nunca um booleano |
| desmarcar | `feito_em: ""` — **ausência do campo nunca é desmarcação** |
| apagar | `del: true` — lápide, nunca ausência de linha |

`feito_em` é data e não booleano pela razão de sempre: a regra de tela depende
de *quando* foi cumprida — hoje fica marcada, amanhã sai —, e um booleano
obrigaria cada aparelho a adivinhar o dia.

#### Offline, reconexão e a tela

Tudo pela 9A, sem nada novo: a decisão entra na fila antes da rede, a fila
sobrevive a recarregar a página, e a reconexão traz canal → delta → fila, nessa
ordem. Um aparelho que chega depois recupera pelo delta.

A alteração local é **otimista** (a tela mostra antes de o servidor confirmar) e
a remota chama `renderHoje()` pelo `SYNC.pedirRender()` — portanto **com a
guarda de foco**: nada é redesenhado enquanto houver um `contenteditable` em
edição.

#### O que a 9B não mudou

O motor de prioridades, as regras do Hoje, Trilhos, TOEFL, Vagas, Metas,
Eventos, Retomadas, `cron:checks`, o Web Push e **todo o caminho de
toques/GitHub**. `tocarPrioridade` continua emitindo o toque legado em toda
operação, e `aplicarPrioridadesDoEstado` continua existindo e funcionando. Os
dois caminhos convivem até a Fase 9G.

**Nenhuma alteração no esquema foi necessária:** o domínio `prioridade`, a chave
`AAAA-Wnn/id` e a coluna `del` já estavam em `sql/cron_estado.sql` desde a 9A.

#### Testes

`scripts/teste_sync.js`, seções 15 a 23 — dois aparelhos de verdade contra o
mesmo servidor de mentira, exercitando o caminho inteiro: ação da tela →
`tocarPrioridade` → `SYNC` → gatilho do relógio → Realtime →
`aplicarPrioridadeOnline` → `cron:prioridades` do outro aparelho.

A seção 23 é de arquitetura, e é a que quebra se alguém acrescentar um segundo
escritor: verifica que existe **um** `SYNC.salvarAlteracao("prioridade", …)` no
código, que ele está dentro do `tocarPrioridade`, que há **uma** implementação de
`mesclarPrioridade` e que as duas descidas a usam.

### O esquema em produção

Aplicado em **07/09**, no mesmo projeto Supabase do CONTAS_CASA. O que existe
agora: `cron_dono`, `cron_estado`, `cron_registro`, `cron_estrutura_base`,
`cron_e_dono()`, `cron_estado_relogio()`, `cron_podar()` e 7 políticas. A
allowlist tem **uma** linha.

**A casa ficou intacta**, verificado antes e depois: 34 lançamentos, 20 modelos,
2 perfis, 16 políticas e 9 funções, iguais. O Realtime passou de
`lancamento, modelo` para `cron_estado, cron_registro, lancamento, modelo` —
acréscimo, não substituição.

*Provado contra o banco, não só contra o teste:*

| Caso | Resultado |
|---|---|
| Jonathan (na allowlist) lê o próprio estado | vê a linha, `cron_e_dono()` = true |
| Diva (autenticada, fora da allowlist) lê o Cronograma | **0 linhas**, `cron_e_dono()` = false |
| Diva insere em `cron_estado` | **bloqueado** |
| Diva se declara dona em `cron_dono` | **bloqueado** |
| Diva lê os próprios lançamentos da casa | **34 — o isolamento está no lugar certo** |
| `anon` lê `cron_estado` | **bloqueado** |
| `anon` executa `cron_e_dono()` | **bloqueado** |
| `anon` insere em `cron_push_inscricao` (Fase 8) | **funciona, como deve** |
| Gravar `em` antigo por cima de `em` novo | **o gatilho descartou o atrasado** |

*Uma correção que o linter do Supabase pegou.* O arquivo dizia
`revoke all on function public.cron_e_dono() from anon`, e isso **não basta**: o
Postgres concede `EXECUTE` a `PUBLIC` ao criar a função, e `anon` herda de
`PUBLIC`. A função ficava exposta em `/rest/v1/rpc/cron_e_dono` para quem tem a
chave publishable. Não havia vazamento — sem sessão ela devolve sempre `false` —,
mas a intenção declarada era negar. Corrigido com `revoke ... from public`. O
`cron_podar()` já revogava de `public` e por isso passou limpo.

### 9C-0 e 9C-1 — o caminho legado corrigido antes de conectar

Duas correções que **não conectam nada**: Metas e Eventos continuam viajando só
pelo caminho de toques. Existem para que a 9C-2 não tenha de depurar dois
sistemas ao mesmo tempo.

#### O relógio de Metas e Eventos

`tocarMeta()` e `tocarEvento()` não devolviam nada, e cada caller carimbava o
`em` com o próprio `new Date()`. O `instanteDoToque()` é **monotônico**: quando
duas ações caem no mesmo milissegundo ele desempata somando 1ms, e o relógio de
parede do caller não acompanha.

**Medido antes da correção**, com `new Date()` e `Date.now()` congelados juntos
— congelar só um mediria a instrumentação, não o mecanismo:

| Ação | `em` do caller | `quando` do toque |
|---|---|---|
| 1ª no milissegundo | `…000Z` | `…000Z` — coincidem |
| 2ª no mesmo ms | `…000Z` | `…001Z` — **divergem** |
| 3ª no mesmo ms | `…000Z` | `…002Z` — **divergem** |

Prioridades: **zero divergências**, em qualquer posição — o `tocarPrioridade` da
9B devolve o iso desde o primeiro dia.

O pior caso era o `trazerTodas()`: N metas nascendo com **um `agora`
compartilhado**, enquanto o relógio dava a cada toque um instante próprio.

Enquanto só existe o caminho do GitHub isso é quase inócuo — a descida reescreve
o item com o mesmo conteúdo. **A partir do momento em que o `em` decide quem
vence**, um `em` local mais antigo do que o instante publicado faz o próprio ato
voltar como se fosse novidade de fora. Por isso a correção vem antes.

A regra passa a ser, nos três domínios: ação → funil → `enfileirarToque` →
devolve o ISO → o caller grava esse ISO em `em`.

Uma exceção documentada: renomear um evento **privado que já subiu** não emite
toque — e aí o `em` avança com o relógio de parede mesmo, porque não há instante
publicado a copiar. É o único caminho de escrita destes domínios que
legitimamente carimba o próprio tempo.

#### O segundo escritor

`publicarAcervo` chamava `enfileirarToque` direto, contornando os funis:

```
antes:  meta 2 escritores · evento 2 escritores · prioridade 1
depois: meta 1 escritor   · evento 1 escritor   · prioridade 1
```

Os funis ganharam um parâmetro `quandoISO` para que o piso `ACERVO_EM` coubesse
neles. O payload não mudou um byte: o que `publicarAcervo` montava à mão era
idêntico, campo por campo, ao que o funil monta.

#### A vista da Revisão

`renderRevisao()` **devolve** HTML; quem o pintava era o `setView`, e só ele.
Com a aba Revisão aberta, uma prioridade marcada no outro aparelho chegava,
entrava no `cron:prioridades` e não aparecia — a tela só mudava ao sair e voltar
da aba. O aplicador remoto pedia `renderHoje`, que escreve em `view-hoje`, e
naquele momento `view-hoje` está `hidden`.

`renderVistaRevisao()` repinta `view-revisao`, e **só se ela estiver na frente**.

> **`renderSemana` não entrou nesta correção**, e a auditoria da 9C estava errada
> ao dizer que a revisão morava nele: a linha estava dentro do `setView`.
> Verificado no corpo real da função — `renderSemana` não lê `getPrio`,
> `getMetas` nem `getEventos`, e não tem o que atualizar. A regra da 9C-1 é a
> **menor repercussão correta**.

#### Testes

`teste_sync.js`, seções 26 a 28. O harness ganhou um relógio congelável que
substitui `new Date()` **e** `Date.now()` juntos. A seção 27 é arquitetural e
quebra se um segundo escritor voltar, ou se metas/eventos passarem a escrever
online antes da hora.

### 9C-2 — Metas online

O **segundo domínio** na camada. Eventos continuam legados.

**A chave é `AAAA-MM/mid`**, e a unidade de sincronização é a meta, nunca o mês.
Duas metas do mesmo mês, alteradas em dois aparelhos, não se atropelam: o
servidor guarda duas linhas, não um retrato do mês.

O mês entra na **chave** e não no valor por causa do `trazerMeta`: ele *move*
uma meta de um mês para outro, e com o mês na chave mover é **criar + lápide** —
duas linhas, semântica explícita. Se o mês fosse um campo do valor, mover seria
um update ambíguo.

| Verbo | O que viaja |
|---|---|
| criar / editar | `{t, done, de}` |
| concluir / desconcluir | `done` — **`feito_em` não entrou nesta fase** |
| excluir | `del: true` — lápide, nunca ausência de linha |
| trazer | criação no destino **e** lápide na origem, nessa ordem |

`em` **não entra no valor**: é coluna do `cron_estado`, e é por ela que o gatilho
decide. Duplicá-lo no `jsonb` criaria duas fontes para o mesmo fato.

#### Um merge, duas descidas

`mesclarMeta(lista, mid, r)` foi extraído de dentro do `buscarEstado()` e é
chamado por `aplicarMetasDoEstado` (legado) e `aplicarMetaOnline` (9C-2) — o
mesmo movimento que a 9B fez com as prioridades.

A regra foi copiada **letra por letra**, e a fidelidade importa mais do que a
elegância: a meta *não* substitui o item inteiro como a prioridade faz. O `t` só
é sobrescrito quando vem preenchido, o `de` só é escrito quando vem (nunca
apagado), e o `done` é sempre sobrescrito porque `false` é um valor legítimo.
Mudar isso seria mudar regra de negócio, e a 9C-2 não muda nenhuma.

#### Os renders, mínimos

| | |
|---|---|
| `renderMetas` | sempre — repinta o próprio `#metas-wrap` no lugar |
| `renderVistaRevisao` | sempre — a revisão **lê `getMetas`** (conta as metas concluídas na semana), e a função devolve na primeira linha quando a aba não está visível |
| `renderHoje` | **só no domingo** — o único dia em que a revisão é desenhada dentro do Hoje. Nos outros dias o Hoje não lê meta nenhuma: o aviso da esteira e as pendências moram dentro do `renderMetas` |
| `renderSemana` | **nunca** — verificado que não lê `getMetas` |

#### Offline, reconexão e `trazerMeta`

Tudo pela 9A. O cenário testado é o cruzado: o Mac sem rede altera uma meta, o
celular altera outra, o Mac reconecta — o delta traz a do celular **antes** de a
fila subir, e nada se perde.

`trazerMeta` enfileira **duas** operações. Sem rede, as duas ficam e sobem
juntas. Se só a primeira subisse, o outro aparelho veria a meta **duas vezes** —
visível e auto-corrigível na drenagem seguinte — em vez de nenhuma vez. A ordem
criar-antes-de-apagar existe para isso.

`trazerTodas` traz **todas** as pendências, inclusive a semente do `ROTEIRO`
daquele mês: `metaEhSementeIntocada` vale só para o acervo, não para
`pendencias()`. Cada meta trazida recebe o **seu** instante — a correção da
9C-0 continua valendo aqui, que era o pior caso dela.

#### Sem alteração no esquema

`sql/cron_estado.sql` **não foi tocado**. O domínio `meta`, a chave `AAAA-MM/id`
e a coluna `del` já estavam desde a 9A. Nada foi aplicado ao banco.

#### Testes

`teste_sync.js`, seções 29 a 36 — os 20 casos, com dois aparelhos contra o mesmo
servidor de mentira. A seção 36 é arquitetural: quebra se um segundo escritor de
meta aparecer, se surgir uma segunda `mesclarMeta`, ou se `renderSemana` for
acrescentado sem dependência.

### 9C-3 — Eventos online

O **terceiro domínio** na camada. A chave é o **próprio id do evento**, sem
composição: diferente da meta, o evento não pertence a um período.

**Mudar a data é uma edição, não um "mover".** O `id` é estável e `data` é um
campo do valor — não há criação no destino nem lápide na origem, porque não há
origem: é o mesmo evento, noutro dia. Uma linha só no servidor.

| Verbo | O que viaja |
|---|---|
| criar / editar | `{data, priv}` **e `t` só quando o evento é público** |
| mudar a data | o campo `data`, na mesma linha |
| marcar privado | `priv` — a marca sempre viaja |
| excluir | `del: true` — lápide, nunca ausência de linha |

**Não há concluir/desconcluir**: o modelo do evento é `{id, t, data, em, priv}` —
não existe `done`, e a 9C-3 não inventou um.

#### A privacidade não foi ampliada, e a garantia é estrutural

O payload online sai do **mesmo `d`** que o toque legado leva, e `dadosDoEvento`
**não monta** o campo `t` quando o evento é privado. O título privado não chega
ao Supabase pelo simples fato de não existir no payload — não há um segundo
lugar onde alguém possa esquecer de filtrar.

A **9C-4** move essa fronteira sem abrir a pública — ver abaixo.

Duas cláusulas do merge protegem isso e **não podem ser "simplificadas"**:

- `if(!r.data) return false` — evento sem data é ignorado; a data é o que faz o
  evento existir.
- `if(!r.priv && typeof r.t === "string")` — o título só é escrito quando
  **viajou**. Num evento privado o nome local é a única cópia que existe. O
  `typeof` importa: string vazia é um título legítimo (apagado de propósito),
  **ausência** do campo é "não viajou". Trocar por `if(r.t)` transformaria
  apagar um título em não-fazer-nada.

#### Os renders, mínimos

Os mesmos três da meta, pela mesma medição: `renderEventos` sempre (repinta o
próprio `#eventos`, e o aviso de dias restantes se recalcula sozinho),
`renderVistaRevisao` sempre (a `revisaoDaSemana` **lê `getEventos`** para a
seção "próxima semana"), e `renderHoje` **só no domingo**. `renderSemana`
nunca — verificado que não lê `getEventos`.

#### Sem alteração no esquema

`sql/cron_estado.sql` **não foi tocado**: o domínio `evento`, a chave textual e
a coluna `del` já existiam desde a 9A. Nada aplicado ao banco.

#### Testes

`teste_sync.js`, seções 37 a 42. A seção 40 é inteira sobre a fronteira de
privacidade: verifica que a marca sobe, que o título **não** sobe, que o título
que o outro aparelho já tinha não é apagado pela descida, e que renomear um
privado já publicado não gera escrita online.

### 9C-4 — O título de evento privado, online

**O título de um evento privado passa a sincronizar entre os aparelhos do dono,
sem entrar no caminho público.** Havia dois títulos possíveis e agora há dois
destinos, com uma diferença de exatamente um campo:

| | payload legado (GitHub) | registro online (Supabase) |
|---|---|---|
| evento público | `data`, `priv`, **`t`** | `data`, `priv`, **`t`** |
| evento privado | `data`, `priv` | `data`, `priv`, **`t`** |
| lápide | `del` | `del`, **sem `t`** |

#### Por que `cron_estado` é lugar seguro para ele

Não é "porque não é o GitHub". São duas propriedades, e as duas foram
verificadas:

1. **Os dois canos são disjuntos.** O `estado.json` é escrito pelo
   `dobrar_toques.py` a partir dos *toques*; nada em `cron_estado` alcança o
   repositório, nem o `entrada.json`, nem o `cron:la-fora`. O título privado não
   entra no toque, logo não existe caminho por onde chegar lá — e há **dois
   guardas independentes** nesse cano: `dadosDoEvento` não monta o campo, e a
   dobra o recusa outra vez.
2. **A RLS de `cron_estado`** exige `dono = auth.uid() AND cron_e_dono()`, e não
   há política nenhuma para o papel `anon`. Provado contra o banco em produção:
   uma conta autenticada fora da allowlist enxerga **zero linhas**.

O título privado fica visível para os aparelhos **autenticados como o dono**, e
para mais ninguém. É o mesmo modelo de acesso que a 9A definiu.

| Pergunta | Resposta |
|---|---|
| aparece em `estado.json`? | não — o toque não o carrega |
| em `entrada.json`? | não — é escrito pelo pipeline, não pelo app |
| em `cron:la-fora`? | não — ali há um **booleano**, nunca o texto |
| no payload legado? | não — dois guardas independentes |
| em `cron_estado`? | **sim**, e é o ponto: privado por RLS |
| alguém não autorizado recebe? | não — sem política para `anon` |
| um aparelho autorizado recupera ao reconectar? | sim, pelo delta |
| voltar a público converge? | sim — `dadosDoEvento` volta a montar o `t` |

#### As três mudanças de código

- **`tocarEvento`** passa o título ao registro online lendo de `ev.t`, e **não**
  de `d.t`: o `d` é o payload público, e nele o campo não existe quando privado.
  São dois payloads de propósito, e a diferença entre eles está neste único
  lugar.
- **`mesclarEvento`** perdeu a cláusula `!r.priv`: o título entra **quando
  viajou**, não quando "é público". Aquela cláusula era cinto sobre suspensório
  — o `typeof r.t === "string"` já recusava sozinho, porque o payload legado não
  monta o campo. Com o online passando a carregá-lo, ela deixaria de ser
  redundante e viraria um **bloqueio**.
- **`editEv`** ganhou o modo `soOnline`: renomear um privado que já subiu não
  gera toque (seria uma reconstrução do Pages à toa) mas **atualiza o registro
  online**. Era a lacuna que a 9C-3 deixou.

Efeito colateral bem-vindo: esse modo pede o instante ao mesmo relógio
monotônico, e com isso **desaparece a última exceção da 9C-0** — não há mais
nenhum caminho de escrita destes domínios carimbando o próprio `new Date()`.

#### Sem alteração no esquema

`sql/cron_estado.sql` **não foi tocado**. Nenhuma tabela nova, nenhuma coluna
nova: o `valor jsonb` já comportava o campo, e a RLS que o protege já existia.

### 9D (1 de 5) — Triagem das Vagas online

O **quarto domínio** na camada, e o primeiro da Fase 9D. Retomadas, registro,
rotinas e dispensas continuam legados.

**A chave é o id da vaga** — `philjobs-31649` —, que é estável e sobrevive à
coleta semanal: `dados/vagas.json` é reescrito inteiro toda segunda, e a decisão
não se perde porque nunca morou lá. O valor leva **só `{st}`** — desde
15/10/2026, também o motivo do descarte ou da desistência, quando há (ver
"Vagas · O ciclo da sua decisão").

**Veredicto e triagem continuam sendo dois eixos.** O veredicto é do coletor e
vem no arquivo; a triagem é a sua decisão. A 9D transporta **apenas a decisão** —
nada de veredicto, título, prazo ou url. Há teste para cada um desses campos.

**Não há lápide, e a ausência é do domínio.** Descartar uma vaga **não a apaga do
lote**: ela continua em `dados/vagas.json`. "Não marcada" é um estado
(`VG_ST.NOVO`, `st` 0) e viaja como qualquer outro — é assim que *desmarcar*
atravessa aparelhos.

#### Duas correções que vieram junto

**O `vgMarcar` carimbava o próprio `em`** com `new Date()`, enquanto o toque
usava o `instanteDoToque()`. É a mesma divergência que a 9C-0 mediu e corrigiu em
metas e eventos, e que aqui ainda existia — marcar várias vagas em sequência é
exatamente o caso em que o monotônico desempata e o relógio de parede não
acompanha. Agora o instante vem do funil, e o `quando` (o dia que a tela mostra)
é derivado dele.

**Havia dois escritores**: o `vgMarcar` e a `migrarTriagemUmaVez`, que publicava
as marcações anteriores à sincronia chamando `enfileirarToque` direto. A migração
passou a usar o funil — e com isso aquelas marcações antigas entram **também** no
estado online.

#### Os renders, todos comprovados

| | Por quê |
|---|---|
| `renderVistaVagas` | `vgRender` lê `vgEstado` — só redesenha com a aba na frente |
| `renderHoje` | `renderVagasIndicador` → `contagemDeVagas` → `vgEstado` |
| **`renderSemana`** | **lê `vgEstado`** — o primeiro domínio em que ele entra |
| `renderVistaRevisao` | `revisaoDaSemana` lê `vgEstado` |

`renderSemana` ficou de fora nas fases 9C-2 e 9C-3 porque não lia meta nem
evento. Lê triagem, e por isso entra — por prova, não por segurança. E
`renderHoje` entra **todo dia**, e não só no domingo como nas metas, porque o
indicador de vagas do Hoje depende da triagem sempre.

#### Sem alteração no esquema

`sql/cron_estado.sql` **não foi tocado**: o domínio `triagem` e a chave por id da
vaga já existiam desde a 9A. Nada aplicado ao banco.

#### Testes

`teste_sync.js`, seções 46 a 50 — os casos A a O. A seção 50 é arquitetural e
quebra se um segundo escritor voltar, se surgir uma segunda `mesclarTriagem`, ou
se um domínio ainda não autorizado passar a escrever online.

### 9D (2 de 5) — Retomadas silenciadas online

O **quinto domínio**. Registro, rotinas e dispensas continuam legados.

**A chave é `painel/projeto`** e o valor leva **só o `ate`** — a data absoluta até
a qual o projeto fica silenciado. O título e o estágio são lidos do trilho no
aparelho que desenha, e nunca viajam: é a regra da Fase 6B, que esta fase não
muda.

**O `ate` é data absoluta, não duração.** Um toque que chega três dias depois
carrega a data que foi decidida; se viajasse "+14 dias", a latência da rede
mudaria o resultado.

**Não há lápide, e a razão é própria do domínio:** não existe operação de
*dessilenciar*. A entrada morre pela data que ela mesma carrega — vencida, some
dos dois leitores sem toque nenhum.

#### Uma cláusula que não pode ser simplificada

```js
var emLocal = (loc && typeof loc === "object") ? (loc.em || "") : "";
```

A entrada local pode ser uma **string** — a forma anterior à Fase 6B, que o
`migrarRetomadas` converte. Entre o carregamento e a migração ela existe, e ler
pelas duas formas evita que um aparelho que falhe na migração passe a ignorar
silêncios que ele mesmo pôs. Trocar por `loc.em` daria `undefined`, o `>=` seria
sempre falso, e qualquer linha remota venceria. Há teste para esse caso.

#### O que já estava certo

**O `em` não precisou de correção.** O `adiarRetomada` sempre gravou o instante
devolvido pelo toque — ao contrário do `vgMarcar` da 9D.1, que carimbava o
próprio. Não havia divergência de relógio neste domínio: faltava só o caminho
online e o escritor único.

**Havia dois escritores**: `adiarRetomada` e `migrarRetomadas`. A migração passou
pelo funil, e com isso os silêncios anteriores à sincronia entram também no
estado online.

#### Os renders, ambos comprovados

| | Por quê |
|---|---|
| `renderHoje` | `renderRetomadas()` lê `retomadas()`, **e** `renderPrioridades` → `motorDePrioridades()` lê `retomadasAdiadas()` |
| `renderVistaRevisao` | `revisaoDaSemana` lê `retomadas()` **e** `motorDePrioridades()` |

**`renderSemana` não entra** — verificado que não lê retomada nenhuma. É o
inverso da 9D.1, onde ele entrou por ler `vgEstado`. E `renderHoje` entra **todo
dia**, porque o bloco de retomadas está sempre no Hoje.

#### Sem alteração no esquema

`sql/cron_estado.sql` **não foi tocado**. Nada aplicado ao banco.

#### Testes

`teste_sync.js`, seções 51 a 54.

### 9D (3 de 5) — Registro datado online

O **sexto domínio** a sair do caminho legado, e o primeiro que **não é um
domínio do `cron_estado`**. Rotinas e dispensas continuam legadas.

#### Por que ele tem tabela própria

O registro **não é estado corrente**. Não existe "vence o mais recente" para
ele: cada linha vale por si e a lista só cresce. As três peças que governam
todos os outros domínios — o relógio, o cache e a lápide — existem para decidir
entre *versões do mesmo fato*, e aqui não há versões. Fechar uma etapa e depois
recuá-la são **dois fatos**, e os dois ficam.

Por isso a linha vai para `cron_registro`, que já existia desde a 9A, e por isso
ela **não passa** pelo `salvarAlteracao`, pelo `aplicarRemoto` nem pelo
`assinarDominio`. `registro` não está — e não deve estar — na lista de domínios
do `SINCRONIA.DOMINIOS`: o `CHECK` do Postgres na `cron_estado` não o conhece.

| | estado corrente | registro datado |
|---|---|---|
| tabela | `cron_estado` | `cron_registro` |
| chave | `(dono, domínio, chave)` | `(dono, id do toque)` |
| relógio | `em`, LWW por aparelho | não tem |
| lápide | `del` | não tem |
| escrita | `upsert` | `insert ... on conflict do nothing` |
| assinatura | `SYNC.assinarDominio` | `SYNC.assinarRegistro` |

#### A chave é o id do toque, e é isso que faz os dois caminhos conviverem

A linha em `cron_registro` tem como chave primária **o mesmo id do toque** que o
caminho do GitHub grava em `tid` ao receber pelo `historico`. Consequência: uma
linha que desceu pelo Supabase **já está vista** quando o `estado.json` trouxer
o mesmo toque, e vice-versa. Os dois caminhos convivem até a 9G sem duplicar
linha, e sem precisarem saber um do outro — a chave basta.

Para isso a fórmula do id saiu de dentro do `enfileirarToque` e virou
`idDoToque(iso)`, usada pelos dois. Duas fórmulas iguais em dois lugares seriam
uma divergência esperando acontecer.

#### O motivo viaja — e só por aqui

O `semMotivo()` corta o motivo do toque porque **aquele** repositório é público e
nunca podado. A razão é do repositório, não do registro. Esta base é privada, a
coluna `motivo` foi criada para isto na 9A, e não mandá-la custaria informação: o
caminho legado ao menos avisa que *existe* um motivo do outro lado
("motivo registrado no outro aparelho"), e o online, com a coluna vazia, avisaria
**menos** do que o legado. O rótulo continua sendo do caminho do GitHub, onde ele
é a única coisa que dá para dizer.

#### Uma fila, duas marcas

A subida do registro entra na **mesma fila** (`cron:sync-fila`), com a mesma
drenagem, o mesmo corte por id e o mesmo teto. Duas filas seriam dois mecanismos
de offline, e o segundo seria o que ninguém exercita. O ponto de entrada virou
um só, `syncEnfileirar()`.

A **marca de entrega**, ao contrário, é própria: `cron:sync-marca-reg`. O
`servidor_em` de `cron_registro` e o de `cron_estado` são sequências
independentes; uma marca só faria a entrega de uma tabela adiantar o ponto de
partida da outra, e o catch-up da segunda pularia o que ficasse entre as duas
leituras.

O Realtime, esse sim, é **um canal só** com dois `.on`: um canal por tabela
seriam dois WebSockets a manter de pé, dois a morrer no segundo plano do Safari
e dois a reconectar, sem nada a ganhar.

#### `on conflict do nothing`, e não um upsert

O `grant` da `cron_registro` é `select, insert` — sem `update`, de propósito:
linha de histórico não se reescreve. Um upsert de verdade seria negado pelo
Postgres. E reenviar a mesma linha depois de uma drenagem que caiu no meio tem
de ser **silêncio**, não erro: um erro ali travaria a fila para sempre no mesmo
item.

#### Os três renders

| | Por quê |
|---|---|
| `renderRegistro` | é o painel do registro, dentro de Trilhos |
| `renderSemana` | chama `ritmoDoRegistro()`, que lê `getReg()` |
| `renderVistaRevisao` | `revisaoDaSemana` lê `getReg()` |

São **três**, e não o `renderRegistro` sozinho que a descida legada chama. A
assimetria do caminho legado é anterior a esta fase e não foi tocada.

#### Sem alteração no esquema

`sql/cron_estado.sql` **não foi tocado**: a `cron_registro`, suas políticas, seu
`grant` e sua entrada na publicação do Realtime existem desde a 9A. Nada
aplicado ao banco.

#### Testes

`teste_sync.js`, seções 55 a 58. O Supabase de mentira ganhou a segunda tabela,
com a chave primária de verdade, e **recusa** um upsert em `cron_registro` que
não peça `on conflict do nothing` — um servidor de teste mais permissivo do que
o real não prova nada. O canal falso passou a guardar um callback por tabela:
guardar só o último faria o teste do registro passar e o do estado sumir sem
ninguém perceber.

### 9D (4 de 5) — Rotinas do dia online

O **sétimo domínio**, e o primeiro que **não tinha caminho legado nenhum**.
Dispensas continuam legadas.

#### A marca de rotina nunca atravessou aparelho

Não havia toque `rotina` nem seção no `estado.json`: `cron:checks:AAAA-MM-DD`
sempre foi local, e o código dizia isso em três lugares. A razão estava
registrada e era boa — *"histórico permanente em repositório público por um
valor que morre numa semana"*. Numa base privada e podável a razão não
sobrevive, e o que sobra é a discordância: marcar uma rotina no Mac e o iPhone
mostrar o dia incompleto é exatamente o tipo de coisa que faz alguém deixar de
confiar no app.

Logo: **não há caminho legado a preservar aqui, só um a estrear**. Nenhum toque
`rotina` foi inventado — o caminho do GitHub sai na 9G, e não é hora de lhe
acrescentar mecanismo. Há teste que verifica justamente isso.

#### Um funil onde havia três escritores

`toggleCheck`, `marcarAtrasada` e `limparHoje` gravavam `cron:checks` cada um
por conta própria. Enquanto a marca era local isso não custava nada; a partir do
momento em que ela viaja, três escritores seriam três chances de uma marca ficar
só num aparelho. Os três passam agora por `tocarRotina(dia, id, feito)`.

**`limparHoje` deixou de esvaziar a gaveta.** Zerar o objeto apagava as marcas
sem dizer a ninguém que elas caíram: o outro aparelho continuaria mostrando o
dia cheio, e a próxima descida traria tudo de volta. Agora cada id vira
`{feito:false}` — e para quem lê (`if(ck[id])`) `false` e ausência são a mesma
coisa, então nada muda na tela.

#### Sem lápide, e a ausência é do domínio

**"Não marcada" é um estado**, e é assim que *desmarcar* atravessa aparelhos —
mesmo desenho da triagem da 9D.1. A lápide existe para dizer "isto foi apagado";
aqui não se apaga nada, alterna-se um booleano.

#### `expira_em`, porque a marca morre de velha

É o único domínio, com `dispensa`, que preenche `expira_em`: **90 dias contados
a partir do dia da marca**, não do envio. `atrasadas()` lê sete dias para trás e
a revisão lê a semana corrente — marca de rotina com mais de 90 dias não é lida
por ninguém, e o `cron_podar()` a leva. Isso não contraria *"nada se perde"*:
aquilo vale para decisão, e a marca do dia não é uma.

#### O relógio mora no cache, e é suficiente

`cron:checks:` é `{id: booleano}` e **nunca guardou instante** — não há, e não
deve haver, um `mesclar*` comparando `em` local. Quem decide é o cache da
camada, no `aplicarRemoto`, que já recusou o que não é mais novo antes de o
aplicador ser chamado. A regra não tem furo porque `cron:sync-cache` e
`cron:checks:` moram no **mesmo** localStorage: somem juntos e voltam juntos —
o mesmo argumento que sustenta "toque meu não desce nunca" no registro.

#### A cópia em memória

`checks` é uma cópia em memória do dia de hoje, lida uma vez no carregamento.
Gravar em `cron:checks` sem atualizá-la faria o `renderHoje` repintar o valor
velho e a marca recebida sumir da tela. O funil e o aplicador atualizam os dois.

#### Os dois renders

| | Por quê |
|---|---|
| `renderHoje` | as caixas do dia e o bloco "ficou para trás" (`atrasadas()`) |
| `renderVistaRevisao` | `revisaoDaSemana` conta as rotinas concluídas |

**`renderSemana` não entra** — verificado que não lê `cron:checks`.

#### O rótulo "neste aparelho" saiu

A revisão dominical dizia *"3 rotinas concluídas · neste aparelho"*. A ressalva
existia porque o número era local; agora não é. Mantê-la seria dizer ao leitor
uma coisa que o programa não faz mais.

#### Sem alteração no esquema

`sql/cron_estado.sql` **não foi tocado**: `rotina` está no `CHECK` de domínios,
o contrato da chave (`AAAA-MM-DD/idDaRotina`) e do valor (`{feito}`) está escrito
lá desde a 9A, e o `expira_em` e o `cron_podar()` foram feitos para este caso.
Nada aplicado ao banco.

#### Testes

`teste_sync.js`, seções 59 e 60.

### 9D (5 de 5) — Dispensas online, e a Fase 9D fechada

O **oitavo domínio**, e o par exato da 9D.4: `cron:hoje-dispensados` também
nunca atravessou aparelho, pela mesma razão registrada no esquema, e também
**estreia em vez de migrar**. Nenhum toque `dispensa` foi inventado.

Com ela a **Fase 9D está completa**: vagas, retomadas, registro, rotinas e
dispensas. Sete domínios de estado mais a tabela do registro.

#### As formas da chave

| | forma |
|---|---|
| no aparelho | `AAAA-MM-DD\|id` (barra vertical) |
| no estado online | `rotina/AAAA-MM-DD/id` |

O prefixo não é enfeite: a tabela guarda os dois tipos de dispensa na mesma
chave composta. O segundo, `meta-aviso/AAAA-MM`, estava previsto desde a 9A e
passou a ser escrito em 27/12/2026: é o aviso de metas em aberto de meses
anteriores, fechado no Hoje. No aparelho ele é a chave `cron:metas-aviso:AAAA-MM`,
e fechá-lo num aparelho o fecha nos outros. O terceiro, `abriu/AAAA-MM-DD`, também é
de 28/12/2026 e não tem forma no aparelho: diz só que o app foi aberto naquele dia
(ver "A contagem na tela bloqueada"). Qualquer outra forma o aplicador
**ignora** em vez de adivinhar. Gravar um formato que nenhum leitor entende
sujaria a gaveta sem ninguém notar. Uma chave de três partes com o prefixo
errado é o caso que só a checagem do prefixo pega, e há teste para ele.

#### Sem lápide

Não existe "desdispensar". A entrada some sozinha quando o dia sai da janela de
sete dias, e do servidor pelo `expira_em` — **90 dias a partir do dia
dispensado**, a mesma vida da marca de rotina, pelo mesmo `rotinaExpira()`.

#### A poda local continua onde estava

`podarDispensados()` corta as entradas com mais de sete dias, e continua sendo
chamada **na escrita**, dentro do funil — nada mudou nisso. Ela e o `expira_em`
do servidor fazem trabalhos diferentes: uma limpa a gaveta deste aparelho, o
outro impede que a tabela guarde para sempre o rastro de uma rotina que morreu
de velha.

#### Um render

`renderHoje`, e só. `atrasadas()` é o único leitor da chave, e ele desenha no
bloco "ficou para trás" do Hoje.

#### Sem alteração no esquema

`sql/cron_estado.sql` **não foi tocado**: `dispensa` está no `CHECK` desde a 9A,
com as duas formas da chave e o `expira_em` já escritos lá. Nada aplicado ao
banco.

#### Testes

`teste_sync.js`, seções 61 e 62.

### 9E — Trilhos: o progresso online, e a estrutura que ficou

Dois domínios conectados — **`item`** (progresso) e **`toefl`** (o guia) — e
dois **deliberadamente não conectados**: `estrutura_proj` e `estrutura_sub`.
Nove domínios de estado no ar, mais a tabela do registro.

#### Os dois escritores reais, e onde está a autoridade

Este é o único domínio da Fase 9 em que dois escritores já são verdade **hoje**:
você, no aparelho, e o pipeline, pelo `dobrar_toques.py --registrar`, que
escreve um toque com aparelho `"cowork"` e entra pela mesma porta que o iPhone.

A regra de desempate é o relógio — mas **a autoridade não é "quem chegou por
último"**, e a distinção importa. O que impede o relógio de apagar uma decisão
sua não é o desempate: é a **fronteira do que a máquina pode afirmar**, e ela
está no dado, **antes de qualquer escrita**. O `--registrar` **recusa** subitem
de prova `"estrela"` — as etapas cuja conclusão é decisão do autor. Sobre elas o
pipeline não opina, então não há conflito a desempatar. Nas outras, progresso é
fato verificável (o artefato existe ou não existe), e ali o mais recente manda
mesmo.

**A 9E não move essa fronteira para o desempate, e não torna o pipeline um
escritor do Supabase.** Ele continua no caminho legado, como mais um aparelho —
que é exatamente o que a dupla escrita preserva até a 9G. Há teste para cada uma
dessas quatro afirmações.

#### O `em` do subitem vinha do relógio errado

`marcarSub` e `ciclarVida` carimbavam `x.em = new Date().toISOString()`, o
relógio de parede, enquanto o toque nascia do `instanteDoToque()`, o monotônico.
Duas consequências, ambas reais e ambas medidas:

- duas mudanças no mesmo milissegundo recebiam o **mesmo** `x.em`, e a segunda
  perdia o desempate contra a primeira;
- o aparelho e o toque passavam a **discordar sobre quando aquilo aconteceu**.

É a mesma divergência que a 9C-0 mediu em metas e eventos e a 9D.1 corrigiu no
`vgMarcar`. O `tocarItem` agora toma o instante do `logar()`, que é quem fala
com o relógio — uma fonte, três consumidores: o subitem, o toque legado e a
linha do `cron_estado`.

#### Progresso não cria estrutura

O aplicador do `item` exige que o subitem **exista** neste aparelho. Progresso
de peça que o aparelho não conhece não tem onde pousar, e inventá-la seria criar
estrutura pelo caminho do progresso — exatamente a separação que o esquema
mantém ao dar linhas distintas a `item` e `estrutura_sub`.

#### O motivo viaja, e só por aqui

Mesma decisão da 9D.3: o `semMotivo()` corta o motivo do caminho do GitHub
porque **aquele** repositório é público. A base é privada, a coluna está no
contrato, e o rótulo "motivo registrado no outro aparelho" continua sendo do
caminho legado, onde ele é a única coisa que dá para dizer.

#### O que a 9E NÃO fez, e por quê

**`estrutura_proj` e `estrutura_sub` não foram conectadas.** Ligar a estrutura
sem o merge de três vias seria ligá-la errado, e o pedido era explícito: não
simplificar o merge. Faltam **dois pré-requisitos**, nenhum deles código deste
branch:

1. **A `cron_estrutura_base` precisa ser escrita**, e quem a escreve é o
   pipeline, do Actions, com a chave `service_role`. O app tem `SELECT` e mais
   nada — e essa ausência é o ponto: se ele pudesse reescrever a base, poderia
   forjar "o pipeline nunca mudou isso" e o merge de três vias viraria de duas
   outra vez. Isso exige um segredo novo no Actions, que é decisão sua.
2. **O `cron:arquivo` precisa ser aposentado** em favor de `vida='arquivado'`,
   como o próprio esquema declara. Hoje `delProj`/`delSub` fazem `splice` no
   array e guardam numa gaveta paralela **indexada por posição** — que se
   desloca. Apagar e restaurar não têm como atravessar aparelhos nessa forma.

Enquanto isso não existe, o defeito conhecido continua sendo o de sempre e **não
piorou**: renomear um projeto à mão é desfeito pela próxima publicação do
pipeline, em silêncio. Isso é verdade desde a Fase 4 e não é consequência da
Fase 9.

#### Sem alteração no esquema

`sql/cron_estado.sql` **não foi tocado**: `item` e `toefl` estão no `CHECK`
desde a 9A, com chave e valor já escritos lá, e a `cron_estrutura_base` continua
intacta, esperando a fase que a use. Nada aplicado ao banco.

#### Testes

`teste_sync.js`, seções 63 a 65. Os guardas de lista de domínios passaram a
varrer também o `20-regras.js`: o funil do TOEFL mora lá, e um guarda que só
lesse o `30-render.js` diria que o domínio não está conectado.

### 9F — A prova da escrita dupla

    node scripts/prova_dupla_escrita.js

A Fase 9 mantém **dois caminhos vivos de propósito**: o de sempre (toque →
GitHub → `estado.json`) e o novo (`cron_estado` no Supabase). Conviver não é
concordar. Esta é a fase que cobra o preço de tê-los mantido: uma prova
automatizada e determinística de que os dois dizem a **mesma coisa** sobre a
mesma decisão.

**Não é mais uma bateria de testes de unidade.** O `teste_sync.js` prova cada
domínio por dentro; a prova da 9F olha para a **fronteira** entre os dois
caminhos, e só para ela. Por isso mora num arquivo próprio, com um vocabulário
próprio — `COERENTE` / `DIVERGE` — e um veredicto único no fim.

**O harness é o mesmo, importado e não copiado.** O `teste_sync.js` passou a
exportar o Supabase de mentira (`module.exports`, com a execução dos testes
guardada por `require.main === module`). Um segundo servidor falso seria um
segundo a manter de acordo com o Postgres, e no dia em que divergissem a prova
mediria o falso.

#### Os dez critérios

| | O que prova |
|---|---|
| 1 | uma decisão humana produz o **mesmo `em`** nos dois caminhos, domínio a domínio |
| 2 | o que desce do Supabase **não vira toque** |
| 3 | o que desce do `estado.json` **não vira escrita online** |
| 4 | o LWW é determinístico quando os dois caminhos discordam sobre o mesmo item |
| 5 | a decisão de 9h, drenada às 18h, **não vence** a das 17h |
| 6 | o `toefl` é booleano e não transporta estrutura nem texto |
| 7 | o `item` é progresso, e **progresso não cria estrutura** |
| 8 | o pipeline continua escrevendo pelo caminho legado, e **não fala com o Supabase** |
| 9 | a fronteira do `prova: "estrela"` continua **antes da escrita**, e não no desempate |
| 10 | o registro é append-only, e é provado **fora** do LWW |

O critério 1 compara **três cópias** do instante — o aparelho, o toque e a linha
online. As três, e não duas: a cópia do aparelho é a que decide o LWW local, e
foi exatamente ela que divergia antes da correção da 9E.

O critério 9 é o que a Fase 9E mais precisava por escrito: o merge do `item`
**não conhece** `estrela`, `prova` nem `cowork` — e essa ignorância é o desenho.
A decisão do autor não é protegida por uma regra de quem vence; é protegida pela
recusa do `--registrar`, antes de qualquer escrita.

O critério 10 existe porque o registro **não é LWW**: uma linha de 2020 que
chega depois das de hoje não é recusada por ser velha, é aceita por ser outra.
Provar append-only com o vocabulário do LWW seria provar a coisa errada.

#### O que a prova não cobre, e por quê

`estrutura_proj` e `estrutura_sub` **não entram**. Não foram conectados, e
deliberadamente (ver 9E). Provar coerência de quem não escreve seria provar o
vazio — e a prova diz isso explicitamente, em vez de silenciar.

#### Como ela foi validada

Três mutações, e cada uma faz a prova falhar com saída 1: fazer o `em` do
aparelho divergir do toque; tirar a deduplicação por id do registro; e mandar o
`toefl` carregar o texto do item. A primeira revelou uma lacuna na própria
prova — ela comparava o toque e a linha online, mas não a cópia do aparelho —, e
o critério 1 foi corrigido antes de a fase fechar.

#### Sem alteração no esquema, e sem escritor novo

`sql/` **não foi tocado**. Nenhum domínio novo, nenhum funil novo, nenhuma
mudança no merge de três vias. A 9F **só mede**.

### 9G-0 — Pré-requisitos para aposentar o GitHub

Duas coisas bloqueavam a 9G. Esta etapa resolve **uma** e documenta por que a
outra não pode ser resolvida por código.

#### Parte A — o segundo escritor ganhou caminho online ✅

O `--registrar` sempre foi um escritor **real**, e não um espelho: ele afirma um
fato que só ele verifica (o artefato existe), pela mesma porta por onde o iPhone
entra. Até aqui essa porta era só o arquivo de toque — o que faria dele um órfão
no dia em que o caminho do GitHub saísse.

Agora ele publica o **mesmo toque** também no estado compartilhado: uma linha
`item` em `cron_estado` e uma linha em `cron_registro`, com o **id do toque**
como chave primária — a mesma ponte da 9D.3, que faz as duas descidas
reconhecerem a mesma linha sem duplicá-la.

O que continua exatamente como era:

| | |
|---|---|
| a fronteira `prova: "estrela"` | a recusa acontece **antes**, no `registrar()`, e nada no publicador a alcança |
| o `em` | o mesmo instante nos dois caminhos — sem isso a prova da 9F não teria o que comparar |
| a autoridade | assina como `cowork` também online: um aparelho, não uma autoridade |
| a separação | publica `item`, e **um domínio só**. Nunca estrutura |
| o LWW | o gatilho `cron_estado_relogio()` descarta o `em` atrasado: o pipeline não desfaz decisão mais recente sua |
| terceiro escritor | nenhum — é a mesma função `registrar()` |

**O toque é o artefato durável.** Publicar vem **depois** de gravar, e é melhor
esforço: rede fora ou credenciais ausentes fazem o comando dizer o que não fez e
seguir. O caminho do GitHub fica inteiro.

**Nenhum segredo novo.** `SUPABASE_URL` (repository *variable*) e
`SUPABASE_SECRET_KEY` (*secret*, papel `service_role`) **já existem** e já são
usadas pelo `avisos/enviar.mjs`. O `dobrar-toques.yml` passou a recebê-las no
ambiente do job. O uuid do dono vem da própria `cron_dono` — dois donos é
ambiguidade, e o pipeline para e diz, em vez de escolher.

#### Parte B — a estrutura continua bloqueada, por duas decisões suas ⛔

> Resolvidas depois: a B1 em *9G-0 B1* e a B2 em *9G-0 B2*, abaixo.

Não improvisei. Os dois pontos abaixo não são de código:

**B1 — não existe, neste repositório, quem publique o `entrada.json`.** O
`dobrar_toques.py` apenas o **lê** (`procurar_na_entrada`); nada aqui o escreve.
A `cron_estrutura_base` guarda *o que o pipeline publicou da última vez*, e essa
é a informação inteira do merge de três vias. Preenchê-la a partir de um arquivo
que o pipeline não publicou seria **forjar a base** — exatamente o que o
`sql/cron_estado.sql` avisa: com uma base forjada, o merge de três vias vira de
duas outra vez, e em silêncio. Enquanto o publicador do `entrada.json` não
estiver neste repositório (ou não escrever a base ele mesmo), não há onde
ancorar a terceira via.

**B2 — aposentar o `cron:arquivo` exige decidir o que fazer com o que já está
arquivado.** Hoje `delProj`/`delSub` fazem `splice` no array e guardam numa
gaveta paralela indexada por **posição** — e as posições já se deslocaram desde
que cada entrada foi guardada. Migrar para `vida='arquivado'` muda, aparelho por
aparelho, o que cada um mostra, de forma irreversível; e essas entradas **nunca
viajaram**, então cada aparelho tem as suas. É uma decisão sobre o seu arquivo
real, não sobre o código. E fazer só a parte fácil seria aposentar o
`cron:arquivo` **pela metade**, que é o que você proibiu.

#### Testes

A prova da 9F teve o **critério 8 reescrito**, e ficou mais forte: em vez de
"o pipeline não fala com o Supabase" — afirmação que esta etapa supera —, ele
agora verifica que, falando, o pipeline continua afirmando um fato seu: mesmo
`em`, mesmo id, um domínio só, assinatura de aparelho, gravação antes da
publicação e credenciais só do ambiente.

### 9G-0 B1 — A publicação da estrutura, e a base que a registra

    python3 scripts/dobrar_toques.py --publicar-estrutura /caminho/entrada-nova.json

#### O elo que faltava tinha um nome

O `entrada.json` **não é gerado por script nenhum** — o próprio arquivo diz quem
o escreve: `"_escritor": "Cowork. Não editar à mão."`. A cadeia é
`pipeline → mapa_portal.json → Cowork → entrada.json → commit`, e os dois
primeiros elos vivem fora deste repositório. Foi por isso que a busca por um
gerador não achou nada: o publicador **é o Cowork**, o mesmo agente que roda o
`--registrar`.

Com isso o bloqueio se dissolve, e a solução fica simétrica à da Parte A: assim
como o `--registrar` grava o toque **e** publica o `item` no mesmo ato, o
`--publicar-estrutura` grava o `entrada.json` **e** registra a
`cron_estrutura_base` no mesmo ato.

#### Por que os dois têm de ser um ato só

A base guarda *o que o pipeline publicou da última vez* — é a **terceira via**.
Publicar o arquivo sem registrar a base deixaria a base **mentindo**: dizendo
"o pipeline nunca mexeu nisso" sobre um campo que ele acabou de mexer. E base
que mente é pior do que base nenhuma, porque o merge de três vias voltaria a ser
de duas **sem ninguém perceber**.

Daí a ordem, que é a garantia:

1. o arquivo novo é escrito num **temporário**, ao lado do definitivo;
2. a base é substituída **inteira, numa transação só**;
3. só então o temporário toma o lugar do `entrada.json`.

Falhou a base → o temporário cai e **nada muda**: o arquivo anterior e a base
anterior continuam de acordo um com o outro. Por isso, ao contrário do
`--registrar`, aqui publicar **não é melhor esforço**: sem credenciais o comando
**recusa**, em vez de publicar metade.

**E o passo 2 é uma chamada só, de propósito.** A primeira versão gravava num
`POST` e retirava numa sequência de `DELETE`s — operações independentes. Uma
falha entre elas deixaria a base **pela metade** enquanto o `entrada.json` antigo
continuava no disco: a base afirmando que o pipeline publicou uma coisa que ele
não publicou, e o merge de três vias decidindo com base nisso, em silêncio.
Compensar depois não resolve, porque a compensação também pode falhar.

A substituição inteira mora agora numa função do banco,
`cron_publicar_estrutura(dono, gerado_em, linhas)`, e o PostgREST executa cada
chamada dentro de uma transação: **ou a base passa a ser exatamente a estrutura
publicada, ou continua sendo exatamente a anterior**. Não há terceiro estado — é
o que torna verdadeira a garantia que o comando anuncia.

Duas defesas moram nela, e as duas são contra perda de dado:

- **array vazio é recusado**, e não tratado como "publicar nada": uma publicação
  vazia apagaria a base inteira, e quase sempre significa arquivo malformado a
  montante;
- a retirada usa `not exists`, e não `not in`: com `not in`, uma `chave` nula no
  array faria a retirada devolver zero linhas e não acontecer — em silêncio.

**Só a `service_role` pode chamá-la**, como o `cron_podar()`. Se o app pudesse,
poderia reescrever a base e forjar "o pipeline nunca mudou isso" — a mesma razão
pela qual a tabela não tem política de escrita.

#### O que a base registra

| | chave | valor |
|---|---|---|
| projeto | `painel/proj` | `t, n, mes` |
| subitem | `painel/proj/sub` | `t, n, onde, prova, medida, ordem` |

Só isso, e carimbado com o `_gerado_em` **da publicação**. Nem os filhos nem o
id entram no valor — a chave já diz quem é. E **exatamente** a estrutura
publicada: a peça que sai do arquivo sai da base, por `DELETE` explícito. Deixar
a linha de uma peça que não é mais publicada faria a base afirmar que o pipeline
ainda a publica.

**A base nasce da primeira publicação real.** Nada lê o `entrada.json` do disco
para "preencher" a base — semear seria afirmar que o pipeline publicou algo que
talvez nunca tenha publicado.

#### A regra de três vias existe, e ainda não está ligada

`mesclarEstrutura(local, entrada, base, temBase)` implementa a regra, campo a
campo, e tem teste para os três casos: **só você mexeu** (o rename sobrevive),
**só o pipeline mexeu** (atualização legítima entra), **os dois mexeram** (conflito
real, registrado). Sem base, ela cai em duas vias — que é o certo para uma peça
publicada pela primeira vez.

**Ligada desde a primeira publicação real** (91 linhas: 13 projetos + 78
subitens, `_gerado_em` de 26/08). A terceira via é consultada **campo a campo**:
onde a baseline não conhece o campo, o merge continua de duas vias — que é o
certo para uma peça publicada pela primeira vez, e é o caso real dos 13 projetos,
cujo `valor` está vazio porque o `entrada.json` só traz `id` nesse nível.

A baseline chega ao aparelho por `SYNC.carregarBase()` e fica numa **cópia
local** (`cron:estrutura-base`): o `mesclarEntrada()` roda no carregamento, antes
de a sincronia conectar, então a base precisa já estar ali quando ele perguntar.
A cópia só é gravada se a leitura trouxe alguma coisa — um mapa parcial diria "o
pipeline nunca publicou isto" sobre o que faltou.

**Conflito não é silencioso.** Quando os dois mexeram no mesmo campo, vence a
publicação e o que era seu fica em `cron:estrutura-conflitos`, com a peça, o
campo e o valor sobrescrito.

#### O navegador continua só lendo

A `cron_estrutura_base` dá ao app `SELECT` e mais nada, e a ausência de política
de escrita é o ponto: se ele pudesse reescrevê-la, poderia forjar "o pipeline
nunca mudou isso". Há teste para as duas metades — que o SQL não tem política de
escrita, e que nenhum arquivo do aplicativo escreve nela.

#### O que esta etapa NÃO fez

**B2 continua aberto**: `cron:arquivo`, `delProj`, `delSub` e o arquivamento por
índice estão exatamente como estavam. `estrutura_proj` e `estrutura_sub`
continuam sem escritor no aplicativo.

#### Testes

`scripts/teste_publicar_estrutura.py` sobe um PostgREST de mentira em localhost e
exercita o comando de verdade: a base nascendo vazia, a republicação que retira o
que saiu, a falha **antes** e a recusa **dentro** da transação (nenhuma das duas
publica metade), a ausência de credenciais e as estruturas inválidas. O servidor
falso **emula a transação** e recusa qualquer escrita que não seja a RPC — um
servidor que aplicasse pela metade provaria o contrário do que o teste afirma. `teste_sync.js`, seções 66 e 67, cobrem a regra de três
vias e quem pode escrever a base.

#### O mês também anda, e a cópia da base não passa à frente (2026-10-30)

A esteira andou: duas peças novas em novembro e dezembro de 2026, e as nove
seguintes dois meses para a frente. Duas coisas impediam que isso chegasse aos
aparelhos, e as duas foram medidas no código de 30/10.

**O `mes` só entrava quando a peça nascia.** O `mesclarEntrada()` atualizava `t`
e `n` de peça existente, e nunca o `mes` — que é o que ordena o painel, o que
acusa atraso e o que conta "previstos". Agora ele entra pela **mesma porta** do
título e da nota: a regra de três vias, campo a campo, com o formato
(`AAAA-MM`) conferido **antes** dela, para que um valor malformado não vire
conflito registrado. A mudança de mês reordena o painel.

**A cópia local da base podia ficar à frente da entrada aplicada.** O
`--publicar-estrutura` grava a base no ato, e o `entrada.json` só chega aos
aparelhos depois do commit e do Pages. Um aparelho que abrisse nessa janela
copiava a base nova; na carga seguinte, a entrada nova encontrava a base
**igual** a ela, e a regra concluía "o pipeline não mexeu". Nada do que mudou
entrava: nem o título, nem a nota, nem o mês. A regra estava certa; a base é que
estava errada, porque já não era "a última publicação que este aparelho
recebeu".

A trava mora no `SYNC.carregarBase()`: a cópia só é substituída quando a base do
servidor não está à frente de `cron:entrada-aplicada`. Enquanto estiver, a cópia
anterior fica, e a entrada nova é mesclada contra ela. Aparelho que nunca
aplicou entrada não guarda base nenhuma, e a primeira mesclagem dele é de duas
vias, como deve ser.

**O que a trava não cobre: o código velho.** Um aparelho que aplique a entrada
nova **antes** de carregar esta versão marca a publicação como aplicada sem
mover o mês, e depois disso a base dele já está certa e igual à entrada. Por
isso a ordem é: esta versão nos dois aparelhos primeiro, e a publicação depois.
Foi o mesmo buraco do `-4b` (comentário no `mesclarEntrada`).

Testes: `teste_sync.js`, seções 75 e 76 — o mês nos três casos e em duas vias,
o formato recusado sem conflito, a entrada de hoje inerte, e a cópia que não
passa à frente, com a prova do que aconteceria sem a trava.

#### A esteira nova na semente, e as entregas do mês trocadas (2026-10-30)

**A semente acompanha a publicação.** O `PIPELINE_DEFAULT` passa a ter o `a13`
(nov/26) e o `a14` (dez/26), e o `a04` a `a12` de jan a set/27, com o título, o
mês e a nota publicados. Ela vale para o aparelho novo e para o **notificador**,
que carrega o aplicativo com o armazenamento vazio: para ele a esteira é sempre
semente + `entrada.json`. Por isso ela entrou **depois** da publicação, e não
antes — com a semente nova e o arquivo antigo, o resumo do dia sugeriria uma
peça que os aparelhos ainda não tinham. As peças novas seguem a convenção do
arquivo (as seis etapas antigas); a entrada renomeia e insere a 4b, como faz
com as outras. O subtítulo do painel passa a dizer "14 peças · ago/26 a set/27".

**As entregas do mês.** O `ROTEIRO` vai de ago/26 a set/27, e o seed, que só
acrescenta por id ausente, passa a **trocar a entrega semeada que ninguém
tocou**: a `art-<mês>-<i>` com exatamente o texto do `ROTEIRO_ANTERIOR`, não
concluída e não trazida de outro mês. A troca vai pelo caminho de uma edição
sua — `setMetas` + `tocarMeta` — e atravessa aparelhos pelo SYNC. Dois
aparelhos chegam à mesma chave com o mesmo valor; a meta que já chegou trocada
do outro tem o texto novo e fica como está. A editada, a concluída e a trazida
não são tocadas, e ficam listadas em `cron:metas-seed-relatorio`, que vai junto
no backup.

Testes: `teste_sync.js`, seções 77 e 78. As seções 75 e 76 partem agora do
estado dos aparelhos de hoje, e não da semente, que já traz a esteira nova.

#### O mês sai do título, e a peça concluída sai da esteira (2026-11-18)

**O mês é lido do campo, e não do título.** O título da peça carregava o mês
por extenso ("Out · A genealogia…"), e o mês já é o campo `mes`, que ordena o
painel, acusa atraso e liga a peça à entrega do mês. Duas cópias do mesmo
dado, e a escrita à mão ficava para trás: em 31/10 nove títulos tiveram de ser
reescritos porque as peças andaram dois meses. Agora o cartão mostra o mês
(`mesAbrev`, "nov/26") ao lado do contador, e o título é só o título. Enquanto
a publicação nova não chega, o prefixo antigo é tirado **na tela**
(`tituloDaPeca`), e só de peça que tem `mes`. O `editProj` ignora o texto igual
ao que a tela mostra: sem isso, tocar no título e sair gravaria a versão sem o
prefixo como edição sua. O `curto` do Hoje usa a mesma função, e o subtítulo da
esteira deixou de ser texto fixo: `subDoPainel` conta a fila (desde 27/12, com a
data mais próxima e as ideias guardadas).

**A peça concluída sai da fila.** Nos painéis com `concluidosSaem` (hoje, só a
esteira), a peça cuja etapa que conta está toda concluída sai do painel
(`naFila`). Não é estado novo: é o mesmo `projConcluido()` do `pecaDoMes`,
calculado do andamento, que já atravessa aparelhos pelo `item` — então a peça
sai em todo aparelho ao mesmo tempo, sem campo nem toque novo, e volta sozinha
se uma etapa for reaberta. Nos outros painéis um bloco concluído costuma servir
de consulta, e fica onde está.

**A seção "Arquivo" virou "Encerrados".** Ela junta as duas saídas da fila: a
peça concluída, com a data em que ficou pronta (`dataDeConclusao`: o `em` da
última etapa que conta; na falta, o registro datado), e o item arquivado, de
qualquer painel, com a data em que foi arquivado (`vidaDesde`). Antes ela
mostrava só o dia do mês. A concluída abre e mostra as etapas com o mesmo ponto
do painel, que é como se reabre; a arquivada tem o botão restaurar. Os ids do
HTML (`#arquivo`, `#painel-arquivo`) e a chave `cron:painel-open:arquivo` não
mudaram, para não perder o aberto/fechado de cada aparelho. A lista de leitura em
reserva é arquivada por dentro, mas não entra aqui: ela espera no próprio painel.

Testes: `teste_sync.js`, seção 79.

#### A estrutura que você decide atravessa aparelhos (2026-11-19)

**Até aqui só o andamento viajava.** Renomear uma peça, arquivar uma peça
inteira ou criar um item à mão ficava no aparelho em que foi feito — foi assim
que, em 18/11, não se sabia se a a03 tinha sido renomeada no celular. A 9E
deixou isso de fora de propósito: dependia do merge de três vias e da
`cron_estrutura_base`, que existem desde 30/10.

**Os domínios são os que o esquema já declarava**, e nada no banco mudou. Na
`cron_estado`, `estrutura_proj` e `estrutura_sub` são só suas: o pipeline
publica estrutura na `cron_estrutura_base`, que é outra tabela. **Uma chave por
decisão**, porque o relógio é por linha, e duas decisões na mesma linha
brigariam (um nome dado no Mac apagaria um arquivamento feito no celular):

| Domínio | Chave | Valor | O quê |
|---|---|---|---|
| `estrutura_proj` | `painel/projeto` | `{t, origem?}` | o nome |
| `estrutura_proj` | `painel/projeto#vida` | `{vida, vidaDesde}` | arquivar, restaurar |
| `estrutura_proj` | `painel/projeto#submetida` | `{submetida}` | `"AAAA-MM-DD"` ou `""` |
| `estrutura_sub` | `painel/projeto/subitem` | `{t, origem?}` | o nome da etapa |

**O nome tem uma guarda a mais, contra a publicação.** A peça e a etapa guardam
`tEm`, o instante do nome que têm: o da sua edição, ou o `_gerado_em` da
publicação que o escreveu. Uma linha mais velha do que isso não desfaz o nome —
é o que impede que uma edição antiga, chegando tarde a um aparelho que já
recebeu a publicação nova, desfaça o que o merge de três vias decidiu.

**`origem: "manual"` é o que autoriza criar.** O item feito à mão nasce no outro
aparelho pela linha do nome, e a etapa feita à mão também, já com o andamento
que estava no cache. Peça da publicação nunca nasce por aqui: ela vem do
`entrada.json`, com mês e etapas. Uma linha que chega antes da peça fica no
cache e é reaplicada quando o `mesclarEntrada` cria a peça.

**A publicação única** (`publicarEstruturaAntiga`, uma vez por aparelho, depois
do `carregarEstado`) sobe o que só aquele aparelho sabia: as peças arquivadas,
com o instante da meia-noite do dia do arquivamento — antigo de propósito, para
que qualquer decisão posterior continue vencendo —, e os itens feitos à mão com
nome. Não sobe nome trocado à mão antes de hoje numa peça da semente ou da
publicação: olhando só o aparelho, um nome editado e um nome antigo são
indistinguíveis, e subir um nome antigo desfaria a publicação nos outros.

**O marcador de submissão.** Em "Encerrados", cada peça concluída diz "não
submetida" (com "submeter até <mês>" quando a peça tem mês) ou "submetida em
dd/mm/aaaa", com o botão que marca ou desfaz.

Continua local, por desenho: casa/fora, a identidade do aparelho, o token, os
caches e o estado de tela (ver "Continua local").

Testes: `teste_sync.js`, seção 80 (dois aparelhos). As travas que diziam "a
estrutura não entrou" — a lista de domínios com aplicador, no `teste_sync.js`,
no `teste_hoje.js` e na `prova_dupla_escrita.js`, e o "arquivar projeto não
viaja" da seção 69 — passam a dizer que ela entrou, e por onde.

#### A publicação diz a ordem e tira o mês, e a marca adiantada não se perde (2026-12-27)

Três acertos no `mesclarEntrada()`, publicados **antes** de a esteira precisar
deles, pela regra de sempre: o código novo primeiro nos dois aparelhos, a
publicação depois.

**`mes: ""` tira o mês.** Só tem mês a peça com data marcada; as outras valem
pela ordem. O mês vazio passa pela mesma regra de três vias dos outros campos, e
o campo ausente continua dizendo outra coisa: "esta publicação não fala do mês".

**`ordem: {painel: [ids]}` diz a ordem das peças.** Com peça sem mês, o mês já
não diz quem vem antes. As citadas vêm primeiro, na ordem dada; as que a
publicação não cita (os itens feitos à mão, por exemplo) ficam depois, como
estavam. O painel que não declara ordem segue na regra do mês. Na tela, a peça
sem mês é a que vem "a seguir".

**A marca que chega antes da etapa é repassada.** Marcar num aparelho uma etapa
que o outro ainda não tem deixava a marca no cache para sempre: o relógio a dava
por lida, e nenhuma busca a trazia de volta. O `reaplicarDoCache()` repassa a
estrutura e depois o andamento, em dois momentos: quando o `mesclarEntrada` cria
peça ou etapa, e na primeira abertura de cada versão do código
(`cron:cache-reaplicado`), que é quando nasce um painel da semente. Ele não
escreve online e não desfaz decisão mais nova: toda marca sua entra no cache na
hora, e a linha mais velha que a marca do aparelho é recusada pelo `mesclarItem`.

**Painel desconhecido é painel vazio.** O `getProjs()` de um painel que o código
não conhece devolve lista vazia. Sem isso, a linha do registro de um painel novo,
vinda do aparelho já atualizado, parava o desenho do Hoje no que ainda não estava.
O código anterior a esta versão tem esse defeito: abra os dois aparelhos antes de
marcar no painel novo.

Testes: `teste_sync.js`, seções 81 e 82; `teste_hoje.js`, seções 48 (a semana, a
lista que passa a vez) e 49 (o `desde`, a grade fixa, o painel desconhecido).

#### A esteira é uma fila (2026-12-27)

**Quem vem antes é quem está antes na lista, e só tem mês a peça com data para
submeter.** São três: a a00 e a a01, já escritas (março de 2027), e a a13
(dezembro de 2027). Depois vêm os outros sete artigos do projeto (PDR-10), na
ordem dele, e a a08 (Gálatas) entre eles, logo depois da a14 e fora das metas. O
"mês N" que está na nota é o do projeto, contado do início dele, e serve de ordem,
não de data. Até aqui toda peça tinha mês, tirado das metas de um projeto anterior.

**O banco de ideias fica no fim da própria fila** (a03, a04, a12, a10 e a11). A
peça se reconhece pela nota, que começa com "Banco de ideias" (`ideiaGuardada`), e
no cartão "ideia" ocupa o lugar do mês. Ela espera de propósito: não é cobrada
como parada nem sugerida, mesmo com uma etapa já marcada. Elegê-la na semana
continua na sua mão, e ela volta à fila quando a nota muda.

**Arquivar continua sendo decisão sua.** A publicação não arquiva peça nenhuma: o
toque é seu, em "remover este item". A a02 e a a07 seguem arquivadas. A a08 (Gálatas)
esteve um dia fundida à a14 e voltou a ser artigo próprio, com a nota de antes.

**As entregas do mês são as três peças com data**, e a entrega é *submeter*. O
`ROTEIRO` passou a ser escrito, e não calculado. Quando ele muda, o de agora vira
o `ROTEIRO_ANTERIOR`, e o seed compara: a meta semeada que ninguém tocou é trocada
ou retirada (com lápide, pelo SYNC); a editada, a concluída e a trazida ficam, e
vão para o `cron:metas-seed-relatorio`.

**A meta apagada não volta.** O seed acrescentava toda meta de id ausente, sem
separar a nova da que você tinha apagado. Agora ele consulta a lápide no cache da
sincronia (`lapideDaMeta`): com o mesmo texto, a meta não volta; com outro texto, é
uma entrega nova, e sobe na hora para vencer a lápide.

**A primeira etapa da a00 nasce pronta.** Ela foi publicada concluída, sem marca
no banco, e a semente de 19/11 a trouxe por fazer. O notificador e o widget viam
um artigo pronto parado no Brainstorm. A semente foi corrigida, e a cópia que já a
tinha guardado é acertada na abertura, só onde ninguém tocou na etapa.

**Para mudar a fila:**

1. mudar o `PIPELINE_DEFAULT` (ordem, `mes`, nota). Se mudar a entrega de um mês,
   pôr o `ROTEIRO` de agora no `ROTEIRO_ANTERIOR` e trocar o `METAS_SEED`;
2. `node scripts/gerar_entrada_esteira.js /caminho/entrada-nova.json`: monta a
   estrutura com título, nota, mês e ordem da semente, e as etapas do arquivo
   publicado;
3. publicar (`dobrar_toques.py --publicar-estrutura`, ou a mesma função
   `cron_publicar_estrutura` pelo conector). Só então a semente e o `entrada.json`
   vão para a `main`, **no mesmo commit**: o notificador lê os dois.

O publicador recusa a ordem que repete um id ou cita peça que a publicação não
traz.

Testes: `teste_sync.js`, seções 77 a 79 e 83 (o `entrada.json` de verdade sobre um
aparelho com a esteira antiga); `teste_hoje.js`, seção 51;
`teste_publicar_estrutura.py`, seção 5b; `teste_avisos.mjs` (o artigo pronto não é
sugerido).

### 9G-0 B2 — O `cron:arquivo` aposentado

Arquivar era um **mecanismo próprio**: `splice` no array mais uma gaveta
paralela indexada por **posição**. Agora é `vida = 'arquivado'` na própria peça
— um valor que o esquema v2 já declarava e nunca usava.

| | antes | agora |
|---|---|---|
| arquivar | `splice` + entrada em `cron:arquivo` | `vida = 'arquivado'` |
| restaurar | `restaurarArquivo(k)`, `k` = posição na gaveta | `vida = 'ativo'`, por id |
| aba Arquivo | a gaveta | um **filtro** sobre os painéis |
| atravessa? | nunca | **subitem sim**, projeto não |

#### Subitem atravessa, projeto não

`vida` já é campo do domínio `item` e já sobe pelo `tocarItem` (9E) — então
arquivar e restaurar subitem passaram a atravessar aparelhos **de graça**, pelo
LWW de sempre, com o mesmo instante nos dois caminhos. Arquivar no Mac arquiva
no celular.

**Projeto continua local**, e é consequência conhecida: `estrutura_proj` é
`{t, n, mes}`, sem `vida`, e a estrutura ainda não é domínio online. Não há
regressão — arquivar projeto já era local. *(Desde 2026-11-19 não é mais: ver "A estrutura que
você decide atravessa aparelhos".)*

#### A posição saiu dos handlers, não só da gaveta

Com as peças arquivadas ficando no array e saindo só da **tela**, a posição que
o render emitia deixou de ser a posição no armazenamento: `editProj(pid, i, …)`
passaria a editar a peça errada. Por isso `editProj`, `editSub`, `delProj`,
`delSub`, `cycleSub`, `ciclarVida` e `addSub` passaram a endereçar **por id**, e
`renderPainel` emite ids. O `data-pi` saiu do HTML.

#### O filtro é nos leitores, nunca no `getProjs()`

`getProjs()` continua devolvendo tudo. Quinze pontos fazem
`setProjs(getProjs(...))`, e um `getProjs` filtrado apagaria as arquivadas do
armazenamento na primeira volta. O `vivos()` entra nos **leitores**: o painel, o
motor de prioridades, a revisão da semana, o estágio do trilho, os projetos
ativos, a peça do mês, a entrega dos artigos, os processos visíveis e as
retomadas.

#### A migração, uma vez por aparelho, e nunca pela metade

Cada entrada da gaveta volta ao painel com `vida='arquivado'` — a peça inteira,
como estava. Se **alguma** entrada não puder voltar (um subitem cujo projeto-pai
não existe mais), a migração **não acontece**, a gaveta fica intacta e o console
diz o que travou. Meia migração seria pior do que nenhuma.

**Não publica toque**: o arquivamento antigo nunca atravessou aparelho, e uma
decisão que nunca viajou não passa a viajar retroativamente — mesma regra da
migração das prioridades.

#### Testes

`teste_sync.js`, seções 69 a 71 — incluindo uma asserção sobre o **HTML do
painel**: sem ela, remover o filtro do render não fazia teste nenhum falhar.

### 9G-1 — O notificador deixa de depender do `estado.json`

A auditoria de fronteira da 9G encontrou **uma** dependência bloqueante: o job
diário de avisos push lia `Cronograma/estado.json` para saber os eventos. Não é
sincronização entre aparelhos — é uma segunda função que se apoiou no mesmo
arquivo. Enquanto ela existisse, desligar o caminho do GitHub faria os avisos
pararem de conhecer datas novas **em silêncio**.

Agora `buscarEventos(api)` lê o `cron_estado`, domínio `evento`, com a
`service_role` que o próprio `enviar.mjs` **já usa** para as inscrições. Nenhuma
chave nova, nenhuma infraestrutura da Fase 8 recriada.

**Sem volta ao arquivo, nem como fallback.** Um fallback silencioso faria o job
ficar verde avisando o passado no dia em que a leitura falhasse. O `api()` lança
em qualquer resposta que não seja ok, e o job cai — que é o comportamento certo.

Duas guardas a mais, pela mesma razão:

- **`lerDados` deixou de devolver `eventos`**, em vez de devolver `{}` de
  consolo: quem monta os dados tem de ir buscá-los;
- **`decidir` lança** se os eventos não estiverem lá. Antes eles vinham sempre
  do `lerDados`; agora vêm da rede, e a ausência da chave só pode significar que
  alguém esqueceu de buscar. Emudecer faria o aviso de datas sumir sem ninguém
  notar.

A **lápide é a coluna `del`** — evento apagado num aparelho não volta a virar
aviso. Privado continua saindo por inteiro, e a regra de janela, montagem e
deduplicação **não mudou uma linha**: o que mudou foi a fonte.

#### Testes

`scripts/teste_avisos.mjs` ganhou a seção 9G-1, e o critério central é a
**equivalência**: o mesmo conjunto de eventos, na forma do `estado.json` e na
forma do banco, produz a **mesma janela e o mesmo aviso**. É o que prova que a
migração trocou a fonte e não a regra.

### 9G-2 — A subida legada cortada

**Pré-condição, registrada e não verificável por código:** o corte pressupõe, em
cada aparelho, `cron:toques` vazio e `cron:sync-ligado === "true"`. São chaves de
`localStorage`, e nenhum teste as alcança.

#### O que saiu

`enfileirarToque` e os sete chamadores, `enviarToques`, `gravarNoGitHub`,
`agendarEnvio`, a fila `cron:toques` (e o excedente), o token do GitHub
(`getToken`, `salvarToken`, `removerToken`, `TOKEN_KEY`), a UI do token e o botão
"Enviar agora", os quatro ouvintes de envio no boot, e o que só existia para a
subida: `semMotivo`, `paraBase64`, `nomeDoLote`, `impressaoDeIds`,
`explicarFalha`, `ENVIANDO`, `renderToquesAviso`, `renderSyncEstado`,
`TOQUES_SCHEMA`, `TOQUES_TETO`, `ENVIO_ESPERA`, `GH_DONO/GH_REPO/GH_RAMO`.

#### O que sobrou de `enfileirarToque`: o relógio

`instanteISO(quandoISO)`. A fila saiu, mas o **relógio monotônico não podia
sair** — os sete funis precisam do instante, e é o mesmo `em` que vai para o
`cron_estado`. O `idDoToque(iso)` também fica: é a chave da linha em
`cron_registro`, e é por ela que o registro publicado pelo `--registrar` do
pipeline não vira uma segunda linha no aparelho.

#### O que foi preservado, explicitamente, para a 9G-3

(Da primeira metade desta lista, a 9G-3 tratou logo abaixo; a segunda continua
inteira.) `buscarEstado()` e os sete `aplicar*DoEstado`, `estado.json`,
`scripts/dobrar_toques.py` inteiro (`--registrar` e `--publicar-estrutura`),
`Cronograma/toques/`, o `dobrar-toques.yml`, `entrada.json` e `mesclarEntrada`,
todo o SYNC e o `cron:sync-fila`, o Web Push e o notificador, a estrutura online
e o arquivamento por `vida`.

#### O que a mudança custou aos testes

Muito, e era previsível: metade das asserções media a **escrita dupla**, e um dos
lados deixou de existir. A conversão seguiu uma regra só — **medir o efeito, não
o artefato**:

| antes | agora |
|---|---|
| "emitiu um toque X" | a própria decisão gravada, com o seu instante |
| "não gerou toque" (receber não é tocar) | a fila do SYNC não cresceu |
| "o mesmo ISO nos dois caminhos" | o mesmo ISO no aparelho e na linha online |
| "um `enfileirarToque` por domínio" | uma `salvarAlteracao` por domínio |

**`scripts/teste_sincronia.py` foi reduzido à seção 5** — o round-trip do
*pipeline* (`--registrar` → dobra → `estado.json` → descida), o único que ainda
tem sujeito. As outras seis seções provavam o round-trip da *página*, que deixou
de existir; os mesmos domínios já são provados entre dois aparelhos pelo
`teste_sync.js`. Não houve perda de cobertura, houve perda de objeto.

**A prova da 9F mudou de veredicto**: de "os dois caminhos dizem o mesmo" para
"aparelho, online e pipeline dizem o mesmo". Os critérios que comparavam os dois
caminhos *do aplicativo* passaram a comparar o aparelho e o online; os que
guardam a fronteira com o **pipeline** e o `prova: "estrela"` continuam
exatamente como estavam — e são os que ainda têm dois lados.

### 9G-3 — A descida legada cortada, e o acervo aposentado

Fecha a Fase 9G. O aplicativo deixa de usar o GitHub como mecanismo de
sincronização entre aparelhos: já não escrevia lá desde a 9G-2, e agora também
não lê. O `estado.json` **continua existindo** — é o artefato que a dobra
publica, e o pipeline continua o produzindo e o lendo. O que saiu é o aparelho
como consumidor dele.

**Pré-condição, registrada e não verificável por código:** além das duas da 9G-2
(`cron:toques` vazio, `cron:sync-ligado === "true"`), esta exigiu uma terceira —
**o acervo de cada aparelho já publicado**, sem metas nem datas pendentes. Um
botão que não tem mais o que migrar é a única condição sob a qual ele pode sair.

#### O que saiu

`buscarEstado()`, o único `fetch("estado.json")` do aplicativo, os seis
`aplicar*DoEstado` (prioridade, meta, evento, retomada, triagem, TOEFL), o merge
de itens que rodava dentro do `buscarEstado`, a descida do registro pelo
`est.historico` e a chamada de descida nos dois ouvintes do boot.

E o **subsistema do acervo inteiro**: `cron:la-fora` e o `ACERVO_LA_FORA_KEY`,
`ACERVO_EM`, `publicarAcervoUmaVez`, `marcarLaForaLocal`, `renderAcervoEstado`,
`pisoJaGasto`, `jaEstaLaFora`, `metasParaPublicar`, `eventosParaPublicar`,
`metaEhSementeIntocada`, `eventoEhSementeIntocado`, `eventoJaSubiu`, o botão e o
`#acervo-estado` no `index.html`, e o parâmetro `opts.soOnline` do `tocarEvento`.

#### Por que o acervo saiu junto, e não numa fase própria

A auditoria de fronteira encontrou nele um **consumidor compartilhado**, e não um
pedaço isolável. `cron:la-fora` era escrito por `buscarEstado` e lido por quatro
funções que não pertencem à descida:

| leitor | o que decidia |
|---|---|
| `pisoJaGasto` | o piso já gasto do **relógio monotônico** (`instanteDoToque`) |
| `jaEstaLaFora` | o que o botão do acervo ainda tinha a publicar |
| `eventosParaPublicar` | título faltando, título a retirar, marca de privado |
| `eventoJaSubiu` | o `soOnline` de um evento privado renomeado |

Cortar a descida sem decidir o acervo deixaria a fotografia **congelada**: o
contador mostraria a mesma pendência para sempre, um aparelho novo veria o botão
recusar-se a funcionar, e o relógio poderia reemitir um instante que a dobra já
tinha visto. Por isso a implementação parou nessa fronteira e a decisão foi
tomada fora do código — o acervo estava publicado, e o subsistema saiu inteiro.

#### O que o relógio perdeu, e por que não precisa de substituto

O ramo de base explícita do `instanteDoToque` era
`Math.max(base, pisoJaGasto(base) + 1)` e passou a ser `base`. A segunda metade
cobria o aparelho que publicara o acervo **antes** de o mapa `cron:relogio-bases`
existir: a memória dele morava lá fora, no `estado.json`. As bases explícitas que
restam — `TOEFL_EM`, `RETOMADA_EM`, `MIGRA_EM` — são migrações de uma vez por
aparelho, com mapa próprio desde o primeiro uso. Não há memória externa a
consultar porque não há publicação externa a repetir.

#### O que foi preservado

Todo o SYNC e o `cron:sync-fila`, os nove escritores online, o LWW pelo relógio
do aparelho, os `mesclar*` (que agora têm um consumidor em vez de dois, e
continuam separados dos aplicadores — é o que os mantém testáveis sem rede),
`entrada.json` e `mesclarEntrada`, `estrutura_proj`/`estrutura_sub` e o
`cron_estrutura_base`, `scripts/dobrar_toques.py` inteiro com `--registrar` e
`--publicar-estrutura`, `Cronograma/toques/`, o `estado.json` como artefato,
o `dobrar-toques.yml`, o Web Push e o `avisos/enviar.mjs`, o `checkUpdate` e o
arquivamento por `vida`.

Os dois ouvintes do boot **ficaram**, com sujeito novo: o de `online` rebusca o
`entrada.json` (estrutura), e o de `visibilitychange` pede a versão pelo
`checkUpdate`. O `ULTIMA_BUSCA`, a trava de 20s, ficou com eles — nasceu para a
descida, mas guarda uma busca de rede que continua existindo.

#### O que a mudança custou aos testes

Menos do que a 9G-2, e por um motivo: a descida legada e a online sempre
chamaram **o mesmo merge**. As provas de LWW, lápide, empate e "receber não é
tocar" só trocaram o veículo — de um `est` inteiro para as linhas
`{chave, valor, em, del}` que o SYNC entrega, uma por chave. Nenhuma regra
mudou de forma para caber no teste.

As asserções que provavam a *existência* da descida foram **invertidas**, não
apagadas: onde se lia "o caminho legado continua existindo", lê-se agora que ele
não existe mais, e as três inversões foram verificadas por mutação — reintroduzir
um `fetch("estado.json")`, ressuscitar um `aplicar*DoEstado` e recriar o
`ACERVO_LA_FORA_KEY` fazem falhar, cada um, entre uma e três suítes.

Uma asserção perdeu o sujeito de um jeito perigoso e teve de ser refeita:
`!/rotina/.test(corpoDe(nucleo, "buscarEstado"))` passaria **sozinha** contra uma
função que não existe mais. O sujeito passou a ser o artefato — a dobra continua
sem seção de rotina.

#### A correção de segurança que veio junto

`revoke insert, update, delete, truncate on public.cron_estrutura_base from
authenticated`. A tabela nascera com os privilégios padrão do papel, que o
`grant select` não revoga. A RLS já recusava toda escrita (`force row level
security`, nenhuma política de escrita), então isto não fecha uma brecha aberta:
tira a segunda linha de defesa da lista de coisas em que é preciso confiar.
Aplicado em produção; `service_role` intocada.

### A marcação pelo artefato — o elo que nunca fechou

Auditado em 10/09/2026, e o resultado surpreendeu: **nenhum toque com aparelho
`cowork` existe.** Nem no `estado.json` — 247 linhas de histórico, dois
aparelhos, nenhum deles o Cowork — nem no `cron_estado`. O `--registrar` existe
desde a 9G-0 e **nunca rodou com sucesso uma única vez.**

`prova: "maquina"` significa, no `mapa_portal.json`, "a etapa está feita porque
o arquivo existe". Mas nada lia a pasta de produção: a marcação dependia de
alguém executar o comando na sessão de Cowork certa, com a pasta certa
conectada. Quando isso não acontecia — e nunca aconteceu — a instrução mandava
registrar "não" no CONCLUIDO, e o "não" nunca era resgatado. A regra era
especificação, não comportamento, e o painel ficava atrás do trabalho.

#### O que a Fase 9 piorou, e a correção

Enquanto o aplicativo lia o `estado.json`, um toque gravado chegava aos
aparelhos pelo repositório mesmo que a publicação online falhasse. A 9G-3 cortou
essa leitura. O arquivo de toque continua existindo e sendo dobrado — é artefato
e trilha auditável —, mas **deixou de ser um canal**.

O `publicar_online` não acompanhou o corte: sem credenciais ele imprimia *"O
caminho do GitHub segue inteiro"*, o que virou falso naquele dia. Dizia que
estava tudo bem exatamente quando a marcação morria em silêncio.

Agora o `--registrar` **recusa sem credenciais**, pelo mesmo argumento que o
`--publicar-estrutura` já usava: publicar só metade deixa o outro lado mentindo.
Gravar sem poder publicar produziria um comando que termina com sucesso e uma
marcação que ninguém vê. O `--seco` continua funcionando sem nada, porque não
escreve.

#### `derivar_do_pipeline.py` — inverter a dependência

Em vez de esperar que alguém se lembre, o script pergunta ao disco: para cada
subitem de prova `maquina`, resolve o caminho do artefato e testa a existência.
Quando roda, **resgata retroativamente** tudo o que ficou para trás — não é
preciso caçar os "não" nos CONCLUIDO.

**Onde roda.** Até 2026-10-12, só no Mac: o Actions não enxergava o iCloud. A
pasta de produção agora tem espelho no GitHub (o salvamento das 19h), e a
derivação roda no `derivar-marcacao.yml`, com a pasta baixada só para leitura
(ver *Como ligar a marcação*, abaixo). **Desde 2026-10-13 ela é um botão, e não
uma rodada diária**: a marcação do dia a dia é a do Cowork, no fim de cada
janela (*A marcação instantânea pelo Cowork*, abaixo), e o botão varre o que
tiver ficado para trás. Onde a pasta não existe, a ausência não é erro: o
script sai limpo, código 0, sem escrever nada.

**O mapa mora em `08_SISTEMA/configuracao/mapa_portal.json`** desde a
reorganização da pasta de produção de 15/09 — antes ficava na raiz, e os dois
lugares valem, nessa ordem. O script continuou procurando só na raiz e, sem
achar, dizia *"nada a derivar"* com código 0, todo dia: a derivação estava
desligada e o relatório parecia calmo. Agora pasta presente e mapa ausente é
**erro**, com código 1, dizendo onde procurou.

As regras duras, cada uma com um caso concreto por trás:

| regra | por quê |
|---|---|
| nunca toca em `estrela` | a conclusão é decisão do autor; o relógio do Cowork a venceria e apagaria |
| nunca rebaixa | um artefato apagado por engano não pode apagar o histórico — divergência é **reportada**, não corrigida |
| nunca passa por cima de etapa que não está ativa | `inaplicavel` nem é avaliada (o `a00-3` é o caso: o mapa argumentativo não existe e não deve existir). Adiada, abandonada ou arquivada com o artefato presente é **pulada com aviso**, todo dia, até você decidir no aplicativo |
| nunca lê nem escreve o `estado.json` | o estado de agora é o do banco (abaixo), e quem marca é a função `cron_pipeline_marcar`, pedida pelo `--registrar`. Nada vai para o repositório (2026-10-13) |
| nunca adivinha a ligação peça ↔ artigo | ela vem do CONCLUIDO de cada artigo (abaixo) e, na falta, do `slug` do `entrada.json`; existindo os dois, têm de concordar. Casar título com slug por heurística erraria em silêncio. Peça sem ligação, ou com ligação ambígua, é **pulada com aviso** |
| nunca marca por caminho `confirmar: true` | o próprio mapa diz que o caminho não foi conferido no disco |
| nunca usa caminho sem `[slug]` nem `[drafts]` numa etapa descrita por padrão | seria o mesmo arquivo para as treze peças: se existisse, marcaria a etapa de todas de uma vez. É **pulado com aviso** |

O `teste_derivar.py` prova as regras contra o código real, com uma pasta de
produção falsa e um PostgREST de mentira (`scripts/postgrest_de_mentira.py`).
Quatro mutações o derrubavam desde o início — apagar a regra da `estrela`, a do
`inaplicavel`, a do não-rebaixar e a do `slug` —, e agora também a da etapa não
ativa e a do caminho sem `[slug]`.

**Uma lição de teste registrada aqui porque voltou a acontecer:** a primeira
versão da asserção do `inaplicavel` passava sem provar nada — o `a00-3` estava
sendo excluído por falta de artefato, não pela regra, e a mutação que apagava a
regra passou incólume. O fixture precisou ganhar o arquivo para que a regra
fosse a **única** coisa que excluía o item.

#### O estado de agora é o do banco (2026-10-12)

Auditado em 11/10/2026: os dois scripts **decidiam pelo `estado.json`**, e ele
parou em 10/09, quando a 9G-3 cortou a dobra dos aparelhos. Naquele dia ele dava
o `a00-2` como "em andamento" e o `a01-2` como "a fazer", e nem conhecia o
`a00-4`, o `a00-4b`, o `a00-5` e o `a00-6` — todos concluídos no `cron_estado`.
Ligada assim, a derivação faria três coisas erradas:

- **remarcaria** o que você já tinha fechado, com um `de` falso no registro;
- **apagaria decisões suas.** O `publicar_online` montava o valor do zero — vida
  `ativo`, motivo e datas vazios —, e o banco troca o valor **inteiro**: marcar
  uma etapa adiada desfazia o adiamento e apagava o motivo;
- **diria "ok" sem ter marcado.** Com a rede fora, o `--registrar` gravava o
  toque, avisava e saía com código 0 — e o arquivo não leva nada a aparelho
  nenhum desde a 9G-3.

A correção, e cada ponto tem teste (`teste_registrar.py`, `teste_derivar.py`):

| o quê | como |
|---|---|
| o estado de agora | o `--registrar` lê a linha do item, e o `derivar` lê o painel inteiro numa consulta, no `cron_estado`. O `estado.json` deixa de ser lido para decidir |
| só o `st` muda | o valor publicado é o de agora com o `st` novo: vida, motivo, data de volta e `vidaDesde` ficam. A vida só muda com `--vida`, dito de propósito — o padrão era `ativo`, e reativava o que você tinha adiado |
| só etapa ativa | adiada, abandonada, arquivada ou "não se aplica" é **recusada** pelo `--registrar` e **pulada com aviso** pelo `derivar` (decidido em 2026-10-12). O `--forcar` passa, e mesmo assim nada se apaga |
| escrita condicional | o `PATCH` filtra pelo `em` lido: se você mexeu no item entre a leitura e a escrita, nada é gravado e a sua decisão fica |
| a resposta é conferida | `return=representation`: o descarte silencioso do gatilho do relógio não passa mais por sucesso |
| o banco primeiro | o arquivo de toque só é gravado depois de a linha entrar. Sem a publicação, nada é gravado e o código de saída é 1 — o `derivar` imprime `FALHOU`, e não `ok` |
| sem credenciais | o `--aplicar` recusa antes de decidir qualquer coisa; o modo seco ainda confere o mapa e o disco, mas avisa que não leu o estado e não diz o que marcaria |

> **Superado em 2026-10-13** naquilo que era do `--registrar`: as regras desta
> tabela passaram para a função do banco `cron_pipeline_marcar`, o `--vida` e o
> `--forcar` saíram, e não há mais arquivo de toque. Ver *A marcação
> instantânea pelo Cowork*, abaixo.

#### A ligação peça ↔ artigo, e os rascunhos de cada peça (2026-10-12)

O mapa descreve os artefatos com `[slug]` no caminho, e o Cronograma conhece as
peças por id. Até aqui a ponte era um campo `slug` no `entrada.json` — que o
Cowork deveria gerar e que nenhuma sessão do Cowork consegue publicar, porque o
`--publicar-estrutura` exige o Portal e as credenciais. Só o `a00` o tinha.

**Decidido pelo autor: a ligação vem do CONCLUIDO.** Na Janela 0 (Passo 5), o
`CONCLUIDO_FILOSOFICO.md` de cada artigo já registrava a linha `Slug:` e a linha
`Id no Cronograma: aNN`. O script lê as duas, no CONCLUIDO da bancada e nos das
caixas (`ligacao` no `mapa_portal.json`). As instruções do FILOSÓFICO (v1.2)
dizem que essa linha agora tem consequência: só o id, uma vez, conferido ou
perguntado ao autor, nunca deduzido. O `slug` do `entrada.json`, quando existe,
tem de concordar. Ambiguidade é **pulada com aviso**, nunca escolhida: o mesmo id
em dois artigos, o mesmo artigo em duas peças, a caixa cujo slug não é o do
nome dela.

**Os rascunhos ganharam endereço por peça.** O `aNN-3`, o `aNN-4` e o `aNN-5`
apontavam para `drafts/…` na raiz da pasta de produção, que não existe, e sem
`[slug]`. Agora apontam para `[drafts]/…`: a pasta de rascunhos **daquela**
peça. É a bancada (`02_PIPELINE/04_FILOSOFICO/drafts/`) quando o slug da entrada
e o do CONCLUIDO dela são o do artigo, ou a caixa dele em `_pausado/` ou
`_arquivo/` (`rascunhos` no mapa). Os nomes dos drafts continuam sem slug, de
propósito: quem aprendeu a achar o rascunho foi o script, e não o pipeline que
mudou. Bancada com os dois arquivos discordando não é de ninguém, e os rascunhos
dela não contam para peça nenhuma.

**O nome final é a prova da etapa.** O script marca pela existência do arquivo
com o nome final (`draft_1.3apl.md`), e as instruções já mandavam gravar
`_temp` ou `_parcial` enquanto a etapa não termina. A v1.2 diz que é disso que a
marcação depende, e estende a regra ao `draft_1.0_mapa.md`.

O relatório começa dizendo cada ligação, de onde ela veio e de quem é a
bancada — *"Bancada de pipeline: `<slug>` — ainda sem peça: o CONCLUIDO dela
não registra o 'Id no Cronograma'"* —, que é o que explica um *PULADO* antes que
ele apareça.

#### A marcação instantânea pelo Cowork, e o fim da cópia pública (2026-10-13)

**Decidido pelo autor: a marcação acontece quando ele dispara o fluxo no
Cowork**, no fim de cada janela, e não numa rodada agendada. A rodada das 20h37
saiu.

> **Desde 2026-10-20, no fim de cada etapa**, e não mais no fim da janela. Ver
> *A marcação por etapa*, abaixo.

O caminho tinha de ser outro, porque o Cowork roda atrás de um proxy que recusa o
`supabase.co` e o `api.github.com` (medido em 2026-10-13: nem o `--registrar`
nem um `curl` saem de lá). O **conector do Supabase** sai. Então, no fim de cada
janela, o Cowork roda pelo conector uma linha só:

```sql
select public.cron_pipeline_marcar('pipeline/a01/a01-3');
```

e a etapa aparece concluída nos aparelhos no mesmo instante, pelo Realtime, como
se fosse mais um aparelho marcando.

**As regras moram na função, e só nela** (`sql/cron_pipeline_marcar.sql`). O
conector tem acesso total a um banco compartilhado com o CONTAS_CASA; um
`UPDATE` redigido por um modelo a cada janela é o tipo de coisa que funciona
noventa e nove vezes. A função recebe só a chave da etapa e:

| regra | como |
|---|---|
| só prova `maquina` | lida da `cron_estrutura_base`, a estrutura publicada. `estrela` é decisão do autor, e é recusada |
| só etapa ativa | adiada, abandonada, arquivada, "não se aplica" ou apagada é recusada, e fica como está |
| só concluir | não há `st` nem vida como parâmetro, nem porta de exceção. Voltar uma etapa ou mudar a vida dela se faz no aplicativo |
| o valor de agora | só o `st` muda; vida, motivo, data de volta e `vidaDesde` ficam |
| a linha travada | `FOR UPDATE` da leitura à escrita: duas chamadas ao mesmo tempo marcam uma vez, e a segunda responde `ja_estava` |
| o relógio | o `em` é o do servidor, no milissegundo; se a linha tiver um `em` adiantado (aparelho com o relógio à frente), vale 1 ms depois dele — senão o gatilho engoliria a marcação em silêncio |
| o registro junto | a linha do `cron_registro` entra na mesma transação do item, com o dia de Brasília |
| quem chama | o conector (papel `postgres`) e a `service_role`. Nunca o aplicativo: o `EXECUTE` sai de `public`, `anon` e `authenticated` |

Ela devolve sempre um objeto — `marcada`, `ja_estava`, `recusada` (com o porquê)
ou, com o segundo parâmetro `true`, `marcaria` sem escrever nada —, e o Cowork
registra a resposta no CONCLUIDO.

**O `--registrar` chama a mesma função**, pela API: um lugar só para as regras,
dois caminhos até ele. O `--para 0|1`, o `--vida` e o `--forcar` saíram; o
`--seco` virou a conferência da função. **O botão** é o `derivar-marcacao.yml`,
agora só manual (*Actions → Conferir os Trilhos pelo artefato → Run workflow*):
ele varre a pasta inteira e marca, pela mesma função, o que tiver ficado para
trás. Com *só conferir* marcado, só diz o que marcaria.

**A cópia pública do histórico saiu.** O `estado.json` era a dobra dos toques
num repositório público: título dos projetos, motivos, datas. O aplicativo não
o lia desde a 9G-3, e o único escritor que sobrava era o `--registrar`. Saíram o
arquivo, a pasta `toques/`, o `dobrar-toques.yml` que os dobrava, e o
`derivar_diario.sh` com o `.plist` do launchd, que nunca foi instalado e
commitaria os dois todo dia. O `.gitignore` barra os dois caminhos. O histórico
mora no `cron_registro`, que é privado.

**As versões antigas continuam no histórico do git**, e sair do `main` não as
apaga de lá: qualquer um pode abrir um commit antigo. Apagar de verdade é
reescrever o histórico do repositório, o que muda todos os commits e exige
acertar o clone do Mac. É decisão do autor, e não foi feita.

Testes: o `teste_marcar_no_banco.py` sobe um Postgres descartável, carrega o
`cron_estado.sql` e o `cron_pipeline_marcar.sql` de verdade e prova cada regra —
inclusive as duas chamadas simultâneas e as permissões —; doze mutações da
função, uma por regra, o derrubam. Sem Postgres na máquina, ele diz *PULADO*. Os
outros testes falam com um arremedo da função no `postgrest_de_mentira.py`, e o
mesmo teste compara os dois, caso a caso.

#### Como ligar a marcação

**No Cowork, nada a ligar:** o conector do Supabase já está conectado, e a
função já está no banco. As instruções do FILOSÓFICO (v1.9) dizem em que passo
chamá-la.

**O botão de conferência** (`derivar-marcacao.yml`) precisa de um segredo que só
você pode criar: um token de **leitura** do repositório da pasta de produção,
que é privado. Sem ele, o workflow deixa um aviso (*Conferência desligada*) e
não roda.

1. No GitHub: foto do perfil → **Settings** → **Developer settings** →
   **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Nome: *Portal lê a pasta de produção*. Validade: a mais longa oferecida —
   anote a data: quando vencer, a rodada falha e o GitHub avisa por e-mail.
3. **Repository access** → *Only select repositories* →
   `profjonathansousa/06_PRODUCAO_COWORK`.
4. **Permissions** → *Repository permissions* → **Contents: Read-only**. Nada
   mais (o *Metadata: Read-only* vem junto, sozinho).
5. Gere e copie o token.
6. Neste repositório: **Settings** → **Secrets and variables** → **Actions** →
   **New repository secret**. Nome `PRODUCAO_TOKEN`; valor, o token.
7. Para rodar: **Actions** → *Conferir os Trilhos pelo artefato* → **Run
   workflow**. Marque *só conferir* para ver o que seria marcado sem marcar.

**O log do Actions é público**, porque este repositório é. Com `LOG_PUBLICO=1`,
que o workflow liga, todo slug lido da pasta de produção sai como `<slug>`, e o
título dos projetos não sai; a chave e o nome da etapa continuam. Rodado no Mac,
o relatório sai completo.

O workflow não escreve nada no repositório (`contents: read`): a marcação é a
escrita no banco, feita pela função.

#### A marcação por etapa (2026-10-20)

**Decidido pelo autor: cada etapa da esteira é marcada pelo Cowork assim que
termina**, e não mais no fim da janela. Só a etapa 4b, do NotebookLM, continua
sendo marcada por ele, no aplicativo. As instruções do FILOSÓFICO (v1.9) dizem
onde cada uma é marcada:

| etapa | onde o Cowork marca |
|---|---|
| 1 · Brainstorm | Janela de Brainstorm, Passo 3, o último, depois da escolha entre A, B e C |
| 2 · Janela 0 · planilha de corpus | Janela 0, Passo 2, com o `corpus_[slug].md` gravado |
| 3 · Janela 0 · 1.0-FIL · mapa argumentativo | Janela 0, Passo 3, com o `draft_1.0_mapa.md` |
| 4 · Janela 1 | Janela 1, Passo 4, com o `draft_1.3apl.md` |
| 4b · NotebookLM | o autor, no aplicativo |
| 5 · Janela 2 | Janela 2, Passo 9, com o `draft_3.4apl.md` |
| 6 · Janela 2 · .docx | Janela 2, Passo 11, com o `[slug]-artigo-final.docx` |

O que mudou para isso:

- **As etapas 1 e 6 passaram a prova `maquina`**, nas treze peças do
  `entrada.json` e na estrutura publicada. Antes eram `estrela`, e a função as
  recusava. A 1 virou *Brainstorm* e a 6, *Janela 2 · .docx*: a revisão humana
  fina vem depois do `.docx` e fica fora do trilho. A etapa 2 deixou de dizer
  *celular*.
- **Na Janela 0, a planilha de corpus vem antes do mapa argumentativo**, a mesma
  ordem da tela. A convenção das "duas ordens" do `mapa_portal.json`, em que o
  pipeline rodava o mapa antes da planilha, passou a histórico.
- **O `Id no Cronograma` é registrado na abertura do artigo**, e não mais na
  Janela 0: sem ele o Cowork não teria a chave para marcar o Brainstorm.
- **O botão de conferência não marca o Brainstorm.** Nenhum arquivo prova a
  escolha do autor; o caminho que o mapa descreve para a etapa 1 não tem
  `[slug]` nem `[drafts]`, e a regra 7 do `derivar_do_pipeline.py` a pula.

#### O que ainda falta

- **A abertura de cada artigo** registrar `Id no Cronograma: aNN` no CONCLUIDO
  (desde a v1.9 das instruções; até a 1.8, a Janela 0). Sem essa linha, a peça
  não tem ligação: o botão a pula e diz por quê. A chamada do Cowork não depende
  dela, porque o Cowork já diz a chave.
- **Apagar as versões antigas do `estado.json` do histórico do git**, se o autor
  quiser (ver acima). Não foi feito.

### Como ligar, e o que a tela diz

Em **Sincronização**, no rodapé: e-mail, senha e *Entrar* para quem está fora da
conta, *Sair deste aparelho* para quem está nela. É a conta do Contas de Casa — o projeto
Supabase é o mesmo — mas os dados não se misturam: o Cronograma só é visível
para a conta que está na `cron_dono`.

Até aqui `SYNC.entrar()` existia desde a 9A e **nada o chamava**: a camada estava
no ar e era inalcançável de dentro do aplicativo. Num PWA de iPhone não há
console, então "existe a função" não é o mesmo que "dá para ligar".

A frase abaixo dos botões diz o que está acontecendo, e não um rótulo:

| Situação | O que a tela diz |
|---|---|
| fora da conta | *o que você fizer aqui fica guardado e sobe quando entrar* |
| na conta | *chega aos outros aparelhos em segundos* |
| na conta, sem conexão | *nada se perde: sobe quando a rede voltar*, com a contagem da fila |
| conta errada | *esta conta não é dona deste Cronograma* |

A última linha existe por causa da allowlist: sem ela, "não entrei" e "entrei com
a conta da casa" pareceriam a mesma coisa na tela.

**Sair não apaga a fila.** O que foi decidido continua guardado e sobe quando
você entrar de novo — sair é parar de sincronizar, não desistir do que foi
decidido.

#### O aparelho fora da conta (27/12/2026)

Um aparelho podia passar semanas fora da conta sem ninguém notar: a tela só dizia
isso no rodapé, dentro de um bloco fechado, e as abas Processos e Trilhos mostravam
artigo pronto como se faltasse tudo. Quatro coisas mudaram:

- **O aviso fica acima das abas**, em todas elas, com o botão de entrar. Quem o
  decide é o `SYNC.foraDaConta()`. **Falta de rede não é estar fora:** o SDK
  devolve sessão nula nos dois casos, e o que os separa é o nome do erro
  (`AuthRetryableFetchError`).
- **O que se faz fora da conta entra na fila** e sobe quando o aparelho entrar,
  com a hora de cada decisão. Os escritores perguntam `SYNC.guarda()`, e não mais
  `SYNC.ligado()`. A exceção é o que o app grava sozinho ao abrir (a troca das
  metas semeadas): não é decisão de ninguém, e com a hora de agora venceria uma
  marca feita antes no outro aparelho.
- **Sair é só deste aparelho** (`signOut({scope:"local"})`). Sem o escopo, a
  biblioteca encerra a conta em todos: um *Sair* no celular derrubava o Mac, o
  widget e o Contas de Casa.
- **A reconexão parou de girar.** Trocar de canal fecha o anterior, e esse
  fechamento era lido como queda de rede: bastava voltar ao app uma vez para ele
  refazer a conexão de 5 em 5 segundos. Só o canal de agora fala. E o app que
  abriu sem rede tenta de novo sozinho (`SYNC.recomecar()`), em vez de esperar ser
  reaberto.

O **cadeado das datas** hoje só decide se a data entra nas notificações. O título
não vai para repositório nenhum desde a 9G, e a tela ainda dizia que ia.

> **A sessão mora em `sync:sessao`, fora do prefixo `cron:`**, e isso é
> segurança, não estilo. O `coletarDados()` varre toda chave que comece com
> `cron:` para dentro do backup exportado, excluindo só o que casa com
> `/token/i`. Uma sessão guardada sob `cron:` iria para o `.json` que se baixa e
> às vezes se manda por e-mail — com JWT e *refresh token* dentro. É a mesma
> razão pela qual o token do GitHub é `sync:token` e não `cron:token`.

### Estado atual

**A Fase 9 está fechada (9A a 9G-3).** O estado mora no `cron_estado` do
Supabase, os onze domínios sobem e descem pelo SYNC, e o GitHub deixou de ser
caminho de sincronização entre aparelhos nos dois sentidos. O `sql/cron_estado.sql`
está aplicado e a `cron_dono` tem a sua conta. Um aparelho só sincroniza depois
de *Entrar*, em **Sincronização**, no rodapé. Fora da conta, o aviso fica acima das
abas, e o que você fizer espera na fila.

**Só fica em cada aparelho** o que é da tela (aberto ou fechado), a leitura da
recalibragem do TOEFL e o lugar (casa ou fora), que hoje não tem botão.

O que ainda falta está no fim de *A marcação pelo artefato* e no **Roadmap**.

---

## Vagas

Cadeia: **coleta → validação da extração → classificação → triagem**.

`scripts/coletor.py` roda toda segunda pelo `agentes-semanais.yml` e escreve em
`dados/`, `eventos/` e `scripts/estado_coletor.json`. Desde 16/12/2026 quem
aperta o botão é o pg_cron do Supabase, segunda às 05h03 de Brasília
(`sql/cron_coleta.sql`). O `schedule` do GitHub ficou só como reserva, e o job
`decidir` não o deixa repetir uma coleta de menos de 5 dias.

Dois eixos, que não se confundem:

- **`veredicto`** (da máquina): `relevante` / `revisar` / `rejeitado`;
- **`cron:triagem`** (sua): os seis estados abaixo.

### O ciclo da sua decisão (15/10/2026)

Até aqui "vou me candidatar" não tinha saída: desmarcar devolvia a vaga como
nova, descartar a misturava com o que nunca interessou, e arquivar só existia
na vencida — e a fazia sumir de todos os filtros, sem desfazer.

| `st` | vaga | chamada | onde aparece |
|---|---|---|---|
| 0 | não marcada | não marcada | Em aberto, Novas |
| 1 | Vou me candidatar | Vou submeter | Em aberto, Vou me candidatar |
| 2 | Descartada | Descartada | Descartadas |
| 3 | Arquivada | Arquivada | Arquivadas |
| 4 | **Me candidatei** | **Submeti** | **Enviadas** |
| 5 | **Desisti** | **Desisti** | Descartadas |

Os números são dado gravado no `cron_estado`: estado novo entra no fim, e
nenhum muda de número.

**Desistir não é descartar.** Descartar na triagem diz "isto não é para mim",
e é o sinal que um dia vai calibrar o coletor (Vagas 3). Desistir depois de
marcar diz "era para mim, e não deu" — tempo, dossiê, custo. Juntar os dois
ensinaria o filtro a esconder justamente as vagas boas.

**O motivo é opcional, e não há janela.** O cartão descartado ou desistido
mostra uma fileira de motivos; tocar em um grava, ignorar não custa nada.
"Outro" pede o texto. As listas mudam com o estado e com o tipo
(`VG_MOTIVOS_DE`, em `00-config.js`): desistir de uma vaga é por prazo,
documento, custo, prioridade, elegibilidade ou condições; descartar é por área,
nível, elegibilidade, idioma, local ou condições. `idioma` e `texto` casam com
as marcas que o coletor já põe, e é isso que vai permitir medir se a marca
previu a desistência.

**Marcar um pós-doc de fora abre a ficha (27/12/2026).** Em "vou me candidatar", o
cartão do pós-doc fora do Brasil, ainda em aberto, ganha "Abrir a ficha, com os
passos". O toque cria a ficha no painel do pós-doc no exterior, com o nome, a
instituição e o prazo do anúncio, e leva até ela; depois disso o botão diz "Ver a
ficha". O id sai do id da vaga (`vgIdDaFicha`), e por isso a mesma vaga aberta em dois
aparelhos é uma ficha só. Nada nasce sem o toque, e desmarcar a vaga não apaga a ficha.

**O botão aceso desfaz o último passo.** O aceso de "me candidatei" e de
"desisti" volta para "vou me candidatar", e não para o começo.

**A vencida marcada pergunta.** "O prazo passou. Você se candidatou?" —
*Sim*, *Não deu tempo* (desistência com o motivo, num toque) ou *Arquivar*.

**O que você decidiu não some com a coleta.** No dia seguinte ao prazo a vaga
sai de `dados/vagas.json` e fica só em `dados/*_historico.json`. Os quatro filtros
de decisão (*Vou me candidatar*, *Enviadas*, *Descartadas*, *Arquivadas*) leem os
dois históricos, só quando um deles é aberto, uma vez por sessão. Ver "O prazo e
a vencida", abaixo.

**"Em aberto" é uma regra só** (`vgEmAberto`, em `20-regras.js`): estados 0 e
1. É ela que decide os urgentes, o "Revisar", o indicador do Hoje e os prazos
da Semana — antes cada leitor comparava números do seu jeito.

**No banco**, o valor da triagem passa a ser `{st, mot?, nota?}`, com `mot` e
`nota` só nos estados 2 e 5. Sem motivo a linha continua sendo `{st}`. Nada de
título, prazo ou URL: só a decisão e o porquê dela. Sem migração — `valor` é
`jsonb`. O notificador lê só o `st`, e já ignorava qualquer `st` diferente de 0.

`AOS: Open` nunca é eliminado e nunca é promovido — vai para **revisar**.
Extração suspeita também.

**A chamada brasileira não declara área no título.** Por isso ela entra como
`aberto`, em vez de morrer nos rejeitados (medido em 26/08: 17 de 43 eram do
recorte). Desde 11/10/2026 o **corpo** dela também é lido: termo de **nicho** no
corpo elege (`nicho no corpo: …`); termo de **competência** só anota o porquê
(`chamada brasileira; no corpo: …`) e sobe na fila de triagem, porque "ética" e
"política" aparecem em qualquer descrição de revista.

**O teto de sondas é por fonte** (`max_sondas` no critério): 700 no PhilEvents
e 240 no PhilJobs. Bater o teto vira aviso no batimento. Há também um relógio
por fonte (`max_minutos`), e com o site lento a sondagem para por ele antes do
timeout do job.

### O prazo e a vencida (28/12/2026)

**O defeito, medido.** Das vagas da ANPOF, 54 de 54 estavam sem prazo, com a data
no texto. No PhilJobs, 102 de 132. Nas chamadas da ANPOF, 124 de 136, e no
PhilEvents, 64 de 104.

**A leitura nova soma, e não substitui.** O `campo()` com o `parse_data()` lê como
sempre lia, e o prazo brando, o urgente, o "só com texto pronto" e o teto de prazo
improvável continuam iguais. Depois dele entra o `fim_das_inscricoes()`, que
preenche o prazo que faltou. Só há um caso em que ele corrige: quando a data lida
era o começo de um período.

- **Vale o fim do período de inscrição ou submissão**, nunca o começo.
- **A palavra mais perto decide** de que a data fala. Prova, módulo, evento,
  resultado, `registration` e a data do topo da página não são prazo.
- **Sem ano, o topo da página diz qual é**, se o fim cair até 183 dias depois dele.
- **Na dúvida, "sem prazo".** Duas datas de fim diferentes não se desempatam por
  palpite. Só "prorrogado" desempata.

**No PhilJobs há dois prazos.** `prazo` é só o *Hard deadline*. O *Deadline for
full consideration* vai para `consideracao_plena`, aparece no cartão e nunca
encerra a vaga. Sem prazo final, a vaga fica **em fluxo** (`em_fluxo`), que não é
o mesmo que "sem prazo": em fluxo é o anúncio dizer que não há data, e sem prazo é
o coletor não ter lido. Toda rodada revisita as vagas sem prazo final
(`revisitar_philjobs`): a marcada `(EXPIRED)` ou retirada do site vai para o
histórico como `encerrada`. Se nenhuma página responder, nada muda.

**A vencida não aparece na lista.** A carência (21 dias nas vagas, 14 nas chamadas)
está em zero nos critérios. Ela existia porque o app não removia itens, e hoje ele
troca a lista inteira a cada carga. O `vgVencida()` compara com a data do dia, e por
isso a vaga que vence na quarta some na quinta, sem esperar a coleta nem a rede.

**A sua triagem não depende da lista.** Ela mora no banco, pelo id. A vencida que
você marcou "vou me candidatar" fica nesse filtro, perguntando, até a resposta. A
que não for achada em lugar nenhum é contada na tela. Uma vencida nunca volta a
"não marcada", porque ali ela não apareceria: desfazer leva a "vou me candidatar".

**Para refazer a lista com a leitura do dia**, sem coletar nada novo:
`python3 scripts/coletor.py vagas --reprocessar` (e `chamadas`). Ele não anda
cursor, não muda o "coletado em" e não conta como a coleta da semana.

### O que já foi lido não é lido de novo (16/12/2026)

Foram medidos dois defeitos com a mesma cara, "o teto bate toda semana", e
cada um tem a sua causa.

**Nas fontes de lista** (ANPOF, FAPERJ, docentefederal, chamadas da ANPOF) o
coletor **relia**. O item barrado não ficava em lugar nenhum que o coletor
consultasse, e na semana seguinte era buscado de novo. Medido de outubro a
dezembro: de 80 buscas semanais na ANPOF e na FAPERJ, 77 a 84 eram os mesmos
barrados da semana anterior. A FAPERJ deu 1 item novo em 10 semanas.

- **A memória de leitura** (`dados/*_lidos.json`) guarda o que cada fonte de
  lista buscou e o filtro barrou. A rodada seguinte pula esses endereços.
- **Não é só "já visto".** Toda rodada a memória passa de novo pelo filtro,
  sem rede, com o critério do dia e o texto guardado. Se você acrescentar um
  termo ao critério, o item barrado em outubro que agora passa volta como novo
  (`resgatado_da_memoria`). Prazo vencido não tem o que rejulgar: fica só o id
  (`so_id`), para não reler.
- **Para quando chega ao que já viu.** A listagem põe o mais novo no topo.
  Por isso, 40 links seguidos já lidos (`parar_apos_lidos`) encerram a busca,
  porque dali para baixo é tudo mais velho. Sem isso a memória empurraria o teto
  lista abaixo (a de chamadas tem 1.581 links) e traria como "novas" chamadas
  de anos atrás.
- **Esquece o que saiu do site.** O item que some da listagem sai da memória.
  A listagem que não abriu não apaga nada.
- **A moldura do site fica guardada** (`moldura` no `estado_coletor.json`).
  A poda do menu e do rodapé compara as páginas da rodada e precisa de pelo
  menos 3. Com a memória, a rodada típica busca 1 ou 2 páginas, e o rodapé da
  ANPOF ("…Pós-Graduação em **Filosofia**") voltaria a fazer toda página
  passar pela porta. A moldura é aprendida numa rodada de 10 páginas ou mais.
  Se a guardada deixar de casar com o site, ele reaprende com páginas já lidas
  da própria listagem.

**No PhilEvents** o coletor **não relia nada: lia tarde.** A sonda anda por id
e o cursor nunca volta. Mas andava o teto por semana, menos do que o site
publica. Em 15/12 estava uns cinco meses atrás do presente: dos 37 anúncios
lidos em novembro e dezembro, 32 chegaram com o prazo vencido, 100 a 160 dias
antes da leitura. Aqui memória não resolve. O conserto é **ler primeiro o que é
de hoje**, em três movimentos:

1. **o salto**, só quando a rodada anterior terminou atrasada (`atrasada` no
   estado). Ele acha o presente por galope e busca binária, em cerca de 150
   sondas, e pula para lá. O trecho pulado vira **lacuna**, guardada no estado:
   não é esquecido, fica para depois;
2. **a frente**, que anda de um em um até o mais novo;
3. **as lacunas**, com o que sobrar do orçamento, do id mais novo para o mais
   velho. Quando 20 anúncios seguidos chegam com o prazo vencido, o resto da
   lacuna é mais velho ainda e é abandonado, com aviso no batimento.

**Diagnóstico sem gravar nada:** Actions → *Agentes semanais* → *Run workflow*
com **diagnostico** marcado. Ele tenta também as fontes RSS desligadas por "NÃO
VERIFICADA" e mostra, no log, se respondem e três títulos de amostra.

---

## Avisos

**O telefone só toca quando há o que dizer — e, desde 27/12/2026, em dois
momentos do dia: 12h e 18h** (eram quatro). Cada assunto vira **um** aviso
agregado, nunca um por item: quem recebe um aviso por tarefa aprende a ignorar
todos.

```
navegador (PWA na Tela de Início)
  └─ botão "Avisar neste aparelho" → pushManager.subscribe(VAPID pública)
       └─ INSERT em cron_push_inscricao        (o anon insere; ninguém lê)

Supabase — pg_cron, 11:58 · 17:58 (Brasília)
  └─ cron_interno.disparar_avisos()  → workflow_dispatch do avisos.yml
                                       (token fine-grained guardado no Vault)

GitHub Actions — avisos.yml (só leitura no repositório)
  └─ descobre o MOMENTO pela hora de São Paulo (avisos/dia.mjs)
  └─ carrega o aplicativo num vm e aplica as linhas do cron_estado
  └─ lê dados/vagas.json, dados/chamadas.json e o lote em eventos/
  └─ SELECT nas inscrições com service_role    (só ela enxerga)
  └─ web-push → 404/410 apaga a linha morta
  └─ grava as identidades em cron_aviso_enviado
```

### O resumo do dia

| momento | hora | o que diz |
|---|---|---|
| `12h` | 12:00 | o dia: prioridades e rotinas em aberto, com quantas já foram; na segunda sem prioridade eleita, que **segunda é decisão** |
| `18h` | 18:00 | o que ainda dá para fazer hoje; no domingo, a revisão |

Todos os dias, domingo incluído. **Nenhum dos dois sai** quando não há nada
aberto. Há o que só acompanha e nunca faz o telefone tocar sozinho: a sugestão do
motor, às 12h, e a hora marcada de amanhã, às 18h.

**O aviso não tem regra própria.** `avisos/dia.mjs` carrega os arquivos do
aplicativo — os mesmos, na ordem do `index.html` — num contexto do `vm`, como o
`teste_hoje.js` já fazia, e pergunta a ele: `prioridadesDoDia()`,
`estagioDoTrilho()`, `acaoDoDiaDoProcesso()`. As linhas do `cron_estado` entram
por `SYNC.aplicarRemoto`, a mesma porta do iPhone. A prioridade de trilho chega
ao telefone com o **estágio real** do trilho, e uma mudança no motor muda o
aviso junto com a tela.

**Uma tag para os dois** (`dia`): o aviso das 18h substitui o das 12h na central
de notificações. **TTL de 2 horas e urgência alta**: o iPhone entrega na hora, e o
resumo do meio-dia nunca chega à noite.

**A janela de cada momento vai de 15 minutos antes a 90 depois.** Fora dela o
resumo não sai — é isso que deixa a rede de segurança do GitHub (o `schedule`
diário, que atrasa de três a oito horas) rodar sem mandar o resumo errado. Ela é
marcada para 12h17, depois do primeiro aviso: antes dele, mandaria sozinha a vaga
ou a data que sai às 12h.

**O texto aparece na tela bloqueada.** Isso é do iOS: Ajustes → Notificações →
Mostrar Pré-visualizações → Sempre. Um Foco ligado pode segurar o aviso; para
que ele passe, inclua o Cronograma nos apps permitidos do Foco.

### As outras três fontes

- **Vagas** com `veredicto: "relevante"` do lote da semana — identidade
  `vagas:<data-do-lote>`.
- **Chamadas** relevantes que você **ainda não triou**, sem as vencidas e com o
  prazo mais curto primeiro — identidade **por item** (`chamada:<id>`), porque
  a chamada curada é revista toda semana e ganha `visto_em` novo a cada coleta.
- **Datas** públicas dentro de 14 dias — identidade `evento:<id>:<data>`.

**Evento com o cadeado fechado (`priv:true`) sai por inteiro.** Não vira aviso,
não empresta o título, não empresta a data e não vira "1 compromisso": a
existência dele também é informação. O filtro é o primeiro de todos, não um
cuidado na hora de escrever o texto. O resumo do dia não fala de datas.

**Veredicto ausente não é "notificar tudo".** O campo só passou a existir com a
Vagas 2; dado coletado antes dela não tem veredicto, e tratar a ausência como
relevante encheria o telefone de uma vez.

### O relógio mora no Supabase

O `schedule` do GitHub entra numa fila: entre 20/09 e 09/10/2026 o aviso marcado
para as 10h saiu entre 13h40 e 17h56. Por isso quem aperta o botão é o
**pg_cron** (`sql/cron_avisos.sql`, aplicado em produção), dois minutos antes de
cada momento, chamando o `workflow_dispatch` — que começa em segundos. O disparo
**não leva input**: o notificador descobre o momento pela hora, e um workflow
antigo no `main` não recusa o pedido.

**Ligar o relógio é uma operação de uma vez**, e a única que exige você:

1. GitHub → Settings → Developer settings → *Fine-grained tokens* → novo token,
   com acesso **só** a este repositório e **uma** permissão: *Actions: Read and
   write*. A validade mais longa que o GitHub oferecer.
2. Supabase → SQL Editor: o bloco do `sql/cron_avisos.sql` (seção 3), com o
   token colado no lugar de `COLE_AQUI_O_TOKEN`. Ele cria ou atualiza, e se
   recusa a rodar sem o token — a primeira versão desta instrução gravou o
   texto de exemplo no Vault.
3. Para conferir no dia seguinte: `select id, status_code, created from
   net._http_response order by created desc limit 10;` — **204** é disparado,
   **401** é token errado ou vencido.

Sem o token — ou com qualquer coisa que não tenha forma de token —, a função não
faz nada e não reclama, e a rede de segurança diária do GitHub continua mandando
vagas, chamadas e datas. Quando o token vencer, o mesmo bloco o troca.

### O que já foi avisado

Mora na tabela **`cron_aviso_enviado`**, só da `service_role`. Até 10/10/2026
morava em `scripts/estado_notificador.json`, e cada aviso virava um commit no
`main` com um `git push` sem nova tentativa e fora do grupo de concorrência da
coleta: numa segunda de corrida, o job caía e o mesmo aviso voltava no dia
seguinte. O arquivo ficou **congelado e só é lido**, para não repetir nada do que
foi avisado antes da troca. O `avisos.yml` não escreve mais no repositório.

A identidade **só é gravada se algo chegou**: envio que falhou em todos os
aparelhos não conta como enviado, e a execução seguinte tenta de novo. É a
diferença entre "já avisei" e "tentei avisar". As linhas `dia:` saem com um mês
(job `cronograma-avisos-poda`); as outras ficam.

### A contagem na tela bloqueada

O aviso comum some no meio dos outros. Desde 28/12/2026 o iPhone mostra na tela bloqueada
um **cartão com um relógio grande que conta até a meia-noite** e com os dias seguidos de
uso. Desde 30/12/2026 ele vem **toda noite, mesmo que você já tenha aberto o app no dia**.

| hora | o que acontece |
|---|---|
| 20:00 | o cartão aparece: "Ainda dá tempo!" |
| 23:00 | o relógio fica laranja e o telefone toca de novo: "Última hora!" |
| 00:00 | o cartão some sozinho |

**Abrir o Cronograma com o cartão aceso, em qualquer aparelho, o apaga.** Só ele: quem abriu
à tarde recebe o das 20h, e quem abriu às 21h recebe o das 23h. Os avisos das 12h e das
18h continuam iguais.

**Por que mudou.** Até 29/12/2026 ele só vinha no dia em que o app não fosse aberto. Uma
olhada à tarde, um toque sem querer ou uma abertura logo depois da meia-noite calavam a noite
inteira, sem nada marcado. Abrir não é marcar.

```
aplicativo aberto → marcarAbertura() (js/40-app.js) → cron_estado: dispensa  abriu/AAAA-MM-DD
                                                        └─ gatilho cron_estado_contagem → apaga o cartão
Supabase — pg_cron, 20:00 · 23:00 (e dez minutos depois de cada uma)
  └─ cron_interno.contagem() → não abriu desde as 20h (ou as 23h)? → PushWard → Atividade ao Vivo no iPhone
```

**Por que há um app no meio.** O cartão é uma *Atividade ao Vivo*, e o iPhone não deixa um
site acender uma. Quem acende é o PushWard, da App Store, que recebe o pedido pela
internet. Ele recebe o nome "Cronograma", o número de dias, a frase, a hora em que o
relógio acaba e o atalho que o toque abre. Nada do que está no Cronograma.

**A marca é uma por dia, e a hora dela se renova.** A primeira abertura depois das 20h e a
primeira depois das 23h (horas de Brasília) gravam a mesma chave de novo, com a hora nova. É
por essa hora que o banco sabe se você respondeu ao cartão que está na tela.

**Abrir não é estar aberto.** No celular a marca é feita com o app na tela. No computador,
só no clique, na tecla ou na rolagem: a janela esquecida aberta recarrega sozinha
à meia-noite, e sem essa diferença ela diria toda noite que você abriu. O widget e o
notificador rodam o mesmo código e não marcam.

**A marca é um fato, e não uma decisão sua.** Ela não disputa com nada do servidor, e por
isso sobe **antes** da leitura do estado (`SYNC.drenarFila(true)`): quem abre o app só para
apagar o cartão o fecha em segundos. Não entra na conta de "alterações esperando envio", e
se o servidor a recusasse ela não prenderia a fila atrás dela. Dura 400 dias, e não 90,
porque os dias seguidos são contados com ela.

**O dia é o de Brasília** para o cartão, e o do aparelho para a marca.

**Duas chamadas por hora marcada**, e a segunda quase sempre só pergunta. Ela existe porque
o iPhone às vezes larga o cartão na chegada, calado, e porque a rede falha. A função pode
rodar quantas vezes for: só mexe no que falta.

**Ligar é uma operação de uma vez:** rodar o `sql/cron_contagem.sql` e guardar no cofre do
Supabase (Vault), com o nome `pushward_chave`, a chave criada no app do PushWard, só com a
permissão de atividades. Sem a chave, a função levanta erro, e o erro aparece no
`cron.job_run_details`. Para desligar, a linha está no começo do arquivo.

**No iPhone, não feche o PushWard à força** (deslizando para cima na troca de apps):
segundo a documentação dele, o cartão pode então não chegar.

Testes: `teste_sync.js`, seção 89; `teste_avisos.mjs`; `teste_contagem.py`.

### O toque no aviso abre o dia certo, na aba certa

O aplicativo lê a data uma vez, no carregamento, e o iPhone guarda o app na
memória por horas. Sem cuidado, o aviso da manhã abria o Hoje de ontem — e, na
segunda, as prioridades da semana passada. Agora:

- voltar ao app (`visibilitychange`, `pageshow`) **recarrega se o dia virou**,
  e o app aberto na tela confere a cada minuto, nunca no meio de uma digitação;
- com o app já aberto, o service worker **manda o destino por mensagem** em vez
  de só trazer a janela para a frente;
- o `#vagas` do endereço **abre a aba Vagas** (antes o app ignorava o `#`).

### A inscrição que some em silêncio

O navegador descarta inscrições sem avisar, e o iPhone não dispara
`pushsubscriptionchange`. Na abertura, uma vez por dia (`avisos:republicada`), o
app **republica** a inscrição que tem (o 409 quer dizer "já estava lá") e, se a permissão continua dada mas a
inscrição sumiu, o **Hoje diz** — com um botão de religar, porque inscrever pede
um gesto seu. Desligar de propósito grava `avisos:desligados` no aparelho, para
que o Hoje não peça para religar o que você acabou de desligar. Essa chave não é
uma segunda verdade da inscrição — quem diz se o aparelho está inscrito continua
sendo o `PushManager` —, e fica fora do prefixo `cron:` para não ir ao backup.

### O service worker não tem `fetch`

`Cronograma/sw.js` tem `push` e `notificationclick`, e mais nada. **A ausência
do ouvinte de `fetch` é o ponto**, não um esquecimento: sem ele o worker não
intercepta requisição nenhuma, e o código, o `entrada.json` e as listas de vagas
passam direto. Com cache, a versão nova do app seria servida velha e pareceria não
ter chegado. Por isso não há cache, e por isso não há garantia de abrir sem rede. O que
você faz com o app aberto e sem rede fica na fila. Há teste que falha se um `fetch`
aparecer ali.

### Segredos

| O quê | Onde |
|---|---|
| URL do projeto, chave **publishable**, VAPID **pública** | `js/00-config.js`, versionadas |
| `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `SUPABASE_SECRET_KEY` | GitHub Secrets |
| `github_avisos_token`, `pushward_chave` | Vault do Supabase |
| endpoint, `p256dh`, `auth` | **só na tabela** — nunca no repositório |

As chaves seguem o modelo atual do Supabase: **publishable** no navegador,
**secret** no Actions. `anon` e `service_role` continuam existindo no
`sql/cron_push.sql`, mas ali são **papéis do Postgres**, não nomes de chave — a
publishable resolve para `anon` e a secret para `service_role`, com as mesmas
permissões de sempre. Por isso a troca não alterou uma linha das políticas.

O endpoint é uma **URL-capacidade**: quem o tem notifica aquele aparelho. Como o
repositório é público e o histórico nunca é podado, ele não entra em arquivo
versionado em forma nenhuma — nem em `estado.json`, nem no
`estado_notificador.json`, nem em Secret. Há teste que varre os arquivos
versionados atrás de endpoint e de credencial.

**Sem login, sem usuários, e ainda assim com RLS.** O Cronograma é de uma pessoa
só: a tabela não tem `casa_id`, `perfil_id` nem política presa a `auth.uid()`, e
as inscrições pertencem à própria aplicação. Mas a RLS fica, porque a anon key é
pública: o anon **só insere**; ler, atualizar e apagar é da `service_role`, que
mora nos Secrets e roda só no Actions. O INSERT público foi analisado e aceito —
o efeito máximo de uma linha falsa é um envio que falha, e o limpador de 404/410
a remove.

**Desinscrever é só no aparelho.** `sub.unsubscribe()` mata o endpoint; a linha
sai no envio seguinte, pelo 404/410. Dar `delete` ao anon deixaria qualquer um
apagar as inscrições.

**No iPhone só funciona com o app na Tela de Início** (iOS 16.4+). Numa aba
comum do Safari o `PushManager` não existe e o botão nem aparece — a limitação é
do sistema.

**Nada disto tocou as fases anteriores:** nenhum tipo de toque novo, nenhuma
seção nova no `estado.json`, e o `dobrar_toques.py` intocado. As únicas chaves
novas de `localStorage` são `avisos:desligados` e `avisos:republicada` (ver
acima), as duas fora do prefixo `cron:`.

**O corpo do resumo do dia nunca vai ao log do Actions.** O repositório é
público, e o log do Actions também: escrever ali as prioridades publicaria por
outra porta o que a base privada guarda. O log mostra o título (que vem do
`00-config.js`, já versionado) e quantas linhas o aviso tinha.

---

## Arquivos

| Caminho | O quê |
|---|---|
| `Cronograma/index.html` | o shell: só o HTML e as tags que carregam o resto |
| `Cronograma/css/cronograma.css` | os estilos |
| `Cronograma/js/00-config.js` | constantes, sementes e chaves de `localStorage` |
| `Cronograma/js/10-nucleo.js` | armazenamento, aparelho, entrada, estado e o que desce de cada domínio |
| `Cronograma/js/15-sync.js` | Fase 9A: estado online, fila offline, Realtime, render seguro |
| `Cronograma/js/lib/supabase-2.121.0.js` | a biblioteca do Supabase, sem alteração; entra só com a sincronia ligada |
| `Cronograma/js/20-regras.js` | domínio: trilhos, prioridades, retomadas, processos, TOEFL, vagas, revisão |
| `Cronograma/js/30-render.js` | os `render*` e os handlers presos ao DOM |
| `Cronograma/js/40-app.js` | bootstrap: migrações, sementes, primeiros desenhos, ouvintes |
| `Cronograma/entrada.json` | estrutura das peças da esteira. Não se edita à mão: ver "A esteira é uma fila" |
| `scripts/gerar_entrada_esteira.js` | monta o `entrada.json` com a ordem, o mês e a nota da semente |
| `scripts/dobrar_toques.py` | o `--registrar` (pede a marcação à `cron_pipeline_marcar`), o `--publicar-estrutura` e a dobra, parada desde 2026-10-13 |
| `scripts/coletor.py` | coletor semanal de vagas e chamadas |
| `criterios_vagas.json`, `criterios_chamadas.json` | critérios (na raiz) |
| `dados/`, `eventos/` | saída do coletor |
| `Cronograma/sw.js` | service worker: só push e notificationclick |
| `Cronograma/manifest.webmanifest`, `Cronograma/icones/` | o que o iOS exige para instalar o app |
| `avisos/enviar.mjs` | o emissor dos avisos, roda só no Actions |
| `avisos/dia.mjs` | o resumo do dia: os dois momentos e o aplicativo carregado num vm |
| `avisos/package-lock.json` | as versões exatas do `web-push`, para o `npm ci` |
| `sql/cron_push.sql` | a tabela das inscrições, com RLS |
| `sql/cron_avisos.sql` | o relógio dos avisos: `cron_aviso_enviado`, pg_cron, pg_net e o disparo |
| `sql/cron_coleta.sql` | o relógio da coleta de segunda |
| `sql/cron_contagem.sql` | a contagem na tela bloqueada: o relógio das 20h e das 23h e o gatilho que a apaga |
| `scripts/teste_contagem.py` | a contagem contra um Postgres de verdade, com o PushWard de mentira |
| `sql/cron_estado.sql` | Fase 9A: estado, registro e base da estrutura, com RLS |
| `scripts/prova_dupla_escrita.js` | Fase 9F: a prova de que os dois caminhos concordam |
| `scripts/teste_publicar_estrutura.py` | Fase 9G-0 B1: a publicação da estrutura e a base |
| `scripts/derivar_do_pipeline.py` | a marcação pelo artefato: lê a pasta de produção e o `cron_estado`, e emite pelo `--registrar` |
| `.github/workflows/derivar-marcacao.yml` | o botão de conferência: só manual, com a pasta de produção baixada só para leitura (`PRODUCAO_TOKEN`). Não escreve no repositório |
| `sql/cron_pipeline_marcar.sql` | a função que marca uma etapa como concluída: a que o Cowork chama pelo conector e o `--registrar` pela API |
| `scripts/teste_marcar_no_banco.py` | a função contra um Postgres de verdade, e o arremedo dela comparado caso a caso |
| `scripts/teste_derivar.py`, `scripts/teste_registrar.py` | as regras da derivação e o que o `--registrar` faz com a função, contra o código real |
| `scripts/postgrest_de_mentira.py` | o `cron_estado` e o `cron_registro` em memória, com o gatilho do relógio e o arremedo da `cron_pipeline_marcar`, para os testes |
| `scripts/estado_notificador.json` | o que foi avisado até 10/10/2026; congelado, só lido |

**Estrutura e estado são coisas separadas.** A mesclagem da estrutura nunca
sobrescreve progresso, conclusão ou ciclo de vida.

---

## Como o código é carregado

Até a Fase 7 tudo morava num `index.html` de 4.989 linhas. Agora ele é um shell
e o código está em seis arquivos, carregados **nesta ordem**:

```
css/cronograma.css
js/00-config.js  →  js/10-nucleo.js  →  js/15-sync.js  →  js/20-regras.js  →  js/30-render.js  →  js/40-app.js
```

**A ordem é parte da arquitetura**, não uma conveniência: cada arquivo lê do
anterior. São **scripts clássicos, não ES Modules** — é o escopo global
compartilhado que mantém a superfície pública intacta, e é dele que dependem os
`onclick` do HTML gerado.

**O critério da divisão:** se uma função produz a resposta sem tocar no DOM, ela
mora em `20-regras.js` e não em `30-render.js` — mesmo quando devolve HTML.
`40-app.js` é o único com código executável de topo.

A refatoração mudou **onde** o código mora e nada do que ele faz: nenhuma função
renomeada, nenhuma chave de `localStorage` criada ou alterada, nenhum tipo de
toque novo, nenhuma regra de CSS reescrita.

---

## Testes

```bash
python3 scripts/teste_coletor.py     # pipeline de vagas
node     scripts/teste_hoje.js       # Hoje, Processos e motor; dois aparelhos
node     scripts/teste_avisos.mjs    # notificador: resumo do dia, chamadas, registro
python3 scripts/teste_sincronia.py   # o --registrar marca, e o aparelho recebe
node     scripts/teste_sync.js       # Fase 9A: relógio, fila offline, Realtime, RLS
node     scripts/prova_dupla_escrita.js  # Fase 9F/9G-2: a fronteira entre caminhos
python3  scripts/teste_publicar_estrutura.py  # Fase 9G-0 B1: entrada.json + a base
python3  scripts/teste_registrar.py  # o --registrar pede a marcação à função, e só a ela
python3  scripts/teste_derivar.py    # a marcação pelo artefato, de ponta a ponta
python3  scripts/teste_marcar_no_banco.py  # a cron_pipeline_marcar num Postgres de verdade
python3  scripts/teste_contagem.py   # a contagem da tela bloqueada, no mesmo Postgres
```

**O relógio do `teste_hoje.js` é fixo numa quarta-feira** (2026-10-07). O Hoje
muda com o dia da semana, e com o relógio real a suíte falhava em todo sábado,
domingo e segunda por causa do calendário. Para medir outro dia:
`TESTE_HOJE=2026-10-10 node scripts/teste_hoje.js`.

O `teste_hoje.js` lê do próprio `index.html` a lista de `<script src>`, carrega
os seis arquivos **na ordem em que o HTML os declara** e avalia o resultado num
contexto do `vm`, com `localStorage` e `document` de mentira. O que se testa é o
código que vai para o ar, não uma cópia dele — e acrescentar ou reordenar um
arquivo na aplicação não deixa o teste medindo outra coisa.

---

## Roadmap

| Fase | Estado |
|---|---|
| 0 — Auditoria e documentação | concluída |
| 1 — Vagas (extração, validação, veredicto) | concluída |
| 2 — Hoje 2.0 | concluída |
| 3 — Motor de prioridades (prazo, importância, inatividade, contexto) | concluída |
| 4 — Aba Processos (TOEFL primeiro) | concluída |
| 5 — Revisão dominical (digest curto) | concluída |
| 6A — Sincronização do guia do TOEFL (toque `toefl`, identidade por `id`) | concluída |
| 6B — Sincronização das retomadas silenciadas (toque `retomada`) | concluída |
| 7 — Refatoração (dividir o `index.html`) | concluída |
| 8 — Notificações (Web Push) | concluída |
| 9A — Estado online: esquema e infraestrutura | concluída (desligada por padrão) |
| 9B — Prioridades online (primeiro domínio na camada) | concluída |
| 9C-0/9C-1 — relógio, escritor único e repercussão da Revisão | concluídas |
| 9C-2 — Metas online (segundo domínio na camada) | concluída |
| 9C-3 — Eventos online (terceiro domínio) | concluída |
| 9C-4 — título de evento privado no caminho online | concluída |
| 9D.1 — Triagem das Vagas online | concluída |
| 9D.2 — Retomadas silenciadas online | concluída |
| 9D.3 — Registro datado online (tabela própria) | concluída |
| 9D.4 — Rotinas do dia online (primeira estreia sem caminho legado) | concluída |
| 9D.5 — Dispensas online (fecha a Fase 9D) | concluída |
| 9E — Trilhos: `item` e `toefl` online | concluída |
| 9E (estrutura) — `estrutura_proj`, `estrutura_sub` e o merge de três vias | concluída na 9G-0 B1 |
| 9F — Prova da escrita dupla | concluída |
| 9G-0 A — pipeline com caminho online | concluída |
| 9G-0 B1 — publicação da estrutura, baseline e merge de três vias ligado | concluída |
| 9G-0 B2 — `cron:arquivo` aposentado, arquivar por `vida` | concluída |
| 9G-1 — notificador lê os eventos do `cron_estado` | concluída |
| 9G-2 — subida legada cortada | concluída |
| 9G-3 — cortar a descida (`buscarEstado`, `estado.json`) e aposentar o acervo | concluída |
| 10 — Resumo do dia por push (dois momentos desde 27/12/2026), relógio no Supabase, chamadas no push | concluída |
| Vagas 3a — "me candidatei", "desisti" e o motivo estruturado | concluída (15/10/2026) |
| 11 — Semana de 2027, TOEFL para o fim de 2027 e esteira em fila | concluída (27/12/2026) |
| 12 — Leituras por artigo e em reserva, pós-doc em dois painéis | concluída (27/12/2026) |
| 13 — Aparelho fora da conta, rotinas criadas pelo app, aviso de metas em todos os aparelhos | concluída (27/12/2026) |
| 14 — Contagem na tela bloqueada | concluída (28/12/2026); toda noite desde 30/12/2026 |
| Vagas — fim do período, em fluxo e vencida fora da lista | concluída (28/12/2026) |

### Previsto e ainda não implementado

- **Aprender com os descartes das vagas** (Vagas 3b): o motivo estruturado já
  é registrado (Vagas 3a). Falta o coletor lê-lo para calibrar os filtros com o
  comportamento real — só os descartes (`st` 2), nunca as desistências.
- **Resultado da candidatura** (aguardando, entrevista, aprovado, não
  aprovado): um campo dentro de "me candidatei", e não um estado novo.
- **Remoção automática dos itens de veredicto `rejeitado`** de `dados/vagas.json`
  — hoje eles permanecem, marcados, para auditoria.
- **Dependências entre projetos.** Não existem no dado, e a Fase 3 não as
  inventou. A única dependência real hoje é `prova: "estrela"` — etapa travada
  esperando decisão sua.
- **Sinais de Processo** alimentando o motor de prioridades, pelo seam
  `sinaisDeProcesso()`, que devolve `[]`.

---

## Princípios que não devem ser violados

1. Não transformar Trilhos em calendário rígido.
2. Não substituir a descrição acadêmica dos Trilhos por rótulos genéricos.
3. Não criar "Planejar a semana" como rotina.
4. Não fazer o sistema escolher um Trilho só porque há tarefa acadêmica no dia.
5. Não criar notificações excessivas.
6. Não eliminar o painel de Vagas.
7. Não colocar a triagem de Vagas dentro do digest dominical.
8. Não quebrar o GitHub Actions semanal.
9. Não quebrar a sincronia entre os aparelhos (eram os toques; hoje é a fila do `SYNC`).
10. Não criar um segundo mecanismo de conclusão.
11. Não recriar a cópia pública do estado (`estado.json`, `toques/`): o estado
    mora no Supabase.
12. Não apagar datas antigas porque a tela mostra cinco.
13. Não colocar dados pessoais sensíveis no repositório público.
14. **Prioridade manual prevalece sobre prioridade automática.**
15. O sistema deve ajudar a lembrar, não criar trabalho administrativo.
