#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Testes do coletor v2. Nao toca a rede. Roda: python3 teste_coletor.py

Os casos vieram de anuncios REAIS do jobs.csv (105 linhas, 2026-02-25 a
2026-08-21) e das paginas verificadas em 2026-08-25.
"""
import json, os, re, sys, datetime
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import coletor as C

# Os criterios moram na RAIZ do repositorio; este teste mora em scripts/.
# Aceita os dois lugares para rodar tanto do repositorio quanto de uma pasta
# de rascunho onde tudo esta junto.
def _criterios(nome):
    for base in (os.path.dirname(AQUI), AQUI):
        caminho = os.path.join(base, nome)
        if os.path.exists(caminho):
            return json.load(open(caminho, encoding="utf-8"))
    raise SystemExit("nao achei %s nem em %s nem em %s" % (nome, os.path.dirname(AQUI), AQUI))

CRIT = _criterios("criterios_vagas.json")
falhas = []
def ok(cond, nome, detalhe=""):
    print(("  PASSA  " if cond else "  FALHA  ") + nome + (("  <- " + str(detalhe)) if not cond and detalhe else ""))
    if not cond: falhas.append(nome)

def dia(n):
    return (C.hoje() + datetime.timedelta(days=n)).isoformat()

print("\n=== 1. Fronteira de palavra (o defeito verificado em 2026-08-25) ===")
ok(C.casa(["logic"], "theological ethics") == [], "'logic' NAO casa 'theological ethics'")
ok(C.casa(["logic"], "formal logic") == ["logic"], "'logic' casa 'formal logic'")
ok(C.casa(["ethics"], "bioethics") == [], "'ethics' NAO casa 'bioethics'")
ok(C.casa(["doctoral"], "postdoctoral fellow") == [], "'doctoral' NAO casa 'postdoctoral'")
ok(C.casa(["tenure-track"], "tenure-track assistant prof") != [], "termo com hifen casa")
ok(C.casa(["philosophy of religion"], "aos: philosophy of religion") != [], "termo com espacos casa")

print("\n=== 2. Acentos ===")
ok(C.casa(["filosofia da religiao"], C.normalizar("Filosofia da Religião")) != [],
   "'religiao' casa 'Religião'")
ok(C.casa(["etica"], C.normalizar("ÉTICA TEOLÓGICA")) != [], "'etica' casa 'ÉTICA'")

print("\n=== 3. parse_data ===")
casos = [("2026-10-31", "2026-10-31", False), ("2026-10-01 (soft)", "2026-10-01", True),
         ("31/10/2026", "2026-10-31", False), ("03/04/2026", "2026-04-03", False),
         ("12 ago 2026", "2026-08-12", False), ("19 de agosto de 2026", "2026-08-19", False),
         ("October 31, 2026", "2026-10-31", False), ("", "", False), ("sob demanda", "", False)]
for entrada, esperado, brando_esp in casos:
    d, b = C.parse_data(entrada)
    ok(d == esperado and b == brando_esp, "parse_data(%r) -> %r" % (entrada, esperado), (d, b))

print("\n=== 4. Classificacao de anuncios REAIS do jobs.csv ===")
reais = [
  # (titulo, aos, job type, contract, local, esperado_relevancia, esperado_tipo, esperado_bloco)
  ("Early Modern, assistant professor (tenure-track)", "Early Modern Philosophy",
   "Junior faculty", "Tenure-track or similar", "Notre Dame, United States",
   "competencia", "tenure-track", "C"),
  ("Great Books (Associate/Full Professor)",
   "political thought, philosophy, literature, religious studies, and the liberal arts",
   "Senior faculty", "Tenured, continuing or permanent", "Austin, United States",
   "nicho", "senior", "C"),
  ("Ethics Postdoctoral Fellows", "Ethics", "Postdoc or similar", "Fixed term",
   "Notre Dame, United States", "competencia", "pos-doc", "C"),
  ("Research Fellow (Biomedical Ethics)", "Biomedical Ethics, Ethics, Normative Ethics",
   "Postdoc or similar", "Fixed term", "Singapore", None, None, None),   # vetado
  ("Assistant Professor", "Ancient Greek and Roman Philosophy", "Junior faculty",
   "Tenure-track or similar", "United States", None, None, None),        # vetado
  ("Fully funded PhD fellowship", "Social and Political Philosophy",
   "Graduate fellowship", "Fixed term", "Norway", None, None, None),     # discente
  ("Postdoctoral Teaching Fellow", "Open", "Postdoc or similar", "Fixed term",
   "Reno, United States", "aberto", "pos-doc", "C"),
  ("Visiting Assistant Professor of Ethics", "Ethics", "Visiting fellowship / Professorship",
   "Fixed term", "Westminster College, United States", "competencia", "visitante", "C"),
  ("Postdoctoral Fellow in AI Ethics", "AI Ethics", "Postdoc or similar", "Fixed term",
   "Cincinnati, United States", None, None, None),                       # vetado
]
for titulo, aos, jt, ct, local, rel_esp, tipo_esp, bloco_esp in reais:
    it = {"titulo": titulo, "aos": aos, "aoc": "", "categoria": jt, "contrato": ct,
          "local": local, "instituicao": local, "texto": "", "prazo": dia(60)}
    C.descarte_barato(it, CRIT); C.classificar(it, CRIT, "vaga")
    if rel_esp is None:
        ok(it.get("descartado"), "DESCARTA · %s" % titulo[:44], it.get("motivo_saida"))
    else:
        acertou = (not it.get("descartado") and it.get("relevancia") == rel_esp
                   and it.get("tipo") == tipo_esp and it.get("bloco") == bloco_esp)
        ok(acertou, "%-12s %-13s %s · %s" % (rel_esp, tipo_esp, bloco_esp, titulo[:36]),
           (it.get("descartado"), it.get("relevancia"), it.get("tipo"), it.get("bloco"),
            it.get("motivo_saida")))

print("\n=== 5. Blocos brasileiros (A e B) ===")
br = [("Concurso publico para professor efetivo de Filosofia - UFRJ", "efetivo", "A", "Alto"),
      ("Processo seletivo para professor substituto de Filosofia - UFU", "substituto", "B", "Baixo"),
      ("Edital de pos-doutorado PNPD em Filosofia - UERJ", "pos-doc", "A", "Medio"),
      ("Professor visitante - UFF", "visitante", "B", "Baixo")]
for titulo, tipo_esp, bloco_esp, esforco_esp in br:
    it = {"titulo": titulo, "aos": "Filosofia", "aoc": "", "categoria": "", "contrato": "",
          "local": "Rio de Janeiro, RJ", "instituicao": "Brasil", "pais": "Brasil",
          "texto": "filosofia", "prazo": dia(30), "relevancia": "nicho"}
    C.descarte_barato(it, CRIT); C.classificar(it, CRIT, "edital")
    ok(it.get("tipo") == tipo_esp and it.get("bloco") == bloco_esp
       and it.get("esforco") == esforco_esp and it.get("elegibilidade") == "Aberto"
       and it.get("uf") == "RJ",
       "%s/%s/%s · %s" % (bloco_esp, tipo_esp, esforco_esp, titulo[:40]),
       (it.get("tipo"), it.get("bloco"), it.get("esforco"), it.get("elegibilidade"), it.get("uf")))

print("\n=== 6. Elegibilidade e idioma ===")
it = {"titulo": "Assistant Professor of Philosophy", "aos": "Philosophy of Religion", "aoc": "",
      "categoria": "Junior faculty", "contrato": "Tenure-track or similar",
      "local": "United States", "instituicao": "X", "texto": "", "prazo": dia(60)}
C.descarte_barato(it, CRIT); C.classificar(it, CRIT, "vaga")
ok(it["elegibilidade"] == "Provavel c/ patrocinio", "TT nos EUA -> patrocinio", it["elegibilidade"])

it = {"titulo": "Postdoc in Philosophy of Religion", "aos": "Philosophy of Religion", "aoc": "",
      "categoria": "Postdoc or similar", "contrato": "Fixed term", "local": "United States",
      "instituicao": "X", "texto": "", "prazo": dia(60)}
C.descarte_barato(it, CRIT); C.classificar(it, CRIT, "vaga")
ok(it["elegibilidade"] == "Aberto", "pos-doc nos EUA -> Aberto", it["elegibilidade"])

it = {"titulo": "Lecturer in Theology", "aos": "Theology", "aoc": "", "categoria": "Junior faculty",
      "contrato": "Fixed term", "local": "United Kingdom", "instituicao": "X",
      "texto": "Applicants must already have the right to work in the UK.", "prazo": dia(60)}
C.descarte_barato(it, CRIT); C.classificar(it, CRIT, "vaga")
ok(it["elegibilidade"] == "Restrito", "'must already have the right to work' -> Restrito",
   it["elegibilidade"])

it = {"titulo": "Professur fur Religionsphilosophie", "aos": "Philosophy of Religion", "aoc": "",
      "categoria": "Junior faculty", "contrato": "Fixed term", "local": "Germany",
      "instituicao": "X", "texto": "Erwartet werden verhandlungssicher Deutschkenntnisse.",
      "prazo": dia(60)}
C.descarte_barato(it, CRIT); C.classificar(it, CRIT, "vaga")
ok(it["idioma"] == "DE" and "exige alemao fluente" in it.get("marcas", []),
   "Alemanha -> DE + alerta de fluencia", (it["idioma"], it.get("marcas")))

print("\n=== 7. Prazo: urgencia, brando, sem prazo, vencido ===")
def mk(prazo, brando=False):
    it = {"titulo": "Postdoc in Philosophy of Religion", "aos": "Philosophy of Religion",
          "aoc": "", "categoria": "Postdoc or similar", "contrato": "Fixed term",
          "local": "Germany", "instituicao": "X", "texto": "", "prazo": prazo,
          "prazo_brando": brando}
    C.descarte_barato(it, CRIT); C.classificar(it, CRIT, "vaga"); return it

u = mk(dia(7));   ok(u["urgente"] and not u.get("descartado"),
                     "prazo em 7 dias -> urgente, e NAO descontado", u.get("marcas"))
n = mk(dia(60));  ok(not n["urgente"], "prazo em 60 dias -> nao urgente")
b = mk(dia(60), True); ok("prazo brando" in b["marcas"], "prazo (soft) -> marca 'prazo brando'")
s = mk("");       ok(not s["urgente"] and not C.vencido(s) and "sem prazo" in s["marcas"],
                     "sem prazo -> marcado, nunca urgente NEM vencido", s.get("marcas"))
v = mk(dia(-3));  ok(C.vencido(v) and not v.get("descartado"),
                     "vencido -> roteado (nao descartado)", v.get("descartado"))

print("\n=== 8. Ordem (secao 6 do agente) ===")
itens = [
  {"urgente": False, "bloco": "C", "relevancia": "aberto",      "prazo": dia(90), "titulo": "c-aberto"},
  {"urgente": True,  "bloco": "C", "relevancia": "competencia", "prazo": dia(5),  "titulo": "URGENTE"},
  {"urgente": False, "bloco": "A", "relevancia": "nicho",       "prazo": dia(40), "titulo": "a-nicho"},
  {"urgente": False, "bloco": "C", "relevancia": "nicho",       "prazo": dia(10), "titulo": "c-nicho"},
  {"urgente": False, "bloco": "A", "relevancia": "nicho",       "prazo": "",      "titulo": "a-sem-prazo"},
  {"urgente": True,  "bloco": "A", "relevancia": "nicho", "vencida": True,
   "prazo": dia(-2), "titulo": "VENCIDA"},
]
ordem = [i["titulo"] for i in C.ordenar(itens)]
ok(ordem == ["URGENTE", "a-nicho", "a-sem-prazo", "c-nicho", "c-aberto", "VENCIDA"],
   "urgente > bloco > relevancia > prazo; vencida SEMPRE no fim", ordem)

print("\n=== 8b. A vencida sai da lista (2026-12-28; antes havia carencia de 21 e 14 dias) ===")
ok(CRIT["prazo"]["dias_de_carencia_vencida"] == 0, "carencia de vagas = 0 dias")
ok(_criterios("criterios_chamadas.json")["prazo"]["dias_de_carencia_vencida"] == 0, "carencia de chamadas = 0 dias")
ok(C.vencido({"prazo": dia(-1)}) and not C.vencido({"prazo": dia(0)}),
   "vence no dia SEGUINTE ao prazo: no proprio dia ainda da tempo")
ok(C.vencido({"prazo": dia(-9), "descartado": True}),
   "o rejeitado pelo filtro tambem vence, mesmo sem dias contados")
ok(C.vencido({"prazo": "", "encerrada": True}), "encerrada no site conta como vencida")
ok(not C.vencido({"prazo": "", "em_fluxo": True}), "e a em fluxo nunca vence por data")

print("\n=== 8c. CHAMADAS: forma em vez de bloco ===")
CH = _criterios("criterios_chamadas.json")
chamadas = [
  ("Dossie: Lutero e a teologia politica — Revista Numen", "dossie", "publicacao"),
  ("Call for papers: Spinoza e a liberdade religiosa", "periodico", "publicacao"),
  ("Edited volume: Reformation and Modernity", "volume", "publicacao"),
  ("Congresso Internacional de Filosofia da Religiao", "congresso", "evento"),
  ("Summer school on early modern philosophy of religion", "escola", "evento"),
]
for titulo, tipo_esp, forma_esp in chamadas:
    it = {"titulo": titulo, "aos": titulo, "aoc": "", "categoria": "", "contrato": "",
          "local": "", "instituicao": "", "texto": "", "prazo": dia(45)}
    C.descarte_barato(it, CH); C.classificar(it, CH, "vaga")
    ok(it.get("tipo") == tipo_esp and it.get("forma") == forma_esp
       and it.get("bloco") is None and it.get("esforco") == "",
       "%-11s %-11s %s" % (tipo_esp, forma_esp, titulo[:34]),
       (it.get("tipo"), it.get("forma"), it.get("bloco"), it.get("esforco")))

it = {"titulo": "Dossie sobre Lutero", "aos": "Lutero", "aoc": "", "categoria": "",
      "contrato": "", "local": "", "instituicao": "", "texto": "", "prazo": dia(15)}
C.descarte_barato(it, CH); C.classificar(it, CH, "vaga")
ok(it["urgente"], "chamada em 15 dias -> urgente (corte de 21, nao 14)", it.get("marcas"))
ok("so com texto pronto" not in it.get("marcas", []),
   "15 dias ainda nao e 'so com texto pronto' (corte de 10)", it.get("marcas"))

it = {"titulo": "Dossie sobre Spinoza", "aos": "Spinoza", "aoc": "", "categoria": "",
      "contrato": "", "local": "", "instituicao": "", "texto": "", "prazo": dia(6)}
C.descarte_barato(it, CH); C.classificar(it, CH, "vaga")
ok("so com texto pronto" in it.get("marcas", []),
   "chamada em 6 dias -> 'so com texto pronto'", it.get("marcas"))

ordem = [i["titulo"] for i in C.ordenar([
  {"urgente": False, "forma": "evento",     "relevancia": "nicho", "prazo": dia(30), "titulo": "evento"},
  {"urgente": False, "forma": "publicacao", "relevancia": "nicho", "prazo": dia(50), "titulo": "publicacao"},
  {"urgente": True,  "forma": "evento",     "relevancia": "nicho", "prazo": dia(9),  "titulo": "URGENTE"},
])]
ok(ordem == ["URGENTE", "publicacao", "evento"], "ordem das chamadas: urgente > publicacao > evento", ordem)

print("\n=== 8d. Reparticao do <title> do PhilJobs ===")
# Casos REAIS, tirados do dados/vagas.json que o run v1 publicou em 2026-08-24.
titulos = [
  ("Postdoctoral Teaching Fellow, University of Nevada, Reno",
   "Postdoctoral Teaching Fellow", "University of Nevada", "Reno"),
  ("Assistant Professor of Philosophy, University of Wisconsin, Madison",
   "Assistant Professor of Philosophy", "University of Wisconsin", "Madison"),
  ("Director, Uehiro Oxford Institute, University of Oxford",
   "Director, Uehiro Oxford Institute", "University of Oxford", ""),
  ("Assistant Teaching Professor of Philosophy, Colorado State University",
   "Assistant Teaching Professor of Philosophy", "Colorado State University", ""),
  ("Visiting Assistant Professor of Ethics, Westminster College, Pennsylvania",
   "Visiting Assistant Professor of Ethics", "Westminster College", "Pennsylvania"),
  ("Ethics Postdoctoral Fellows, University of Notre Dame",
   "Ethics Postdoctoral Fellows", "University of Notre Dame", ""),
  ("Professur fur Religionsphilosophie", "Professur fur Religionsphilosophie", "", ""),
]
for bruto, cargo_esp, inst_esp, cidade_esp in titulos:
    c, i_, cid = C._partir_titulo(bruto)
    ok(c == cargo_esp and i_ == inst_esp and cid == cidade_esp,
       "%-44s -> %s | %s" % (bruto[:44], cargo_esp[:30], inst_esp[:24]), (c, i_, cid))

def edital(titulo, texto, **extra):
    base = {"titulo": titulo, "aos": "", "aoc": "", "categoria": "", "contrato": "",
            "local": "", "instituicao": "", "prazo": "", "texto": texto}
    base.update(extra)
    return base

print("\n=== 9. A PORTA 'filosofia' — abre ou fecha, nunca elege ===")
orc = {"restante": 0}   # sem orcamento: nao busca a pagina do edital
longo = "areas: " + ("medicina enfermagem odontologia fisioterapia nutricao " * 12)
it = edital("UFTM abre 4 vagas", longo)
C.resolver_area(None, it, CRIT, {"avisos": []}, orc)
ok(it["porta_passou"] is False and "relevancia" not in it,
   "texto longo sem filosofia -> porta FECHADA, sem tocar em relevancia",
   (it.get("porta_passou"), it.get("relevancia")))

it = edital("UFU abre 5 vagas", "Engenharia Fisica, Filosofia, Fisica, Quimica")
C.resolver_area(None, it, CRIT, {"avisos": []}, orc)
ok(it["porta_passou"] is True and it["area_confirmada"] and "relevancia" not in it,
   "'Filosofia' na listagem -> porta ABERTA, relevancia intocada", it.get("relevancia"))

it = edital("UFRGS abre 20 vagas de Magisterio Superior", "edital 09/2026")
C.resolver_area(None, it, CRIT, {"avisos": []}, orc)
ok(it["porta_passou"] is None and not it["area_confirmada"],
   "texto curto, so PDF -> ignorancia (ENTRA marcado)", it.get("porta_passou"))

it = edital("Chamada", "vagas para Filosofica e areas afins")
C.resolver_area(None, it, CRIT, {"avisos": []}, orc)
ok(it["porta_passou"] is True, "prefixo 'filosof' pega 'Filosofica'", it.get("porta_passou"))

print("\n=== 9b. O DEFEITO DE 2026-08-25: o corpo elegia ===")
# Pagina de navegacao da ANPOF: o corpo diz 'Filosofia' (esta no nome da
# associacao), o cabeca nao diz nada. Saiam 33 destas no topo da lista, nicho.
it = edital("Historico da ANPOF",
            "ANPOF - Associacao Nacional de Pos-Graduacao em Filosofia. " * 12)
C.resolver_area(None, it, CRIT, {"avisos": []}, {"restante": 0})
C.classificar(it, CRIT, "edital")
ok(it.get("relevancia") != "nicho",
   "corpo cheio de 'Filosofia' + cabeca mudo -> NAO e nicho", it.get("relevancia"))
ok(it.get("relevancia") == "aberto",
   "...e sim 'aberto': passou pela porta, o cabeca nao declara area", it.get("relevancia"))

it = edital("Professor Substituto - Instituto de Filosofia da Religiao", "filosofia")
C.resolver_area(None, it, CRIT, {"avisos": []}, {"restante": 0})
C.classificar(it, CRIT, "edital")
ok(it.get("relevancia") == "nicho",
   "nicho NO CABECA continua elegendo no edital", it.get("relevancia"))

it = edital("Concurso para Professor de Filosofia Politica - UFF", "filosofia")
C.resolver_area(None, it, CRIT, {"avisos": []}, {"restante": 0})
C.classificar(it, CRIT, "edital")
ok(it.get("relevancia") == "competencia",
   "competencia no cabeca tambem elege", it.get("relevancia"))

it = edital("UFTM abre 4 vagas", longo)
C.resolver_area(None, it, CRIT, {"avisos": []}, {"restante": 0})
C.classificar(it, CRIT, "edital")
ok(it.get("descartado") and "sem filosofia" in (it.get("motivo_saida") or ""),
   "porta fechada -> descartado, com a razao registrada", it.get("motivo_saida"))

it = edital("UFRGS abre 20 vagas", "edital 09/2026")
C.resolver_area(None, it, CRIT, {"avisos": []}, {"restante": 0})
C.classificar(it, CRIT, "edital")
ok("area nao confirmada" in (it.get("marcas") or []),
   "ignorancia sai MARCADA — a marca que o arquivo declarava e ninguem escrevia",
   it.get("marcas"))

print("\n=== 9c. A PORTA 'posdoc' — fomento nao se mede por area ===")
it = edital("Edital 12/2026 - Apoio a Infraestrutura Hospitalar",
            "apoio a infraestrutura de hospitais universitarios " * 12)
C.resolver_area(None, it, CRIT, {"avisos": []}, {"restante": 0}, "posdoc")
ok(it["porta_passou"] is False,
   "edital de infraestrutura -> porta posdoc FECHADA", it.get("motivo_porta"))

for trecho in ("Bolsa de Pos-Doutorado Nota 10",
               "Programa de pos-doc para jovens pesquisadores",
               "Chamada para Bolsas de Pos-Doutoral no Estado",
               "Postdoctoral fellowships in any area",
               "Bolsa para recem-doutor"):
    it = edital("Edital FAPERJ", trecho + " " + ("texto do edital " * 30))
    C.resolver_area(None, it, CRIT, {"avisos": []}, {"restante": 0}, "posdoc")
    ok(it["porta_passou"] is True, "porta posdoc abre em %-46r" % trecho[:44],
       it.get("porta_passou"))

it = edital("Edital 39/2025 - Pos-Doutorado Nota 10",
            "bolsa de pos-doutorado para todas as areas " * 12)
C.resolver_area(None, it, CRIT, {"avisos": []}, {"restante": 0}, "posdoc")
C.classificar(it, CRIT, "edital")
ok(not it.get("descartado") and it.get("relevancia") == "aberto",
   "pos-doc de fomento ENTRA sem 'filosofia' em lugar nenhum",
   (it.get("descartado"), it.get("relevancia")))

it = edital("Selecao de Doutorado em Filosofia", "selecao de doutorado " * 25)
C.resolver_area(None, it, CRIT, {"avisos": []}, {"restante": 0}, "posdoc")
ok(it["porta_passou"] is False,
   "'doutorado' sozinho NAO abre a porta posdoc", it.get("porta_passou"))

print("\n=== 10. 'Discente' nao gasta requisicao (descarte barato) ===")
it = {"titulo": "Selecao Mestrado PPGF-UFAM 2027", "aos": "Filosofia", "aoc": "",
      "categoria": "", "contrato": "", "texto": "filosofia"}
morreu = C.descarte_barato(it, CRIT)
ok(morreu and it["tipo"] == "discente", "selecao de mestrado morre ANTES da busca do edital",
   (morreu, it.get("tipo")))
it2 = {"titulo": "Doutorado em Filosofia UFES - Turma 2027", "aos": "Filosofia", "aoc": "",
       "categoria": "", "contrato": "", "texto": ""}
ok(C.descarte_barato(it2, CRIT), "'Turma 2027' tambem morre cedo", it2.get("motivo_saida"))

# Os tres que PASSARAM na coleta de 2026-08-25 11h38. A lista dizia
# "selecao de mestrado"; a ANPOF escreve "do", e as vezes preposicao nenhuma.
for titulo in ("Selecao do Mestrado em Filosofia do PPGF-UFAM 2027",
               "Selecao do Mestrado em Filosofia do PPGF-UFAM - Edital exclusivo para pessoas indigenas",
               "Selecao Doutorado em Filosofia UFG"):
    it = {"titulo": titulo, "aos": "Filosofia", "aoc": "", "categoria": "",
          "contrato": "", "texto": "filosofia"}
    ok(C.descarte_barato(it, CRIT) and it.get("tipo") == "discente",
       "passou em 25/08, agora morre: %-44s" % titulo[:44], it.get("motivo_saida"))

# A guarda da secao 5.2, do outro lado: nenhum termo novo pode comer pos-doc.
for titulo in ("Post-doctoral fellowship in philosophy of religion",
               "Pos-doutorado em Filosofia - Edital 39/2025",
               "Chamada de pos-doutorado em teologia"):
    it = {"titulo": titulo, "aos": "", "aoc": "", "categoria": "", "contrato": "", "texto": ""}
    ok(not C.descarte_barato(it, CRIT),
       "pos-doc NAO cai como discente: %-44s" % titulo[:44], it.get("motivo_saida"))

print("\n=== 11. Peneira pelo texto da ancora (texto_padrao) ===")
# Por que existe: padrao de URL largo + teto de itens = os itens reais nunca
# sao avaliados. FAPERJ, 25/08: 215 links, teto de 40, zero edital de verdade.
html_faperj = ("<a href='https://www.faperj.br/?id=1.2.3'>Quem somos na FAPERJ</a>"
               "<a href='https://www.faperj.br/?id=4.5.6'>Fale conosco da FAPERJ</a>"
               "<a href='https://www.faperj.br/?id=7.8.9'>Edital 12/2026 - Pos-Doutorado Nota 10</a>")
todos = C._links_da_pagina(html_faperj, "https://www.faperj.br/",
                           "faperj\\.br/(rp/downloads/|\\?id=)")
ok(len(todos) == 3, "sem peneira, o padrao de URL leva a navegacao junto", len(todos))
padrao = [f for f in CRIT["fontes"] if f["nome"] == "faperj"][0]["texto_padrao"]
sobram = [(u, t) for u, t in todos if re.search(padrao, t, re.IGNORECASE)]
ok(len(sobram) == 1 and "Edital" in sobram[0][1],
   "com a peneira de ancora, sobra o edital de verdade", [t for _, t in sobram])

print("\n=== 12. As portas estao declaradas onde devem ===")
portas = {f["nome"]: f.get("porta") for f in CRIT["fontes"] if f.get("ligada")}
ok(portas.get("anpof") == "filosofia" and portas.get("docentefederal") == "filosofia",
   "agregadores (IFES, Pedro II, CAps) pedem filosofia", portas)
ok(portas.get("faperj") == "posdoc",
   "fomento (FAPERJ) pede pos-doc, nao area", portas)
fapesp = [f for f in CRIT["fontes"] if f["nome"] == "fapesp"][0]
ok(not fapesp.get("ligada") and "_DESLIGADA_DE_NOVO_2026-08-25" in fapesp,
   "a VITRINE da FAPESP esta desligada, e a razao esta no arquivo", fapesp.get("ligada"))
curadas_v = [f for f in CRIT["fontes"] if f["nome"] == "curadas"][0]
ok(curadas_v.get("ligada") and curadas_v.get("porta") == "posdoc",
   "...e o PROGRAMA da FAPESP continua vivo, pela fonte curada", curadas_v.get("arquivo"))
ok(portas.get("philjobs") is None,
   "philjobs nao tem porta: unidade 'vaga', o cabeca ja carrega o AOS", portas)
ok(not [f for f in CRIT["fontes"] if f["nome"] == "dou"][0]["ligada"],
   "DOU descartado por decisao, e continua desligado", "ok")

print("\n=== 13. Fonte curada a mao (metodo 'manual') ===")
# De ponta a ponta e sem rede: le o arquivo, passa pelo descarte, pela porta e
# pelo classificar. E o unico teste daqui que toca dado de producao.
for modo, minimo in (("vagas", 1), ("chamadas", 5)):
    crit = C.ler_json(os.path.join(C.RAIZ, "criterios_%s.json" % modo), {})
    fonte = [f for f in crit["fontes"] if f["nome"] == "curadas"]
    ok(len(fonte) == 1 and fonte[0].get("metodo") == "manual",
       "%s: a fonte 'curadas' esta declarada" % modo, fonte)
    cfg = fonte[0]
    bat = {"fontes": {}, "avisos": []}
    itens = C.fonte_manual(cfg, bat)
    ok(len(itens) >= minimo, "%s: o arquivo curado carrega (%d itens)" % (modo, len(itens)),
       bat["fontes"].get("curadas"))
    for it in itens:
        # Mesma regra do executar(): a porta do item curado vence a da fonte.
        porta = it.pop("_porta", "") or cfg.get("porta", "filosofia")
        if not C.descarte_barato(it, crit) and cfg.get("unidade") == "edital":
            C.resolver_area(None, it, crit, bat, {"restante": 0}, porta)
        C.classificar(it, crit, cfg.get("unidade", "vaga"))
    mortos = [i["titulo"][:40] for i in itens if i.get("descartado")]
    ok(not mortos, "%s: nenhum item curado morre no pipeline" % modo, mortos)

crit_v = C.ler_json(os.path.join(C.RAIZ, "criterios_vagas.json"), {})
cfg_v = [f for f in crit_v["fontes"] if f["nome"] == "curadas"][0]
fapesp = C.fonte_manual(cfg_v, {"fontes": {}, "avisos": []})[0]
C.descarte_barato(fapesp, crit_v)
C.resolver_area(None, fapesp, crit_v, {"avisos": []}, {"restante": 0}, "posdoc")
ok(fapesp["porta_passou"] is True,
   "FAPESP: a porta posdoc abre no proprio texto curado, sem gastar requisicao",
   fapesp.get("porta_passou"))
C.classificar(fapesp, crit_v, "edital")
ok(fapesp.get("tipo") == "pos-doc" and fapesp.get("relevancia") == "aberto",
   "FAPESP: pos-doc de fluxo continuo entra como 'aberto'",
   (fapesp.get("tipo"), fapesp.get("relevancia")))
ok("sem prazo" in (fapesp.get("marcas") or []),
   "FAPESP: fluxo continuo sai marcado 'sem prazo'", fapesp.get("marcas"))

crit_c = C.ler_json(os.path.join(C.RAIZ, "criterios_chamadas.json"), {})
cfg_c = [f for f in crit_c["fontes"] if f["nome"] == "curadas"][0]
# So os itens do boletim LSN: o arquivo curado tambem guarda, desde 2026-10-13,
# os periodicos-alvo da esteira ('manual-rev-*'), que podem sair como
# competencia (Kriterion, Analytica) sem que isso seja defeito.
lsn = [i for i in C.fonte_manual(cfg_c, {"fontes": {}, "avisos": []})
       if i["id"].startswith("lsn-")]
for it in lsn:
    C.descarte_barato(it, crit_c)
    C.classificar(it, crit_c, "vaga")
ok(all(i.get("forma") == "publicacao" for i in lsn),
   "LSN: toda chamada de periodico sai como PUBLICACAO, nenhuma como evento",
   {i["titulo"][:28]: i.get("forma") for i in lsn})
ok(all(i.get("relevancia") == "nicho" for i in lsn),
   "LSN: o cabeca ('theology', 'lutheran') elege nicho, sem ajuda do corpo",
   {i["titulo"][:24]: i.get("relevancia") for i in lsn})
com_prazo = [i for i in lsn if i.get("prazo")]
ok(len(com_prazo) == 1 and com_prazo[0]["prazo"] == "2026-10-01",
   "LSN: o unico prazo duro do boletim e o do JLE, 01/10/2026",
   [(i["titulo"][:28], i.get("prazo")) for i in lsn])

print("\n=== 13. O link do item da ANPOF (o 404 medido em 2026-08-26) ===")
# A listagem mora em /agenda/concursos-e-selecoes, SEM barra final. O urljoin
# descarta o ultimo segmento e monta /agenda/agenda/..., que da 404 - e foi por
# isso que os 28 itens da ANPOF sairam com o corpo vazio, sem prazo nenhum.
LISTA_ANPOF = "https://anpof.org.br/agenda/concursos-e-selecoes"
html_anpof = ("<a href='agenda/concursos-e-selecoes/edital-ufpi-filosofia-medieval'>"
              "Concurso Publico para o Magisterio Superior na UFPI - Filosofia Medieval</a>"
              "<a href='agenda/agenda'>Agenda da ANPOF</a>")
cru = C._links_da_pagina(html_anpof, LISTA_ANPOF, "/concursos-e-selecoes/")
ok(len(cru) == 1 and cru[0][0].count("/agenda/agenda/") == 1,
   "sem base_item o urljoin dobra o 'agenda' (o defeito, preservado)", cru)
cfg_anpof = [f for f in CRIT["fontes"] if f["nome"] == "anpof"][0]
ok(cfg_anpof.get("base_item") == "https://anpof.org.br/agenda/concursos-e-selecoes/",
   "a fonte anpof declara base_item", cfg_anpof.get("base_item"))
com = C._links_da_pagina(html_anpof, LISTA_ANPOF, "/concursos-e-selecoes/",
                         cfg_anpof["base_item"])
ok(len(com) == 1 and com[0][0] == ("https://anpof.org.br/agenda/concursos-e-selecoes/"
                                   "edital-ufpi-filosofia-medieval"),
   "com base_item sai o endereco vivo, com um 'agenda' so", com)
ok(all("/agenda/agenda/" not in u for u, _ in com),
   "nenhum link remontado conserva o 'agenda' dobrado", com)
# A peneira tem que rodar ANTES da remontagem. Se rodasse depois, todo link do
# site viraria base_item + ultimo segmento e passaria pelo padrao.
html_menu = "<a href='agenda/podcast-anpof'>Podcast Anpof da ANPOF</a>"
ok(C._links_da_pagina(html_menu, LISTA_ANPOF, "/concursos-e-selecoes/",
                      cfg_anpof["base_item"]) == [],
   "a remontagem nao deixa o menu do site entrar pela porta dos fundos")
cfg_ch_anpof = [f for f in crit_c["fontes"] if f["nome"] == "anpof-chamadas"][0]
ok(cfg_ch_anpof.get("base_item")
   == "https://anpof.org.br/agenda/lancamentos-e-chamadas-de-revistas/",
   "anpof-chamadas declara base_item (mesmo defeito, mesma casa)",
   cfg_ch_anpof.get("base_item"))

print("\n=== 14. Fronteira DIREITA: flexao casa, colisao nao (2026-08-26) ===")
ok(C.casa(["espinosa"], C.normalizar("Cadernos Espinosanos")) != [],
   "'espinosa' casa 'Espinosanos' (ia para os rejeitados)")
ok(C.casa(["epistemologia"], C.normalizar("epistemologias do sul-global")) != [],
   "'epistemologia' casa o plural 'epistemologias'")
ok(C.casa(["barth"], C.normalizar("Roland Barthes e o texto")) == [],
   "'barth' NAO casa 'Barthes' - a lista de COLISOES segura")
ok(C.casa(["barth"], C.normalizar("Karl Barth e a dogmatica")) != [],
   "'barth' continua casando 'Barth'")
# A esquerda e que carrega as protecoes de 2026-08-25. Nada la mudou.
ok(C.casa(["ethics"], "bioethics") == [], "'ethics' segue NAO casando 'bioethics'")
ok(C.casa(["logic"], "theological ethics") == [], "'logic' segue NAO casando 'theological'")
ok(C.casa(["doctoral"], "postdoctoral fellow") == [], "'doctoral' segue NAO casando 'postdoctoral'")

print("\n=== 15. salvo_se: lancamento nao mata chamada de verdade ===")
regras = [{"rotulo": "anuncio", "descarta": True,
           "quando": ["lancamento", "novo numero"],
           "salvo_se": ["chamada", "call for"]}]
ok(C._primeira_regra(regras, C.normalizar("Lancamento da Revista Ideacao 53")).get("descarta"),
   "anuncio de numero e descartado")
ok(not C._primeira_regra(regras, C.normalizar(
       "Griot - Revista de Filosofia: Novo Numero e Chamada de Artigos")).get("descarta"),
   "'Novo Numero E CHAMADA de Artigos' NAO e descartado")
ok(not C._primeira_regra(regras, C.normalizar(
       "Chamada de trabalho - Alter (PUC-Rio), v. 20")).get("descarta"),
   "chamada sem palavra de lancamento passa intacta")

print("\n=== 16. Chamada brasileira sem area no cabeca entra como 'aberto' ===")
alvo = (crit_c.get("relevancia") or {}).get("aberto") or {}
ok(alvo.get("fontes_sem_area_no_cabeca") == ["anpof-chamadas"],
   "criterios_chamadas declara a fonte sem area no cabeca",
   alvo.get("fontes_sem_area_no_cabeca"))
for titulo in ("Politica, Comunidade e Emancipacao: Leituras Filosoficas",
               "Philosophy of Brazilian Religions",
               "Dossie Ensino de Filosofia: dialogos desde a America do Sul"):
    it = {"id": "anpof-chamadas-x", "fonte": "anpof-chamadas", "titulo": titulo,
          "aos": "", "aoc": "", "texto": "", "prazo": "", "url": ""}
    C.descarte_barato(it, crit_c)
    C.classificar(it, crit_c, "vaga")
    ok(not it.get("descartado") and it.get("relevancia") == "aberto",
       "entra como aberto: %-52s" % titulo[:52],
       it.get("motivo_saida") or it.get("relevancia"))
it = {"id": "philevents-x", "fonte": "philevents", "titulo": "Workshop on Category Theory",
      "aos": "", "aoc": "", "texto": "", "prazo": "", "url": ""}
C.descarte_barato(it, crit_c); C.classificar(it, crit_c, "vaga")
ok(it.get("descartado"), "a regra NAO vale para o philevents (so a fonte declarada)",
   it.get("relevancia"))

print("\n=== 17. A propria listagem nao entra como item ===")
BASE = "https://anpof.org.br/agenda/lancamentos-e-chamadas-de-revistas/"
html_l = ("<a href='agenda/lancamentos-e-chamadas-de-revistas/'>Lancamentos e Chamadas de Revistas</a>"
          "<a href='agenda/lancamentos-e-chamadas-de-revistas/dossie-ensino-de-filosofia'>"
          "Dossie Ensino de Filosofia: dialogos desde a America do Sul</a>")
saiu = C._links_da_pagina(html_l, "https://anpof.org.br/agenda/lancamentos-e-chamadas-de-revistas",
                          "/lancamentos-e-chamadas-de-revistas/", BASE)
ok(len(saiu) == 1 and saiu[0][0].endswith("dossie-ensino-de-filosofia"),
   "o link para a propria pagina de listagem e descartado", saiu)

print("\n=== 18. O rotulo precisa estar em POSICAO de rotulo (2026-09-01) ===")
# Frase institucional do rodape da ANPOF, copiada de dados/vagas.json. Ela era
# o AOS de 22 dos 42 itens da fonte — e o AOS entra no cabeca, que e onde veto,
# tipo e relevancia se decidem.
RODAPE = (u"A Associacao Nacional de Pos-Graduacao em Filosofia (Anpof) foi fundada "
          u"em 1983 com o objetivo de representar os interesses da area "
          u"[de Filosofia] junto aos orgaos competentes [e] estimular, em todos "
          u"os niveis, a investigacao filosofica no Pais.")
ok(C.campo(RODAPE, [u"Área", "Area", "Disciplina"]) == "",
   "a frase do rodape NAO vira mais AOS", repr(C.campo(RODAPE, [u"Área", "Area"])))

# O rotulo real da ANPOF e 'Area de Conhecimento', com asterisco de markdown em
# volta. A versao antiga casava so 'Area' e devolvia 'de Conhecimento:* ...'.
EDITAL = (u"Concurso publico para Professor do Magisterio Superior\n"
          u"*Área de Conhecimento:* História da Filosofia\n"
          u"*Objetos de Avaliação:*")
ok(C.campo(EDITAL, [u"Área de Conhecimento", u"Área", "Area"]) == u"História da Filosofia",
   "o qualificador do rotulo fica FORA do valor",
   repr(C.campo(EDITAL, [u"Área de Conhecimento", u"Área", "Area"])))

# Titulo da pagina: 'Concurso na Area de Ensino de Filosofia ... | ANPOF'. E
# prosa, nao campo — e terminava no AOS com o separador do titulo junto.
TITULO_PAG = u"Concurso na Área de Ensino de Filosofia na UFPB | ANPOF"
ok(C.campo(TITULO_PAG, [u"Área", "Area"]) == "",
   "o titulo da pagina NAO vira AOS", repr(C.campo(TITULO_PAG, [u"Área", "Area"])))

print("\n=== 19. PhilJobs: metadado estruturado ganha da prosa (2026-09-01) ===")
# No PhilJobs rotulo e valor sao duas celulas de tabela, entao viram duas
# LINHAS — sem dois-pontos nenhum. E a mesma pagina repete o AOS na prosa do
# anuncio, de forma abreviada. Tentar a prosa primeiro devolvia 'Early Modern'
# no lugar de 'Early Modern Philosophy'. MEDIDO em dados/vagas.json.
PHILJOBS = (u"Job category\n Junior faculty / Tenure-track or similar\n"
            u" AOS\n Early Modern Philosophy\n AOS categories\n"
            u" Early Modern Philosophy\n AOC\n Open\n Workload\n Full time\n"
            u" Rank: Assistant Professor (tenure-track). AOS: Early Modern. "
            u"AOC: Open. Standard teaching load.")
ok(C.campo(PHILJOBS, ["AOS", "Area of specialisation"]) == "Early Modern Philosophy",
   "a tabela do PhilJobs ganha da prosa do anuncio",
   repr(C.campo(PHILJOBS, ["AOS", "Area of specialisation"])))
ok(C.campo(PHILJOBS, ["AOC"]) == "Open", "AOC de duas linhas continua legivel",
   repr(C.campo(PHILJOBS, ["AOC"])))

# O prazo e o UNICO campo que pode casar frouxo: quem o valida e o parse_data.
FRASE_PRAZO = u"As inscrições podem ser realizadas até as 12h do dia 02/09/2026 ."
ok(C.parse_data(C.campo(FRASE_PRAZO, ["Prazo", u"Inscrições até", u"até"],
                        frouxo=True))[0] == "2026-09-02",
   "o prazo em prosa continua sendo lido (frouxo)",
   C.campo(FRASE_PRAZO, [u"até"], frouxo=True))
ok(C.campo(FRASE_PRAZO, [u"até"]) == "",
   "e o mesmo casamento frouxo NAO vale para os campos do cabeca")

print("\n=== 20. Poda da moldura do site (2026-09-01) ===")
MENU = u"Histórico da ANPOF\nPodcast Anpof\nColeção XX Encontro Nacional Anpof (2024)"
paginas = [MENU + u"\nEdital 1: Filosofia Medieval\nÁrea: Medieval",
           MENU + u"\nEdital 2: Epistemologia\nÁrea: Epistemologia",
           MENU + u"\nEdital 3: Etica\nÁrea: Etica"]
podadas = C.podar_repetido(paginas)
ok(all(u"Podcast Anpof" not in x for x in podadas), "o menu repetido sai", podadas[0])
ok(all(u"Edital" in x for x in podadas), "o conteudo proprio de cada pagina fica")
ok(C.podar_repetido(paginas[:2]) == paginas[:2],
   "com menos de 3 paginas nao ha o que comparar: devolve intacto")

# A guarda que custou 31 anuncios do PhilJobs no ensaio de 2026-09-01: a linha
# 'AOS' e identica em toda pagina do PhilJobs, que e a propria definicao de
# moldura usada aqui. Rotulo que se repete e ESTRUTURA, nao moldura.
pj = [u"AOS\nEarly Modern Philosophy\nAOC\nOpen",
      u"AOS\nEpistemology\nAOC\nOpen",
      u"AOS\nEthics\nAOC\nOpen"]
ok(all(x.startswith("AOS") for x in C.podar_repetido(pj)),
   "a poda NAO come a linha de rotulo do PhilJobs", C.podar_repetido(pj)[0])
ok(all(C.campo(x, ["AOS"]) for x in C.podar_repetido(pj)),
   "e o AOS continua legivel depois da poda")

print("\n=== 21. Validacao da extracao: apaga o que nao da para ler ===")
sujo = {"id": "anpof-x", "fonte": "anpof", "titulo": u"Concurso para Professor",
        "aos": u"] junto aos órgãos competentes [e] estimular", "aoc": "",
        "pais": "Brasil", "texto": "edital", "prazo": ""}
C.validar_extracao(sujo, CRIT)
ok(sujo["aos"] == "", "AOS contaminado e APAGADO antes do cabeca", sujo["aos"])
ok(sujo["extracao"] == "suspeita" and sujo["avisos_extracao"],
   "e a razao fica registrada", sujo.get("avisos_extracao"))

# O defeito da primeira versao desta camada, medido no mesmo ensaio: AOS
# legitimo, longo, escrito como frase pelo empregador, era jogado fora.
limpo = {"id": "philjobs-x", "fonte": "philjobs", "titulo": "Assistant Professor - Philosophy",
         "aos": ("Epistemology (especially Applied Epistemology, Social Epistemology, "
                 "Political Epistemology, Feminist Epistemology, Virtue Epistemology)"),
         "aoc": "Open", "pais": "United States", "texto": "corpo", "prazo": ""}
C.validar_extracao(limpo, CRIT)
ok(limpo["aos"].startswith("Epistemology (especially"),
   "AOS legitimo e longo NAO e apagado: comprimento nao e prova de nada",
   limpo["aos"])
ok(limpo["extracao"] == "ok", "e o item nao vai para revisao por causa disso",
   limpo.get("avisos_extracao"))

# Ano lido errado poe a vaga no topo para sempre, porque ela nunca vence.
absurdo = {"id": "x", "fonte": "anpof", "titulo": u"Concurso para Professor",
           "aos": "", "aoc": "", "pais": "Brasil", "texto": "corpo", "prazo": dia(4000)}
C.validar_extracao(absurdo, CRIT)
ok(absurdo["prazo"] == "", "prazo improvavel e apagado", absurdo["prazo"])

print("\n=== 22. A validacao roda ANTES da classificacao ===")
# O cabeca e titulo + aos + aoc. Se o AOS contaminado chegar inteiro ate aqui,
# quem decide veto, tipo e relevancia e o rodape do site.
env = {"id": "anpof-y", "fonte": "anpof", "url": "", "titulo": u"Selecao de Mestrado 2027",
       "aos": u"] junto aos órgãos competentes, a investigacao filosofica no Pais",
       "aoc": "", "pais": "Brasil", "texto": "corpo do edital", "prazo": "",
       "categoria": "", "contrato": "", "local": "", "instituicao": ""}
C.validar_extracao(env, CRIT)
C.descarte_barato(env, CRIT)
C.classificar(env, CRIT, "edital")
ok(u"junto aos" not in " ".join(str(env.get(k, "")) for k in ("aos", "aoc")),
   "o cabeca chega limpo na classificacao", env.get("aos"))
ok(env.get("descartado") and "discente" in (env.get("motivo_saida") or ""),
   "e a selecao de mestrado morre no descarte barato, como sempre",
   env.get("motivo_saida"))
ok(any("AOS" in m for m in (env.get("marcas") or [])) or env.get("avisos_extracao"),
   "a marca da extracao suspeita acompanha o item ate o painel",
   env.get("marcas"))

print("\n=== 23. Veredicto: relevante / revisar / rejeitado (Vagas 2) ===")
def julgar(**campos):
    """Um item completo, classificado e julgado — do jeito que o executar faz."""
    # O corpo neutro nao e enfeite: item sem corpo e legitimamente 'suspeito'
    # para a validacao da Vagas 1, e ai o veredicto seria revisar por causa do
    # fixture, e nao por causa da regra que se quer testar.
    it = {"id": "t", "fonte": "anpof", "url": "", "titulo": "", "aos": "", "aoc": "",
          "texto": u"Corpo do edital, sem nada que decida.", "pais": "Brasil",
          "prazo": "", "categoria": "", "contrato": "", "local": "",
          "instituicao": "", "porta_passou": True}
    it.update(campos)
    C.validar_extracao(it, CRIT)
    C.descarte_barato(it, CRIT) or C.descarte_pelo_corpo(it, CRIT)
    C.classificar(it, CRIT, campos.pop("_unidade", "edital"))
    C.veredicto(it, CRIT)
    return it

r = julgar(titulo=u"Assistant Professor", aos="Philosophy of Religion", _unidade="vaga")
ok(r["veredicto"] == "relevante", "nicho/competencia -> relevante", r.get("porque_veredicto"))
ok(r.get("relevancia") in ("nicho", "competencia"),
   "e a relevancia continua existindo: o veredicto NAO a substitui", r.get("relevancia"))

# A secao 23 do briefing: Open nunca e eliminado e nunca e promovido.
r = julgar(titulo="Assistant Professor", aos="Open", _unidade="vaga")
ok(r["veredicto"] == "revisar", "AOS Open -> revisar, nunca relevante", r.get("porque_veredicto"))

# A regra que salva a proporcao: edital brasileiro nao carrega area no cabeca.
r = julgar(titulo=u"Concurso publico para Professor Efetivo de Filosofia")
ok(r["veredicto"] == "relevante" and r.get("tipo") == "efetivo",
   "edital geral com tipo docente -> relevante", r.get("porque_veredicto"))
r = julgar(titulo=u"Calendario de Auxilios e Bolsas")
ok(r["veredicto"] == "revisar" and r.get("tipo") == "outro",
   "edital geral com tipo 'outro' -> revisar", r.get("porque_veredicto"))

# Extracao suspeita ganha de tudo que classifica.
r = julgar(titulo="Assistant Professor of Ethics", aos=u"] junto aos orgaos competentes",
           _unidade="vaga")
ok(r["veredicto"] == "revisar" and r["porque_veredicto"] == "extracao suspeita",
   "extracao suspeita -> revisar mesmo com o titulo casando competencia",
   r.get("porque_veredicto"))

# Veto continua rejeitando: ele dispara sobre evidencia POSITIVA no titulo.
r = julgar(titulo="Assistant Professor of Bioethics", _unidade="vaga")
ok(r["veredicto"] == "rejeitado", "veto no titulo -> rejeitado", r.get("porque_veredicto"))

# Mas rejeicao feita sobre campo APAGADO nao vale: nao se rejeita pelo que nao
# deu para ler. Aqui o AOS era lixo, foi apagado, e o titulo nao diz area.
r = julgar(titulo="Research Position", aos=u"] junto aos orgaos competentes", _unidade="vaga")
ok(r["veredicto"] == "revisar",
   "rejeitada por falta de area, com a area apagada -> revisar", r.get("porque_veredicto"))

print("\n=== 24. Regra A: 'mestrado' protegido por contexto docente ===")
DISCENTES = [u"Selecao: Mestrado em Filosofia", u"Mestrado em Filosofia UFFS",
             u"Processo Seletivo Mestrado em Filosofia UFMS",
             u"Selecao complementar - Mestrado em Filosofia Unicap",
             u"Processo seletivo para ingresso nos cursos de Mestrado e Doutorado"]
for t in DISCENTES:
    ok(julgar(titulo=t)["veredicto"] == "rejeitado", "discente rejeitada: " + t[:46])

# As formas de genero e redacao que o usuario pediu para testar em 2026-09-01.
DOCENTES = [u"Concurso para Professor Efetivo - exige mestrado ou doutorado",
            u"Concurso para Professora Efetiva de Filosofia - mestrado na area",
            u"Processo seletivo para professor substituto - mestrado em Filosofia",
            u"Processo seletivo para professora substituta - titulacao minima mestrado",
            u"Edital para docente efetivo(a) - mestrado ou doutorado em Filosofia",
            u"Professor/a Efetivo/a - requisito: mestrado em Filosofia",
            u"Concurso publico de professor visitante - mestrado exigido",
            u"Professora visitante - mestrado ou doutorado",
            u"Vaga de magisterio superior - mestrado como titulacao minima",
            u"Concurso para docente - mestrado em Filosofia"]
for t in DOCENTES:
    ok(julgar(titulo=t)["veredicto"] != "rejeitado", "docente preservada: " + t[:46],
       julgar(titulo=t).get("porque_veredicto"))

# O falso positivo MEDIDO em 2026-09-01: 'mestrado e doutorado' morava na regra
# sem salvo_se e matava um pos-doc. A frase saiu de la e virou 'mestrado' aqui.
r = julgar(titulo=u"Bolsa de pos-doutorado - mestrado e doutorado em Filosofia")
ok(r["veredicto"] != "rejeitado" and r.get("tipo") == "pos-doc",
   "'mestrado e doutorado' nao mata mais um pos-doc", r.get("porque_veredicto"))

print("\n=== 25. Regra B: o corpo fecha a porta, e so isso ===")
# O caso que pediu a regra: o titulo diz so 'Processo Seletivo'.
CORPO_PPGFIL = (u"PRORROGADO O PRAZO DE INSCRICAO no processo seletivo para "
                u"ingresso nos cursos de mestrado e doutorado do Programa de "
                u"Pos-Graduacao em Filosofia da UFSC, com turmas em marco de 2027.")
r = julgar(titulo=u"PPGFIL/UFSC Processo Seletivo - Inscricoes Prorrogadas",
           texto=CORPO_PPGFIL)
ok(r["veredicto"] == "rejeitado" and "corpo" in r["porque_veredicto"],
   "PPGFIL/UFSC: o corpo prova que nao e vaga", r.get("porque_veredicto"))

# O salvo_se do TITULO protege: o corpo nao derruba um concurso docente.
r = julgar(titulo=u"Concurso publico para Professor Adjunto",
           texto=u"O curso de mestrado do programa recebe inscricoes em paralelo.")
ok(r["veredicto"] != "rejeitado",
   "titulo docente protege contra a frase discente no corpo", r.get("porque_veredicto"))

# E o corpo continua sem poder ELEGER: so fecha porta, nunca abre.
r = julgar(titulo=u"Calendario de Auxilios e Bolsas",
           texto=u"Este edital menciona Spinoza, Lutero e filosofia da religiao.")
ok(r["veredicto"] == "revisar",
   "corpo cheio de termos de nicho NAO promove nada", r.get("porque_veredicto"))

print("\n=== 26. Reextracao do cabeca: nunca perde o que era legivel ===")
it = {"aos": "Social and Political Philosophy; Philosophy of Law"}
C.reextrair_cabeca(it, u"corpo sem rotulo nenhum, truncado antes do AOS", "sonda_id")
ok(it["aos"] == "Social and Political Philosophy; Philosophy of Law",
   "AOS legivel sobrevive a uma releitura que nao achou nada", it["aos"])
it = {"aos": u"] junto aos orgaos competentes [e] estimular"}
C.reextrair_cabeca(it, u"corpo sem rotulo nenhum", "lista_html")
ok(it["aos"] == "", "AOS ilegivel sem substituto e apagado", it["aos"])
it = {"aos": u"] junto aos orgaos competentes"}
C.reextrair_cabeca(it, u"Edital\n*Area de Conhecimento:* Filosofia da Religiao", "lista_html")
ok(it["aos"] == u"Filosofia da Religiao", "e a releitura substitui quando acha", it["aos"])

print("\n=== 27. A chamada brasileira: o corpo anota, so o nicho elege (2026-10-11) ===")
def chamada_anpof(titulo, texto):
    it = {"id": "anpof-chamadas-x", "fonte": "anpof-chamadas", "titulo": titulo,
          "texto": texto, "url": "https://anpof.org.br/x", "pais": "Brasil",
          "visto_em": C.hoje().isoformat()}
    C.descarte_barato(it, crit_c)
    C.classificar(it, crit_c, "vaga")
    C.veredicto(it, crit_c)
    return it
it = chamada_anpof("Chamada para publicação - Dossiê temático",
                   "Revista X. Dossiê sobre religião e secularização. Aceitam-se "
                   "artigos de filosofia da religião e teologia política.")
ok(it.get("relevancia") == "nicho" and (it.get("porque") or "").startswith("nicho no corpo")
   and it.get("veredicto") == "relevante",
   "nicho no CORPO da chamada brasileira elege", (it.get("relevancia"), it.get("porque"), it.get("veredicto")))
it = chamada_anpof("Chamada para publicação - Revista Y",
                   "A revista recebe artigos de ética, filosofia política e epistemologia.")
ok(it.get("relevancia") == "aberto" and (it.get("porque") or "").startswith("chamada brasileira; no corpo:")
   and it.get("veredicto") == "revisar",
   "competencia no corpo so ANOTA: continua em revisar", (it.get("relevancia"), it.get("porque"), it.get("veredicto")))
it = chamada_anpof("Chamada para publicação - Revista Z", "Submissões até o fim do mês.")
ok(it.get("porque") == "chamada brasileira sem area no titulo" and it.get("veredicto") == "revisar",
   "corpo mudo: o comportamento de antes, intacto", it.get("porque"))
ordem = C.ordenar([{"relevancia": "aberto", "porque": "chamada brasileira sem area no titulo", "forma": "publicacao", "id": "mudo"},
                   {"relevancia": "aberto", "porque": "chamada brasileira; no corpo: etica", "forma": "publicacao", "id": "anotada"}])
ok([i["id"] for i in ordem] == ["anotada", "mudo"],
   "e a anotada sobe na fila de triagem", [i["id"] for i in ordem])

print("\n=== 28. O teto de sondas e por fonte, e diz quando bate (2026-10-11) ===")
class _Resp:
    status_code = 200
    def __init__(self, url): self.url = url; self.text = "<title>Lecturer, Some University - PhilJobs</title>Deadline: 2026-12-01"
class _Sessao:
    def __init__(self): self.n = 0
    def get(self, url, **k): self.n += 1; return _Resp(url.replace("/x/", "/show/"))
_pausa = C.PAUSA; C.PAUSA = 0
try:
    sess = _Sessao(); bat = {"fontes": {}, "avisos": []}; est = {"ultimo_id": 100}
    novos = C._sondar_familia_philpapers(sess, {"nome": "fonte-x", "base": "https://e.x", "caminho": "/show/",
                                                "max_sondas": 7}, est, bat)
    ok(sess.n == 7 and len(novos) == 7 and est["ultimo_id"] == 107,
       "o max_sondas da fonte manda, e nao o global", (sess.n, len(novos), est["ultimo_id"]))
    ok(any("teto de 7 sondas atingido" in a for a in bat["avisos"]),
       "e bater o teto vira aviso no batimento", bat["avisos"])
    sess2 = _Sessao(); bat2 = {"fontes": {}, "avisos": []}
    C._sondar_familia_philpapers(sess2, {"nome": "fonte-y", "base": "https://e.x", "caminho": "/show/"},
                                 {"ultimo_id": 1}, bat2)
    ok(sess2.n == C.MAX_SONDAS, "sem max_sondas, vale o global", sess2.n)
finally:
    C.PAUSA = _pausa
crit_v2 = C.ler_json(os.path.join(C.RAIZ, "criterios_vagas.json"), {})
ok([f for f in crit_c["fontes"] if f["nome"] == "philevents"][0].get("max_sondas") == 700 and
   [f for f in crit_v2["fontes"] if f["nome"] == "philjobs"][0].get("max_sondas") == 240,
   "PhilEvents le 700 por rodada (salto + frente + lacunas), PhilJobs 240")
ok(est.get("atrasada") is True and sess2.n == C.MAX_SONDAS,
   "parar pelo teto marca a fonte como atrasada: a proxima rodada comeca pelo salto",
   est.get("atrasada"))

print("\n=== 29. Fonte de lista: o que ja foi lido nao e lido de novo (2026-12-16) ===")
class _RespL:
    headers = {}
    def __init__(self, url, text, status): self.url, self.text, self.status_code = url, text, status
    def raise_for_status(self):
        if self.status_code != 200: raise IOError("HTTP %d" % self.status_code)
class _SessaoLista:
    def __init__(self, paginas): self.paginas, self.pedidos, self.headers = paginas, [], {}
    def get(self, url, **k):
        self.pedidos.append(url)
        return _RespL(url, self.paginas.get(url, ""), 200 if url in self.paginas else 404)

LISTA = "https://anpof.org.br/agenda/concursos-e-selecoes"
CFG_L = {"nome": "anpof", "metodo": "lista_html", "ligada": True, "url": LISTA,
         "link_padrao": "/concursos-e-selecoes/", "base_item": LISTA + "/",
         "porta": "filosofia", "unidade": "edital", "pais_padrao": "Brasil"}
# A moldura que envenenava a ANPOF: o nome da associacao diz 'Filosofia', entao
# sem poda TODA pagina do site passa pela porta 'filosofia'.
MOLDURA_HTML = ("<div>Histórico da ANPOF</div><div>Podcast Anpof</div>"
                "<div>ANPOF - Associação Nacional de Pós-Graduação em Filosofia</div>")
# O corpo VARIA de pagina para pagina, como num site de verdade: linha que se
# repete em todas as paginas e moldura por definicao, e a poda a levaria.
def pag_item(sl, corpo):
    n = sum(map(ord, sl)) % 27 + 1
    enchimento = ("O candidato do edital %s devera apresentar os documentos exigidos. " % sl) * 7
    return "<html>%s<p>%s</p><p>Inscrições até %02d/03/2027</p><p>%s</p>%s</html>" % (
        MOLDURA_HTML, corpo, n, enchimento, MOLDURA_HTML)
def listagem(slugs):
    return "<html>%s%s</html>" % (MOLDURA_HTML, "".join(
        '<a href="/agenda/concursos-e-selecoes/%s">Concurso publico %s da universidade</a>'
        % (sl, sl) for sl in slugs))
def site(slugs, corpos=None):
    corpos = corpos or {}
    paginas = {LISTA: listagem(slugs)}
    for sl in slugs:
        paginas[LISTA + "/" + sl] = pag_item(sl, corpos.get(sl, "Concurso para Professor de Quimica " + sl))
    return paginas
SLUGS = ["quimica-%02d" % n for n in range(1, 13)]
_pausa = C.PAUSA; C.PAUSA = 0
try:
    # Rodada 1: nada conhecido. Le as 12, e com 12 paginas APRENDE a moldura.
    sess = _SessaoLista(site(SLUGS)); bat = {"fontes": {}, "avisos": []}; est_l = {}; na_lista = set()
    r1 = C.fonte_lista_html(sess, CFG_L, set(), bat, False, est_l, na_lista)
    ok(len(sess.pedidos) == 13 and len(r1) == 12, "rodada 1: a listagem e as 12 paginas", len(sess.pedidos))
    ok("Podcast Anpof" in est_l.get("moldura", []), "e a moldura do site fica guardada", est_l.get("moldura"))
    ok(len(na_lista) == 12, "e os ids da listagem saem para a memoria saber o que sumiu", len(na_lista))
    ok(all("Filosofia" not in i["texto"] for i in r1), "a poda tira o 'Filosofia' do rodape")

    # Rodada 2: um item novo no topo; os 12 ja foram lidos.
    sess = _SessaoLista(site(["novo-01"] + SLUGS)); bat = {"fontes": {}, "avisos": []}
    r2 = C.fonte_lista_html(sess, CFG_L, {i["id"] for i in r1}, bat, False, est_l, set())
    ok(len(sess.pedidos) == 2 and [i["id"] for i in r2] == ["anpof-agenda-concursos-e-selecoes-novo-01"],
       "rodada 2: so a listagem e o item novo — os 12 lidos sao pulados", sess.pedidos)
    ok("12 ja lidos pulados" in bat["fontes"]["anpof"], "e o batimento conta os pulados", bat["fontes"]["anpof"])
    ok("Filosofia" not in r2[0]["texto"] and "Podcast" not in r2[0]["texto"],
       "UMA pagina so, e a moldura guardada ainda poda", r2[0]["texto"][:120])

    # Sem moldura guardada e com uma pagina so: aprende com paginas ja lidas.
    sess = _SessaoLista(site(["novo-01"] + SLUGS)); bat = {"fontes": {}, "avisos": []}; est_v = {}
    r2b = C.fonte_lista_html(sess, CFG_L, {i["id"] for i in r1}, bat, False, est_v, set())
    ok("Podcast Anpof" in est_v.get("moldura", []) and "Filosofia" not in r2b[0]["texto"],
       "sem moldura guardada, busca paginas ja lidas so para aprende-la", (len(sess.pedidos), bat["avisos"]))
    ok(len(sess.pedidos) <= 2 + C.APRENDER_MOLDURA, "e isso custa no maximo %d requisicoes" % C.APRENDER_MOLDURA,
       len(sess.pedidos))

    # Para quando chega ao que ja viu: 45 lidos seguidos e um desconhecido embaixo.
    muitos = ["velho-%02d" % n for n in range(45)]
    sess = _SessaoLista(site(muitos + ["fundo-01"])); bat = {"fontes": {}, "avisos": []}
    conhec = {C._ident_lista("anpof", LISTA + "/" + sl) for sl in muitos}
    r3 = C.fonte_lista_html(sess, CFG_L, conhec, bat, False, dict(est_l), set())
    ok(r3 == [] and len(sess.pedidos) == 1 and "parou apos 40" in bat["fontes"]["anpof"],
       "40 ja lidos seguidos: dali para baixo e mais velho, e a busca para", bat["fontes"]["anpof"])
finally:
    C.PAUSA = _pausa

print("\n=== 30. A memoria rejulga sem rede, com o criterio do dia ===")
import copy
def cascata(item, crit, cfg):
    C.validar_extracao(item, crit)
    morreu = C.descarte_barato(item, crit) or C.descarte_pelo_corpo(item, crit)
    if not morreu:
        C.resolver_area(None, item, crit, {"avisos": []}, {"restante": 0}, cfg["porta"])
    C.classificar(item, crit, cfg["unidade"]); C.veredicto(item, crit)
    return item
barrado = cascata(dict(r2[0]), CRIT, CFG_L)
ok(barrado.get("descartado") and "sem filosofia" in barrado.get("motivo_saida", ""),
   "concurso de Quimica, ja sem o rodape, e barrado pela porta", barrado.get("motivo_saida"))
mem = C.lembrar(barrado)
ok(mem.get("texto") and not mem.get("so_id") and "relevancia" not in mem,
   "prazo aberto: a memoria guarda o que foi LIDO, nao o que o filtro concluiu", sorted(mem))
venc = C.lembrar(dict(barrado, prazo="2020-01-01"))
ok(venc.get("so_id") and "texto" not in venc, "prazo vencido: guarda so o bastante para nao reler", sorted(venc))
lidos = {mem["id"]: mem}
ok(C.rejulgar_memoria(lidos, {"anpof": CFG_L}, CRIT) == [] and mem["id"] in lidos,
   "rejulgar com o MESMO criterio nao ressuscita nada (nao ha falso 'novo')")
crit_novo = copy.deepcopy(CRIT)
crit_novo["resolucao_de_area"]["termos"].append("quimica")
ok(C.rejulgar_memoria(lidos, {"anpof": dict(CFG_L, ligada=False)}, crit_novo) == [] and mem["id"] in lidos,
   "fonte desligada nao ressuscita nada, nem com criterio novo")
venc_mem = dict(mem, prazo="2020-01-01", lembrado_em="2026-10-05")
lidos_v = {venc_mem["id"]: venc_mem}
C.rejulgar_memoria(lidos_v, {"anpof": CFG_L}, CRIT)
ok(lidos_v[venc_mem["id"]].get("so_id") and lidos_v[venc_mem["id"]]["lembrado_em"] == "2026-10-05",
   "o que venceu na memoria vira so_id, e guarda a data em que foi lembrado", lidos_v)
volta = C.rejulgar_memoria(lidos, {"anpof": CFG_L}, crit_novo)
ok(len(volta) == 1 and not volta[0].get("descartado") and mem["id"] not in lidos,
   "criterio novo: o barrado passa, sai da memoria e volta para entrar como novo",
   [(i["id"], i.get("veredicto")) for i in volta])

print("\n=== 31. PhilEvents: salto ao presente, frente e lacunas (2026-12-16) ===")
class _RespE:
    def __init__(self, url, text, status): self.url, self.text, self.status_code = url, text, status
class _SessaoEsparsa:
    """Anuncio so nos ids impares, ate PRESENTE. Abaixo de VELHO, prazo vencido."""
    def __init__(self, presente, velho): self.presente, self.velho, self.ids = presente, velho, []
    def get(self, url, **k):
        i = int(url.rsplit("/", 1)[1]); self.ids.append(i)
        if i % 2 == 0 or i > self.presente:
            return _RespE(url, "", 404)
        prazo = "2026-01-15" if i < self.velho else "2027-06-01"
        return _RespE(url, "<title>Workshop %d - PhilEvents</title><div>Deadline: %s</div>" % (i, prazo), 200)
CFG_E = {"nome": "philevents", "base": "https://philevents.org", "caminho": "/event/show/"}
_pausa = C.PAUSA; C.PAUSA = 0
try:
    sess = _SessaoEsparsa(9001, 8601); bat = {"fontes": {}, "avisos": []}
    est_e = {"ultimo_id": 1001, "atrasada": True}
    lidos_e = C._sondar_familia_philpapers(sess, dict(CFG_E, max_sondas=700), est_e, bat)
    ok(est_e["ultimo_id"] == 9001 and est_e["atrasada"] is False,
       "8.000 ids atras: salta, le o presente e chega ao fim da frente", est_e)
    ok(len(sess.ids) <= 700 and len(set(sess.ids)) == len(sess.ids),
       "dentro do orcamento, e nenhum id lido duas vezes na rodada", (len(sess.ids), len(set(sess.ids))))
    ok("saltou" in bat["fontes"]["philevents"], "o salto aparece no batimento", bat["fontes"]["philevents"])
    ids_lidos = {int(i["id"].split("-")[1]) for i in lidos_e}
    ok({9001, 8999, 8601} <= ids_lidos, "o de hoje e lido primeiro, e a lacuna desce do mais novo")
    ok("lacunas" not in est_e and any("abandonada" in a for a in bat["avisos"]),
       "20 anuncios seguidos ja vencidos: o resto da lacuna e abandonado", bat["avisos"])
    miolo = sorted(i for i in ids_lidos if 2000 < i < 8500)
    ok(len(miolo) <= 3, "e o miolo velho (2.000 a 8.500) so ve as sondas do galope", miolo)

    # Orcamento curto: a lacuna fica guardada, e o que o galope ja leu nao e relido.
    sess = _SessaoEsparsa(3001, 0); bat = {"fontes": {}, "avisos": []}
    est_e = {"ultimo_id": 1001, "atrasada": True}
    C._sondar_familia_philpapers(sess, dict(CFG_E, max_sondas=400), est_e, bat)
    lac = est_e.get("lacunas") or [[0, 0]]
    ok(len(lac) == 1 and lac[0][0] == 1002 and lac[0][1] < 3000 and est_e["ultimo_id"] == 3001,
       "orcamento acabou na lacuna: o que falta fica guardado", est_e)
    soltos = est_e.get("lidos_soltos") or []
    ok(soltos and all(lac[0][0] <= i <= lac[0][1] for i in soltos),
       "e as sondas do galope dentro dela ficam anotadas", soltos)
    sess2 = _SessaoEsparsa(3001, 0); bat = {"fontes": {}, "avisos": []}
    C._sondar_familia_philpapers(sess2, dict(CFG_E, max_sondas=3000), est_e, bat)
    ok("lacunas" not in est_e and "lidos_soltos" not in est_e,
       "a rodada seguinte termina a lacuna", est_e)
    ok(not set(soltos) & set(sess2.ids), "sem reler o que o galope ja tinha lido", set(soltos) & set(sess2.ids))

    # Sem atraso, nada muda: a frente anda do ultimo lido, sem galope.
    sess = _SessaoEsparsa(1101, 0); bat = {"fontes": {}, "avisos": []}; est_e = {"ultimo_id": 1001}
    C._sondar_familia_philpapers(sess, dict(CFG_E, max_sondas=700), est_e, bat)
    ok(est_e["ultimo_id"] == 1101 and min(sess.ids) == 1002 and max(sess.ids) == 1126,
       "fonte em dia: a mesma caminhada de sempre", (est_e, min(sess.ids), max(sess.ids)))
finally:
    C.PAUSA = _pausa

print("\n=== 32. De ponta a ponta: seis rodadas do executar, numa pasta de rascunho ===")
# Nada aqui toca a rede nem os arquivos do repositorio: RAIZ, dados/, eventos/
# e o estado sao redirecionados para uma pasta temporaria, e a sessao e falsa.
import tempfile, contextlib, io
_orig = (C.RAIZ, C.DIR_DADOS, C.DIR_EVENTOS, C.ARQ_ESTADO, C.requests.Session, C.PAUSA)
tmp = tempfile.mkdtemp(prefix="coletor-teste-")
try:
    C.RAIZ, C.DIR_DADOS, C.DIR_EVENTOS = tmp, os.path.join(tmp, "dados"), os.path.join(tmp, "eventos")
    C.ARQ_ESTADO, C.PAUSA = os.path.join(tmp, "estado.json"), 0
    os.makedirs(C.DIR_DADOS); os.makedirs(C.DIR_EVENTOS)
    def criterio(c):
        c = copy.deepcopy(c); c["fontes"] = [CFG_L]
        json.dump(c, open(os.path.join(tmp, "criterios_vagas.json"), "w"))
    def rodada(paginas):
        sess = _SessaoLista(paginas); C.requests.Session = lambda: sess
        with contextlib.redirect_stdout(io.StringIO()):
            C.executar("vagas")
        lidos = {i["id"]: i for i in json.load(open(os.path.join(C.DIR_DADOS, "vagas_lidos.json")))["itens"]}
        vivos = {i["id"]: i for i in json.load(open(os.path.join(C.DIR_DADOS, "vagas.json")))["itens"]}
        return sess, lidos, vivos
    FILO = {"filosofia-01": "Concurso para Professor Efetivo de Filosofia - area de Etica"}
    criterio(CRIT)
    sess, lidos, vivos = rodada(site(SLUGS + ["filosofia-01"], FILO))
    ok(len(lidos) == 12 and len(vivos) == 1, "rodada 1: 12 barrados vao para a memoria, 1 entra",
       (len(lidos), len(vivos)))
    ok("Podcast Anpof" in json.load(open(C.ARQ_ESTADO))["anpof"]["moldura"],
       "e a moldura aprendida fica no estado")
    sess, lidos, vivos = rodada(site(["nova-01"] + SLUGS + ["filosofia-01"], FILO))
    ok(len(sess.pedidos) == 2 and len(lidos) == 13,
       "rodada 2: so o item novo e buscado; os 13 conhecidos, nao", sess.pedidos)
    crit_novo = copy.deepcopy(CRIT); crit_novo["resolucao_de_area"]["termos"].append("quimica")
    criterio(crit_novo)
    sess, lidos, vivos = rodada(site(["nova-01"] + SLUGS + ["filosofia-01"], FILO))
    voltaram = [i for i in vivos.values() if i.get("resgatado_da_memoria")]
    ok(len(voltaram) == 13 and all(i.get("novo") for i in voltaram) and len(lidos) == 0
       and len(sess.pedidos) == 1,
       "rodada 3, criterio novo: os 13 voltam como novos, sem UMA requisicao a mais",
       (len(voltaram), len(lidos), len(sess.pedidos)))
    criterio(CRIT)
    sess, lidos, vivos = rodada(site(SLUGS[:5] + ["outra-01"]))
    ok(set(lidos) == {C._ident_lista("anpof", LISTA + "/outra-01")},
       "rodada 4: o barrado novo entra na memoria", sorted(lidos))
    sess, lidos, vivos = rodada(site(SLUGS[:5]))
    ok(lidos == {}, "rodada 5: ele sumiu da listagem do site, e sai da memoria", sorted(lidos))
    sess = _SessaoLista({}); C.requests.Session = lambda: sess
    json.dump({"itens": [{"id": "anpof-x", "fonte": "anpof", "so_id": True}]},
              open(os.path.join(C.DIR_DADOS, "vagas_lidos.json"), "w"))
    with contextlib.redirect_stdout(io.StringIO()):
        C.executar("vagas")
    ok([i["id"] for i in json.load(open(os.path.join(C.DIR_DADOS, "vagas_lidos.json")))["itens"]] == ["anpof-x"],
       "mas listagem que nao abriu nao apaga memoria nenhuma")
finally:
    C.RAIZ, C.DIR_DADOS, C.DIR_EVENTOS, C.ARQ_ESTADO, C.requests.Session, C.PAUSA = _orig
    import shutil; shutil.rmtree(tmp, ignore_errors=True)


print("\n=== 33. O fim do periodo de inscricao (2026-12-28) ===")
def fim(t): return C.fim_das_inscricoes(t)[0]
# Os seis formatos perdidos, com o texto real em volta.
for texto, esperado in [
    ("Período de inscrições: de 12/02/2026 a 03/03/2026", "2026-03-03"),
    ("Inscrições : 15/07/2025 - 27/07/2025 Taxa de Inscrição : R$ 200", "2025-07-27"),
    ("com inscrições de 7 a 28 de outubro de 2026. Link:", "2026-10-28"),
    ("Inscrições de 04 a 13/11/2026 Link:", "2026-11-13"),
    ("As inscrições vão até dia 04/03/26. Mais detalhes", "2026-03-04"),
    ("As inscrições terminam em 20/04/2026 . Link:", "2026-04-20"),
    # Outros, dos mesmos textos.
    ("As inscrições ocorrem entre os dias 19 de agosto e 3 de setembro de 2026 (até as 14h59)", "2026-09-03"),
    ("As inscrições estarão abertas de 30 de novembro de 2026 a 28 de janeiro de 2027", "2027-01-28"),
    ("seguem abertas até 13.10.2025. Há reserva", "2025-10-13"),
    ("As inscrições podem ser realizadas até às 12h do dia 02/09/2026 .", "2026-09-02"),
    ("De 12/01/2026 a 02/02/2026 estarão abertas as inscrições para", "2026-02-02"),
    ("Inscrições : 23/06/3025 a 22/07/2025", "2025-07-22"),
    ("Submissão até 31 de MAIO de 2026 | Submission until MAY, 31, 2026", "2026-05-31"),
    ("The submission deadline is August 30, 2026, and articles", "2026-08-30"),
    ("Please submit your abstract by 15 February 2027 using", "2027-02-15"),
]:
    ok(fim(texto) == esperado, "%s <- %s" % (esperado, texto[:62]), fim(texto))

print("\n=== 34. O que NAO e prazo ===")
UERJ = ("UERJ: Concurso | ANPOF 24/11/2025 UERJ De 29/09/2025 a 29/10/2025 estarão abertas as inscrições. "
        "Inscrições: de 29/09/2025 a 29/10/2025 Realização das provas: de 24/11/2025 a 28/11/2025")
ok(fim(UERJ) == "2025-10-29", "a data da prova nao entra, nem a do topo", fim(UERJ))
for texto, porque in [
    ("Realização das provas: de 16/03/2026 a 20/03/2026", "periodo de prova"),
    ("Processo Seletivo | ANPOF 04/08/2025 Processo Seletivo PPG-Fil 2026", "data do topo da pagina"),
    ("Prorrogação / Deadline extension - Illness | ANPOF 23/07/2025 Prorrogação", "data do topo, mesmo depois de 'deadline'"),
    ("Módulo I : de 24/02/2027 a 20/07/2027 Módulo II: de 27/07/2027 a 16/12/2027", "calendario do curso"),
    ("Edit this event Spinoza October 24, 2026 - October 25, 2026 Submit", "data do evento"),
    ("Registration deadline: July 14, 2026, 5:00pm EST", "prazo de assistir, e nao de submeter"),
    ("submissions welcome. It will take place at Mainz on 12–13 August 2027.", "lugar e dia do congresso"),
    ("31 de janeiro de 2027 — Data-limite para submissão dos resumos 30 de março de 2027 — Data-limite", "lista com a data antes do rotulo"),
    ("Inscrições até 10/03/2026. Inscrições até 15/04/2026.", "duas datas diferentes, sem dizer qual vale"),
    ("Inscrições: 12/02/2026", "data solta: nao se sabe se abre ou fecha"),
    ("Inscrições até 5 de março.", "sem ano e sem data no topo"),
    ("Concurso | ANPOF 02/02/2026 Inscrições até 5 de janeiro.", "sem ano, a mais de seis meses do topo"),
    ("Inscrições até 31/02/2026", "dia que nao existe"),
]:
    ok(fim(texto) == "", "sem prazo: %s" % porque, fim(texto))
ok(fim("Pós-Doc | ANPOF 02/02/2026 Chamada. Estão abertas até 5 de março .") == "2026-03-05",
   "sem ano, o topo da pagina diz qual e")
ok(fim("Seleção | ANPOF 20/12/2026 Inscrições até 15 de janeiro") == "2027-01-15", "inclusive na virada do ano")
ok(fim("Inscrições até 10/03/2026. Inscrições prorrogadas até 15/04/2026.") == "2026-04-15",
   "duas datas, e uma e a prorrogacao: vale ela")

print("\n=== 35. Soma, nao substitui ===")
def comp(prazo, texto): return C.completar_prazo({"prazo": prazo}, texto)["prazo"]
ok(comp("", "Inscrições de 04 a 13/11/2026") == "2026-11-13", "preenche o que a leitura antiga nao achou")
ok(comp("2026-12-01", "Inscrições de 04 a 13/11/2026") == "2026-12-01", "prazo ja lido fica como estava")
ok(comp("2026-12-01", "sem data nenhuma") == "2026-12-01", "e releitura vazia nao apaga nada")
ok(comp("2026-02-12", "Inscrições: de 12/02/2026 a 03/03/2026") == "2026-03-03",
   "a unica correcao: quando o que se leu era o COMECO do periodo")
ok(C.parse_data("2026-10-01 (soft)") == ("2026-10-01", True), "o prazo brando continua lido como antes")

print("\n=== 36. PhilJobs: prazo final e consideracao plena ===")
P32573 = ("Web address to apply\n https://careers-usu.icims.com/jobs/10795\n Deadline for full consideration:\n"
          " October 26, 2026, 12:00am MST\n (applications under review)\n Hard deadline\n"
          " No deadline specified (applications considered on an ongoing basis)\n Contact\n")
ok(C.prazos_philjobs(P32573) == {"prazo": "", "prazo_brando": False, "consideracao_plena": "2026-10-26",
                                 "em_fluxo": True}, "32573: em fluxo, com a consideracao plena a parte",
   C.prazos_philjobs(P32573))
dd = C.prazos_philjobs("the deadline is soon\n Hard deadline\n January 2, 2027, 5:00pm PST\n Contact\n")
ok(dd["prazo"] == "2027-01-02" and not dd["em_fluxo"], "'deadline' na prosa nao atrapalha o campo", dd)
ok(C.prazos_philjobs("CFP: X\n Submission deadline: December 30, 2026\n") is None,
   "pagina sem o campo (PhilEvents): vale a leitura de sempre")
fl = {"titulo": "Assistant Professor", "aos": "Philosophy of Religion", "aoc": "", "categoria": "", "contrato": "",
      "local": "Utah", "instituicao": "USU", "texto": "", "prazo": "", "em_fluxo": True,
      "consideracao_plena": "2026-10-26"}
C.classificar(fl, CRIT, "vaga")
ok("em fluxo" in fl["marcas"] and "sem prazo" not in fl["marcas"] and not C.vencido(fl),
   "marcada 'em fluxo', e nao vence com a consideracao plena", fl["marcas"])

class _R:
    def __init__(self, status, text=""): self.status_code, self.text = status, text
class _SessaoPJ:
    def __init__(self, paginas): self.paginas = paginas
    def get(self, url, **k):
        r = self.paginas[url]
        if isinstance(r, Exception): raise r
        return r
_pausa = C.PAUSA; C.PAUSA = 0
try:
    def pj(n, **k): return dict({"id": "philjobs-%s" % n, "fonte": "philjobs", "url": n, "prazo": ""}, **k)
    its = [pj("a"), pj("b"), pj("c"), pj("d"), pj("e", prazo="2027-01-01"), pj("f")]
    bat = {"avisos": []}
    C.revisitar_philjobs(_SessaoPJ({"a": _R(200, P32573.replace("\n", "<br>")),
        "b": _R(200, "Prof (EXPIRED)<br>Hard deadline<br>August 24, 2026, 11:59pm MST<br>"),
        "c": _R(302), "d": IOError("rede"), "f": _R(500)}), its, bat)
    ok(its[0]["em_fluxo"] and not its[0].get("encerrada"), "revisita: a que segue aberta fica em fluxo", its[0])
    ok(its[1]["encerrada"] and its[1]["prazo"] == "2026-08-24" and its[2]["encerrada"],
       "a (EXPIRED) e a que redireciona estao encerradas", its[1:3])
    ok(not any(i.get("encerrada") for i in (its[3], its[5])), "erro de rede e erro do site nao encerram ninguem")
    ok("em_fluxo" not in its[4], "a que ja tem prazo final nao e revisitada")
    class _Ler:
        def __init__(self, t): self.t = t
        def get(self, url, **k): r = _R(200, "<title>Prof, Uni - PhilJobs</title>" + self.t); r.url = url; return r
    cfg_pj = {"nome": "philjobs", "base": "https://philjobs.org", "caminho": "/job/show/"}
    aberto = P32573.replace("\n", "<br>")
    n1 = C._ler_anuncio(_Ler(aberto), cfg_pj, 1, {"avisos": []})
    n2 = C._ler_anuncio(_Ler("Prof (EXPIRED)<br>" + aberto), cfg_pj, 2, {"avisos": []})
    ok(n1["em_fluxo"] and n1["consideracao_plena"] == "2026-10-26" and n1["prazo"] == "" and not C.vencido(n1),
       "anuncio novo ja entra em fluxo", n1)
    ok(C.vencido(n2), "e o que ja chega (EXPIRED) vai direto ao historico")
    so = [pj("a"), pj("c")]; bat = {"avisos": []}
    C.revisitar_philjobs(_SessaoPJ({"a": _R(302), "c": _R(302)}), so, bat)
    ok(not any(i.get("encerrada") for i in so) and "nada mudou" in bat["avisos"][0],
       "se NENHUMA pagina responde, a rodada nao encerra nada", bat)
finally:
    C.PAUSA = _pausa

print("\n=== 37. De ponta a ponta: --reprocessar ===")
tmp = tempfile.mkdtemp(prefix="coletor-teste-")
try:
    C.RAIZ, C.DIR_DADOS, C.DIR_EVENTOS = tmp, os.path.join(tmp, "dados"), os.path.join(tmp, "eventos")
    C.ARQ_ESTADO, C.PAUSA = os.path.join(tmp, "estado.json"), 0
    os.makedirs(C.DIR_DADOS); os.makedirs(C.DIR_EVENTOS)
    crit = copy.deepcopy(CRIT); crit["fontes"] = [CFG_L]
    json.dump(crit, open(os.path.join(tmp, "criterios_vagas.json"), "w"))
    br = lambda d: d[8:10] + "/" + d[5:7] + "/" + d[:4]
    def an(n, a, b): return {"id": "anpof-" + n, "fonte": "anpof", "url": "u/" + n, "prazo": "", "visto_em": "2026-08-25",
        "titulo": "Concurso para Professor Efetivo de Filosofia " + n, "aos": "Filosofia",
        "texto": "Concurso de Filosofia. Inscrições de %s a %s" % (br(a), br(b)) if a else "Concurso de Filosofia."}
    json.dump({"_gerado_em": "ANTES", "_batimento": {"fontes": {"anpof": "ok"}}, "itens": [
        an("velha", dia(-90), dia(-60)), an("ontem", dia(-9), dia(-1)), an("aberta", dia(-2), dia(20)), an("muda", "", ""),
        dict(an("mestrado", dia(-90), dia(-60)), titulo="Processo Seletivo Mestrado em Filosofia")]},
        open(os.path.join(C.DIR_DADOS, "vagas.json"), "w"))
    C.requests.Session = lambda: _SessaoLista({})
    with contextlib.redirect_stdout(io.StringIO()):
        C.executar("vagas", reprocessar=True)
    saida = json.load(open(os.path.join(C.DIR_DADOS, "vagas.json")))
    hist = json.load(open(os.path.join(C.DIR_DADOS, "vagas_historico.json")))["itens"]
    ok(sorted(i["id"] for i in saida["itens"]) == ["anpof-aberta", "anpof-muda"],
       "na lista, so a aberta e a que nao se leu", [i["id"] for i in saida["itens"]])
    ok(sorted(i["id"] for i in hist) == ["anpof-mestrado", "anpof-ontem", "anpof-velha"],
       "as vencidas, todas no historico, inclusive a rejeitada pelo filtro", [i["id"] for i in hist])
    ok(saida["_gerado_em"] == "ANTES" and "_coletado_em" not in json.load(open(C.ARQ_ESTADO)),
       "reprocessar nao se passa por coleta: nem na tela, nem para o disparo de reserva")
finally:
    C.RAIZ, C.DIR_DADOS, C.DIR_EVENTOS, C.ARQ_ESTADO, C.requests.Session, C.PAUSA = _orig
    shutil.rmtree(tmp, ignore_errors=True)

print("\n" + ("=" * 62))
print("FALHAS: %d" % len(falhas))
for f in falhas: print("  - " + f)
sys.exit(1 if falhas else 0)
