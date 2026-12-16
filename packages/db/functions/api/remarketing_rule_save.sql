-- Who decides for the firm saves a stage's rule of remarketing (parity MK-014): on or off, the hours with no answer
-- before each message (one to three, an hour to 30 days each, counted from the firm's last message), and what follows
-- the last (lost after an hour to 90 days with one of the platform's reasons or of the firm's own, or nothing); a null
-- p_enabled gives the stage back to OneJur's proposal (or to off, for the firm's own). "Com uma pessoa" never has one.
-- The open cards of the stage are read again. Never in a support visit. Returns what it did.
create or replace function api.remarketing_rule_save(p_stage uuid, p_enabled boolean, p_steps int[], p_lose_after int,
  p_lose_reason text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_actor();
  s mkt.funnel_stages;
  v_reason text := nullif(btrim(coalesce(p_lose_reason, '')), '');
  v_steps int[] := coalesce(p_steps, '{}'::int[]);
begin
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into s from mkt.funnel_stages x where x.id = p_stage and x.org_id = firm and x.removed_at is null for update;
  if not found then
    raise exception 'stage_not_found' using errcode = 'P0002';
  end if;
  if s.key = 'com_pessoa' then
    raise exception 'team_stage' using errcode = '22023';
  end if;
  if p_enabled is null then
    update mkt.funnel_stages
    set followup_enabled = null, followup_steps = null, followup_lose_after = null, followup_lose_reason = null,
        followup_by = null, followup_at = null
    where id = s.id;
  else
    if cardinality(v_steps) > 3 or (p_enabled and cardinality(v_steps) = 0)
       or exists (select 1 from unnest(v_steps) x where x is null or x not between 60 and 43200) then
      raise exception 'steps_invalid' using errcode = '22023';
    end if;
    if p_lose_after is not null and p_lose_after not between 60 and 129600 then
      raise exception 'lose_invalid' using errcode = '22023';
    end if;
    if p_lose_after is not null and (v_reason is null or not (
         exists (select 1 from jsonb_array_elements_text(coalesce((select private.knobs()) #> '{funnel,loss_reasons}',
                                                                  '[]'::jsonb)) d where d = v_reason)
         or exists (select 1 from mkt.funnel_loss_reasons r
                    where r.org_id = firm and r.removed_at is null and r.name = v_reason))) then
      raise exception 'reason_invalid' using errcode = '22023';
    end if;
    update mkt.funnel_stages
    set followup_enabled = p_enabled, followup_steps = v_steps, followup_lose_after = p_lose_after,
        followup_lose_reason = case when p_lose_after is not null then v_reason end,
        followup_by = auth.uid(), followup_at = now()
    where id = s.id;
  end if;
  perform private.record_audit('mkt.remarketing_rule_saved', firm, 'funnel_stage', s.id::text,
    jsonb_build_object('enabled', p_enabled, 'steps', to_jsonb(v_steps), 'lose_after', p_lose_after,
                       'lose_reason', case when p_lose_after is not null then v_reason end));
  perform private.followup_card_due(f.id) from mkt.funnel_cards f where f.stage_id = s.id and f.outcome is null;
  return case when p_enabled is null then 'proposal' else 'saved' end;
end
$$;
