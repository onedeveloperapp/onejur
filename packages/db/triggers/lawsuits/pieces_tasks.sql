-- OneJur's task of a deadline's piece follows the piece's state (private.tasks_follow_pieces).
drop trigger if exists pieces_tasks on lawsuits.pieces;
create trigger pieces_tasks
  after insert or update of status on lawsuits.pieces
  for each row execute function private.tasks_follow_pieces();
