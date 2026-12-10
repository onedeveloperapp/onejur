-- The modules of OneJur (ref.modules; rule 4; the owner, 2026-10-30 and 2026-12-05). A module is "em breve" until its
-- code is in OneJur: Direito do Passageiro comes with its own phase (F13, or before F9 if the first firm litigates
-- passengers, D42), and this line turns it available in the same commit. Previdenciário and Trabalhista are shown as
-- coming soon, and no firm can have them until they are out.
insert into ref.modules (key, name, state, position) values
  ('passageiro', 'Direito do Passageiro', 'coming_soon', 1),
  ('previdenciario', 'Direito Previdenciário', 'coming_soon', 2),
  ('trabalhista', 'Direito Trabalhista', 'coming_soon', 3)
on conflict (key) do update set name = excluded.name, state = excluded.state, position = excluded.position;
