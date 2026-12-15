-- What the rule conciliacao-v1 decided of a statement's lines, applied in the transaction that ends the job
-- (fin.decide_lines; FI-017, FI-025, FI-060). Each decision is checked again against the books as they are now (the
-- line still waits and no person undid it, the bill still open and of the line's way, the part still owed of the
-- line's value, the entry still unjoined, the other leg still waiting in another account, the rule of the money's way)
-- and only its shape is checked: the rule is TypeScript's. The entries are OneJur's, each act on the ledger of what
-- OneJur did with its kind (a line decided, a bill settled; an alvará or a part read is recorded by the client's
-- money, private.finance_release_read and private.finance_share_read), the line keeping the rule and its step. A
-- decision that no longer fits, and an alvará or a part the client's money refuses (not_expected, not_owed) or cannot
-- read yet (not_built), leave the line as it was, for the AI and a person. Then the statement is marked decided, the
-- accounts and what waits are written again, and the lines no rule decided go to the AI (fin.categorize_lines). Answers
-- how many were decided and how many left.
create or replace function worker.lines_decided(p_statement uuid, p_decisions jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s fin.statements;
  d jsonb;
  l fin.statement_lines;
  o fin.statement_lines;
  b fin.bills;
  r fin.rules;
  x fin.shares;
  f lawsuits.facts;
  v_step text;
  v_rule text;
  v_entry uuid;
  v_pair uuid;
  v_kind text;
  v_category uuid;
  v_base bigint;
  v_extra bigint;
  v_discount bigint;
  v_work bigint;
  v_decided int := 0;
  v_left int := 0;
  v_accounts uuid[];
  acc uuid;
begin
  select * into s from fin.statements z where z.id = p_statement for update;
  if not found or s.status <> 'done' then
    return jsonb_build_object('decided', 0, 'left', 0, 'state', 'gone');
  end if;
  v_accounts := array[s.account_id];
  for d in select z from jsonb_array_elements(coalesce(p_decisions, '[]'::jsonb)) z loop
    v_step := d ->> 'step';
    if v_step is null or v_step not in ('share', 'release', 'client_money', 'bill', 'entry', 'transfer', 'rule') then
      raise exception 'decision' using errcode = '22023';
    end if;
    v_rule := 'conciliacao-v1:' || v_step;
    select * into l from fin.statement_lines z
    where z.id = (d ->> 'line')::uuid and z.statement_id = s.id
    for update;
    continue when not found or l.state <> 'pending' or l.undone_at is not null or l.repeat_of is not null;
    begin
      if v_step = 'client_money' then
        if l.cents <= 0 then
          raise exception 'decision' using errcode = '22023';
        end if;
        perform private.finance_line_enter(l.id, 'client_money', private.finance_category(s.org_id, 'cliente.recebido'),
          v_rule, 'fin.line_decided');

      elsif v_step = 'release' then
        select * into f from lawsuits.facts z
        where z.id = (d ->> 'fact')::uuid and z.org_id = s.org_id and z.kind = 'alvara' and z.received_on is null
          and z.status <> 'corrected';
        if not found or l.cents <= 0 then
          raise exception 'decision' using errcode = '22023';
        end if;
        v_entry := private.finance_line_enter(l.id, 'client_money',
          private.finance_category(s.org_id, 'cliente.recebido'), v_rule, null, p_case => f.case_id);
        perform private.finance_release_read(f.id, l.id, v_entry);

      elsif v_step = 'share' then
        select * into x from fin.shares z
        where z.id = (d ->> 'share')::uuid and z.org_id = s.org_id and z.status = 'owed'
          and z.payable_cents = -l.cents
        for update;
        if not found then
          raise exception 'decision' using errcode = '22023';
        end if;
        v_entry := private.finance_line_enter(l.id, 'client_money',
          private.finance_category(s.org_id, 'cliente.repassado'), v_rule, null,
          p_counterparty => (select p.full_name from core.people p where p.id = x.person_id), p_case => x.case_id);
        perform private.finance_share_read(x.id, l.id, v_entry);

      elsif v_step = 'bill' then
        select * into b from fin.bills z
        where z.id = (d ->> 'bill')::uuid and z.org_id = s.org_id and z.status = 'open'
          and z.direction = case when l.cents > 0 then 'receive' else 'pay' end
        for update;
        v_base := (d ->> 'base')::bigint;
        v_extra := coalesce((d ->> 'extra')::bigint, 0);
        v_discount := coalesce((d ->> 'discount')::bigint, 0);
        if not found or v_base is null or v_base <= 0 or v_extra < 0 or v_discount < 0
           or v_base + v_extra <> abs(l.cents) then
          raise exception 'decision' using errcode = '22023';
        end if;
        select c.kind into v_kind from fin.categories c where c.id = b.category_id;
        v_category := coalesce(b.category_id, private.finance_category(s.org_id,
          case when b.direction = 'pay' then 'despesa.outras' else 'receita.outras' end));
        v_kind := case
          when v_kind = 'client_money' then 'client_money'
          when v_kind in ('partner_in', 'partner_out') then 'partner'
          when b.direction = 'pay' then 'expense'
          else 'income'
        end;
        v_entry := private.finance_line_enter(l.id, v_kind, v_category, v_rule, 'fin.bill_settled', b.cost_center_id,
          b.counterparty, b.case_id, b.competence_on);
        perform private.finance_bill_pay(b.id, v_entry, l.posted_on, v_base, v_extra, v_discount, true);

      elsif v_step = 'entry' then
        update fin.entries e set statement_line_id = l.id
        where e.id = (d ->> 'entry')::uuid and e.org_id = s.org_id and e.account_id = l.account_id
          and e.cents = l.cents and e.source = 'manual' and e.cancelled_at is null and e.statement_line_id is null
        returning e.id into v_entry;
        if v_entry is null then
          raise exception 'decision' using errcode = '22023';
        end if;
        v_work := private.record_work('fin.line_decided', s.org_id, null, 'fin_statement_line', l.id::text);
        update fin.statement_lines
        set state = 'matched', entry_id = v_entry, decided_by_one = true, decided_rule = v_rule, decided_at = now(),
            decided_work_id = v_work
        where id = l.id;

      elsif v_step = 'transfer' then
        select z.* into o from fin.statement_lines z
        join fin.statements y on y.id = z.statement_id and y.status = 'done'
        where z.id = (d ->> 'other')::uuid and z.org_id = s.org_id and z.account_id <> l.account_id
          and z.cents = -l.cents and z.state = 'pending' and z.undone_at is null and z.repeat_of is null
        for update of z;
        if not found then
          raise exception 'decision' using errcode = '22023';
        end if;
        v_pair := gen_random_uuid();
        v_category := private.finance_category(s.org_id, 'transferencia');
        perform private.finance_line_enter(l.id, 'transfer', v_category, v_rule, 'fin.line_decided', p_transfer => v_pair);
        perform private.finance_line_enter(o.id, 'transfer', v_category, v_rule, 'fin.line_decided', p_transfer => v_pair);
        v_accounts := v_accounts || o.account_id;

      else
        select * into r from fin.rules z
        where z.id = (d ->> 'rule')::uuid and z.org_id = s.org_id
          and z.direction = case when l.cents > 0 then 'in' else 'out' end;
        if not found then
          raise exception 'decision' using errcode = '22023';
        end if;
        if r.kind = 'nothing' then
          v_work := private.record_work('fin.line_decided', s.org_id, null, 'fin_statement_line', l.id::text);
          update fin.statement_lines
          set state = 'ignored', decided_by_one = true, decided_rule = v_rule, decided_at = now(), decided_work_id = v_work
          where id = l.id;
        else
          if private.finance_entry_problem(s.org_id, l.account_id, r.kind, l.cents, r.category_id, r.cost_center_id,
                                           null, l.posted_on) is not null
             or (r.kind = 'partner' and not exists (
               select 1 from fin.categories c where c.id = r.category_id
                 and c.kind = case when l.cents > 0 then 'partner_in' else 'partner_out' end)) then
            raise exception 'decision' using errcode = '22023';
          end if;
          perform private.finance_line_enter(l.id, r.kind, r.category_id, v_rule, 'fin.line_decided', r.cost_center_id,
            r.counterparty);
        end if;
      end if;
      v_decided := v_decided + 1;
    exception
      -- What no longer fits, and what the client's money cannot read yet, leaves the line as it was.
      when sqlstate '22023' or sqlstate '0A000' or sqlstate 'P0002' then
        v_left := v_left + 1;
    end;
  end loop;

  update fin.statements set decided_at = now() where id = s.id;
  foreach acc in array (select array_agg(distinct a) from unnest(v_accounts) a) loop
    perform private.finance_statement_gaps(acc);
  end loop;
  perform private.finance_apart_sync(s.org_id);
  perform private.finance_lines_attention(s.org_id);
  if exists (select 1 from fin.statement_lines z
             where z.statement_id = s.id and z.state = 'pending' and not z.ai_asked and z.repeat_of is null
               and z.undone_at is null) then
    perform private.enqueue('fin.categorize_lines', s.id::text, s.org_id);
  end if;
  if v_decided > 0 then
    perform private.record_audit('fin.lines_decided', s.org_id, 'fin_statement', s.id::text,
      jsonb_build_object('decided', v_decided, 'left', v_left, 'rule', 'conciliacao-v1'));
  end if;
  return jsonb_build_object('decided', v_decided, 'left', v_left, 'state', 'decided');
end
$$;
