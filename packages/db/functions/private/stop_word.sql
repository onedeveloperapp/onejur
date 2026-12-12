-- What a message says about the firm's number writing on its own (parity AT-015): 'stop' for SAIR and its sisters
-- (sair, parar, pare, cancelar, descadastrar, stop), 'back' for VOLTAR (voltar, start), null for anything else. Only a
-- message that is the word alone, in any case and with no accents or punctuation around it.
create or replace function private.stop_word(p_body text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when lower(btrim(translate(coalesce(p_body, ''), '.!?,;:"''', ''))) in ('sair', 'parar', 'pare', 'cancelar',
      'descadastrar', 'stop') then 'stop'
    when lower(btrim(translate(coalesce(p_body, ''), '.!?,;:"''', ''))) in ('voltar', 'start') then 'back'
  end
$$;
