-- The Vercel's watch (/api/vigia), as the server: the worker's last beat.
grant execute on function api.watch_beat() to app_server;
