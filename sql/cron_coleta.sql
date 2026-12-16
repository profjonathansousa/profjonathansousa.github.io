-- ============================================================
-- Cronograma — o relógio da coleta semanal (vagas e chamadas).
-- Idempotente: pode rodar de novo sem estragar nada.
--
-- POR QUE O RELÓGIO SAIU DO GITHUB, AQUI TAMBÉM. A coleta era marcada no
-- `schedule` do Actions para segunda 08h00 de Brasília. Em 15/12/2026 ela
-- saiu na TERÇA às 05h26 — quase um dia depois —, e o resumo de segunda saiu
-- sem as novidades da semana. É o mesmo atraso que tirou os avisos do GitHub
-- (ver sql/cron_avisos.sql). O pg_cron dispara no minuto.
--
-- O QUE NÃO MUDOU: quem coleta continua sendo o scripts/coletor.py, no
-- Actions (agentes-semanais.yml), com o código do repositório. O banco só
-- aperta o botão.
--
-- E O `schedule` DO GITHUB FICA, como reserva. Se este disparo falhar (token
-- vencido, banco pausado), a coleta acontece do mesmo jeito, tarde. O job
-- `decidir` do workflow impede a dobra: se a coleta da semana já rodou há
-- menos de 5 dias, a reserva não faz nada.
--
-- PRÉ-REQUISITOS — os mesmos do sql/cron_avisos.sql, que já estão no banco:
-- as extensões pg_cron e pg_net, o schema cron_interno e o segredo
-- github_avisos_token no Vault. O token precisa de "Actions: Read and write"
-- neste repositório, e já tem: é ele que dispara o avisos.yml.
--
-- QUANDO RODAR: só DEPOIS que o agentes-semanais.yml com o job `decidir`
-- estiver no main. Antes disso a reserva do GitHub não sabe se conter, e a
-- coleta de segunda roda duas vezes.
-- ============================================================

create or replace function cron_interno.disparar_coleta()
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  tok    text;
  pedido bigint;
begin
  select decrypted_secret into tok
    from vault.decrypted_secrets where name = 'github_avisos_token' limit 1;
  if tok is null or tok = '' then
    raise log 'cron_interno.disparar_coleta: falta o segredo github_avisos_token no Vault';
    return null;
  end if;
  if tok not like 'github_pat_%' and tok not like 'ghp_%' then
    raise log 'cron_interno.disparar_coleta: o segredo github_avisos_token nao tem forma de token do GitHub';
    return null;
  end if;
  -- Sem `inputs`: o diagnostico fica no padrão (desligado), e um workflow
  -- antigo no main não recusa o pedido por "input desconhecido".
  select net.http_post(
    url := 'https://api.github.com/repos/profjonathansousa/profjonathansousa.github.io/actions/workflows/agentes-semanais.yml/dispatches',
    body := jsonb_build_object('ref', 'main'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || tok,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'cronograma-coleta',
      'Content-Type', 'application/json'),
    timeout_milliseconds := 10000
  ) into pedido;
  return pedido;
end
$$;

revoke all on function cron_interno.disparar_coleta() from public, anon, authenticated;


-- ============================================================
-- O horário.
-- ============================================================
-- Segunda 05h03 de Brasília = 08h03 UTC (Brasília é UTC-3 o ano inteiro).
-- A coleta leva perto de 30 minutos; o resumo da manhã sai às 06h28 e já
-- encontra as novidades no main. Minuto 3, e não 0, para não cair na fila
-- de tudo que o mundo marca na hora cheia.
select cron.schedule('cronograma-coleta-semanal', '3 8 * * 1',
  $$select cron_interno.disparar_coleta()$$);


-- ============================================================
-- Para conferir
-- ============================================================
--   select jobname, schedule, active from cron.job where jobname = 'cronograma-coleta-semanal';
--   select d.status, d.start_time, d.return_message
--     from cron.job_run_details d join cron.job j using (jobid)
--    where j.jobname = 'cronograma-coleta-semanal' order by d.start_time desc limit 5;
--   -- a resposta do GitHub: 204 é "disparado"; 401 é token errado ou vencido
--   select id, status_code, left(content::text, 200) as corpo, created
--     from net._http_response order by created desc limit 10;
--
-- Para desfazer:
--   select cron.unschedule('cronograma-coleta-semanal');
--   drop function if exists cron_interno.disparar_coleta();
