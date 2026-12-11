-- The operator writes a notice to every firm, or corrects one that was not withdrawn (parity OP-027): a title of 3 to
-- 80 characters, a text of up to 400, how serious it is, a page of OneJur or an https address to open, when it starts
-- (none: now) and ends (none: until withdrawn). A correction shows it again to nobody who set it aside. Audited.
create or replace function admin.save_announcement(
  p_announcement uuid,
  p_title text,
  p_body text,
  p_level text,
  p_link text,
  p_starts timestamptz,
  p_ends timestamptz
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
  v_old msg.announcements;
  v_starts timestamptz;
  v_id uuid := p_announcement;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(v_title) not between 3 and 80 then
    raise exception 'title_invalid' using errcode = '22023';
  end if;
  if v_body is not null and char_length(v_body) not between 3 and 400 then
    raise exception 'body_invalid' using errcode = '22023';
  end if;
  if p_level is null or p_level not in ('info', 'warning', 'critical') then
    raise exception 'level_invalid' using errcode = '22023';
  end if;
  if v_link is not null and (char_length(v_link) > 300 or v_link !~ '^(/([^/\s][^\s]*)?|https://[^\s]+)$') then
    raise exception 'link_invalid' using errcode = '22023';
  end if;
  if p_announcement is not null then
    select * into v_old from msg.announcements a where a.id = p_announcement for update;
    if v_old.id is null then
      raise exception 'announcement_not_found' using errcode = 'P0002';
    end if;
    if v_old.withdrawn_at is not null then
      raise exception 'announcement_withdrawn' using errcode = '55000';
    end if;
  end if;
  v_starts := coalesce(p_starts, v_old.starts_at, now());
  if p_ends is not null and (p_ends <= v_starts or p_ends <= now()) then
    raise exception 'ends_invalid' using errcode = '22023';
  end if;
  if v_old.id is null then
    insert into msg.announcements (title, body, level, link, starts_at, ends_at, created_by)
    values (v_title, v_body, p_level, v_link, v_starts, p_ends, auth.uid())
    returning id into v_id;
  else
    update msg.announcements a
    set title = v_title, body = v_body, level = p_level, link = v_link, starts_at = v_starts, ends_at = p_ends,
        edited_at = now()
    where a.id = v_old.id;
  end if;
  perform private.record_audit('admin.announcement_saved', null, 'announcement', v_id::text,
    jsonb_build_object('title', v_title, 'level', p_level, 'new', v_old.id is null));
  return v_id;
end
$$;
