-- A POP leaves use (parity TR-032): archived with its reason (3 to 300 letters), never deleted; the tasks it made stay,
-- and nothing puts it in motion again. Returns whether it was archived.
create or replace function api.pop_archive(p_pop uuid, p_reason text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.pop_writer();
  v_reason text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
begin
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason' using errcode = '22023';
  end if;
  update work.pops set archived_at = now(), archived_by = auth.uid(), archive_reason = v_reason, updated_at = now()
  where id = p_pop and org_id = firm and archived_at is null;
  if not found then
    raise exception 'pop_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('work.pop_archived', firm, 'pop', p_pop::text, '{}'::jsonb);
  return true;
end
$$;
