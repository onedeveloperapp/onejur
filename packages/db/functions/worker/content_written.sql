-- What OneJur wrote of a piece (parity MK-042 to MK-044; mkt.content_write, mkt.content_rewrite), already checked by
-- the OAB's rule, measured against the art and read by the AI, kept in the transaction that ends the job, only for the
-- work it was asked (p_work_at; a new request since is written again). p_output {formato, gancho, tipo_gancho,
-- legenda, slides, check}, as the rule conteudo-v1 kept it; null when the AI never wrote it: the piece says so and the
-- hourly net asks again six hours later. A writing goes to its art (and from it to the lawyer) when its day is five days
-- away or less, else waits for that day (mkt.art_ask); a shortening the art asked, and a rewriting of a piece that had
-- gone to its art, go to the art again at once. A piece a person asked for in a format keeps it (MK-082). On OneJur's
-- ledger. Answers what it did.
create or replace function worker.content_written(p_piece uuid, p_work_at timestamptz, p_output jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p mkt.content_pieces;
  v_format text := p_output ->> 'formato';
  v_hook text := btrim(coalesce(p_output ->> 'gancho', ''));
  v_caption text := btrim(coalesce(p_output ->> 'legenda', ''));
  v_slides jsonb := p_output -> 'slides';
  v_check jsonb := p_output -> 'check';
  v_today date := private.brasilia_today();
begin
  select * into p from mkt.content_pieces x where x.id = p_piece for update;
  if not found then
    return 'gone';
  end if;
  if p.work is null or p.work_at is distinct from p_work_at or p.status not in ('em_fila', 'produzindo') then
    return 'stale';
  end if;
  if p_output is null then
    update mkt.content_pieces set work_failed_at = now(), updated_at = now() where id = p.id;
    return 'failed';
  end if;
  if v_format is null or v_format not in ('post', 'carrossel', 'story')
     or (p.network = 'linkedin' and v_format = 'story')
     or (p.format_asked is not null and v_format <> p.format_asked)
     or char_length(v_hook) not between 3 and 220 or char_length(v_caption) not between 10 and 2200
     or v_hook ~ '[—–!]' or v_caption ~ '[—–!]'
     or jsonb_typeof(v_slides) is distinct from 'array' or jsonb_array_length(v_slides) not between 1 and 10
     or octet_length(v_slides::text) > 16000
     or exists (select 1 from jsonb_array_elements(v_slides) x
                where jsonb_typeof(x.value) <> 'object'
                   or coalesce(x.value ->> 'role', '') not in ('gancho', 'ponto', 'chamada')
                   or x.value::text ~ '[—–!]')
     or jsonb_typeof(v_check) is distinct from 'object' or jsonb_typeof(v_check -> 'findings') is distinct from 'array'
     or coalesce(v_check ->> 'version', '') = '' or octet_length(v_check::text) > 16000 then
    raise exception 'output_invalid' using errcode = '22023';
  end if;
  update mkt.content_pieces
  set hook = v_hook, hook_type = left(nullif(btrim(coalesce(p_output ->> 'tipo_gancho', '')), ''), 40),
      caption = v_caption, slides = v_slides, format = v_format,
      ratio = case when v_format = 'story' then '9:16' when network = 'linkedin' then '1:1' else '4:5' end,
      check_result = v_check, checked_at = now(), written_at = coalesce(written_at, now()),
      shortened_at = case when p.work = 'shorten' then now() else shortened_at end,
      work = null, work_at = null, work_failed_at = null,
      change_note = case when p.work = 'rewrite' then null else change_note end, shorten = null, updated_at = now()
  where id = p.id;
  perform private.record_work(case when p.work = 'shorten' then 'mkt.pauta_shortened' else 'mkt.pauta_written' end,
    p.org_id, null, 'content_piece', p.id::text);
  if p.status = 'produzindo' or (p.work = 'rewrite' and p.art_state is not null)
     or p.planned_on - 5 <= v_today then
    return coalesce(private.art_ask(p.id, null), 'gone');
  end if;
  perform private.enqueue('mkt.art_ask', p.id::text, p.org_id, '{}'::jsonb,
    private.brasilia_start(p.planned_on - 5) + interval '6 hours');
  return 'em_fila';
end
$$;
