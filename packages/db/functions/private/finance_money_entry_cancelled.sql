-- What cancelling an entry undoes of the clients' money (FI-062), in the transaction that cancels it (a person
-- cancelling the entry, or OneJur's line undone): a part OneJur read as passed on with this entry goes back to owed,
-- unless the client already confirmed it, and its statement of account is voided; an alvará OneJur read as received
-- with this entry goes back to expected while it was not split (its release, its split job and its success fee not paid
-- go with it); once split it stays received, for a person to correct on the case, and only its tie to the entry goes.
-- What OneJur recorded of it is marked undone on its ledger.
create or replace function private.finance_money_entry_cancelled(p_entry uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s fin.shares;
  r fin.releases;
  v_paper uuid;
begin
  for s in
    select * from fin.shares x
    where x.paid_entry_id = p_entry and x.paid_by_one and x.status = 'paid' and x.client_confirmed_at is null
    for update
  loop
    update fin.shares set status = 'owed', paid_on = null, paid_by = null, paid_by_one = false, paid_entry_id = null
    where id = s.id;
    for v_paper in select x.id from fin.client_papers x where x.share_id = s.id and x.status <> 'void' loop
      perform private.finance_paper_void(v_paper, 'O repasse desta prestação de contas foi desfeito.');
    end loop;
    update ops.work_ledger set undone_at = now()
    where org_id = s.org_id and kind = 'fin.transfer_read' and subject_type = 'share' and subject_id = s.id::text
      and undone_at is null;
    perform private.finance_share_lines(s.id);
    perform private.record_event('case', s.case_id::text, s.org_id, 'case.money_transfer_undone',
      jsonb_build_object('share', s.id));
  end loop;

  for r in select * from fin.releases x where x.received_entry_id = p_entry for update loop
    if r.received_by_one and r.status = 'pending' then
      delete from ops.jobs where kind = 'fin.split_release' and key = r.id::text and state = 'queued';
      delete from fin.releases where id = r.id;
      update fin.bills
      set status = 'cancelled', closed_at = now(), closed_by = auth.uid(),
          closed_reason = 'O recebimento lido do extrato foi desfeito.', remind_next_at = null, updated_at = now()
      where org_id = r.org_id and origin_key = 'success:' || r.fact_id::text and status = 'open' and paid_cents = 0;
      perform private.finance_bill_attention(b.id)
      from fin.bills b where b.org_id = r.org_id and b.origin_key = 'success:' || r.fact_id::text;
      update lawsuits.facts set received_on = null, received_cents = null, received_by = null, received_at = null
      where id = r.fact_id;
      update ops.work_ledger set undone_at = now()
      where org_id = r.org_id and kind = 'fin.release_read' and subject_type = 'fact'
        and subject_id = r.fact_id::text and undone_at is null;
      perform private.record_event('case', r.case_id::text, r.org_id, 'case.money_receipt_undone',
        jsonb_build_object('fact', r.fact_id));
    else
      update fin.releases set received_entry_id = null where id = r.id;
    end if;
  end loop;
end
$$;
