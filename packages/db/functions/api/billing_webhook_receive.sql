-- The provider's webhook, kept by the app's server role once its token was checked (parity ID-050; docs/PLANO.md
-- 4.5): the event as @onejur/billing reads it, once by its id, and billing.event enqueued in the same transaction; an
-- event OneJur does not act on is kept as done. Returns kept or duplicate, both answered 200 to the provider.
create or replace function api.billing_webhook_receive(
  p_provider text,
  p_event_id text,
  p_event text,
  p_kind text,
  p_data jsonb
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id bigint;
begin
  insert into billing.webhook_inbox (provider, event_id, event, kind, data, done_at, outcome)
  values (p_provider, p_event_id, p_event, p_kind, coalesce(p_data, '{}'::jsonb),
          case when p_kind = 'ignored' then now() end, case when p_kind = 'ignored' then 'ignored' end)
  on conflict (provider, event_id) do nothing
  returning id into v_id;
  if v_id is null then
    return 'duplicate';
  end if;
  if p_kind <> 'ignored' then
    perform private.enqueue('billing.event', v_id::text);
  end if;
  return 'kept';
end
$$;
