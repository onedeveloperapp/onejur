-- How each court pays the money it releases (docs/PLANO.md F10; parity FI-054, TB-012; migration 0124): the TJGO's line,
-- the pilot's court, as the old platform proposed it, to be read in the court's act in force before it is confirmed
-- (FI-A11): the money falls in the firm's account and the firm passes the client's part on. Written after the courts
-- (seeds/ref/courts.sql), never over a line the operator changed.
insert into ref.court_payment_paths (court, direct, form, highlights_fees, confirmed)
select 'TJGO', false, 'conta', true, false
where exists (select 1 from ref.courts c where c.acronym = 'TJGO')
on conflict (court) do nothing;
