-- What OneJur reads to write a piece's pauta (parity MK-042, MK-044; mkt.content_write, mkt.content_rewrite): what it
-- owes (write, rewrite as a person asked, shorten what the art did not fit) and since when, the area, the idea with how
-- many asked and the questions summed up, the network and the day, what is written, the person's change, what the
-- art did not fit, the firm's name and whether it has a logo (the art's mark, which the measure lays out), and the
-- profile it approved for its attendance (the voice); for a piece a person asked for (MK-082), the words asked and the
-- format chosen, which every writing keeps. Null when nothing is owed.
create or replace function worker.content_write_target(p_piece uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', p.org_id,
    'work', p.work,
    'work_at', p.work_at,
    'area', (select a.name from core.firm_areas a where a.id = p.area_id),
    'title', p.title,
    'asked', p.asked,
    'examples', p.examples,
    'network', p.network,
    'format', p.format,
    'request', p.request,
    'format_asked', p.format_asked,
    'planned_on', p.planned_on,
    'hook', p.hook,
    'caption', p.caption,
    'slides', p.slides,
    'change_note', p.change_note,
    'shorten', p.shorten,
    'firm', (select f.name from core.firms f where f.id = p.org_id),
    'has_logo', exists (select 1 from core.firm_brands b where b.org_id = p.org_id and b.logo_file_id is not null),
    'profile', (select x.profile from core.firm_personalities x where x.org_id = p.org_id and x.status = 'approved'))
  from mkt.content_pieces p
  where p.id = p_piece and p.work is not null and p.status in ('em_fila', 'produzindo')
$$;
