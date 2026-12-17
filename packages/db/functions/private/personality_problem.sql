-- Why a profile and its examples break the rules that hold for everybody, or null (parity ID-035; ONE's 0272): the
-- shape (an object with the three choices, and one to five examples); a dash, an exclamation mark or an emoji in any
-- of their texts; a text that promises a result, a value or a time (private.promise_in, text by text), but for what
-- the firm wants avoided, which names the very promises it forbids. The worker keeps the texts within the rules before
-- it records them (@onejur/rules/personality), and the step names the text that promises before it sends
-- (@onejur/rules/promessa); this is the database saying it again.
create or replace function private.personality_problem(p_profile jsonb, p_examples jsonb) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v_words text;
begin
  if p_profile is null or jsonb_typeof(p_profile) <> 'object'
     or p_examples is null or jsonb_typeof(p_examples) <> 'array'
     or jsonb_array_length(p_examples) not between 1 and 5 then
    return 'shape';
  end if;
  if coalesce(p_profile ->> 'tratamento', '') not in ('voce', 'senhor')
     or coalesce(p_profile ->> 'tom', '') not in ('proximo', 'formal')
     or coalesce(p_profile ->> 'tamanho', '') not in ('curtas', 'explicadas') then
    return 'shape';
  end if;
  -- Every text of it, the examples included.
  select string_agg(item #>> '{}', ' ') into v_words
  from jsonb_path_query(jsonb_build_array(p_profile, p_examples), 'strict $.**') as item
  where jsonb_typeof(item) = 'string';
  v_words := coalesce(v_words, '');
  if v_words ~ '[—–!]' or v_words ~ '[\U0001F300-\U0001FAFF☀-➿️]' then
    return 'copy_rules';
  end if;
  if exists (
    select 1 from jsonb_path_query(jsonb_build_array(p_profile - 'evitar', p_examples), 'strict $.**') as item
    where jsonb_typeof(item) = 'string' and private.promise_in(item #>> '{}') is not null
  ) then
    return 'promise';
  end if;
  return null;
end
$$;
