-- The night's summary written, or why not (parity TR-002): at most four paragraphs of up to 400 letters each, kept
-- with the numbers they were written around. Only one still asked.
create or replace function worker.night_summary_saved(p_id uuid, p_numbers jsonb, p_paragraphs jsonb, p_run uuid,
  p_failure text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_paragraphs jsonb;
begin
  select jsonb_agg(left(btrim(x), 400)) into v_paragraphs
  from (select x from jsonb_array_elements_text(case when jsonb_typeof(p_paragraphs) = 'array' then p_paragraphs
                                                     else '[]'::jsonb end) x
        where char_length(btrim(x)) > 0 limit 4) y(x);
  if p_failure is null and v_paragraphs is not null then
    update work.night_summaries set state = 'written', paragraphs = v_paragraphs, numbers = p_numbers, run_id = p_run,
      written_at = now()
    where id = p_id and state = 'asked';
    return case when found then 'written' else 'not_due' end;
  end if;
  update work.night_summaries
  set state = 'failed', failure = case when coalesce(p_failure, '') ~ '^[a-z_]{2,40}$' then p_failure else 'not_written' end,
      numbers = p_numbers, run_id = p_run
  where id = p_id and state = 'asked';
  return case when found then 'failed' else 'not_due' end;
end
$$;
