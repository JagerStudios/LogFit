-- Instagram handles: visible only to the owner and accepted friends.
-- instagram_of() returns them where allowed. The direct column grant is removed in
-- 20261210000000_lock_instagram.sql, applied once no released app reads the column.

create function public.instagram_of(ids uuid[])
returns table (id uuid, instagram text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.instagram
  from public.profiles p
  where p.id = any (ids)
    and p.instagram is not null
    and (p.id = (select auth.uid()) or private.are_friends((select auth.uid()), p.id))
$$;

revoke execute on function public.instagram_of(uuid[]) from public, anon;
grant execute on function public.instagram_of(uuid[]) to authenticated;
