-- The welcome to a person who founded a firm or joined one (parity ID-013): a line in their bell and an e-mail, each
-- once per person, whatever firm they join later. Called inside the act itself, after the firm is in the transaction.
create or replace function private.welcome(p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  notice bigint;
begin
  perform private.notify(uid, p_org, 'core.welcome', 'identidade.bell.welcome', 'welcome:' || uid::text, '{}'::jsonb,
    '/inicio');
  notice := private.notice_reserve('core.welcome', p_org, 'email', 'person', uid::text, uid::text);
  if notice is not null then
    perform private.enqueue('ops.email_send', notice::text, p_org);
  end if;
end
$$;
