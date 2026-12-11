-- The retention runs in the worker alone; each class's eraser is called by it.
grant execute on function worker.retention(text) to app_worker;
