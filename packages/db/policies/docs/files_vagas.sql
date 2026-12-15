-- A résumé (purpose hiring) is opened only by who sees its candidate (parity TR-070; LGPD): who manages the selection,
-- or who interviews for the candidate's vacancy. A restrictive policy beside the generated firm and second-factor
-- ones, so the short signed address of a file (/api/arquivos) is given to nobody else.
drop policy if exists hiring_files on docs.files;
create policy hiring_files on docs.files as restrictive to authenticated
  using (purpose <> 'hiring' or (select private.manages_hiring()) or private.hiring_file_ok(id));
