-- Who manages the firm's account chooses the theme of the firm's arts (parity MK-052): claro, escuro, or the firm's
-- colour as the ground (marca, drawn only where words read on it; OneJur picks by contrast otherwise), or gives the
-- choice back to OneJur (null). It holds for the arts asked after it; the piece in front of the person (p_piece), not
-- yet approved, is drawn again with it. On the record with the theme. Returns set or unchanged.
create or replace function api.content_art_theme_save(p_theme text, p_piece uuid default null) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.content_actor();
  v_role core.firm_role := private.firm_role();
  v_theme text := nullif(btrim(coalesce(p_theme, '')), '');
  s mkt.settings;
  p mkt.content_pieces;
begin
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_theme is not null and v_theme not in ('claro', 'escuro', 'marca') then
    raise exception 'theme_invalid' using errcode = '22023';
  end if;
  select * into s from mkt.settings x where x.org_id = firm for update;
  if not found or s.content_since is null then
    raise exception 'content_not_set' using errcode = '22023';
  end if;
  if s.art_theme is not distinct from v_theme then
    return 'unchanged';
  end if;
  update mkt.settings set art_theme = v_theme, updated_by = auth.uid(), updated_at = now() where org_id = firm;
  perform private.record_audit('mkt.content_art_theme_saved', firm, 'firm', firm::text,
    jsonb_build_object('theme', coalesce(v_theme, 'auto')));
  if p_piece is not null then
    select * into p from mkt.content_pieces x where x.id = p_piece and x.org_id = firm for update;
    if found and p.status in ('produzindo', 'em_validacao') and p.art_state is distinct from 'sem_arte'
       and p.work is null then
      perform private.art_ask(p.id, auth.uid());
    end if;
  end if;
  return 'set';
end
$$;
