-- The pieces that wait for a lawyer (parity IA-034, IA-050): a version to review, one that could not be written, or an
-- approved one whose issue lacked a fact of the lawsuit. The one fact the piece's functions open and close the line
-- lawsuits.piece_review by, and the hourly check reads.
create or replace function private.attention_piece_review() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select p.org_id, 'piece', p.id::text, p.case_id, null::uuid, null::timestamptz, null::timestamptz, null::timestamptz,
         jsonb_build_object('status', p.status), null::core.firm_function[]
  from lawsuits.pieces p
  where p.status in ('review', 'failed') or (p.status = 'approved' and p.issue_missing is not null)
$$;
