-- The legal texts of OneJur (ref.consent_kinds; rule 4; parity ID-067): asked says which ones a person accepts to use
-- OneJur. Their words are the company's, published by the operator (D9): none is written here.
insert into ref.consent_kinds (key, name, asked, position) values
  ('termos', 'Termos de uso', true, 1),
  ('privacidade', 'Política de privacidade', true, 2),
  ('cookies', 'Política de cookies', false, 3),
  -- The filing terms (parity TB-087): what the firm, and each lawyer, accept when they choose OneJur's browser or the
  -- extension to file on a court's screen. Their words are published by the operator (D9).
  ('protocolo-escritorio', 'Termos do protocolo pelo escritório', false, 4),
  ('protocolo-advogado', 'Termos do protocolo pelo advogado', false, 5),
  -- The marketing term (parity MK-030): the firm's word, given once by who decides for it, that the use of its
  -- people's data in marketing is its decision and its responsibility as the data's controller. Its words go to the
  -- curator (D23) and are published by the operator (D9); until then, no segment is made.
  ('marketing-escritorio', 'Termo de marketing do escritório', false, 6)
on conflict (key) do update set name = excluded.name, asked = excluded.asked, position = excluded.position;
