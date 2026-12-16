-- Keeps a firm's lines of the Conteúdo as private.content_due says them (parity MK-045, MK-046): opens or refreshes
-- each, and closes the ones that no longer wait. Called by every command and work that moves a piece, in its
-- transaction; the hourly check opens what they missed.
create or replace function private.content_attention(p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d record;
begin
  delete from ops.attention a
  where a.org_id = p_org and a.kind in ('mkt.peca_validacao', 'mkt.peca_publicar')
    and not exists (select 1 from private.content_due(p_org) x
                    where x.kind = a.kind and x.subject_type = a.subject_type and x.subject_id = a.subject_id);
  for d in select * from private.content_due(p_org) loop
    perform private.attention_open(d.kind, p_org, d.subject_type, d.subject_id, p_for_user => d.for_user,
      p_due_at => d.due_at, p_late_at => d.late_at, p_detail => d.detail);
  end loop;
end
$$;
