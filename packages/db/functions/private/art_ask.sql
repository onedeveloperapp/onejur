-- A written piece asked to be drawn (parity MK-041, MK-050; ONE's 0387): five days before its day (mkt.art_ask), when
-- OneJur wrote it again (shortened what did not fit, rewritten as a person asked), or now, by a person. What is asked
-- is the piece's measure and texts and the firm's brand as they are now (its colour, the theme its manager chose, its
-- logo and name), with their fingerprint: the same asked again is the same version, never a second drawing. A version
-- still waiting with other texts gives its place to the new one; a version drawn stays until the new one is drawn,
-- so a slide that did not change keeps its file. A piece the Artes do not draw (no slides, more than the platform's
-- slides, more than one slide out of a carousel) goes to the lawyer with its texts only (sem_arte). The same texts
-- already drawn go to the lawyer at once; the same texts that did not fit go there too, the shortening spent.
-- Answers the piece's status.
create or replace function private.art_ask(p_piece uuid, p_by uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p mkt.content_pieces;
  v_most int := greatest(1, coalesce(((select s.value from ref.settings s where s.key = 'content_arts')
                                      ->> 'max_slides')::int, 10));
  v_hours int := greatest(1, coalesce(((select s.value from ref.settings s where s.key = 'content_arts')
                                       ->> 'timeout_hours')::int, 48));
  v_color text;
  v_theme text;
  v_logo uuid;
  v_name text;
  v_basis text;
  latest mkt.content_arts;
  v_version int;
  v_art uuid;
begin
  select * into p from mkt.content_pieces x where x.id = p_piece for update;
  if not found then
    return null;
  end if;
  if p.status not in ('em_fila', 'produzindo', 'em_validacao') or p.written_at is null or p.work is not null then
    return p.status;
  end if;
  if p.format is null or p.ratio is null or jsonb_typeof(p.slides) is distinct from 'array'
     or jsonb_array_length(p.slides) = 0 or jsonb_array_length(p.slides) > v_most
     or (p.format <> 'carrossel' and jsonb_array_length(p.slides) > 1) then
    update mkt.content_pieces set art_state = 'sem_arte', updated_at = now() where id = p.id;
    return coalesce(private.content_validate(p.id), p.status);
  end if;

  select b.color, f.id into v_color, v_logo
  from core.firm_brands b
  left join docs.files f on f.id = b.logo_file_id and f.org_id = b.org_id and f.state = 'stored'
  where b.org_id = p.org_id;
  select s.art_theme into v_theme from mkt.settings s where s.org_id = p.org_id;
  select left(btrim(f.name), 200) into v_name from core.firms f where f.id = p.org_id;
  v_basis := md5(concat_ws('|', 'arte-v1', p.format, p.ratio, p.slides::text, coalesce(v_color, ''),
                           coalesce(v_theme, ''), coalesce(v_logo::text, ''), coalesce(v_name, '')));

  select * into latest from mkt.content_arts a
  where a.piece_id = p.id and a.state <> 'substituida'
  order by a.version desc limit 1
  for update;
  if found and latest.basis = v_basis and latest.state in ('pedida', 'pronta', 'nao_coube') then
    if latest.state = 'pedida' then
      update mkt.content_pieces set status = 'produzindo', art_state = 'pedida', art_version = latest.version,
        updated_at = now()
      where id = p.id and (status <> 'produzindo' or art_version is distinct from latest.version);
      perform private.content_attention(p.org_id);
      return 'produzindo';
    end if;
    update mkt.content_pieces set art_state = latest.state, art_version = latest.version, updated_at = now()
    where id = p.id;
    return coalesce(private.content_validate(p.id), p.status);
  end if;
  if found and latest.state = 'pedida' then
    update mkt.content_arts set state = 'substituida', updated_at = now() where id = latest.id;
  end if;

  select coalesce(max(a.version), 0) + 1 into v_version from mkt.content_arts a where a.piece_id = p.id;
  insert into mkt.content_arts (org_id, piece_id, version, format, ratio, title, slides, color, theme_choice,
    logo_file_id, firm_name, basis, asked_by)
  values (p.org_id, p.id, v_version, p.format, p.ratio, p.title, p.slides, v_color, v_theme, v_logo,
    coalesce(nullif(v_name, ''), '-'), v_basis, p_by)
  returning id into v_art;
  update mkt.content_pieces
  set status = 'produzindo', art_state = 'pedida', art_asked_at = now(), art_version = v_version, updated_at = now()
  where id = p.id;
  perform private.enqueue('mkt.art_draw', v_art::text, p.org_id);
  perform private.enqueue('mkt.art_timeout', v_art::text, p.org_id, '{}'::jsonb,
    now() + make_interval(hours => v_hours));
  perform private.content_attention(p.org_id);
  return 'produzindo';
end
$$;
