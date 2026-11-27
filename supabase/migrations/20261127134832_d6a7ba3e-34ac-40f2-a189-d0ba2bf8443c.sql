create extension if not exists pg_cron;
select cron.schedule('buytogether-room-expiry','10 2 * * *','select public.room_maintenance()');