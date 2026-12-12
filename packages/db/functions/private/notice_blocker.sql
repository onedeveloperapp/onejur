-- Why a process notice cannot go to a phone of a firm now, or null when it can (parity AT-058; D55): the person has no
-- WhatsApp (no_phone), wrote SAIR (stopped), the firm has no WhatsApp connected (no_number); out of the 24 hours the
-- client's last message opened, a notice goes only as a template of the official API, which needs the Meta app
-- (template_missing), or through WhatsApp Web when the firm accepted its risk (risk_not_accepted until it does). The
-- simulator stands for WhatsApp Web, which has no templates either.
create or replace function private.notice_blocker(p_org uuid, p_wa text) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when p_wa is null then 'no_phone'
    when exists (select 1 from msg.stops s where s.org_id = p_org and s.wa_id = p_wa) then 'stopped'
    when n.id is null then 'no_number'
    when exists (select 1 from msg.conversations c where c.number_id = n.id and c.wa_id = p_wa
                 and c.last_inbound_at > now() - interval '24 hours') then null
    when n.provider = 'meta' then 'template_missing'
    when not exists (select 1 from msg.web_risks w where w.org_id = p_org) then 'risk_not_accepted'
    else null
  end
  from (select 1) one
  left join msg.numbers n on n.org_id = p_org and n.state = 'active'
$$;
