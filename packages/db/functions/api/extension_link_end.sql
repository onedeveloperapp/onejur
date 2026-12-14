-- A link of an extension ends at once (parity TB-098): by its lawyer, a sócio or who manages the firm. Its token opens
-- nothing more.
create or replace function api.extension_link_end(p_link uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_reader();
  e filing.extension_links;
begin
  select * into e from filing.extension_links x where x.id = p_link and x.org_id = firm and x.ended_at is null for update;
  if not found or (e.user_id <> auth.uid() and not private.decides()) then
    raise exception 'link_not_found' using errcode = 'P0002';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_required' using errcode = '42501';
  end if;
  update filing.extension_links set ended_at = now(), ended_by = auth.uid(), code_hash = null,
    end_reason = case when e.user_id = auth.uid() then 'by_lawyer' else 'by_firm' end
  where id = e.id;
  perform private.record_audit('filing.extension_ended', firm, 'extension', e.id::text, '{}'::jsonb);
end
$$;
