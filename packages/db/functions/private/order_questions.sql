-- The questions of an order that became the case's (parity CA-032): what the accounts still lack is asked of the client
-- in this round, one question per point, unless the rounds the firm allows (account_question_rounds) were asked
-- already or a person went on without the answers; then the line of attention says it waits for a sócio or an
-- advogado. Called by whoever makes the order the case's, in its transaction.
create or replace function private.order_questions(p_case uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  o cases.account_order;
  v_asked int;
  i int;
begin
  select * into o from cases.account_order x where x.case_id = p_case for update;
  if not found or o.state <> 'ready' or o.go_on_at is not null or cardinality(o.missing) = 0 then
    perform private.account_attention(p_case);
    return;
  end if;
  select count(distinct n.round) into v_asked from cases.answers n where n.case_id = p_case;
  if v_asked < coalesce(((select private.knobs()) ->> 'account_question_rounds')::int, 3) then
    for i in 1 .. cardinality(o.missing) loop
      if char_length(btrim(coalesce(o.questions ->> (i - 1), ''))) between 3 and 400 then
        insert into cases.answers (org_id, case_id, round, code, question)
        values (o.org_id, o.case_id, least(o.rounds, 99), o.missing[i], btrim(o.questions ->> (i - 1)))
        on conflict (case_id, round, code) do nothing;
      end if;
    end loop;
    -- The questions are told to the client (parity AT-058).
    perform private.enqueue('msg.client_notice', o.case_id::text, o.org_id, '{}'::jsonb, now());
  end if;
  perform private.account_attention(p_case);
end
$$;
