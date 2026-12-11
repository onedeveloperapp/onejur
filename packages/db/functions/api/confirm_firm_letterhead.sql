-- Who manages the firm account saw the page of example written on the paper OneJur copied, and confirms it (parity
-- ID-033): from then on OneJur writes on it. Only a paper that is ready can be confirmed (paper_not_ready while it is
-- being copied, or when OneJur could not). The line core.letterhead_confirm leaves. Never in a support visit; on the
-- record. Returns confirmed or unchanged.
create or replace function api.confirm_firm_letterhead() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_role core.firm_role := private.firm_role();
  l core.firm_letterheads;
begin
  if auth.uid() is null or v_firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into l from core.firm_letterheads x where x.org_id = v_firm for update;
  if not found then
    raise exception 'no_letterhead' using errcode = 'P0002';
  end if;
  if l.state <> 'ready' then
    raise exception 'paper_not_ready' using errcode = '22023';
  end if;
  if l.confirmed_at is not null then
    return 'unchanged';
  end if;
  update core.firm_letterheads set confirmed_at = now(), confirmed_by = auth.uid(), updated_at = now()
  where org_id = v_firm;
  perform private.attention_close('core.letterhead_confirm', v_firm, 'letterhead', v_firm::text);
  perform private.record_audit('core.letterhead_confirmed', v_firm, 'firm', v_firm::text,
    jsonb_build_object('paper', l.paper_file_id));
  return 'confirmed';
end
$$;
