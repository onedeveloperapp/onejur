-- Why an area's script breaks its shape or the rules that hold for everybody, or null (parity ID-036; ONE's 0273).
-- Its shape: one to twelve kinds of case (each with its documents and its pieces), the triage's questions (each with
-- two to eight options, each marked "segue", "nao_atendemos" or "pessoa", and the kinds it is of), the stages and the
-- work outside the lawsuit over the common cycle of a case, the firm's words on fees, doubts and a refusal, the courts,
-- and the sensitive data with how long it is kept (1 to 30 years). The rules: no dash, no exclamation mark, no emoji,
-- and no text that promises a result, a value or a time (private.promise_in, text by text, so a doubt the firm's answer
-- quotes or a promise it denies passes). The worker keeps the texts within the rules before it records them
-- (@onejur/rules/area-script), and the editor names the text that promises before it sends (@onejur/rules/promessa);
-- this is the database saying it again, for the person's corrections too.
create or replace function private.area_script_problem(p_script jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  s jsonb := p_script;
  type_keys text[];
  words text;
begin
  if s is null or jsonb_typeof(s) <> 'object' or octet_length(s::text) > 65536 then
    return 'shape';
  end if;
  if private.script_list_length(s -> 'tipos') not between 1 and 12
     or private.script_list_length(s -> 'perguntas') not between 0 and 12
     or private.script_list_length(s -> 'etapas') not between 0 and 15
     or private.script_list_length(s -> 'tarefas') not between 0 and 30
     or private.script_list_length(s -> 'tribunais') not between 0 and 20
     or private.script_list_length(s -> 'sensiveis') not between 0 and 10 then
    return 'shape';
  end if;
  if not (private.script_text_ok(coalesce(s -> 'honorarios', '""'), 0, 1500, true)
          and private.script_text_ok(coalesce(s -> 'duvidas', '""'), 0, 3000, true)
          and private.script_text_ok(coalesce(s -> 'recusa', '""'), 0, 500)) then
    return 'shape';
  end if;

  -- The kinds of case, each with its documents and pieces.
  if exists (
    select 1 from jsonb_array_elements(s -> 'tipos') t(v)
    where jsonb_typeof(t.v) <> 'object' or not private.script_key_ok(t.v -> 'chave')
       or not private.script_text_ok(t.v -> 'nome', 2, 80)
       or private.script_list_length(t.v -> 'documentos') not between 0 and 20
       or private.script_list_length(t.v -> 'pecas') not between 0 and 10
  ) then
    return 'shape';
  end if;
  select array_agg(t.v ->> 'chave') into type_keys from jsonb_array_elements(s -> 'tipos') t(v);
  if cardinality(type_keys) <> (select count(distinct k) from unnest(type_keys) k) then
    return 'shape';
  end if;
  if exists (
    select 1 from jsonb_array_elements(s -> 'tipos') t(v)
    cross join lateral jsonb_array_elements(coalesce(t.v -> 'documentos', '[]')) d(v)
    where jsonb_typeof(d.v) <> 'object' or not private.script_key_ok(d.v -> 'chave')
       or not private.script_text_ok(d.v -> 'nome', 2, 120)
       or coalesce(d.v ->> 'tipo', '') not in ('identity', 'address_proof', 'income_proof', 'contract', 'evidence',
                                                'receipt', 'other')
       or coalesce(d.v ->> 'por', '') not in ('caso', 'pessoa')
       or coalesce(jsonb_typeof(d.v -> 'essencial'), '') <> 'boolean'
  ) or exists (
    select 1 from jsonb_array_elements(s -> 'tipos') t(v)
    where (select count(*) from jsonb_array_elements(coalesce(t.v -> 'documentos', '[]')) d(v))
       <> (select count(distinct d.v ->> 'chave') from jsonb_array_elements(coalesce(t.v -> 'documentos', '[]')) d(v))
  ) or exists (
    select 1 from jsonb_array_elements(s -> 'tipos') t(v)
    cross join lateral jsonb_array_elements(coalesce(t.v -> 'pecas', '[]')) p(v)
    where not private.script_text_ok(p.v, 2, 120)
  ) then
    return 'shape';
  end if;

  -- The questions of the triage: each option marked by the firm's criterion, each kind one of the script's.
  if exists (
    select 1 from jsonb_array_elements(coalesce(s -> 'perguntas', '[]')) q(v)
    where jsonb_typeof(q.v) <> 'object' or not private.script_key_ok(q.v -> 'chave')
       or not private.script_text_ok(q.v -> 'texto', 5, 300)
       or private.script_list_length(q.v -> 'opcoes') not between 2 and 8
       or private.script_list_length(q.v -> 'tipos') not between 0 and 12
  ) then
    return 'shape';
  end if;
  if (select count(*) from jsonb_array_elements(coalesce(s -> 'perguntas', '[]')))
     <> (select count(distinct q.v ->> 'chave') from jsonb_array_elements(coalesce(s -> 'perguntas', '[]')) q(v)) then
    return 'shape';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(s -> 'perguntas', '[]')) q(v)
    cross join lateral jsonb_array_elements(q.v -> 'opcoes') o(v)
    where jsonb_typeof(o.v) <> 'object' or not private.script_key_ok(o.v -> 'chave')
       or not private.script_text_ok(o.v -> 'texto', 1, 80)
       or coalesce(o.v ->> 'criterio', '') not in ('segue', 'nao_atendemos', 'pessoa')
  ) or exists (
    select 1 from jsonb_array_elements(coalesce(s -> 'perguntas', '[]')) q(v)
    where (select count(*) from jsonb_array_elements(q.v -> 'opcoes'))
       <> (select count(distinct o.v ->> 'chave') from jsonb_array_elements(q.v -> 'opcoes') o(v))
  ) or exists (
    select 1 from jsonb_array_elements(coalesce(s -> 'perguntas', '[]')) q(v)
    cross join lateral jsonb_array_elements(coalesce(q.v -> 'tipos', '[]')) k(v)
    where jsonb_typeof(k.v) <> 'string' or not (k.v #>> '{}') = any (type_keys)
  ) then
    return 'shape';
  end if;

  -- The stages and the work outside the lawsuit, over the common cycle of a case.
  if exists (
    select 1 from jsonb_array_elements(coalesce(s -> 'etapas', '[]')) e(v)
    where jsonb_typeof(e.v) <> 'object' or not private.script_key_ok(e.v -> 'chave')
       or not private.script_text_ok(e.v -> 'nome', 2, 80)
       or coalesce(e.v ->> 'fase', '') not in ('documentos', 'assinatura', 'peca', 'protocolo', 'processo', 'encerramento')
  ) or exists (
    select 1 from jsonb_array_elements(coalesce(s -> 'tarefas', '[]')) w(v)
    where jsonb_typeof(w.v) <> 'object' or not private.script_key_ok(w.v -> 'chave')
       or not private.script_text_ok(w.v -> 'nome', 2, 120)
       or coalesce(w.v ->> 'quem', '') not in ('cliente', 'escritorio')
       or coalesce(w.v ->> 'fase', '') not in ('documentos', 'assinatura', 'peca', 'protocolo', 'processo', 'encerramento')
       or private.script_list_length(w.v -> 'tipos') not between 0 and 12
  ) or exists (
    select 1 from jsonb_array_elements(coalesce(s -> 'tarefas', '[]')) w(v)
    cross join lateral jsonb_array_elements(coalesce(w.v -> 'tipos', '[]')) k(v)
    where jsonb_typeof(k.v) <> 'string' or not (k.v #>> '{}') = any (type_keys)
  ) or (select count(*) from jsonb_array_elements(coalesce(s -> 'etapas', '[]')))
       <> (select count(distinct e.v ->> 'chave') from jsonb_array_elements(coalesce(s -> 'etapas', '[]')) e(v))
    or (select count(*) from jsonb_array_elements(coalesce(s -> 'tarefas', '[]')))
       <> (select count(distinct w.v ->> 'chave') from jsonb_array_elements(coalesce(s -> 'tarefas', '[]')) w(v)) then
    return 'shape';
  end if;

  -- The courts, and the sensitive data with how long it is kept (LGPD, arts. 11 and 14).
  if exists (
    select 1 from jsonb_array_elements(coalesce(s -> 'tribunais', '[]')) c(v)
    where jsonb_typeof(c.v) <> 'object' or not private.script_text_ok(c.v -> 'tribunal', 2, 40)
       or not private.script_text_ok(coalesce(c.v -> 'sistema', '""'), 0, 40)
  ) or exists (
    select 1 from jsonb_array_elements(coalesce(s -> 'sensiveis', '[]')) d(v)
    where jsonb_typeof(d.v) <> 'object' or coalesce(d.v ->> 'dado', '') not in ('saude', 'criancas', 'outro')
       or not private.script_text_ok(d.v -> 'nome', 2, 120)
       or coalesce(jsonb_typeof(d.v -> 'guarda_anos'), '') <> 'number'
       or (d.v ->> 'guarda_anos')::numeric not between 1 and 30
       or (d.v ->> 'guarda_anos')::numeric <> trunc((d.v ->> 'guarda_anos')::numeric)
  ) then
    return 'shape';
  end if;

  -- Every text of it.
  select string_agg(item.value_json #>> '{}', ' ') into words
  from jsonb_path_query(s, 'strict $.**') as item(value_json)
  where jsonb_typeof(item.value_json) = 'string';
  words := coalesce(words, '');
  if words ~ '[—–!]' or words ~ '[\U0001F300-\U0001FAFF☀-➿]' then
    return 'copy_rules';
  end if;
  if exists (
    select 1 from jsonb_path_query(s, 'strict $.**') as item(value_json)
    where jsonb_typeof(item.value_json) = 'string' and private.promise_in(item.value_json #>> '{}') is not null
  ) then
    return 'promise';
  end if;
  return null;
end;
$$;
