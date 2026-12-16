-- The line "canal a confirmar" of a firm (parity MK-037; mkt.canal_a_confirmar), for who enters in the books: open with
-- how many costs of marketing of the last year wait for a person's word, on OneJur's proposal or on a cost OneJur could
-- not read; closed when none waits. What OneJur is still proposing is its own work, never counted here. Called by the
-- commands that change it, in their transaction; the hourly check opens what they missed.
create or replace function private.cost_channel_attention(p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n int;
begin
  select count(*) into n
  from private.marketing_costs(p_org, private.brasilia_today() - 365) m
  where m.channel is null and (m.proposed_channel is not null or m.ai_failed);
  if n > 0 then
    perform private.attention_open('mkt.canal_a_confirmar', p_org, 'firm', p_org::text,
      p_detail => jsonb_build_object('count', n));
  else
    perform private.attention_close('mkt.canal_a_confirmar', p_org, 'firm', p_org::text);
  end if;
end
$$;
