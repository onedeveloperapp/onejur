-- A document of a case that leaves gives its need back to what is left (parity CA-036).
drop trigger if exists case_documents_gone on docs.case_documents;
create trigger case_documents_gone after delete on docs.case_documents
  for each row execute function private.case_document_gone();
