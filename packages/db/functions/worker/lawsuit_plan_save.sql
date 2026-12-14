-- The lawsuits OneJur planned for a case (parity TB-016), as the rule @onejur/rules/processo planned them: each with its
-- kind, its forum, its state court and comarca, its claimants (why each is there, priority), who signs it (by the rule
-- of the five causes per state; with nobody who fits, it waits for the firm, with why), and
-- the opposing party the client's account named when it is in order.
-- Only for a case with no lawsuit yet. Confirmed at once where the firm lets OneJur plan alone (create_lawsuits);
-- otherwise, or where the plan left something to check, the line lawsuits.plan_check waits for the firm. On the case's
-- timeline, in OneJur's work and in the trail. Returns how many lawsuits it planned.
create or replace function worker.lawsuit_plan_save(p_case uuid, p_plan jsonb) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases;
  l jsonb;
  v_id uuid;
  v_count int := 0;
  v_auto boolean;
  v_check boolean := false;
  -- The opposing party the client's account named, as the chronology read it (a name, and the CPF or CNPJ only when
  -- the client said every digit).
  v_opponent jsonb;
begin
  select * into c from cases.cases x where x.id = p_case for update;
  if not found or c.stage in ('closed', 'refused') or exists (select 1 from lawsuits.lawsuits x where x.case_id = c.id)
  then
    return 0;
  end if;
  v_auto := (select m.mode from private.autonomy_mode(c.org_id, 'create_lawsuits') m) = 'auto';
  select o.opponent into v_opponent from cases.account_order o where o.case_id = c.id and o.state = 'ready';
  for l in select * from jsonb_array_elements(coalesce(p_plan -> 'lawsuits', '[]'::jsonb)) loop
    insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status, forum_basis, forum_city,
      forum_uf, family, plan, confirmed_at, opponent_name, opponent_doc)
    values (c.org_id, c.id, null, l ->> 'court', l ->> 'kind', l ->> 'comarca', 'plan', 'planned',
      l #>> '{forum,basis}', l #>> '{forum,city}', l #>> '{forum,uf}', p_plan ->> 'family',
      jsonb_build_object('rule', p_plan ->> 'rule', 'to_check', coalesce(l -> 'toCheck', '[]'::jsonb),
                         'ceiling_cents', p_plan -> 'ceilingCents'),
      case when v_auto and jsonb_array_length(coalesce(l -> 'toCheck', '[]'::jsonb)) = 0 then now() end,
      nullif(left(btrim(coalesce(v_opponent ->> 'nome', '')), 200), ''),
      case when regexp_replace(coalesce(v_opponent ->> 'documento', ''), '\D', '', 'g') ~ '^([0-9]{11}|[0-9]{14})$'
           then regexp_replace(v_opponent ->> 'documento', '\D', '', 'g') end)
    returning id into v_id;
    insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason, priority, claim_cents, position)
    select v_id, c.org_id, (x ->> 'partyId')::uuid, x ->> 'reason', coalesce((x ->> 'priority')::boolean, false),
           (x ->> 'claimCents')::bigint, (n - 1)::smallint
    from jsonb_array_elements(coalesce(l -> 'claimants', '[]'::jsonb)) with ordinality as t (x, n)
    where exists (select 1 from cases.parties p where p.id = (x ->> 'partyId')::uuid and p.case_id = c.id);
    -- Who signs, as the rule of the five causes per state named them (TB-020a); a plan of before it, every signer.
    if l ? 'signers' then
      insert into lawsuits.lawyers (lawsuit_id, org_id, user_id, position)
      select v_id, c.org_id, x.id::uuid, (x.n - 1)::smallint
      from jsonb_array_elements_text(l -> 'signers') with ordinality as x (id, n)
      where exists (select 1 from core.firm_signers s where s.org_id = c.org_id and s.user_id = x.id::uuid);
      if l ->> 'signerKind' = 'occasional' then
        perform private.record_event('case', c.id::text, c.org_id, 'case.signer_occasional',
          jsonb_build_object('lawsuit', v_id, 'court', l ->> 'court', 'count', (l ->> 'signerCount')::int));
      end if;
    else
      insert into lawsuits.lawyers (lawsuit_id, org_id, user_id, position)
      select v_id, c.org_id, s.user_id, (row_number() over (order by s.chosen_at) - 1)::smallint
      from core.firm_signers s where s.org_id = c.org_id;
    end if;
    update lawsuits.lawsuits set signers_named_at = now()
    where id = v_id and exists (select 1 from lawsuits.lawyers w where w.lawsuit_id = v_id);
    -- The system, the unit and the class OneJur derives (TB-017 to TB-019).
    perform private.lawsuit_derive(v_id);
    if not v_auto or jsonb_array_length(coalesce(l -> 'toCheck', '[]'::jsonb)) > 0 then
      v_check := true;
      perform private.attention_open('lawsuits.plan_check', c.org_id, 'lawsuit', v_id::text, c.id);
    end if;
    perform private.record_work('lawsuits.planned', c.org_id, c.id, 'lawsuit', v_id::text);
    perform private.record_audit('lawsuits.planned', c.org_id, 'lawsuit', v_id::text,
      jsonb_build_object('kind', l ->> 'kind', 'court', l ->> 'court', 'rule', p_plan ->> 'rule'));
    v_count := v_count + 1;
  end loop;
  if v_count > 0 then
    perform private.record_event('case', c.id::text, c.org_id, 'case.lawsuit_planned',
      jsonb_build_object('count', v_count, 'check', v_check));
    perform private.enqueue('cases.state', c.id::text, c.org_id);
  end if;
  return v_count;
end
$$;
