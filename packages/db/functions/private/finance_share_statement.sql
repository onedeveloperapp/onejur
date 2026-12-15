-- A part passed on to the client (by a person or read by OneJur in the statement) or paid by the court straight to
-- them owes its statement of account (FI-063): a paper of kind prestacao, a new round each time the part is passed on
-- again, issued as the firm lets OneJur (private.finance_paper_owe). Answers the paper.
create or replace function private.finance_share_statement(p_share uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s fin.shares;
  v_round int;
  v_id uuid;
begin
  select * into s from fin.shares where id = p_share and status in ('paid', 'direct') and gross_cents > 0;
  if not found then
    return null;
  end if;
  select coalesce(max(x.round), 0) + 1 into v_round from fin.client_papers x where x.share_id = s.id;
  insert into fin.client_papers (org_id, kind, case_id, person_id, share_id, round, cents, paid_on)
  values (s.org_id, 'prestacao', s.case_id, s.person_id, s.id, v_round,
          case when s.payable_cents > 0 then s.payable_cents else s.gross_cents end,
          coalesce(s.paid_on, (select r.received_on from fin.releases r where r.id = s.release_id)))
  returning id into v_id;
  perform private.finance_paper_owe(v_id);
  return v_id;
end
$$;
