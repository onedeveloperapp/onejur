-- What "Conexões" shows (parity ID-045): the firm's accounts at its vendors with the state of each, for who manages the
-- firm account; and the lawyers' custodies (ID-059, ID-060), each read by its own lawyer, by the sócios and by who
-- manages, with whether this person may end it. Never a token: the seals are in custody.secrets,
-- which this does not read. A person with no part in any of
-- it reads an empty list, and `manages` says whether they may connect or end an account; `stand_ins`, whether the
-- operator turned the firm's simulators on (the user, 2026-12-16), with which a stand-in may be connected. What asks
-- for an act comes first: a failure, then an end of validity, then what is starting, what works and what was ended.
create or replace function api.firm_connections_view() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  duty core.firm_function := private.firm_function();
  manages boolean;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  manages := coalesce(mine in ('owner', 'admin'), false);
  return jsonb_build_object(
    'manages', manages,
    'stand_ins', private.firm_stand_ins(firm),
    'connections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'provider', c.provider, 'external_id', c.external_id, 'label', c.label, 'status', c.status,
        'metadata', c.metadata, 'expires_at', c.expires_at, 'last_used_at', c.last_used_at,
        'last_error', c.last_error, 'custody', c.custody, 'owner', p.display_name, 'mine', c.owner_id = auth.uid(),
        'connected_at', c.connected_at, 'disconnected_at', c.disconnected_at,
        'can_end', case when c.custody is null then manages
          else c.status <> 'disconnected' and (manages or duty = 'socio' or c.owner_id = auth.uid()) end
      ) order by c.custody nulls first,
        case c.status when 'error' then 0 when 'expired' then 1 when 'pending' then 2 when 'connected' then 3 else 4 end,
        c.label, c.created_at)
      from core.connections c
      left join core.profiles p on p.id = c.owner_id
      where c.org_id = firm
        and case
          when c.custody is null then manages
          else manages or duty = 'socio' or c.owner_id = auth.uid()
        end
    ), '[]'::jsonb)
  );
end
$$;
