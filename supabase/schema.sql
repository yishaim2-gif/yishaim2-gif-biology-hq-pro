-- =============================================================================
-- מפקדת הביולוגיה PRO v2.0 — Supabase Cloud Schema (Idempotent)
-- Paste this entire script once into Supabase -> SQL Editor -> Run
-- =============================================================================

-- 1. Shared App State (questions, flashcards, progress, schedule, siteConfig, leaderboard)
create table if not exists public.biohq_state (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. Real-time Group Chat Messages
create table if not exists public.chat_messages (
  id text primary key,
  player_name text not null,
  text text not null default '',
  reply_to_id text,
  reply_preview text,
  attachment_url text,
  attachment_name text,
  shared_question jsonb,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_created_at on public.chat_messages (created_at desc);

-- 3. Real-time Live Group Practice Rooms
create table if not exists public.live_rooms (
  id text primary key,
  title text not null,
  host_name text not null,
  unit_id integer not null default 0,
  question_ids jsonb not null default '[]'::jsonb,
  participants jsonb not null default '[]'::jsonb,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create index if not exists idx_live_rooms_created_at on public.live_rooms (created_at desc);

-- 4. Storage Bucket for Shared Summaries & Mock Exams
insert into storage.buckets (id, name, public)
values ('summaries', 'summaries', true)
on conflict (id) do nothing;

-- 5. Row Level Security (Open to private group via anon key; Admin mutations gated in Next.js API)
alter table public.biohq_state enable row level security;
alter table public.chat_messages enable row level security;
alter table public.live_rooms enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'biohq_state' and policyname = 'biohq_state_all') then
    create policy biohq_state_all on public.biohq_state for all using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'chat_messages' and policyname = 'chat_messages_all') then
    create policy chat_messages_all on public.chat_messages for all using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'live_rooms' and policyname = 'live_rooms_all') then
    create policy live_rooms_all on public.live_rooms for all using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'summaries_public_all') then
    create policy summaries_public_all on storage.objects for all using (bucket_id = 'summaries') with check (bucket_id = 'summaries');
  end if;
end $$;

-- 6. Enable Supabase Realtime on chat_messages and live_rooms
do $$
begin
  begin
    alter publication supabase_realtime add table public.chat_messages;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.live_rooms;
  exception when duplicate_object then null;
  end;
end $$;
