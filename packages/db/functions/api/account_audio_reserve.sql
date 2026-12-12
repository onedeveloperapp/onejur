-- A person of the firm sends an audio in which the client tells what happened (parity CA-030): its file and its
-- account reserved, waiting for the bytes. Returns where they go.
create or replace function api.account_audio_reserve(p_case uuid, p_name text, p_mime text, p_bytes bigint)
returns table (file_id uuid, account_id uuid, bucket text, path text, reserved_until timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases := private.account_case_writer(p_case);
begin
  return query select * from private.account_reserve(c.org_id, c.id, null, null, 'firm', auth.uid(), p_name, p_mime,
                                                      p_bytes);
end
$$;
