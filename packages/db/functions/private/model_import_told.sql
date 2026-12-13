-- What a request for a model says to who asked for it, once OneJur is done or waits for them (parity IA-055): the line
-- of attention for the request (open while it asks, waits to be saved, or was refused or failed; closed once saved or
-- forgotten), and the bell, once per state the request reaches.
create or replace function private.model_import_told(p_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m docs.model_imports;
  v_link text;
begin
  select * into m from docs.model_imports x where x.id = p_id;
  if not found then
    return;
  end if;
  v_link := '/biblioteca' || case when m.module_key is not null then '?modulo=' || m.module_key else '' end
            || '#do-documento';
  if m.status in ('asking', 'ready', 'refused', 'failed') then
    perform private.attention_open('docs.model_import_waits', m.org_id, 'model_import', m.id::text, null,
      m.requested_by, null, null, null, jsonb_build_object('status', m.status));
  else
    perform private.attention_close('docs.model_import_waits', m.org_id, 'model_import', m.id::text);
  end if;
  if m.requested_by is not null and m.status in ('asking', 'ready', 'saved', 'refused', 'failed') then
    perform private.notify(m.requested_by, m.org_id, 'biblioteca',
      case m.status when 'asking' then 'biblioteca.bell_model_asking' when 'ready' then 'biblioteca.bell_model_ready'
                    when 'saved' then 'biblioteca.bell_model_saved' when 'refused' then 'biblioteca.bell_model_refused'
                    else 'biblioteca.bell_model_failed' end,
      'model_import:' || m.id::text || ':' || m.status || ':' || jsonb_array_length(m.rounds)::text,
      '{}'::jsonb, v_link);
  end if;
end
$$;
