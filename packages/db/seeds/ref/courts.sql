-- The courts a lawsuit's number names (Resolução CNJ 65/2008, the segment J and the court TR): the state courts of the
-- resolution's Annex VI, read on 2026-10-09, and the labour (J = 5) and federal (J = 4) regional courts with the states
-- each serves, read on 2026-11-18. Platform data, carried from the old system's reference with the name OneJur.
insert into ref.courts (acronym, name, justice, uf, ufs, cnj_segment, cnj_code) values
  ('TJAC', 'Tribunal de Justiça do Acre', 'estadual', 'AC', array['AC']::text[], '8', '01'),
  ('TJAL', 'Tribunal de Justiça de Alagoas', 'estadual', 'AL', array['AL']::text[], '8', '02'),
  ('TJAP', 'Tribunal de Justiça do Amapá', 'estadual', 'AP', array['AP']::text[], '8', '03'),
  ('TJAM', 'Tribunal de Justiça do Amazonas', 'estadual', 'AM', array['AM']::text[], '8', '04'),
  ('TJBA', 'Tribunal de Justiça da Bahia', 'estadual', 'BA', array['BA']::text[], '8', '05'),
  ('TJCE', 'Tribunal de Justiça do Ceará', 'estadual', 'CE', array['CE']::text[], '8', '06'),
  ('TJDFT', 'Tribunal de Justiça do Distrito Federal e dos Territórios', 'estadual', 'DF', array['DF']::text[], '8', '07'),
  ('TJES', 'Tribunal de Justiça do Espírito Santo', 'estadual', 'ES', array['ES']::text[], '8', '08'),
  ('TJGO', 'Tribunal de Justiça de Goiás', 'estadual', 'GO', array['GO']::text[], '8', '09'),
  ('TJMA', 'Tribunal de Justiça do Maranhão', 'estadual', 'MA', array['MA']::text[], '8', '10'),
  ('TJMT', 'Tribunal de Justiça de Mato Grosso', 'estadual', 'MT', array['MT']::text[], '8', '11'),
  ('TJMS', 'Tribunal de Justiça de Mato Grosso do Sul', 'estadual', 'MS', array['MS']::text[], '8', '12'),
  ('TJMG', 'Tribunal de Justiça de Minas Gerais', 'estadual', 'MG', array['MG']::text[], '8', '13'),
  ('TJPA', 'Tribunal de Justiça do Pará', 'estadual', 'PA', array['PA']::text[], '8', '14'),
  ('TJPB', 'Tribunal de Justiça da Paraíba', 'estadual', 'PB', array['PB']::text[], '8', '15'),
  ('TJPR', 'Tribunal de Justiça do Paraná', 'estadual', 'PR', array['PR']::text[], '8', '16'),
  ('TJPE', 'Tribunal de Justiça de Pernambuco', 'estadual', 'PE', array['PE']::text[], '8', '17'),
  ('TJPI', 'Tribunal de Justiça do Piauí', 'estadual', 'PI', array['PI']::text[], '8', '18'),
  ('TJRJ', 'Tribunal de Justiça do Rio de Janeiro', 'estadual', 'RJ', array['RJ']::text[], '8', '19'),
  ('TJRN', 'Tribunal de Justiça do Rio Grande do Norte', 'estadual', 'RN', array['RN']::text[], '8', '20'),
  ('TJRS', 'Tribunal de Justiça do Rio Grande do Sul', 'estadual', 'RS', array['RS']::text[], '8', '21'),
  ('TJRO', 'Tribunal de Justiça de Rondônia', 'estadual', 'RO', array['RO']::text[], '8', '22'),
  ('TJRR', 'Tribunal de Justiça de Roraima', 'estadual', 'RR', array['RR']::text[], '8', '23'),
  ('TJSC', 'Tribunal de Justiça de Santa Catarina', 'estadual', 'SC', array['SC']::text[], '8', '24'),
  ('TJSE', 'Tribunal de Justiça de Sergipe', 'estadual', 'SE', array['SE']::text[], '8', '25'),
  ('TJSP', 'Tribunal de Justiça de São Paulo', 'estadual', 'SP', array['SP']::text[], '8', '26'),
  ('TJTO', 'Tribunal de Justiça do Tocantins', 'estadual', 'TO', array['TO']::text[], '8', '27'),
  ('TRT1', 'Tribunal Regional do Trabalho da 1ª Região', 'trabalho', null, array['RJ']::text[], '5', '01'),
  ('TRT2', 'Tribunal Regional do Trabalho da 2ª Região', 'trabalho', null, array['SP']::text[], '5', '02'),
  ('TRT3', 'Tribunal Regional do Trabalho da 3ª Região', 'trabalho', null, array['MG']::text[], '5', '03'),
  ('TRT4', 'Tribunal Regional do Trabalho da 4ª Região', 'trabalho', null, array['RS']::text[], '5', '04'),
  ('TRT5', 'Tribunal Regional do Trabalho da 5ª Região', 'trabalho', null, array['BA']::text[], '5', '05'),
  ('TRT6', 'Tribunal Regional do Trabalho da 6ª Região', 'trabalho', null, array['PE']::text[], '5', '06'),
  ('TRT7', 'Tribunal Regional do Trabalho da 7ª Região', 'trabalho', null, array['CE']::text[], '5', '07'),
  ('TRT8', 'Tribunal Regional do Trabalho da 8ª Região', 'trabalho', null, array['PA', 'AP']::text[], '5', '08'),
  ('TRT9', 'Tribunal Regional do Trabalho da 9ª Região', 'trabalho', null, array['PR']::text[], '5', '09'),
  ('TRT10', 'Tribunal Regional do Trabalho da 10ª Região', 'trabalho', null, array['DF', 'TO']::text[], '5', '10'),
  ('TRT11', 'Tribunal Regional do Trabalho da 11ª Região', 'trabalho', null, array['AM', 'RR']::text[], '5', '11'),
  ('TRT12', 'Tribunal Regional do Trabalho da 12ª Região', 'trabalho', null, array['SC']::text[], '5', '12'),
  ('TRT13', 'Tribunal Regional do Trabalho da 13ª Região', 'trabalho', null, array['PB']::text[], '5', '13'),
  ('TRT14', 'Tribunal Regional do Trabalho da 14ª Região', 'trabalho', null, array['RO', 'AC']::text[], '5', '14'),
  ('TRT15', 'Tribunal Regional do Trabalho da 15ª Região', 'trabalho', null, array['SP']::text[], '5', '15'),
  ('TRT16', 'Tribunal Regional do Trabalho da 16ª Região', 'trabalho', null, array['MA']::text[], '5', '16'),
  ('TRT17', 'Tribunal Regional do Trabalho da 17ª Região', 'trabalho', null, array['ES']::text[], '5', '17'),
  ('TRT18', 'Tribunal Regional do Trabalho da 18ª Região', 'trabalho', null, array['GO']::text[], '5', '18'),
  ('TRT19', 'Tribunal Regional do Trabalho da 19ª Região', 'trabalho', null, array['AL']::text[], '5', '19'),
  ('TRT20', 'Tribunal Regional do Trabalho da 20ª Região', 'trabalho', null, array['SE']::text[], '5', '20'),
  ('TRT21', 'Tribunal Regional do Trabalho da 21ª Região', 'trabalho', null, array['RN']::text[], '5', '21'),
  ('TRT22', 'Tribunal Regional do Trabalho da 22ª Região', 'trabalho', null, array['PI']::text[], '5', '22'),
  ('TRT23', 'Tribunal Regional do Trabalho da 23ª Região', 'trabalho', null, array['MT']::text[], '5', '23'),
  ('TRT24', 'Tribunal Regional do Trabalho da 24ª Região', 'trabalho', null, array['MS']::text[], '5', '24'),
  ('TRF1', 'Tribunal Regional Federal da 1ª Região', 'federal', null, array['DF', 'AC', 'AM', 'AP', 'BA', 'GO', 'MA', 'MT', 'PA', 'PI', 'RO', 'RR', 'TO']::text[], '4', '01'),
  ('TRF2', 'Tribunal Regional Federal da 2ª Região', 'federal', null, array['RJ', 'ES']::text[], '4', '02'),
  ('TRF3', 'Tribunal Regional Federal da 3ª Região', 'federal', null, array['SP', 'MS']::text[], '4', '03'),
  ('TRF4', 'Tribunal Regional Federal da 4ª Região', 'federal', null, array['RS', 'PR', 'SC']::text[], '4', '04'),
  ('TRF5', 'Tribunal Regional Federal da 5ª Região', 'federal', null, array['PE', 'AL', 'CE', 'PB', 'RN', 'SE']::text[], '4', '05'),
  ('TRF6', 'Tribunal Regional Federal da 6ª Região', 'federal', null, array['MG']::text[], '4', '06')
on conflict (acronym) do update set name = excluded.name, justice = excluded.justice, uf = excluded.uf,
  ufs = excluded.ufs, cnj_segment = excluded.cnj_segment, cnj_code = excluded.cnj_code;

-- The zone each court says its hours in (parity TB-001): Brasília unless the court's state keeps another.
update ref.courts set zone = case acronym
  when 'TJAC' then 'America/Rio_Branco' when 'TJAM' then 'America/Manaus' when 'TJMT' then 'America/Cuiaba'
  when 'TJMS' then 'America/Campo_Grande' when 'TJRO' then 'America/Porto_Velho' when 'TJRR' then 'America/Boa_Vista'
  when 'TRT11' then 'America/Manaus' when 'TRT14' then 'America/Porto_Velho' when 'TRT23' then 'America/Cuiaba'
  when 'TRT24' then 'America/Campo_Grande' else zone end
where acronym in ('TJAC', 'TJAM', 'TJMT', 'TJMS', 'TJRO', 'TJRR', 'TRT11', 'TRT14', 'TRT23', 'TRT24');
