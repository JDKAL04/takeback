-- Saved games. Run this once in the Supabase SQL editor.
create table public.games (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id uuid not null,
  side smallint not null check (side in (0, 1)),
  level text not null check (char_length(level) between 1 and 20),
  style text not null default 'plain' check (char_length(style) between 1 and 20),
  mirror boolean not null default false,
  moves text not null check (char_length(moves) <= 6000 and moves ~ '^([a-h][1-8][a-h][1-8][nbrq]?( |$))*$'),
  result text not null check (result in ('1-0', '0-1', '1/2-1/2', '*')),
  updated timestamptz not null,
  takebacks integer not null default 0 check (takebacks between 0 and 10000),
  deleted boolean not null default false,
  primary key (user_id, id)
);

-- Everyone can see and change only their own games, whatever the browser asks for.
alter table public.games enable row level security;
create policy "own games" on public.games for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.games from anon, public;
grant select, insert, update, delete on public.games to authenticated;

-- An older copy from another device never replaces a newer one, and nobody can fill the database.
create function public.guard_games() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated <= old.updated then return null; end if;
  if tg_op = 'INSERT' and (select count(*) from public.games where user_id = new.user_id) >= 500
     and not exists (select 1 from public.games where user_id = new.user_id and id = new.id) then
    raise exception 'too many saved games';
  end if;
  new.updated := least(new.updated, now() + interval '5 minutes');
  return new;
end $$;
create trigger guard_games before insert or update on public.games for each row execute function public.guard_games();

-- Run-mode progress: stars and lasting upgrades, one row per player.
create table public.progress (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 4000),
  updated timestamptz not null
);
alter table public.progress enable row level security;
create policy "own progress" on public.progress for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.progress from anon, public;
grant select, insert, update on public.progress to authenticated;

create function public.guard_progress() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated <= old.updated then return null; end if;
  new.updated := least(new.updated, now() + interval '5 minutes');
  return new;
end $$;
create trigger guard_progress before insert or update on public.progress for each row execute function public.guard_progress();

-- Usernames. Accounts are made by api/signup.ts with a placeholder email nobody reads, so no email is ever needed.
-- recovery_email is optional, and only used to send a link for a new password. It is only set once the player opens a
-- confirmation link sent to it (api/link-email.ts), so a typo or a stranger's address never becomes the recovery address.
create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  recovery_email text check (recovery_email is null or (char_length(recovery_email) <= 254 and recovery_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  pending_email text check (pending_email is null or char_length(pending_email) <= 254),
  pending_code text,
  pending_at timestamptz,
  created timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.profiles from anon, authenticated, public;
-- Players read their own username and email; only the server changes anything.
grant select (user_id, username, recovery_email, pending_email) on public.profiles to authenticated;

-- Sign-ups and password-link requests per address, so the open endpoints can't be used to flood the project.
-- No policies: only the server's secret key reaches it.
create table public.attempts (
  kind text not null check (kind in ('signup', 'recover', 'link')),
  ip text not null,
  at timestamptz not null default now()
);
create index on public.attempts (kind, ip, at);
alter table public.attempts enable row level security;
revoke all on public.attempts from anon, authenticated, public;
