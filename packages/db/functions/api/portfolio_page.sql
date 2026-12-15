-- A page of one sheet of the whole portfolio somebody began (parity TR-057, TB-060; docs/PLANO.md 4.3: read by a GET
-- under the session, never by an action): only by who began it (the export is their event of the record), within
-- portfolio_export.minutes of it, while they still decide for the firm, at aal2, never in a support visit. The rows
-- come in a fixed order that ends in the row's id, portfolio_export.page_rows at a time from p_offset, with whether
-- more follow, so the pages add up to the sheet. A moment comes on the clock of Brasília ("YYYY-MM-DD HH:MI"), a
-- hearing's day and hour on the clock of its zone, which the row names. The documents are their index, never a file.
-- The sheets: clientes, casos, processos, prazos, audiencias, documentos, and the books' lancamentos and contas, read
-- by the books (private.finance_portfolio_rows, FI-076); a module's join with F13.
create or replace function api.portfolio_page(p_export bigint, p_sheet text, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  knobs jsonb := coalesce((select private.knobs()) -> 'portfolio_export', '{}'::jsonb);
  size int := least(greatest(coalesce((knobs ->> 'page_rows')::int, 1000), 100), 5000);
  minutes int := least(greatest(coalesce((knobs ->> 'minutes')::int, 60), 5), 1440);
  skip int := greatest(coalesce(p_offset, 0), 0);
  answer jsonb;
  more boolean;
begin
  if auth.uid() is null or firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (
    select 1 from ops.audit_events e
    where e.org_id = firm and e.id = p_export and e.actor_id = auth.uid() and e.action = 'work.portfolio_exported'
      and e.created_at > now() - make_interval(mins => minutes)
  ) then
    raise exception 'portfolio_not_begun' using errcode = '42501';
  end if;
  -- One row past the page says whether another page follows.
  case p_sheet
    when 'clientes' then
      select jsonb_agg(jsonb_build_object(
        'name', r.full_name, 'cpf', r.cpf, 'birth_date', r.birth_date, 'nationality', r.nationality,
        'marital_status', r.marital_status, 'profession', r.profession, 'email', r.email, 'phone', r.phone,
        'postal_code', r.postal_code, 'street', r.street, 'number', r.address_number, 'complement', r.complement,
        'district', r.district, 'city', r.city, 'uf', r.uf,
        'cases', (select coalesce(jsonb_agg(distinct c.number order by c.number), '[]'::jsonb)
                  from cases.parties x join cases.cases c on c.id = x.case_id
                  where x.person_id = r.id and x.org_id = firm),
        'created_at', to_char(r.created_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI'),
        'erased_on', (r.erased_at at time zone 'America/Sao_Paulo')::date
      ) order by r.created_at, r.id) into answer
      from (
        select p.* from core.people p where p.org_id = firm
        order by p.created_at, p.id limit size + 1 offset skip
      ) r;
    when 'casos' then
      select jsonb_agg(jsonb_build_object(
        'number', r.number,
        -- Named as the list names it: its first author.
        'client', (select p.full_name from cases.parties x join core.people p on p.id = x.person_id
                   where x.case_id = r.id and x.role = 'author' order by x.position, x.added_at, x.id limit 1),
        'area', (select a.name from core.firm_areas a where a.id = r.area_id),
        'case_type', r.case_type, 'stage', r.stage, 'origin', r.origin,
        'responsible', (select f.display_name from core.profiles f where f.id = r.responsible_id),
        'opened_at', to_char(r.opened_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI'),
        'close_reason', r.close_reason, 'is_test', r.is_test
      ) order by r.number, r.id) into answer
      from (
        select c.* from cases.cases c where c.org_id = firm
        order by c.number, c.id limit size + 1 offset skip
      ) r;
    when 'processos' then
      select jsonb_agg(jsonb_build_object(
        'case', r.case_number, 'cnj', r.cnj, 'court', r.court, 'kind', r.kind, 'status', r.status, 'system', r.system,
        'comarca', r.comarca, 'unit', r.unit, 'class_name', r.class_name, 'filed_on', r.filed_on,
        'forum_city', r.forum_city, 'forum_uf', r.forum_uf, 'opponent', r.opponent_name, 'subject', r.subject,
        'claimants', (select string_agg(p.full_name, ', ' order by k.position, p.full_name)
                      from lawsuits.claimants k join cases.parties x on x.id = k.party_id
                      join core.people p on p.id = x.person_id
                      where k.lawsuit_id = r.id),
        'claim_cents', (select sum(k.claim_cents) from lawsuits.claimants k where k.lawsuit_id = r.id),
        -- Each lawyer of the lawsuit with a registration at the bar: the one of the court's state, else the principal.
        'lawyers', (select coalesce(jsonb_agg(jsonb_build_object('name', f.display_name, 'uf', o.uf, 'number', o.number)
                                              order by w.position, f.display_name), '[]'::jsonb)
                    from lawsuits.lawyers w join core.profiles f on f.id = w.user_id
                    left join lateral (
                      select b.uf, b.number from core.bar_registrations b
                      where b.user_id = w.user_id
                      order by (b.uf = (select ct.uf from ref.courts ct where ct.acronym = r.court)) desc nulls last,
                               (b.kind = 'principal') desc, b.uf, b.id
                      limit 1
                    ) o on true
                    where w.lawsuit_id = r.id)
      ) order by r.case_number, r.created_at, r.id) into answer
      from (
        select l.*, c.number as case_number from lawsuits.lawsuits l join cases.cases c on c.id = l.case_id
        where l.org_id = firm
        order by c.number, l.created_at, l.id limit size + 1 offset skip
      ) r;
    when 'prazos' then
      select jsonb_agg(jsonb_build_object(
        'case', r.case_number, 'cnj', r.cnj, 'court', r.court, 'title', r.title, 'start_on', r.start_on,
        'days', r.days, 'counting', r.counting, 'due_on', r.due_on, 'internal_on', r.internal_on, 'status', r.status,
        'origin', r.origin, 'confirmed_on', r.confirmed_on, 'confirmed_alone', r.confirmed_alone,
        'done_at', to_char(r.done_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI'),
        'done_reason', r.done_reason
      ) order by r.case_number, r.created_at, r.id) into answer
      from (
        select d.*, c.number as case_number, l.cnj, l.court
        from lawsuits.deadlines d join cases.cases c on c.id = d.case_id join lawsuits.lawsuits l on l.id = d.lawsuit_id
        where d.org_id = firm
        order by c.number, d.created_at, d.id limit size + 1 offset skip
      ) r;
    when 'audiencias' then
      select jsonb_agg(jsonb_build_object(
        'case', r.case_number, 'cnj', r.cnj, 'court', r.court, 'kind', r.kind,
        -- The day and the hour on the clock of the zone the hearing is said in; the zone comes beside them.
        'day', (r.starts_at at time zone r.zone)::date,
        'time', to_char(r.starts_at at time zone r.zone, 'HH24:MI'),
        'zone', r.zone, 'mode', r.mode, 'place', r.place, 'link', r.link,
        -- Somebody of the firm by their name, else who goes from outside it.
        'attendee', coalesce((select f.display_name from core.profiles f where f.id = r.attendee_user),
                             (select t.name from lawsuits.hearing_contacts t where t.id = r.attendee_contact)),
        'status', r.status, 'cancel_reason', r.cancel_reason, 'result', r.result, 'result_note', r.result_note,
        'settlement_cents', r.settlement_cents, 'settlement_due_on', r.settlement_due_on
      ) order by r.case_number, r.starts_at, r.id) into answer
      from (
        select h.*, c.number as case_number, l.cnj, l.court
        from lawsuits.hearings h join cases.cases c on c.id = h.case_id join lawsuits.lawsuits l on l.id = h.lawsuit_id
        where h.org_id = firm
        order by c.number, h.starts_at, h.id limit size + 1 offset skip
      ) r;
    when 'documentos' then
      select jsonb_agg(jsonb_build_object(
        'case', r.case_number, 'person', r.person, 'kind', r.kind, 'state', r.state, 'source', r.source,
        'name', r.name, 'mime', r.mime, 'bytes', r.bytes, 'pages', r.pages, 'sha256', r.sha256,
        'sent_at', to_char(r.created_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI'),
        'decided_at', to_char(r.decided_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI'),
        'reason', r.reason
      ) order by r.case_number, r.created_at, r.id) into answer
      from (
        select d.id, d.kind, d.state, d.source, d.reason, d.created_at, d.decided_at, c.number as case_number,
               f.name, f.mime, f.bytes, f.pages, f.sha256, p.full_name as person
        from docs.case_documents d
        join cases.cases c on c.id = d.case_id
        join docs.files f on f.id = d.file_id
        left join cases.parties x on x.id = d.party_id
        left join core.people p on p.id = x.person_id
        where d.org_id = firm and d.state <> 'sending'
        order by c.number, d.created_at, d.id limit size + 1 offset skip
      ) r;
    when 'lancamentos', 'contas' then
      answer := private.finance_portfolio_rows(firm, p_sheet, size, skip);
    else
      raise exception 'sheet_unknown' using errcode = '22023';
  end case;
  answer := coalesce(answer, '[]'::jsonb);
  more := jsonb_array_length(answer) > size;
  if more then
    answer := answer - size;
  end if;
  return jsonb_build_object('rows', answer, 'more', more);
end
$$;
