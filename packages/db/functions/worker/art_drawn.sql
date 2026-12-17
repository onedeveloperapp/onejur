-- What came of drawing a piece's art (parity MK-050, MK-051; mkt.art_draw), applied in the transaction that ends the
-- job, after each file's own measure (worker.file_measured), only while the version is still the piece's (asked and
-- not drawn, the piece waiting for it); a drawing that ends after the piece moved on is stale, and the files it made
-- (p_made) go back. p_result {outcome, theme, files [{slide, file_id, width, height, bytes, hash}], pdf, zip,
-- over [{index, reason, code}], problem}:
-- * pronta: one JPEG per slide (a carousel's PDF and ZIP beside them), each a stored file of the firm of the purpose
--   content_art; the versions before it give their place (substituida), and the files no version keeps go back. On
--   OneJur's ledger; the piece goes to the lawyer with its art.
-- * nao_coube: the slides that did not fit, and why. OneJur shortens the texts and draws again, three rounds
--   (ref.settings content_arts rounds); then the piece goes to the lawyer with what did not fit.
-- * falhou: OneJur could not draw it (why); the piece goes to the lawyer with its texts.
-- Answers what it did.
create or replace function worker.art_drawn(p_art uuid, p_result jsonb, p_made uuid[]) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a mkt.content_arts;
  p mkt.content_pieces;
  v_outcome text := p_result ->> 'outcome';
  v_theme text := p_result ->> 'theme';
  v_rounds int := greatest(0, coalesce(((select s.value from ref.settings s where s.key = 'content_arts')
                                        ->> 'rounds')::int, 3));
  v_total int;
  v_files jsonb := coalesce(p_result -> 'files', '[]'::jsonb);
  v_over jsonb := coalesce(p_result -> 'over', '[]'::jsonb);
  v_pdf uuid := nullif(p_result ->> 'pdf', '')::uuid;
  v_zip uuid := nullif(p_result ->> 'zip', '')::uuid;
  v_old uuid[];
  v_gone uuid[];
  v_kept uuid[];
begin
  select * into a from mkt.content_arts x where x.id = p_art for update;
  if not found then
    perform private.art_take_back(p_made);
    return 'gone';
  end if;
  select * into p from mkt.content_pieces x where x.id = a.piece_id for update;
  if a.state <> 'pedida' or p.status <> 'produzindo' or p.art_version is distinct from a.version then
    perform private.art_take_back(p_made);
    return 'stale';
  end if;
  v_total := jsonb_array_length(a.slides);
  if v_theme is not null and v_theme not in ('claro', 'escuro', 'marca') then
    raise exception 'result_invalid' using errcode = '22023';
  end if;

  if v_outcome = 'pronta' then
    if v_theme is null or jsonb_typeof(v_files) <> 'array' or jsonb_array_length(v_files) <> v_total
       or (select count(distinct (x ->> 'slide')::int) from jsonb_array_elements(v_files) x
           where (x ->> 'slide')::int between 1 and v_total) <> v_total
       or exists (select 1 from jsonb_array_elements(v_files) x
                  where not exists (select 1 from docs.files f
                                    where f.id = (x ->> 'file_id')::uuid and f.org_id = a.org_id
                                      and f.purpose = 'content_art' and f.state = 'stored'
                                      and f.mime = 'image/jpeg'))
       or ((a.format = 'carrossel' and v_total > 1) <> (v_pdf is not null and v_zip is not null))
       or (v_pdf is not null and not exists (select 1 from docs.files f where f.id = v_pdf and f.org_id = a.org_id
                                             and f.purpose = 'content_art' and f.state = 'stored'
                                             and f.mime = 'application/pdf'))
       or (v_zip is not null and not exists (select 1 from docs.files f where f.id = v_zip and f.org_id = a.org_id
                                             and f.purpose = 'content_art' and f.state = 'stored'
                                             and f.mime = 'application/zip')) then
      raise exception 'result_invalid' using errcode = '22023';
    end if;
    insert into mkt.content_art_files (art_id, org_id, slide, file_id, width, height, bytes, hash)
    select a.id, a.org_id, x.slide, x.file_id, x.width, x.height, x.bytes, x.hash
    from jsonb_to_recordset(v_files) as x(slide smallint, file_id uuid, width int, height int, bytes bigint, hash text);
    update mkt.content_arts
    set state = 'pronta', theme = v_theme, drawn_at = now(), pdf_file_id = v_pdf, zip_file_id = v_zip,
        slides_over = '[]'::jsonb, problem = null, updated_at = now()
    where id = a.id;

    -- The versions before it give their place; what none keeps goes back.
    select array_agg(b.id) into v_old
    from mkt.content_arts b where b.piece_id = a.piece_id and b.id <> a.id and b.state <> 'substituida';
    select array_agg(x.file_id) into v_kept from mkt.content_art_files x where x.art_id = a.id;
    v_kept := coalesce(v_kept, '{}') || array_remove(array[v_pdf, v_zip], null);
    select array_agg(distinct f) into v_gone
    from (select x.file_id as f from mkt.content_art_files x where x.art_id = any (coalesce(v_old, '{}'))
          union all select b.pdf_file_id from mkt.content_arts b where b.id = any (coalesce(v_old, '{}'))
          union all select b.zip_file_id from mkt.content_arts b where b.id = any (coalesce(v_old, '{}'))
          union all select m from unnest(coalesce(p_made, '{}')) m) g
    where f is not null and not (f = any (v_kept));
    delete from mkt.content_art_files where art_id = any (coalesce(v_old, '{}'));
    update mkt.content_arts set state = 'substituida', pdf_file_id = null, zip_file_id = null, updated_at = now()
    where id = any (coalesce(v_old, '{}'));
    perform private.art_take_back(v_gone);

    perform private.record_work('mkt.art_drawn', a.org_id, null, 'content_piece', a.piece_id::text);
    update mkt.content_pieces set art_state = 'pronta', updated_at = now() where id = p.id;
    perform private.content_validate(p.id);
    return 'pronta';
  end if;

  perform private.art_take_back(p_made);
  if v_outcome = 'nao_coube' then
    if jsonb_typeof(v_over) <> 'array' or jsonb_array_length(v_over) = 0 or octet_length(v_over::text) > 4000
       or exists (select 1 from jsonb_array_elements(v_over) x
                  where coalesce((x ->> 'index')::int, 0) not between 1 and v_total
                     or coalesce(x ->> 'reason', '') not in ('titulo_linhas', 'letra_pequena', 'fora_da_margem',
                                                             'canto_do_feed', 'texto_barrado')) then
      raise exception 'result_invalid' using errcode = '22023';
    end if;
    update mkt.content_arts set state = 'nao_coube', theme = v_theme, slides_over = v_over, updated_at = now()
    where id = a.id;
    if p.art_rounds < v_rounds then
      update mkt.content_pieces
      set art_state = 'nao_coube', art_rounds = art_rounds + 1, work = 'shorten', work_at = now(),
          work_failed_at = null, shorten = v_over, updated_at = now()
      where id = p.id;
      perform private.enqueue('mkt.content_rewrite', p.id::text, p.org_id);
      perform private.content_attention(p.org_id);
      return 'shorten';
    end if;
    update mkt.content_pieces set art_state = 'nao_coube', updated_at = now() where id = p.id;
    perform private.content_validate(p.id);
    return 'nao_coube';
  end if;

  if v_outcome = 'falhou' then
    if coalesce(p_result ->> 'problem', '') not in ('renderer', 'store', 'too_large', 'invalid') then
      raise exception 'result_invalid' using errcode = '22023';
    end if;
    update mkt.content_arts set state = 'falhou', problem = p_result ->> 'problem', updated_at = now()
    where id = a.id;
    update mkt.content_pieces set art_state = 'falhou', updated_at = now() where id = p.id;
    perform private.content_validate(p.id);
    return 'falhou';
  end if;
  raise exception 'result_invalid' using errcode = '22023';
end
$$;
