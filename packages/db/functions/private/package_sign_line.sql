-- Opens, keeps or closes the line of a package whose files wait for a lawyer to ask OneJur to sign them (parity
-- TB-113), with the values of its predicate. Called by the commands and the work that move a package's signature.
create or replace function private.package_sign_line(p_package uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a ops.attention_due;
  k filing.packages;
begin
  select * into k from filing.packages x where x.id = p_package;
  if not found then
    return;
  end if;
  select * into a from private.attention_sign_waits() x where x.subject_id = p_package::text;
  if a.org_id is not null then
    perform private.attention_open('filing.sign_waits', a.org_id, a.subject_type, a.subject_id, a.case_id, a.for_user);
  else
    perform private.attention_close('filing.sign_waits', k.org_id, 'package', k.id::text);
  end if;
end
$$;
