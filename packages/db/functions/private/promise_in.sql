-- The words of a text that promise a result, a value or a time, or null (the bar's rules on advertising, Provimento
-- 205/2021, art. 6º): the database's twin of @onejur/rules/promessa, with the same patterns, and a seam test runs both
-- over the same cases. One sentence at a time: a sentence that asks (a client's doubt the firm's answer quotes)
-- promises nothing, nor a promise denied before it in its clause ("não garantimos", "ninguém pode garantir"); a clause
-- ends at a sentence's end and at "mas" and its kin. Only the phrases of a promise count, never a word that shares
-- their root ("garantia de emprego", "você vai receber o link", "100% online").
create or replace function private.promise_in(p_text text) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v_patterns text[] := array[
    '\ygarant(?:o|imos)\y',
    '\y(?:pode|podemos|posso|vamos|vou|consigo|conseguimos|consegue|conseguem) garantir\y',
    '\ygarantia (?:de|do|da) (?:ganho|ganhar|resultado|sucesso|vitoria|indenizacao|exito|aprovacao|valor|prazo)\y',
    '\y(?:resultado|ganho|sucesso|vitoria|indenizacao|exito|aprovacao|valor) (?:e |esta |fica )?garantid[oa]s?\y',
    '\ycausa ganha\y',
    '\y(?:ganho|resultado|sucesso|exito) (?:e |esta |fica )?certo\y',
    '\y(?:vitoria|indenizacao) (?:e |esta |fica )?certa\y',
    '\yrisco zero\y',
    '\ysem (?:nenhum )?risco\y',
    '\y(?:com certeza|certamente|com toda certeza|sem duvida) (?:voce |o senhor |a senhora |o cliente )?(?:vai|ira|vao|irao) (?:ganhar|receber|conseguir|ser indenizad[oa])\y',
    '\y(?:voce|o senhor|a senhora|o cliente) (?:vai|ira) (?:ganhar|ser indenizad[oa])\y',
    '\yvai ganhar (?:a causa|o processo|a acao)\y',
    '\y(?:vai|ira|vao|irao) receber (?:r\$|ate r\$|[0-9]|uma indenizacao|a indenizacao|o valor da|os valores|o dinheiro)',
    '\y100 ?% (?:garantido|certo|de sucesso|de exito|de chance|de aprovacao|de ganho)',
    '\y(?:sucesso|exito|chance|aprovacao) de 100 ?%',
    '\y(?:o processo|a acao|a causa) (?:termina|acaba|sai|fica pronto|e resolvid[oa]) em (?:ate )?[0-9]',
    '\y(?:recebe|receber|ganha|ganhar) em (?:ate )?[0-9]+ (?:dias|semanas|meses)\y'
  ];
  v_sentence text;
  v_clause text;
  v_pattern text;
  v_found text;
begin
  for v_sentence in
    select m[1] from regexp_matches(coalesce(p_text, ''), '([^.?!;\n]+[.?!;\n]?)', 'g') as m
  loop
    continue when btrim(v_sentence) ~ '\?$';
    for v_clause in
      select regexp_split_to_table(
        lower(translate(v_sentence, 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç',
                                    'aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuuc')),
        '\y(?:mas|porem|contudo|entretanto|todavia|no entanto)\y')
    loop
      foreach v_pattern in array v_patterns loop
        v_found := (regexp_match(v_clause, '(' || v_pattern || ')'))[1];
        continue when v_found is null;
        continue when left(v_clause, strpos(v_clause, v_found) - 1)
                      ~ '\y(?:nao|nunca|nenhum|nenhuma|ninguem|nem|jamais|impossivel)\y';
        return v_found;
      end loop;
    end loop;
  end loop;
  return null;
end
$$;
