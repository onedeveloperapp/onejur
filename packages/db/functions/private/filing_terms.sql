-- The filing terms in force (parity TB-087): the firm's (protocolo-escritorio) and the lawyer's (protocolo-advogado),
-- each its latest version not retired, or null while none is published. The screens that turn an automated way on fold
-- it beside the risk the person reads, and the choice keeps its version.
create or replace function private.filing_terms() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'firm', (select jsonb_build_object('version', t.version, 'title', t.title, 'body', t.body)
             from core.consent_terms t where t.key = 'protocolo-escritorio' and t.retired_at is null
             order by t.version desc limit 1),
    'lawyer', (select jsonb_build_object('version', t.version, 'title', t.title, 'body', t.body)
               from core.consent_terms t where t.key = 'protocolo-advogado' and t.retired_at is null
               order by t.version desc limit 1))
$$;
