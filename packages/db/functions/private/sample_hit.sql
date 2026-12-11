-- The deterministic sample (parity IA-021): whether a subject falls in the share a person checks, from its key alone,
-- so the same content asked again, or a retry, always falls on the same side.
create or replace function private.sample_hit(p_key text, p_percent int) returns boolean
language sql immutable
as $$
  select case
           when coalesce(p_percent, 0) <= 0 then false
           when p_percent >= 100 then true
           else (('x' || left(md5(p_key), 7))::bit(28)::int % 100) < p_percent
         end
$$;
