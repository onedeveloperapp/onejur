-- The platform's revision is read by every signed-in person (it says nothing of any firm).
drop policy if exists readable on ops.platform_rev;
create policy readable on ops.platform_rev for select to authenticated using (true);
