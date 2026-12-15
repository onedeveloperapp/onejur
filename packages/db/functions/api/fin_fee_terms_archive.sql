-- Who decides for the firm takes away terms in force for a cut (FI-041): archived, never deleted; the cases already
-- under them keep their fees, and new ones take the next terms that apply. With the second factor.
create or replace function api.fin_fee_terms_archive(p_terms uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure', false);
begin
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update fin.fee_terms set archived_at = now() where id = p_terms and org_id = firm and archived_at is null;
  if not found then
    raise exception 'terms_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('fin.fee_terms_archived', firm, 'fee_terms', p_terms::text, '{}'::jsonb);
end
$$;
