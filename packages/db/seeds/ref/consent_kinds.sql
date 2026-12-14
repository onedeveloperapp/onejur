-- The legal texts of OneJur (ref.consent_kinds; rule 4; parity ID-067): asked says which ones a person accepts to use
-- OneJur. Their words are the company's, published by the operator (D9): none is written here.
insert into ref.consent_kinds (key, name, asked, position) values
  ('termos', 'Termos de uso', true, 1),
  ('privacidade', 'Política de privacidade', true, 2),
  ('cookies', 'Política de cookies', false, 3),
  -- The filing terms (parity TB-087): what the firm, and each lawyer, accept when they choose OneJur's browser or the
  -- extension to file on a court's screen. Their words are published by the operator (D9).
  ('protocolo-escritorio', 'Termos do protocolo pelo escritório', false, 4),
  ('protocolo-advogado', 'Termos do protocolo pelo advogado', false, 5)
on conflict (key) do update set name = excluded.name, asked = excluded.asked, position = excluded.position;
