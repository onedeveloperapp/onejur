-- OneJur proposes the channel of a cost of marketing as soon as it is written (parity MK-037; mkt.cost_channel_propose):
-- a bill or an entry that is a cost of marketing when its transaction ends (private.marketing_cost), with no channel nor
-- proposal yet and not left to a person, enqueues the proposal in the transaction that wrote it, whichever command of
-- the books wrote it. Run at the end of the transaction, so an entry that pays a bill (the payment is written after
-- it) is never taken for a cost of its own.
create or replace function private.cost_channel_enqueue() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_kind text := case tg_table_name when 'bills' then 'bill' else 'entry' end;
  v_org uuid;
begin
  select c.org_id into v_org from private.marketing_cost(v_kind, new.id) c;
  if v_org is not null and not exists (
       select 1 from mkt.cost_channels x
       where ((v_kind = 'bill' and x.bill_id = new.id) or (v_kind = 'entry' and x.entry_id = new.id))
         and (x.channel is not null or x.proposed_channel is not null or x.ai_failed_at is not null)) then
    perform private.enqueue('mkt.cost_channel_propose', v_kind || ':' || new.id::text, v_org);
  end if;
  return null;
end
$$;
