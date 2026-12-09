-- Logs feed + likes. Visibility follows entries RLS: your own days and accepted friends' days.

create table public.likes (
  entry_user uuid not null,
  entry_date date not null,
  liker      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (entry_user, entry_date, liker),
  foreign key (entry_user, entry_date) references public.entries (user_id, date) on delete cascade
);
create index likes_liker on public.likes (liker);

alter table public.likes enable row level security;

create policy "see likes on visible days" on public.likes
  for select to authenticated
  using (
    liker = (select auth.uid())
    or entry_user = (select auth.uid())
    or private.are_friends((select auth.uid()), entry_user)
  );
create policy "like own or friends' days" on public.likes
  for insert to authenticated
  with check (
    liker = (select auth.uid())
    and (entry_user = (select auth.uid()) or private.are_friends((select auth.uid()), entry_user))
  );
create policy "unlike own likes" on public.likes
  for delete to authenticated
  using (liker = (select auth.uid()));

revoke update on public.likes from authenticated, anon;

-- Newest activity first. security invoker: entries/likes RLS decide what comes back.
create function public.feed(before timestamptz default null, lim int default 40)
returns table (
  user_id uuid, username text, avatar_path text, date date,
  weight_kg numeric, kcal integer, steps integer, sport text, sport_name text, sport_minutes integer,
  updated_at timestamptz, likes bigint, liked boolean
)
language sql stable security invoker set search_path = ''
as $$
  select e.user_id, p.username, p.avatar_path, e.date,
         e.weight_kg, e.kcal, e.steps, e.sport, e.sport_name, e.sport_minutes, e.updated_at,
         (select count(*) from public.likes l where l.entry_user = e.user_id and l.entry_date = e.date),
         exists (select 1 from public.likes l where l.entry_user = e.user_id and l.entry_date = e.date and l.liker = (select auth.uid()))
  from public.entries e
  join public.profiles p on p.id = e.user_id
  where not e.deleted
    and (e.weight_kg is not null or e.kcal is not null or e.steps is not null or e.sport in ('weights', 'other'))
    and (feed.before is null or e.updated_at < feed.before)
  order by e.updated_at desc
  limit least(greatest(feed.lim, 1), 100)
$$;

revoke execute on function public.feed(timestamptz, int) from public, anon;
grant execute on function public.feed(timestamptz, int) to authenticated;
