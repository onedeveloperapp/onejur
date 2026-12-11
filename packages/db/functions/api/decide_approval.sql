-- A person decides an answer of the AI that waited for them (parity IA-014, IA-015): once, by one of the functions
-- its task named when it entered, in a session with the second factor (a support visit is read-only and saves
-- nothing). Approved as it came, or corrected (p_output: the answer as the person left it, counted as edited when it
-- differs); rejected, with the reason; or returned with what to change, only for a task whose code reads the note.
-- The line of attention closes, the answer follows the run's guard from now, and the kind of work the task's domain
-- named takes it from here, in the same transaction. The trail keeps who and when, never the answer nor the note.
-- Returns decided, or already_decided when someone decided it first.
create or replace function api.decide_approval(
  p_approval uuid,
  p_verdict text,
  p_output jsonb default null,
  p_note text default null
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  uid uuid := auth.uid();
  a ai.approvals;
  t ai.tasks;
  r ai.runs;
  note text := nullif(btrim(coalesce(p_note, '')), '');
  final jsonb;
  v_days int := coalesce((private.knobs() ->> 'ai_output_days')::int, 30);
begin
  if uid is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if p_verdict is null or p_verdict not in ('approved', 'rejected', 'returned') then
    raise exception 'verdict_invalid' using errcode = '22023';
  end if;
  select * into a from ai.approvals where id = p_approval and org_id = firm for update;
  if a.id is null then
    raise exception 'approval_unknown' using errcode = 'P0002';
  end if;
  if a.status <> 'pending' then
    return 'already_decided';
  end if;
  if private.firm_function() is null or not (private.firm_function() = any (a.approver_functions)) then
    raise exception 'not_your_decision' using errcode = '42501';
  end if;
  select * into t from ai.tasks where key = a.task;
  select * into r from ai.runs where id = a.run_id;
  if note is not null and char_length(note) > 2000 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  case p_verdict
    when 'approved' then
      if p_output is not null and jsonb_typeof(p_output) <> 'object' then
        raise exception 'output_invalid' using errcode = '22023';
      end if;
      final := coalesce(p_output, r.output);
      if final is null then
        raise exception 'output_gone' using errcode = '55000';
      end if;
    when 'rejected' then
      if note is null then
        raise exception 'reason_required' using errcode = '22023';
      end if;
    when 'returned' then
      if not t.revisable then
        raise exception 'not_revisable' using errcode = '22023';
      end if;
      if note is null then
        raise exception 'note_required' using errcode = '22023';
      end if;
  end case;

  update ai.approvals
  set status = p_verdict,
      final_output = final,
      edited = p_verdict = 'approved' and p_output is not null and p_output is distinct from r.output,
      decided_by = uid,
      decided_at = now(),
      decision_note = note
  where id = a.id
  returning * into a;
  update ai.runs set output_until = now() + make_interval(days => v_days) where id = a.run_id and output is not null;
  perform private.attention_close('ai.approval_waiting', a.org_id, 'approval', a.id::text);
  if t.on_decided is not null then
    perform private.enqueue(t.on_decided, a.id::text, a.org_id, jsonb_build_object('approval', a.id));
  end if;
  perform private.record_audit('ai.approval_decided', firm, 'approval', a.id::text,
    jsonb_build_object('task', a.task, 'verdict', p_verdict, 'edited', a.edited));
  return 'decided';
end
$$;
