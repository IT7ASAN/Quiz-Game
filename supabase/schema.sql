-- ============================================================
-- Quiz Game — Supabase schema
-- Run this in: Supabase Dashboard → SQL Editor → New query
-- ============================================================

-- Profiles: one row per auth user
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    username text unique not null,
    display_name text not null default '',
    avatar_url text,
    created_at timestamptz not null default now()
);

-- Auto-create a profile when a user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
    insert into public.profiles (id, username, display_name)
    values (
        new.id,
        coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
        coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1))
    )
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- Friendships: pending → accepted
create table if not exists public.friendships (
    id uuid primary key default gen_random_uuid(),
    requester_id uuid not null references auth.users(id) on delete cascade,
    addressee_id uuid not null references auth.users(id) on delete cascade,
    status text not null default 'pending' check (status in ('pending','accepted')),
    created_at timestamptz not null default now(),
    unique (requester_id, addressee_id)
);

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;

-- profiles: any signed-in user can read; users manage their own row
create policy "profiles readable by authenticated"
    on public.profiles for select
    to authenticated using (true);

create policy "profiles insert own"
    on public.profiles for insert
    to authenticated with check (auth.uid() = id);

create policy "profiles update own"
    on public.profiles for update
    to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- friendships: participants can read their own rows
create policy "friendships readable by participants"
    on public.friendships for select
    to authenticated using (auth.uid() = requester_id or auth.uid() = addressee_id);

create policy "friendships insert as requester"
    on public.friendships for insert
    to authenticated with check (auth.uid() = requester_id);

create policy "friendships update participants"
    on public.friendships for update
    to authenticated using (auth.uid() = requester_id or auth.uid() = addressee_id)
    with check (auth.uid() = requester_id or auth.uid() = addressee_id);

create policy "friendships delete participants"
    on public.friendships for delete
    to authenticated using (auth.uid() = requester_id or auth.uid() = addressee_id);
