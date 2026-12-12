-- What is wrong with a firm's text of a message (parity AT-026), or null: a value it must carry missing, a value it
-- does not know, a dash, an exclamation mark, a promise of a result, or the wrong length.
create or replace function private.firm_message_problem(p_key text, p_body text) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when m.key is null then 'message_unknown'
    when char_length(btrim(coalesce(p_body, ''))) < 2 or char_length(p_body) > m.max_len then 'message_length'
    when p_body ~ '[—–]' then 'message_dash'
    when p_body ~ '!' then 'message_exclamation'
    when lower(p_body) ~ '(garant|certeza de ganhar|vai ganhar|ganho certo|100%)' then 'message_promise'
    when exists (select 1 from unnest(m.required) r where position('{' || r || '}' in p_body) = 0) then 'message_value_missing'
    when exists (select 1 from regexp_matches(p_body, '\{([a-z_]+)\}', 'g') x where not (x[1] = any (m.allowed)))
      then 'message_value_unknown'
    else null
  end
  from (select 1) one
  left join msg.platform_messages m on m.key = p_key
$$;
