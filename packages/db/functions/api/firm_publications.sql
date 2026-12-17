-- The publications of the firm (parity TB-031): what nobody triaged, oldest first; what owes an acknowledgement; the
-- deadline publications that opened no deadline (what the reader triaged a moment ago stays where they triaged it); the triaged and the cancelled, newest first; a search by the
-- lawsuit's number from seven digits. With the counts of each view (the triaged too, so every view says how many it
-- holds) and where the reading of each registration stands.
create or replace function api.firm_publications(p_view text default 'triar', p_search text default null,
  p_limit int default 50)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.court_reader();
  v_digits text := regexp_replace(coalesce(p_search, ''), '[^0-9]', '', 'g');
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 200);
begin
  if firm is null then
    return null;
  end if;
  if char_length(v_digits) < 7 then
    v_digits := null;
  end if;
  return jsonb_build_object(
    'view', p_view,
    'counts', (select jsonb_build_object(
      'triar', count(*) filter (where p.category is null and p.read_status not in ('waiting', 'reading')),
      'lendo', count(*) filter (where p.read_status in ('waiting', 'reading')),
      'ciencia', count(*) filter (where p.ack_owed),
      'ciencia_minha', count(*) filter (where p.ack_owed and p.ack_user = auth.uid()),
      'sem_prazo', (select count(*) from private.attention_publication_no_deadline() a where a.org_id = firm),
      'triadas', count(*) filter (where p.category is not null and p.active),
      'canceladas', count(*) filter (where not p.active))
      from lawsuits.publications p where p.org_id = firm),
    'items', coalesce((
      select jsonb_agg(private.publication_row(p) order by
               case when p_view in ('triar', 'ciencia', 'sem_prazo') then p.available_on end asc,
               p.available_on desc, p.captured_at)
      from (
        select x.* from lawsuits.publications x
        where x.org_id = firm
          and (v_digits is null or x.cnj like '%' || v_digits || '%')
          and case coalesce(p_view, 'triar')
                when 'triar' then v_digits is not null or (x.category is null and x.read_status not in ('waiting', 'reading'))
                  -- What the reader triaged a moment ago stays on the list, said triaged, until they ask for more.
                  or (x.triaged_user = auth.uid() and x.triaged_at > now() - interval '15 minutes')
                when 'lendo' then x.read_status in ('waiting', 'reading')
                when 'ciencia' then x.ack_owed
                  -- What the reader acknowledged a moment ago stays, said done, until they ask for more.
                  or (x.acked_by = auth.uid() and x.acked_at > now() - interval '15 minutes')
                when 'sem_prazo' then exists (select 1 from private.attention_publication_no_deadline() a
                                              where a.org_id = firm and a.subject_id = x.id::text)
                when 'triadas' then x.category is not null and x.active
                when 'canceladas' then not x.active
                else true end
        order by case when p_view in ('triar', 'ciencia', 'sem_prazo') then x.available_on end asc,
                 x.available_on desc, x.captured_at
        limit v_limit) p), '[]'::jsonb),
    'reading', coalesce((
      select jsonb_agg(jsonb_build_object('registration', r.registration_id, 'uf', b.uf, 'number', b.number,
                                          'person', pr.display_name, 'through', r.through, 'last_at', r.last_at,
                                          'last_code', r.last_code, 'failed', r.failed_at is not null,
                                          'left_out', r.left_out, 'next_at', r.next_at)
                       order by pr.display_name, b.uf)
      from lawsuits.djen_reads r
      join core.bar_registrations b on b.id = r.registration_id
      join core.profiles pr on pr.id = b.user_id
      where r.org_id = firm), '[]'::jsonb),
    'can_triage', private.firm_function() in ('socio', 'advogado', 'controladoria')
                  and current_setting('app.visit', true) is distinct from 'on');
end
$$;
