-- Who decides for the firm accepts, for the firm, the marketing term in force (parity MK-030; LGPD and Provimento
-- 205/2021: the firm, as the data's controller, takes on the use of its people's data in marketing), by the version
-- they read: a version that left force while they read is refused (term_changed), so the page shows the new one. At
-- aal2, never in a support visit; the operator never accepts for a firm. On the record with the version. Answers what
-- changed.
create or replace function api.marketing_term_accept(p_term uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_term core.consent_terms;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_term from core.consent_terms t
  where t.key = 'marketing-escritorio' and t.retired_at is null;
  if v_term.id is null or v_term.id is distinct from p_term then
    raise exception 'term_changed' using errcode = '22023';
  end if;
  insert into core.firm_term_acceptances (org_id, term_id, accepted_by)
  values (firm, v_term.id, auth.uid())
  on conflict (org_id, term_id) do nothing;
  if not found then
    return 'unchanged';
  end if;
  perform private.record_audit('core.firm_term_accepted', firm, 'consent_term', v_term.key,
    jsonb_build_object('version', v_term.version));
  return 'accepted';
end
$$;
