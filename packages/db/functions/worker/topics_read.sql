-- What OneJur read of an area (parity MK-040; mkt.topics_read), kept in the transaction that ends the job. p_outcome:
-- read (p_output {temas, conversas, mensagens}, the subjects as the rule conteudo-v1 kept them: each becomes an idea,
-- or adds to its idea when asked again, a piece already in the week keeping its words; a subject published or taken
-- out in the last 90 days waits), empty (nothing asked and no doubt in the script: no AI), held (the AI is not
-- available to the firm now: asked again a day later, no try spent) or failed (the AI never answered: said on the
-- board). A reading read or empty lets OneJur plan the firm's weeks again. The subjects become ideas only of an area
-- the firm's Conteúdo writes about (private.content_areas), once it is set up: the Site reads the questions of every
-- area for its articles (site.weekly), and a firm with the Site alone gets no idea for it. Answers what it did.
create or replace function worker.topics_read(p_reading uuid, p_output jsonb, p_outcome text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r mkt.asked_topics;
  theme jsonb;
  v_title text;
  v_key text;
  v_count int;
  v_examples jsonb;
  v_existing uuid;
  v_kept jsonb := '[]'::jsonb;
  v_num text;
  v_pieces boolean;
begin
  if p_outcome not in ('read', 'empty', 'held', 'failed') then
    raise exception 'outcome_invalid' using errcode = '22023';
  end if;
  select * into r from mkt.asked_topics t where t.id = p_reading for update;
  if not found then
    return 'gone';
  end if;
  if r.state <> 'due' then
    return 'done';
  end if;
  if p_outcome = 'held' then
    update mkt.asked_topics set asked_at = now(), updated_at = now() where id = r.id;
    return 'held';
  end if;
  if p_outcome = 'failed' then
    update mkt.asked_topics set state = 'failed', asked_at = now(), updated_at = now() where id = r.id;
    return 'failed';
  end if;
  if p_outcome = 'read' and (p_output is null or jsonb_typeof(p_output -> 'temas') is distinct from 'array') then
    raise exception 'output_invalid' using errcode = '22023';
  end if;
  v_pieces := exists (select 1 from mkt.settings s where s.org_id = r.org_id and s.content_since is not null)
    and exists (select 1 from private.content_areas(r.org_id) a where a.area_id = r.area_id);
  if p_outcome = 'read' then
    for theme in select e.value from jsonb_array_elements(p_output -> 'temas') e limit 15 loop
      continue when jsonb_typeof(theme) <> 'object';
      v_title := btrim(coalesce(theme ->> 'titulo', ''));
      v_key := coalesce(theme ->> 'chave', '');
      v_num := coalesce(theme ->> 'perguntas', '');
      v_count := case when v_num ~ '^[0-9]{1,5}$' then v_num::int else 0 end;
      continue when char_length(v_title) not between 3 and 140 or v_title ~ '[[:cntrl:]—–!]'
                 or v_key !~ '^[a-z0-9-]{2,80}$';
      v_examples := case when jsonb_typeof(theme -> 'exemplos') = 'array'
                           and jsonb_array_length(theme -> 'exemplos') <= 3
                           and octet_length((theme -> 'exemplos')::text) <= 1200
                         then theme -> 'exemplos' else '[]'::jsonb end;
      v_existing := null;
      if not v_pieces then
        v_kept := v_kept || jsonb_build_array(jsonb_build_object('titulo', v_title, 'chave', v_key,
          'perguntas', v_count, 'exemplos', v_examples, 'de', coalesce(theme ->> 'de', 'atendimento')));
        continue;
      end if;
      if coalesce(theme ->> 'ideia', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        select p.id into v_existing from mkt.content_pieces p
        where p.id = (theme ->> 'ideia')::uuid and p.org_id = r.org_id and p.area_id = r.area_id
          and p.status not in ('publicado', 'fora');
      end if;
      if v_existing is null then
        select p.id into v_existing from mkt.content_pieces p
        where p.org_id = r.org_id and p.area_id = r.area_id and p.topic_key = v_key
          and p.status not in ('publicado', 'fora');
      end if;
      if v_existing is not null then
        update mkt.content_pieces p
        set asked = v_count, asked_from = r.period_from, asked_to = r.period_to,
            examples = case when jsonb_array_length(v_examples) > 0 then v_examples else p.examples end,
            reading_id = r.id, title = case when p.status = 'ideia' then v_title else p.title end, updated_at = now()
        where p.id = v_existing;
      elsif exists (select 1 from mkt.content_pieces p
                    where p.org_id = r.org_id and p.area_id = r.area_id and p.topic_key = v_key
                      and coalesce(p.published_at, p.removed_at) >= now() - interval '90 days') then
        continue;
      else
        insert into mkt.content_pieces (org_id, area_id, status, origin, title, topic_key, asked, asked_from, asked_to,
                                        examples, reading_id)
        values (r.org_id, r.area_id, 'ideia',
                case when theme ->> 'de' = 'roteiro' and v_count = 0 then 'roteiro' else 'atendimento' end,
                v_title, v_key, v_count, r.period_from, r.period_to, v_examples, r.id)
        on conflict do nothing;
      end if;
      v_kept := v_kept || jsonb_build_array(jsonb_build_object('titulo', v_title, 'chave', v_key,
        'perguntas', v_count, 'exemplos', v_examples, 'de', coalesce(theme ->> 'de', 'atendimento')));
    end loop;
  end if;
  update mkt.asked_topics
  set state = case when p_outcome = 'read' then 'done' else 'empty' end, topics = jsonb_array_length(v_kept),
      subjects = v_kept,
      conversations = case when coalesce(p_output ->> 'conversas', '') ~ '^[0-9]{1,6}$'
                           then (p_output ->> 'conversas')::int else 0 end,
      messages = case when coalesce(p_output ->> 'mensagens', '') ~ '^[0-9]{1,6}$'
                      then (p_output ->> 'mensagens')::int else 0 end,
      read_at = now(), asked_at = now(), updated_at = now()
  where id = r.id;
  if p_outcome = 'read' then
    perform private.record_work('mkt.topics_read', r.org_id, null, 'asked_topics', r.id::text);
  end if;
  perform private.content_plan_soon(r.org_id);
  return p_outcome;
end
$$;
