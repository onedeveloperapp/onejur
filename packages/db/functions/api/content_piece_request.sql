-- A person of the firm asks for a piece in their own words (parity MK-082, MK-A08): what it must say, the format (a
-- carousel, a post or a story; null: OneJur chooses by the subject), the network of the firm's, the area (one the
-- Conteúdo reads, or none) and the day, from tomorrow to 60 days ahead, one the firm's week has free (the screen
-- proposes the next free one, by the rule conteudo-v1). The piece goes to the queue with its title, the first words
-- asked, and OneJur writes it now (mkt.content_write), as it writes every piece, then takes it to its art and to a
-- lawyer. Any person of the firm at aal2, never in a support visit, once the Conteúdo is set up. On the record with the
-- format, the network and the day, never the words asked. Answers the piece.
create or replace function api.content_piece_request(p_request text, p_title text, p_format text, p_network text,
                                                    p_area uuid, p_day date) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.content_actor();
  s mkt.settings;
  v_request text := btrim(regexp_replace(coalesce(p_request, ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
  v_title text := btrim(regexp_replace(coalesce(p_title, ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
  v_today date := private.brasilia_today();
  v_id uuid;
begin
  select * into s from mkt.settings x where x.org_id = firm and x.content_since is not null;
  if not found then
    raise exception 'content_not_set' using errcode = '22023';
  end if;
  if char_length(v_request) not between 10 and 1000 then
    raise exception 'asked_invalid' using errcode = '22023';
  end if;
  if char_length(v_title) not between 3 and 140 then
    raise exception 'title_invalid' using errcode = '22023';
  end if;
  if not ((p_network = 'instagram' and s.instagram is not null) or (p_network = 'linkedin' and s.linkedin is not null))
  then
    raise exception 'network_invalid' using errcode = '22023';
  end if;
  if p_format is not null and (p_format not in ('post', 'carrossel', 'story')
                               or (p_format = 'story' and p_network = 'linkedin')) then
    raise exception 'format_invalid' using errcode = '22023';
  end if;
  if p_area is not null and not exists (select 1 from private.content_areas(firm) a where a.area_id = p_area) then
    raise exception 'area_invalid' using errcode = '22023';
  end if;
  if p_day is null or p_day not between v_today + 1 and v_today + 60 then
    raise exception 'day_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from mkt.content_pieces p where p.org_id = firm and p.planned_on = p_day and p.status <> 'fora')
  then
    raise exception 'day_taken' using errcode = '23505';
  end if;
  begin
    insert into mkt.content_pieces (org_id, area_id, status, origin, title, request, requested_by, format_asked,
                                    network, format, ratio, planned_on, work, work_at)
    values (firm, p_area, 'em_fila', 'pessoa', v_title, v_request, auth.uid(), p_format, p_network,
            coalesce(p_format, 'carrossel'),
            case when p_format = 'story' then '9:16' when p_network = 'linkedin' then '1:1' else '4:5' end,
            p_day, 'write', now())
    returning id into v_id;
  exception when unique_violation then
    raise exception 'day_taken' using errcode = '23505';
  end;
  perform private.record_audit('mkt.content_requested', firm, 'content_piece', v_id::text,
    jsonb_build_object('format', p_format, 'network', p_network, 'day', p_day, 'area', p_area));
  perform private.enqueue('mkt.content_write', v_id::text, firm);
  return v_id;
end
$$;
