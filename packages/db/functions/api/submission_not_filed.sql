-- A filing whose answer OneJur could not read (unknown): its lawyer looked in the court's system and says it never got
-- there (parity TB-094). It is let go, and its package is ready again. Where it did get there, the lawyer keeps the
-- court's receipt on the case instead (api.filing_receipt).
create or replace function api.submission_not_filed(p_submission uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
  s filing.submissions;
begin
  update filing.submissions set state = 'released', ended_at = now(), updated_at = now()
  where id = p_submission and org_id = firm and state = 'unknown'
  returning * into s;
  if s.id is null then
    raise exception 'submission_not_unknown' using errcode = '22023';
  end if;
  perform private.enqueue('filing.package_check', s.package_id::text, firm);
  perform private.record_audit('filing.submission_not_filed', firm, 'submission', s.id::text, '{}'::jsonb);
end
$$;
