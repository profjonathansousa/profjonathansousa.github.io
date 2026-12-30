-- ============================================================
-- Cronograma — a contagem regressiva na tela bloqueada (28/12/2026).
-- Idempotente: pode rodar de novo sem estragar nada.
-- Vem depois do sql/cron_estado.sql e do sql/cron_avisos.sql, de onde saem a
-- tabela, o pg_cron, o pg_net e o schema cron_interno. E depois de o site já
-- gravar a marca de abertura (marcarAbertura(), no 40-app.js): sem ela, abrir o app
-- não apagaria o cartão.
--
-- O QUE FAZ, TODA NOITE, tenha você aberto o Cronograma durante o dia ou não:
--
--   20h   acende um cartão na tela bloqueada do iPhone: os dias seguidos e um
--         relógio grande que conta até a meia-noite;
--   23h   o relógio fica laranja e o iPhone avisa de novo;
--   00h   o cartão some sozinho.
--
-- Abrir o Cronograma com o cartão aceso, em qualquer aparelho, o apaga. Só ele: o que
-- se abriu antes das 20h não cala o das 20h, e o que se abriu antes das 23h não cala o
-- das 23h.
--
-- ATÉ 29/12/2026 ELE SÓ VINHA NO DIA EM QUE O APP NÃO FOI ABERTO. Uma olhada à
-- tarde, um toque sem querer ou uma abertura logo depois da meia-noite calavam a noite
-- inteira, sem nada marcado. Abrir não é marcar, e o cartão existe para lembrar disso.
--
-- POR QUE NÃO É MAIS UM AVISO DO avisos/enviar.mjs. O aviso comum some no meio
-- dos outros. O cartão fica na tela até o app ser aberto, e isso só uma
-- "Atividade ao Vivo" do iPhone faz. Site não acende Atividade ao Vivo: quem
-- acende é o PushWard, um app da App Store que recebe o pedido pela internet.
--
-- O QUE O PUSHWARD RECEBE: o nome "Cronograma", o número de dias seguidos, a
-- frase, a hora em que o relógio acaba e o atalho que o toque abre. Nada do que
-- está no Cronograma.
--
-- PARA DESLIGAR:
--   select cron.unschedule(jobname) from cron.job where jobname like 'cronograma-contagem-%';
--   drop trigger if exists cron_estado_contagem on public.cron_estado;
-- ============================================================


-- ============================================================
-- 1. A extensão, e a chave no cofre.
-- ============================================================
-- O pg_net, que os avisos usam, não faz PATCH, e é um PATCH que acende o cartão.
-- A `http` faz, e espera a resposta: por isso ela só entra na função do relógio.
-- No gatilho, que roda dentro da gravação do app, fica o pg_net, que não espera.
create extension if not exists http with schema extensions;

-- A CHAVE DO PUSHWARD MORA NO VAULT, com o nome `pushward_chave`: nunca neste
-- arquivo e nunca no repositório. Ela sai do app do PushWard no iPhone, começa com
-- `hlk_` e só precisa da permissão de criar atividades (activities: manage). Para
-- guardar ou trocar: no painel do Supabase, Integrations, Vault. O bloco do
-- sql/cron_avisos.sql (seção 3) também serve, trocando o nome e o começo da chave.


-- ============================================================
-- 2. As peças.
-- ============================================================
-- O pedido ao PushWard. Sem chave, ou com um texto que não é chave, levanta erro:
-- o erro aparece no cron.job_run_details, e um "não fez nada" não apareceria.
create or replace function cron_interno.pushward(p_metodo text, p_caminho text, p_corpo jsonb default null)
returns table (codigo integer, corpo text)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  chave text;
begin
  select decrypted_secret into chave
    from vault.decrypted_secrets where name = 'pushward_chave' limit 1;
  if chave is null or chave !~ '^hlk_\S{20,}$' then
    raise exception 'contagem: falta a chave do PushWard no Vault (pushward_chave, começa com hlk_)';
  end if;
  -- A extensão desiste com um segundo de conexão, e isso é pouco para um servidor longe.
  perform extensions.http_set_curlopt('CURLOPT_CONNECTTIMEOUT_MS', '5000');
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '10000');
  return query
    select r.status::integer, r.content::text
      from extensions.http((
        p_metodo,
        'https://api.pushward.app' || p_caminho,
        array[extensions.http_header('Authorization', 'Bearer ' || chave),
              extensions.http_header('User-Agent', 'cronograma-contagem')],
        case when p_corpo is null then null
             when p_metodo = 'PATCH' then 'application/merge-patch+json'
             else 'application/json' end,
        p_corpo::text
      )::extensions.http_request) as r;
end
$$;

-- Só para a função do relógio: quem abre o app apaga pelo gatilho, sem esperar.
create or replace function cron_interno.apagar_cartao()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  r record;
begin
  select * into r from cron_interno.pushward('DELETE', '/activities/cronograma');
  if r.codigo not in (204, 404) then
    raise exception 'contagem: o PushWard respondeu % ao apagar o cartão: %', r.codigo, left(r.corpo, 200);
  end if;
end
$$;

-- O app grava uma marca por dia: domínio `dispensa`, chave `abriu/AAAA-MM-DD`.
-- Ver marcarAbertura(), no Cronograma/js/40-app.js.
create or replace function cron_interno.abriu(p_dono uuid, p_dia date)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (select 1 from public.cron_estado
                  where dono = p_dono and dominio = 'dispensa'
                    and chave = 'abriu/' || to_char(p_dia, 'YYYY-MM-DD'));
$$;

-- A que horas foi a última abertura que o app contou naquele dia. Ele conta de novo a
-- primeira depois das 20h e a primeira depois das 23h.
create or replace function cron_interno.abertura(p_dono uuid, p_dia date)
returns timestamptz
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select em from public.cron_estado
   where dono = p_dono and dominio = 'dispensa'
     and chave = 'abriu/' || to_char(p_dia, 'YYYY-MM-DD');
$$;

-- Quando apareceu, ou devia ter aparecido, o cartão desta hora: às 20h ou às 23h. Antes
-- das 20h, nulo. Só uma abertura daí em diante vale como resposta a ele.
create or replace function cron_interno.cartao_desde(p_aqui timestamp)
returns timestamptz
language sql
immutable
set search_path = pg_catalog, public
as $$
  select case when p_aqui::time >= '23:00' then p_aqui::date + time '23:00'
              when p_aqui::time >= '20:00' then p_aqui::date + time '20:00'
         end at time zone 'America/Sao_Paulo';
$$;

create or replace function cron_interno.dias_seguidos(p_dono uuid, p_ate date)
returns integer
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  n integer := 0;
begin
  while cron_interno.abriu(p_dono, p_ate - n) loop n := n + 1; end loop;
  return n;
end
$$;


-- ============================================================
-- 3. O relógio: acender às 20h, reforçar às 23h.
-- ============================================================
-- PODE RODAR VÁRIAS VEZES NA MESMA NOITE. Ela pergunta como o cartão está e só
-- mexe se faltar: apagado, ou aceso com a frase de outra hora. É o que permite a
-- segunda chamada, dez minutos depois, para o caso de a rede ter falhado ou de o
-- iPhone ter largado o cartão assim que ele chegou (o iOS faz isso calado; o
-- PushWard só sabe contar em quantos aparelhos o cartão apareceu).
--
-- O QUE SE APRENDEU COM O IPHONE NA MÃO (27 e 28/12/2026), e não está na documentação:
--   · o nome do cartão só é lido quando ele nasce. Por isso são dois pedidos: o
--     POST dá o nome, com os dias, e o PATCH acende;
--   · neste modelo o `subtitle` não aparece. O que se vê é nome, frase e relógio;
--   · o toque com o endereço do site abre o Safari. Quem abre o app instalado é
--     um atalho do iPhone, e o do widget já servia;
--   · o DELETE tira o cartão da tela na hora, mesmo com o telefone em uso.
--
-- `p_agora` existe para o teste (scripts/teste_contagem.py).
create or replace function cron_interno.contagem(p_agora timestamptz default now())
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  aqui    timestamp := p_agora at time zone 'America/Sao_Paulo';
  hoje    date      := aqui::date;
  ultima  boolean   := aqui::time >= '23:00';
  frase   text      := case when ultima then 'Última hora!' else 'Ainda dá tempo!' end;
  fim     bigint    := extract(epoch from (hoje + 1)::timestamp at time zone 'America/Sao_Paulo');
  desde   timestamptz := cron_interno.cartao_desde(aqui);
  quem    uuid;
  marca   timestamptz;
  dias    integer;
  cartao  jsonb;
  aceso   boolean;
  r       record;
begin
  if desde is null then return 'fora de hora'; end if;
  select uid into strict quem from public.cron_dono;

  select * into r from cron_interno.pushward('GET', '/activities/cronograma');
  if r.codigo not in (200, 404) then
    raise exception 'contagem: o PushWard respondeu % ao perguntar pelo cartão: %', r.codigo, left(r.corpo, 200);
  end if;
  cartao := case when r.codigo = 200 then r.corpo::jsonb end;
  aceso  := coalesce(cartao ->> 'state' = 'ongoing', false);

  -- É a chamada dos dez minutos depois, e você já respondeu a este cartão.
  marca := cron_interno.abertura(quem, hoje);
  if marca >= desde then
    if not aceso then return 'já abriu nesta hora'; end if;
    -- O gatilho pediu para apagar e o pedido se perdeu.
    perform cron_interno.apagar_cartao();
    return 'já abriu nesta hora: cartão apagado';
  end if;

  -- Só vale o cartão desta noite, e que tenha aparecido em algum iPhone.
  aceso := aceso and coalesce(cartao -> 'content' ->> 'end_date' = fim::text, false)
                 and cartao ->> 'devices_started' is distinct from '0';
  if aceso and cartao -> 'content' ->> 'state' = frase then return 'já estava aceso'; end if;

  if not aceso then
    if cartao is not null then perform cron_interno.apagar_cartao(); end if;
    dias := cron_interno.dias_seguidos(quem, case when marca is null then hoje - 1 else hoje end);
    select * into r from cron_interno.pushward('POST', '/activities', jsonb_build_object(
      'slug', 'cronograma',
      'name', 'Cronograma' || case dias when 0 then '' when 1 then ' · 1 dia' else ' · ' || dias || ' dias' end,
      'priority', 10,
      'dismissal_ttl', 0,          -- à meia-noite sai da tela na hora
      'ended_ttl', 3600));         -- e uma hora depois deixa de existir: o de amanhã é outro
    if r.codigo not in (200, 201) then
      raise exception 'contagem: o PushWard respondeu % ao criar o cartão: %', r.codigo, left(r.corpo, 200);
    end if;
  end if;

  select * into r from cron_interno.pushward('PATCH', '/activities/cronograma', jsonb_build_object(
    'state', 'ongoing',
    'sound', 'default',
    'content', jsonb_build_object(
      'template', 'countdown',
      'start_date', floor(extract(epoch from p_agora))::bigint,
      'end_date', fim,
      'show_ruler', false,
      'icon', 'bolt.fill',
      'state', frase,
      'completion_message', 'O dia virou',
      'accent_color', case when ultima then '#F39A3D' else '#E7D5A2' end,
      'background_color', '#1C2B44',
      'text_color', '#F5F3EB',
      'tap_action', jsonb_build_object('url', 'shortcuts://run-shortcut?name=Abrir_Cronograma', 'foreground', true))));
  if r.codigo not in (200, 201) then
    raise exception 'contagem: o PushWard respondeu % ao acender o cartão: %', r.codigo, left(r.corpo, 200);
  end if;

  -- Você abriu o app nestes segundos: o gatilho pediu para apagar antes de o cartão existir.
  if cron_interno.abertura(quem, hoje) >= desde then
    perform cron_interno.apagar_cartao();
    return 'abriu enquanto acendia: cartão apagado';
  end if;
  return 'aceso: ' || frase || coalesce(' (' || dias || ')', '');
end
$$;


-- ============================================================
-- 4. Abrir o app apaga o cartão.
-- ============================================================
-- RODA DENTRO DA GRAVAÇÃO DO APP, e daí os três cuidados: o `when` do gatilho
-- deixa passar só a marca de abertura, o pg_net não espera a resposta, e nenhum
-- erro sai daqui. Um cartão que não apagou é um incômodo até a meia-noite, e a chamada
-- dos dez minutos depois ainda o apaga; uma marca recusada quebraria a sincronia.
create or replace function cron_interno.apagar_contagem()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  aqui  timestamp := now() at time zone 'America/Sao_Paulo';
  chave text;
begin
  -- Antes das 20h não há cartão. E a marca que chegou atrasada, de outro dia ou de antes
  -- deste cartão, não responde a ele.
  if new.em >= cron_interno.cartao_desde(aqui) and new.chave = 'abriu/' || to_char(aqui, 'YYYY-MM-DD') then
    select decrypted_secret into chave
      from vault.decrypted_secrets where name = 'pushward_chave' limit 1;
    if chave is not null then
      perform net.http_delete(
        url := 'https://api.pushward.app/activities/cronograma',
        headers := jsonb_build_object('Authorization', 'Bearer ' || chave,
                                      'User-Agent', 'cronograma-contagem'),
        timeout_milliseconds := 10000);
    end if;
  end if;
  return null;
exception when others then
  raise log 'cron_interno.apagar_contagem: %', sqlerrm;
  return null;
end
$$;

drop trigger if exists cron_estado_contagem on public.cron_estado;
create trigger cron_estado_contagem
  after insert or update on public.cron_estado
  for each row when (new.dominio = 'dispensa' and new.chave like 'abriu/%')
  execute function cron_interno.apagar_contagem();


-- ============================================================
-- 5. Ninguém de fora chama nada disto.
-- ============================================================
revoke all on function cron_interno.pushward(text, text, jsonb) from public, anon, authenticated;
revoke all on function cron_interno.apagar_cartao()             from public, anon, authenticated;
revoke all on function cron_interno.abriu(uuid, date)           from public, anon, authenticated;
revoke all on function cron_interno.abertura(uuid, date)        from public, anon, authenticated;
revoke all on function cron_interno.cartao_desde(timestamp)     from public, anon, authenticated;
revoke all on function cron_interno.dias_seguidos(uuid, date)   from public, anon, authenticated;
revoke all on function cron_interno.contagem(timestamptz)       from public, anon, authenticated;
revoke all on function cron_interno.apagar_contagem()           from public, anon, authenticated;


-- ============================================================
-- 6. Os horários.
-- ============================================================
-- O pg_cron do Supabase conta em UTC, e Brasília é UTC-3 o ano inteiro. As 23h
-- daqui já são o dia seguinte lá. Aqui não há os dois minutos de folga do
-- cron_avisos.sql: o pedido sai direto do banco, sem o Actions no meio.
--
--   Brasília        UTC
--   20:00 e 20:10   23:00 e 23:10
--   23:00 e 23:10   02:00 e 02:10
select cron.schedule('cronograma-contagem-20h', '0,10 23 * * *', $$select cron_interno.contagem()$$);
select cron.schedule('cronograma-contagem-23h', '0,10 2 * * *',  $$select cron_interno.contagem()$$);


-- ============================================================
-- Para conferir
-- ============================================================
--   select jobname, schedule, active from cron.job where jobname like 'cronograma-contagem-%';
--   -- o que aconteceu nas últimas noites; um erro do PushWard aparece aqui
--   select j.jobname, d.status, d.start_time, d.return_message
--     from cron.job_run_details d join cron.job j using (jobid)
--    where j.jobname like 'cronograma-contagem-%' order by d.start_time desc limit 10;
--   -- o pedido de apagar: 204 é "apagado"; 404 é "não havia cartão"
--   select status_code, left(content::text, 200) as corpo, created
--     from net._http_response order by created desc limit 10;
