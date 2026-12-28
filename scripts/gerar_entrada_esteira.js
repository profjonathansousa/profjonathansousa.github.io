#!/usr/bin/env node
/* gerar_entrada_esteira.js — monta a estrutura da esteira a publicar.

    node scripts/gerar_entrada_esteira.js /caminho/entrada-nova.json
    python3 scripts/dobrar_toques.py --publicar-estrutura /caminho/entrada-nova.json

POR QUE EXISTE (19/11/2026). A esteira muda na semente (PIPELINE_DEFAULT, no
js/00-config.js), e o aparelho que ja a gravou so recebe a mudanca pela
publicacao. Este script escreve a publicacao a partir da semente. Sem ele, cada
mudanca seria uma reescrita a mao do entrada.json — que o proprio arquivo diz para
nao fazer.

DE ONDE VEM CADA CAMPO:
  · titulo, nota e mes das pecas VIVAS: da semente, que e a fonte unica. A peca sem
    data vai com `mes: ""`, que TIRA o mes de quem o tem (27/12/2026);
  · a ORDEM da fila: a da semente, em `ordem.pipeline`. Com peca sem mes na lista, o
    mes ja nao diz quem vem antes;
  · as etapas (subs) e o slug: do entrada.json publicado, que e onde o pipeline
    as declara (nomes, onde, prova, a 4b). A semente nao tem essa informacao;
  · peca nova, que o entrada.json ainda nao tem: as etapas da a13, a convencao
    de hoje, com o id trocado;
  · peca ARQUIVADA na semente (a02, a07): fica no arquivo exatamente como esta.
    Arquivar e decisao sua, que a estrutura nao carrega; o que a entrada nao
    menciona nao sai de aparelho nenhum;
  · fora da esteira, so os textos listados em OUTROS_TEXTOS, tambem lidos da semente.

NAO PUBLICA NADA: so escreve o arquivo pedido. Publicar e o --publicar-estrutura
(arquivo e cron_estrutura_base no mesmo ato), que exige as credenciais. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/* Formato: {painel: {semente: "NOME_DA_CONSTANTE", pecas: {id: ["etapa", ...]}}}. Vazio
   desde 27/12/2026, quando o pos-doc virou dois paineis: os textos dele voltaram a vir so
   da semente (ver renovarIntocado, no 10-nucleo.js). O painel que sai desta lista sai da
   publicacao, e nada dele sai de aparelho nenhum por isso. */
const OUTROS_TEXTOS = {};

const RAIZ = path.dirname(__dirname);
const saida = process.argv[2];
if (!saida) {
  console.error("uso: node scripts/gerar_entrada_esteira.js /caminho/entrada-nova.json [--gerado-em ISO]");
  process.exit(1);
}
const iGer = process.argv.indexOf("--gerado-em");
const geradoEm = iGer > 0 ? process.argv[iGer + 1]
                          : new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

const cfg = fs.readFileSync(path.join(RAIZ, "Cronograma", "js", "00-config.js"), "utf8");
const ctx = {console, Date, Math, JSON, String, Number, Object, Array};
vm.createContext(ctx);
vm.runInContext(cfg, ctx);
const daSemente = (nome) => vm.runInContext(nome, ctx);
const SEMENTE = daSemente("PIPELINE_DEFAULT");

const arqEntrada = path.join(RAIZ, "Cronograma", "entrada.json");
const atual = JSON.parse(fs.readFileSync(arqEntrada, "utf8"));
const publicadas = {};
(atual.paineis.pipeline || []).forEach(p => { publicadas[p.id] = p; });

const modelo = publicadas.a13;
if (!modelo) throw new Error("o entrada.json nao tem a a13, que e o modelo das etapas");
const etapasNovas = (id) => modelo.subs.map(s => Object.assign({}, s, {id: s.id.replace(/^a13/, id)}));

const pipeline = [];
SEMENTE.forEach(p => {
  const pub = publicadas[p.id];
  if (p.vida === "arquivado") {
    if (pub) pipeline.push(pub);
    return;
  }
  const peca = {id: p.id, t: p.t, n: p.n, mes: p.mes || ""};
  if (pub && pub.slug) peca.slug = pub.slug;
  peca.subs = pub ? pub.subs : etapasNovas(p.id);
  pipeline.push(peca);
});
const naSemente = new Set(SEMENTE.map(p => p.id));
Object.keys(publicadas).forEach(id => {
  if (naSemente.has(id)) return;
  console.warn("aviso: " + id + " esta no entrada.json e nao na semente; fica como esta, no fim");
  pipeline.push(publicadas[id]);
});

const outros = {};
Object.keys(OUTROS_TEXTOS).forEach(pid => {
  const {semente, pecas} = OUTROS_TEXTOS[pid], lista = daSemente(semente);
  outros[pid] = Object.keys(pecas).map(id => {
    const p = lista.find(x => x.id === id);
    const etapa = (sid) => { const s = p.subs.find(x => x.id === sid); return {id: s.id, t: s.t}; };
    return {id: p.id, n: p.n, subs: pecas[id].map(etapa)};
  });
});

const nova = Object.assign({}, atual, {
  _gerado_em: geradoEm,
  _escritor: "Cowork, ou scripts/gerar_entrada_esteira.js a partir da semente. Não editar à mão.",
  ordem: Object.assign({}, atual.ordem, {pipeline: pipeline.map(p => p.id)}),
  paineis: Object.assign({pipeline: pipeline}, outros)
});
fs.writeFileSync(saida, JSON.stringify(nova, null, 1) + "\n");
console.log("Estrutura da esteira escrita em " + saida);
pipeline.forEach(p => console.log("  " + p.id + "  " + (p.mes || "sem mês") + "  " + (p.t || "(so etapas)")));
Object.keys(atual.paineis).filter(pid => !(pid in nova.paineis)).forEach(pid => console.log("  sai da publicacao: " + pid));
Object.keys(outros).forEach(pid => outros[pid].forEach(p =>
  console.log("  " + pid + "/" + p.id + "  nota e " + p.subs.length + " etapa(s)")));
