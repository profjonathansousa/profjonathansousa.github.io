#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""teste_contagem.py — a contagem da tela bloqueada contra um Postgres de verdade.

    python3 scripts/teste_contagem.py

Sobe o mesmo Postgres descartavel do teste_marcar_no_banco.py e carrega nele o
sql/cron_estado.sql e o sql/cron_contagem.sql DE VERDADE. O PushWard, o cofre, o
pg_cron, o pg_net e a extensao http sao de mentira: nao toca a rede, nao acende
nada no iPhone de ninguem.

O QUE ESTE TESTE GUARDA, e o caso concreto de cada um:
  · os horarios do pg_cron, que conta em UTC, caem as 20h e as 23h daqui;
  · o relogio acaba a meia-noite de Brasilia, e nao quatro horas depois de aceso;
  · quem ja abriu o app de dia recebe o cartao assim mesmo, e quem abre com ele aceso o apaga;
  · quem o apagou as 21h recebe o das 23h, e o de dez minutos depois nao insiste;
  · quem abre nos segundos em que ele esta sendo aceso tambem;
  · o cartao que o iPhone largou volta, e o que esta aceso nao e refeito;
  · um erro do PushWard aparece, e a chave nao aparece no erro;
  · e nada disso, por pior que falhe, atrapalha a gravacao do app.

SEM POSTGRES NA MAQUINA, o teste diz PULADO e sai com 0.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone

import teste_marcar_no_banco as M

SQL = os.path.join(M.RAIZ, "sql", "cron_contagem.sql")
APP = os.path.join(M.RAIZ, "Cronograma", "js", "40-app.js")
CHAVE = "hlk_" + "x" * 32                      # tem a forma de uma chave, e nao e nenhuma
BRASILIA = timezone(timedelta(hours=-3))
CARTAO = "https://api.pushward.app/activities/cronograma"
lit, ok = M.lit, M.ok

# O QUE VEM DE FORA. O PushWard e uma tabela: guarda o cartao, anota cada pedido e falha
# quando o teste manda. As assinaturas sao as da http 1.6 e do pg_net.
DE_FORA = r"""
create schema extensions; create schema vault; create schema net; create schema cron; create schema teste;
create table vault.segredos (name text primary key, valor text);
create view vault.decrypted_secrets as select name, valor as decrypted_secret from vault.segredos;
create table cron.job (jobname text primary key, schedule text, command text);
create function cron.schedule(nome text, quando text, comando text) returns bigint language sql as $$
  insert into cron.job values (nome, quando, comando)
  on conflict (jobname) do update set schedule = quando, command = comando returning 1::bigint $$;
create table teste.saida (id bigserial, url text, chave text);
create function net.http_delete(url text, params jsonb default '{}', headers jsonb default '{}',
                                timeout_milliseconds integer default 5000, body jsonb default null)
returns bigint language plpgsql as $$
begin
  if exists (select 1 from teste.falha where metodo = 'pg_net') then raise exception 'pg_net fora do ar'; end if;
  insert into teste.saida (url, chave) values (url, headers ->> 'Authorization'); return 1;
end $$;
create domain extensions.http_method as text;
create type extensions.http_header as (field varchar, value varchar);
create type extensions.http_response as (status integer, content_type varchar, headers extensions.http_header[], content varchar);
create type extensions.http_request as (method extensions.http_method, uri varchar, headers extensions.http_header[], content_type varchar, content varchar);
create function extensions.http_header(field varchar, value varchar) returns extensions.http_header language sql as $$ select $1, $2 $$;
create function extensions.http_set_curlopt(curlopt varchar, value varchar) returns boolean language sql as $$ select true $$;
create table teste.falha (metodo text primary key, codigo integer);
create table teste.demora (metodo text primary key, segundos numeric);
create table teste.cartao (nome text, state text default 'ended', content jsonb default '{}', aparelhos integer default 1);
create table teste.pedidos (id bigserial, metodo text, caminho text, tipo text, corpo jsonb, chave text);
create function extensions.http(p extensions.http_request) returns extensions.http_response language plpgsql as $$
declare c teste.cartao; f integer; s numeric; novo jsonb := p.content::jsonb;
begin
  insert into teste.pedidos (metodo, caminho, tipo, corpo, chave)
    values (p.method, replace(p.uri, 'https://api.pushward.app', ''), p.content_type, novo, (p.headers[1]).value);
  select codigo into f from teste.falha where metodo = p.method;
  if found then return (f, 'application/problem+json', null, '{"code":"de.mentira"}')::extensions.http_response; end if;
  select segundos into s from teste.demora where metodo = p.method;
  if found then perform pg_sleep(s); end if;
  select * into c from teste.cartao;
  if p.method = 'POST' then
    if c.nome is null then insert into teste.cartao (nome) values (novo ->> 'name');
    else update teste.cartao set nome = novo ->> 'name'; end if;
    return (201, 'application/json', null, '{}')::extensions.http_response;
  end if;
  if c.nome is null then return (404, 'application/problem+json', null, '{"code":"activity.not_found"}')::extensions.http_response; end if;
  if p.method = 'DELETE' then delete from teste.cartao; return (204, null, null, '')::extensions.http_response; end if;
  if p.method = 'PATCH' then
    update teste.cartao set state = novo ->> 'state', content = content || (novo -> 'content'), aparelhos = 1 returning * into c;
  end if;
  return (200, 'application/json', null, (jsonb_build_object('name', c.nome, 'state', c.state, 'content', c.content)
    || case when c.state = 'ongoing' then jsonb_build_object('devices_started', c.aparelhos) else '{}' end)::text)::extensions.http_response;
end $$;
"""

DIA = "2027-01-13"


def as_(hora, dia=DIA):
    """O instante de uma hora de Brasilia."""
    return "%s %s-03" % (dia, hora)


def limpar(pg, abriu=(), chave=CHAVE, donos=(M.DONO,)):
    pg.sql("truncate public.cron_estado, public.cron_dono, teste.cartao, teste.pedidos, teste.saida, "
           "teste.falha, teste.demora, vault.segredos")
    for d in donos:
        pg.sql("insert into public.cron_dono (uid, rotulo) values (%s, 'autor')" % lit(d))
    if chave is not None:
        pg.sql("insert into vault.segredos values ('pushward_chave', %s)" % lit(chave))
    for dia in abriu:
        marcar(pg, dia, as_("10:00", dia))


def marcar(pg, dia, agora, dono=M.DONO, dominio="dispensa", chave=None, em=None):
    """A gravacao do app, com o papel e o upsert dele. `agora` e o relogio do gatilho."""
    pg.sql("set teste.agora = %s" % lit(agora), "set request.jwt.claim.sub = %s" % lit(dono), "set role authenticated",
           "insert into public.cron_estado (dono, dominio, chave, valor, del, em, aparelho) "
           "values (%s, %s, %s, '{}', false, %s, 'cel1') on conflict (dono, dominio, chave) do update "
           "set valor = excluded.valor, del = excluded.del, em = excluded.em, aparelho = excluded.aparelho"
           % (lit(dono), lit(dominio), lit(chave or "abriu/" + dia), lit(em or agora)))


def contagem(pg, agora):
    """(o que ela respondeu, os pedidos que fez)."""
    pg.sql("truncate teste.pedidos restart identity")
    r = pg.sql("select cron_interno.contagem(%s)" % lit(agora))
    return r, pedidos(pg)


def pedidos(pg):
    return json.loads(pg.sql("select coalesce(json_agg(p order by id), '[]') from teste.pedidos p"))


def cartao(pg):
    return json.loads(pg.sql("select coalesce((select row_to_json(c) from teste.cartao c), 'null'::json)"))


def metodos(ps):
    return " ".join(p["metodo"] for p in ps)


def erro(f, *a):
    try:
        f(*a)
    except RuntimeError as e:
        return str(e)
    return ""


def meia_noite(dia):
    return int(datetime.strptime(dia, "%Y-%m-%d").replace(tzinfo=BRASILIA).timestamp())


def main():
    bindir = M.achar_binarios()
    if not bindir:
        print("PULADO: nao ha Postgres nesta maquina (initdb, pg_ctl e psql).")
        return 0
    with open(SQL, encoding="utf-8") as f:
        texto = f.read()

    print("=== 1. O arquivo ===")
    jobs = re.findall(r"cron\.schedule\('(cronograma-contagem-[^']+)', '([\d,]+) (\d+) \* \* \*',\s+\$\$select cron_interno\.contagem\(\)\$\$\)", texto)
    horas = sorted("%02d:%02d" % ((int(h) - 3) % 24, int(m)) for _, ms, h in jobs for m in ms.split(","))
    ok(horas == ["20:00", "20:10", "23:00", "23:10"], "os quatro disparos caem as 20h e as 23h daqui, e dez minutos depois", jobs)
    ok(not re.search(r"hlk_[A-Za-z0-9]{8}", texto), "o arquivo nao tem chave nenhuma")
    with open(APP, encoding="utf-8") as f:
        ok('"abriu/" + hoje' in f.read() and "'abriu/' || to_char(" in texto, "a chave da marca e a mesma no app e no banco")

    # O gatilho le o relogio do banco. Aqui o relogio e o do teste; o resto e o arquivo como esta.
    relogio = "now() at time zone 'America/Sao_Paulo'"
    extensao = "create extension if not exists http with schema extensions;"
    ok(texto.count(relogio) == 1 and texto.count(extensao) == 1, "o teste sabe onde trocar o relogio e a extensao")
    trocado = texto.replace(relogio, "current_setting('teste.agora')::timestamptz at time zone 'America/Sao_Paulo'").replace(extensao, "")

    pg = M.Postgres(bindir).subir()
    try:
        with tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False, encoding="utf-8") as f:
            f.write(M.ARREMEDO + DE_FORA + "create schema cron_interno; revoke all on schema cron_interno from public;"
                    "insert into auth.users values (%s), (%s);" % (lit(M.DONO), lit(M.OUTRO)))
        os.chmod(f.name, 0o644)
        pg.arquivo(f.name)
        pg.arquivo(M.SQL_ESTADO)
        with open(f.name, "w", encoding="utf-8") as g:
            g.write(trocado)
        pg.arquivo(f.name)
        pg.arquivo(f.name)
        ok(pg.sql("select count(*) from cron.job") == "2", "rodar o arquivo de novo nao duplica nada")
        os.unlink(f.name)
        for papel in ("anon", "authenticated"):
            aberta = pg.sql("select string_agg(p.oid::regprocedure::text, ' ') from pg_proc p "
                            "where pronamespace = 'cron_interno'::regnamespace and has_function_privilege('%s', p.oid, 'execute')" % papel)
            ok(not aberta and "permission denied" in erro(pg.sql, "set role " + papel, "select cron_interno.contagem()"),
               "%s nao chama nenhuma das funcoes" % papel, aberta)
        rodar(pg)
    finally:
        pg.parar()
    print("\n" + "=" * 62)
    if M.falhas:
        print("FALHAS: %d" % len(M.falhas))
        for x in M.falhas:
            print("  - " + x)
        return 1
    print("TUDO PASSA")
    return 0


def rodar(pg):
    print("\n=== 2. A noite inteira ===")
    limpar(pg, abriu=("2027-01-10", "2027-01-11", "2027-01-12"))
    r, ps = contagem(pg, as_("19:59:59"))
    ok(r == "fora de hora" and not ps, "antes das 20h, nada", (r, ps))
    r, ps = contagem(pg, as_("20:00"))
    ok(metodos(ps) == "GET POST PATCH", "as 20h, o cartao nasce e acende", (r, metodos(ps)))
    c = cartao(pg)
    ok(c["state"] == "ongoing" and c["nome"] == "Cronograma · 3 dias" and c["content"]["state"] == "Ainda dá tempo!", "com os dias seguidos e a frase", c)
    ok(c["content"]["end_date"] == meia_noite("2027-01-14"), "o relogio acaba a meia-noite de Brasilia", c["content"]["end_date"])
    ok(c["content"]["start_date"] == c["content"]["end_date"] - 4 * 3600, "e comeca na hora em que acendeu")
    ok(c["content"]["tap_action"]["url"].startswith("shortcuts://run-shortcut?name="), "o toque chama o atalho, que abre o app instalado")
    ok([p["tipo"] for p in ps] == [None, "application/json", "application/merge-patch+json"], "cada pedido com o tipo que o PushWard espera", ps)
    ok(all(p["chave"] == "Bearer " + CHAVE for p in ps), "e com a chave do cofre")
    ok(ps[1]["corpo"]["dismissal_ttl"] == 0 and ps[2]["corpo"]["sound"] == "default", "sai da tela na hora em que acaba, e chega com som")
    r, ps = contagem(pg, as_("20:10"))
    ok(r == "já estava aceso" and metodos(ps) == "GET", "as 20h10, com ele aceso, so pergunta", (r, metodos(ps)))
    claro = c["content"]["accent_color"]
    r, ps = contagem(pg, as_("23:00"))
    c = cartao(pg)
    ok(metodos(ps) == "GET PATCH" and ps[1]["corpo"]["sound"] == "default", "as 23h, o mesmo cartao toca de novo", metodos(ps))
    ok(c["content"]["state"] == "Última hora!" and c["content"]["accent_color"] != claro, "com outra frase e outra cor", c)
    ok(c["content"]["end_date"] == meia_noite("2027-01-14"), "e acaba na mesma meia-noite")
    r, ps = contagem(pg, as_("23:10"))
    ok(r == "já estava aceso" and metodos(ps) == "GET", "as 23h10, so pergunta", (r, metodos(ps)))
    ok(contagem(pg, as_("00:00", "2027-01-14")) == ("fora de hora", []), "a meia-noite, nada")

    print("\n=== 3. Quem abriu ===")
    for hora in ("00:27", "10:00", "19:59:59"):
        limpar(pg, abriu=("2027-01-12",))
        marcar(pg, DIA, as_(hora))
        r, ps = contagem(pg, as_("20:00"))
        c = cartao(pg) or {}
        ok(metodos(ps) == "GET POST PATCH" and c.get("state") == "ongoing", "quem abriu as %s recebe o cartao das 20h" % hora, (r, metodos(ps)))
        ok(c.get("nome") == "Cronograma · 2 dias", "   e o dia de hoje entra na conta", c)
        ok(metodos(contagem(pg, as_("23:00"))[1]) == "GET PATCH", "   e o das 23h")
    saida = lambda: json.loads(pg.sql("select coalesce(json_agg(s order by id), '[]') from teste.saida s"))   # noqa: E731
    ok(not saida(), "e a marca feita antes das 20h nao pede nada ao PushWard", saida())
    limpar(pg)
    contagem(pg, as_("20:00"))
    marcar(pg, DIA, as_("21:15"))
    ok([(s["url"], s["chave"]) for s in saida()] == [(CARTAO, "Bearer " + CHAVE)], "abrir com o cartao aceso pede para apagar", saida())
    marcar(pg, DIA, as_("21:20"), em=as_("21:14"))
    ok(len(saida()) == 1, "a marca mais velha, que o relogio do banco recusa, nao pede de novo")
    limpar(pg)
    contagem(pg, as_("20:00"))
    marcar(pg, DIA, as_("20:05"))
    r, ps = contagem(pg, as_("20:10"))
    ok(metodos(ps) == "GET DELETE" and cartao(pg) is None, "se esse pedido se perdeu, as 20h10 o cartao sai", (r, metodos(ps)))
    r, ps = contagem(pg, as_("20:10"))
    ok(r == "já abriu nesta hora" and metodos(ps) == "GET", "   e, apagado, nao volta dez minutos depois", (r, metodos(ps)))
    r, ps = contagem(pg, as_("23:00"))
    ok(metodos(ps) == "GET POST PATCH" and cartao(pg)["content"]["state"] == "Última hora!", "   mas as 23h vem o outro", (r, metodos(ps)))
    n = len(saida())
    marcar(pg, DIA, as_("23:05"), em=as_("22:50"))
    ok(len(saida()) == n, "a abertura das 22h50 que so subiu as 23h05 nao apaga o das 23h", saida())
    marcar(pg, DIA, as_("23:06"))
    ok(len(saida()) == n + 1, "   e a das 23h06 apaga", saida())
    r, ps = contagem(pg, as_("23:10"))
    ok(metodos(ps) == "GET DELETE", "   de vez: as 23h10 ele nao volta", (r, metodos(ps)))
    # Abrir nos segundos em que ele esta sendo aceso: o apagar do gatilho chega antes do cartao.
    limpar(pg)
    pg.sql("insert into teste.demora values ('PATCH', 1.5)")
    fila = subprocess.Popen(pg.psql_cmd("select cron_interno.contagem(%s)" % lit(as_("20:00"))), stdout=subprocess.PIPE, text=True)
    time.sleep(0.6)
    marcar(pg, DIA, as_("20:00:01"))
    r = fila.communicate(timeout=20)[0].strip()
    ok(r == "abriu enquanto acendia: cartão apagado" and cartao(pg) is None, "quem abre enquanto ele acende tambem fica sem cartao", (r, cartao(pg)))

    print("\n=== 4. Os dias seguidos ===")
    def nome(abriu, dia=DIA):
        limpar(pg, abriu=abriu)
        contagem(pg, as_("20:00", dia))
        return cartao(pg)["nome"]
    ok(nome(()) == "Cronograma", "sem ontem, so o nome")
    ok(nome(("2027-01-12",)) == "Cronograma · 1 dia", "um dia, no singular")
    ok(nome(("2027-01-09", "2027-01-11", "2027-01-12")) == "Cronograma · 2 dias", "um dia pulado zera a conta")
    ok(nome(("2027-01-11",)) == "Cronograma", "e pular ontem tambem")
    ok(nome(("2026-12-30", "2026-12-31", "2027-01-01"), "2027-01-02") == "Cronograma · 3 dias", "a virada do ano nao interrompe")
    limpar(pg, donos=(M.DONO,))
    marcar(pg, "2027-01-11", as_("10:00", "2027-01-11"))
    marcar(pg, "2027-01-12", as_("10:00", "2027-01-12"), chave="2027-01-12/qua-leit")
    contagem(pg, as_("20:00"))
    ok(cartao(pg)["nome"] == "Cronograma", "a dispensa de uma rotina nao conta como dia aberto", cartao(pg)["nome"])

    print("\n=== 5. O que pode dar errado do lado de la ===")
    for rotulo, mexer in (("largado pelo iPhone", "state = 'preempted'"), ("aceso em iPhone nenhum", "aparelhos = 0"),
                          ("de outra noite", "content = content || '{\"end_date\": 1799000000}'"), ("encerrado", "state = 'ended'")):
        limpar(pg)
        contagem(pg, as_("20:00"))
        pg.sql("update teste.cartao set " + mexer)
        r, ps = contagem(pg, as_("20:10"))
        c = cartao(pg)
        ok(metodos(ps) == "GET DELETE POST PATCH" and c["state"] == "ongoing" and c["aparelhos"] == 1, "o cartao %s comeca do zero" % rotulo, (r, metodos(ps)))
    for metodo, codigo in (("GET", 401), ("POST", 429), ("PATCH", 500)):
        limpar(pg)
        pg.sql("insert into teste.falha values (%s, %d)" % (lit(metodo), codigo))
        e = erro(contagem, pg, as_("20:00"))
        ok("respondeu %d" % codigo in e and CHAVE not in e, "%d no %s vira erro, sem a chave dentro" % (codigo, metodo), e)
        pg.sql("truncate teste.falha")
        contagem(pg, as_("20:10"))
        ok((cartao(pg) or {}).get("state") == "ongoing", "   e dez minutos depois o cartao acende")
    for rotulo, chave in (("sem chave", None), ("com a chave errada no cofre", "COLE_AQUI"), ("com a chave cortada", CHAVE[:12])):
        limpar(pg, chave=chave)
        e = erro(contagem, pg, as_("20:00"))
        ok("pushward_chave" in e and not pedidos(pg) and (not chave or chave not in e), "%s, erro e nenhum pedido" % rotulo, e)
    limpar(pg, donos=())
    ok(erro(contagem, pg, as_("20:00")) != "", "sem dono, erro")
    limpar(pg, donos=(M.DONO, M.OUTRO))
    ok(erro(contagem, pg, as_("20:00")) != "", "e com dois, erro: nao escolhe um")

    print("\n=== 6. A gravacao do app passa sempre ===")
    ok("WHEN" in pg.sql("select pg_get_triggerdef(oid) from pg_trigger where tgname = 'cron_estado_contagem'"),
       "o gatilho so acorda com a marca de abertura: as outras gravacoes nem passam por ele")
    gravada = lambda: pg.sql("select count(*) from public.cron_estado where chave = 'abriu/%s'" % DIA) == "1"   # noqa: E731
    limpar(pg)
    pg.sql("insert into teste.falha values ('pg_net', 0)")
    marcar(pg, DIA, as_("21:00"))
    ok(gravada() and not saida(), "com o pg_net fora do ar")
    limpar(pg, chave=None)
    marcar(pg, DIA, as_("21:00"))
    ok(gravada() and not saida(), "sem chave no cofre")
    pg.sql("alter table vault.segredos rename to segredos_fora")
    try:
        marcar(pg, DIA, as_("21:05"))
        ok(gravada(), "e ate sem o cofre")
    finally:
        pg.sql("alter table vault.segredos_fora rename to segredos")
    limpar(pg)
    marcar(pg, "2027-01-12", as_("21:00"))
    marcar(pg, DIA, as_("21:00"), chave=DIA + "/qua-leit")
    marcar(pg, DIA, as_("21:00"), dominio="rotina", chave=DIA + "/qua-leit")
    ok(not saida(), "a marca de outro dia e as outras gravacoes nao mexem no cartao", saida())
    marcar(pg, "2027-01-13", as_("00:05", "2027-01-14"))
    ok(not saida(), "nem a marca que so subiu depois da meia-noite", saida())


if __name__ == "__main__":
    sys.exit(main())
