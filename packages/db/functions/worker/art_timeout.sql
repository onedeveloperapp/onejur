-- An art asked and never drawn (parity MK-041; mkt.art_timeout, at the instant it was asked plus ref.settings
-- content_arts timeout_hours, 48): OneJur gives it up as failed, and the piece goes to the lawyer with its texts.
-- Answers what it did.
create or replace function worker.art_timeout(p_art uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a mkt.content_arts;
  p mkt.content_pieces;
  v_due timestamptz;
begin
  select * into a from mkt.content_arts x where x.id = p_art for update;
  if not found or a.state <> 'pedida' then
    return 'nothing';
  end if;
  v_due := a.asked_at + make_interval(hours => greatest(1, coalesce(((select s.value from ref.settings s
                                                                       where s.key = 'content_arts')
                                                                      ->> 'timeout_hours')::int, 48)));
  if v_due > now() then
    perform private.enqueue('mkt.art_timeout', a.id::text, a.org_id, '{}'::jsonb, v_due);
    return 'not_due';
  end if;
  update mkt.content_arts set state = 'falhou', problem = 'timeout', updated_at = now() where id = a.id;
  select * into p from mkt.content_pieces x where x.id = a.piece_id for update;
  if p.status = 'produzindo' and p.art_version = a.version then
    update mkt.content_pieces set art_state = 'falhou', updated_at = now() where id = p.id;
    perform private.content_validate(p.id);
  end if;
  return 'falhou';
end
$$;
