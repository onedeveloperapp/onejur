-- The renderer of an invitation's e-mail makes its link through this.
grant execute on function worker.invitation_link(uuid) to app_worker;
