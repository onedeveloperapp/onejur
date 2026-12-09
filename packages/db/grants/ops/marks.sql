-- live.my_marks() reads these as the signed-in person, under their policies (the firm's own rows only).
grant select on ops.firm_marks, ops.case_marks, ops.mark_log, ops.platform_rev to authenticated;
