-- What came of the marking of a request (parity IA-055), as the rule @onejur/rules/modelo-de-documento read it:
--   refused   the document cannot be a model, with why;
--   asking    the firm is asked a round of questions;
--   proposal  the model written from the paragraphs (body), what the document says of the firm for its record (office), what still looks like the original case (checks), and
--             whether nothing is left to look at (save). OneJur saves it by itself only then and where the firm lets it
--             (the decision model_from_document), marked prepared, the default of its use only when the firm has none;
--             otherwise it waits for a person with why (held);
--   failed    the answer could not be used, or the work gave up.
-- Only a request still marking is written. Returns the state it reached.
create or replace function worker.model_import_marked(p_id uuid, p_outcome jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m docs.model_imports;
  v_kind text := p_outcome ->> 'kind';
  p jsonb := p_outcome -> 'proposal';
  v_status text;
  v_held text;
  v_model uuid;
  v_default boolean;
begin
  select * into m from docs.model_imports x where x.id = p_id for update;
  if not found or m.status <> 'marking' then
    return 'nothing';
  end if;
  if v_kind = 'refused' then
    update docs.model_imports set status = 'refused', refusal = p_outcome -> 'refusal', updated_at = now()
    where id = p_id;
    v_status := 'refused';
  elsif v_kind = 'asking' then
    update docs.model_imports
    set status = 'asking', updated_at = now(),
        rounds = rounds || jsonb_build_array(jsonb_build_object('questions', p_outcome -> 'questions',
                                                                'answers', '[]'::jsonb))
    where id = p_id;
    v_status := 'asking';
  elsif v_kind = 'proposal' then
    update docs.model_imports
    set proposal = p, body = p_outcome ->> 'body', checks = coalesce(p_outcome -> 'checks', '[]'::jsonb),
        updated_at = now()
    where id = p_id;
    -- What the document says of the firm fills its record where the record has nothing (IA-056), marked as read.
    if jsonb_typeof(p_outcome -> 'office') = 'object' and p_outcome -> 'office' <> '{}'::jsonb then
      perform private.fill_firm_office(m.org_id, p_outcome -> 'office', 'document');
    end if;
    if not coalesce((p_outcome ->> 'save')::boolean, false) then
      v_held := coalesce(p_outcome ->> 'reason', 'checks');
    elsif (select a.mode from private.autonomy_mode(m.org_id, 'model_from_document') a) = 'approval' then
      v_held := 'autonomy';
    else
      v_default := not exists (
        select 1 from docs.models x
        where x.org_id = m.org_id and x.is_default and x.document = p ->> 'document'
          and x.proceeding_kind is not distinct from (p ->> 'proceedingKind')
          and x.piece_kind is not distinct from (p ->> 'pieceKind')
          and x.module_key is not distinct from m.module_key
          and x.area_id is null
          and x.problem is not distinct from (case when m.module_key = 'passageiro' then p ->> 'problem' end));
      begin
        v_model := private.model_write(m.org_id, null, null, p ->> 'name', p ->> 'document', p ->> 'proceedingKind',
          p ->> 'pieceKind', null, m.module_key, case when m.module_key = 'passageiro' then p ->> 'problem' end,
          p_outcome ->> 'body', v_default, null, true);
      exception when others then
        v_held := case sqlerrm when 'model_name_in_use' then 'name_in_use' when 'model_too_many' then 'library_full'
                               else 'checks' end;
      end;
    end if;
    if v_model is not null then
      update docs.model_imports set status = 'saved', model_id = v_model, updated_at = now() where id = p_id;
      perform private.record_work('docs.model_from_document', m.org_id, null, 'model', v_model::text);
      v_status := 'saved';
    else
      update docs.model_imports set status = 'ready', held = v_held, updated_at = now() where id = p_id;
      v_status := 'ready';
    end if;
  else
    update docs.model_imports
    set status = 'failed', updated_at = now(),
        failure = case when p_outcome ->> 'failure' in ('not_a_model', 'no_provider', 'answer_unusable', 'gave_up',
                                                        'too_long', 'empty')
                       then p_outcome ->> 'failure' else 'gave_up' end
    where id = p_id;
    v_status := 'failed';
  end if;
  perform private.model_import_told(p_id);
  return v_status;
end
$$;
