-- Only the worker folds.
grant execute on function worker.fold_marks(int) to app_worker;
