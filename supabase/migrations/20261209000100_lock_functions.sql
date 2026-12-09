-- Trigger-only function: nobody should call it through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Policy helper: move out of the API-exposed schema so it can't be called via /rpc.
-- Policies reference the function by OID, so they keep working after the move.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
alter function public.are_friends(uuid, uuid) set schema private;
