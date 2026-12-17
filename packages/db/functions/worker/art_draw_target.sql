-- What OneJur draws of a piece's art (parity MK-050; mkt.art_draw): the version asked, while it is still the piece's
-- (asked and not drawn, the piece waiting for it), with what was asked as it was, where the firm's logo is, and the
-- slides of the version drawn before, by their fingerprint, so a slide that did not change keeps its file. Null when
-- nothing is to be drawn.
create or replace function worker.art_draw_target(p_art uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', a.org_id,
    'piece_id', a.piece_id,
    'version', a.version,
    'format', a.format,
    'ratio', a.ratio,
    'title', a.title,
    'slides', a.slides,
    'color', a.color,
    'theme_choice', a.theme_choice,
    'firm_name', a.firm_name,
    'logo', (select jsonb_build_object('file_id', f.id, 'path', f.path, 'mime', f.mime)
             from docs.files f where f.id = a.logo_file_id and f.org_id = a.org_id and f.state = 'stored'),
    'previous', coalesce((
      select jsonb_agg(jsonb_build_object('slide', x.slide, 'file_id', x.file_id, 'path', f.path,
               'width', x.width, 'height', x.height, 'bytes', x.bytes, 'hash', x.hash) order by x.slide)
      from mkt.content_art_files x
      join docs.files f on f.id = x.file_id and f.org_id = x.org_id and f.state = 'stored'
      where x.art_id = (select b.id from mkt.content_arts b
                        where b.piece_id = a.piece_id and b.state = 'pronta' and b.id <> a.id
                        order by b.version desc limit 1)), '[]'::jsonb))
  from mkt.content_arts a
  join mkt.content_pieces p on p.id = a.piece_id
  where a.id = p_art and a.state = 'pedida' and p.status = 'produzindo' and p.art_version = a.version
$$;
