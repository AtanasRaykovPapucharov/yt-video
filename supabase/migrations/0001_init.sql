-- Ъндърграунд кукловод — облачно пазене на епизоди.
-- Пусни веднъж: Supabase → SQL Editor → вмъкни целия файл → Run
-- (или `supabase db push`, ако ползваш Supabase CLI).
--
-- Всеки вижда и пипа само своите епизоди и своята папка със звук (Row Level Security).

-- ---------------------------------------------------------------- епизоди
create table if not exists public.episodes (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null check (char_length(id) between 4 and 64),
  name       text        not null default '' check (char_length(name) <= 120),
  settings   jsonb       not null default '{}'::jsonb,  -- визия, сцена, надписи, пулт
  perf       jsonb       not null default '[]'::jsonb,  -- маркерите от пътечката „Кукловод“
  files      jsonb       not null default '{}'::jsonb,  -- { <файл>: { name, size, type, path } } — звук и снимки; клиповете са в settings.tracks
  dur        double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

comment on table public.episodes is 'Епизоди на „Ъндърграунд кукловод“ — по един ред на епизод, звукът е в storage „audio“.';

create index if not exists episodes_user_updated_idx on public.episodes (user_id, updated_at desc);

alter table public.episodes enable row level security;

drop policy if exists "episodes: read own" on public.episodes;
create policy "episodes: read own" on public.episodes
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "episodes: insert own" on public.episodes;
create policy "episodes: insert own" on public.episodes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "episodes: update own" on public.episodes;
create policy "episodes: update own" on public.episodes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "episodes: delete own" on public.episodes;
create policy "episodes: delete own" on public.episodes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------- звук и снимки
-- Частна кофа; пътят е <user_id>/<епизод>/<файл>. До 200 MB на файл.
-- Снимките за плакатите също са тук (смалени до 1600 px, JPEG) — кофата не ограничава типа.
insert into storage.buckets (id, name, public, file_size_limit)
values ('audio', 'audio', false, 209715200)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "audio: read own" on storage.objects;
create policy "audio: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "audio: insert own" on storage.objects;
create policy "audio: insert own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'audio' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "audio: update own" on storage.objects;
create policy "audio: update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'audio' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "audio: delete own" on storage.objects;
create policy "audio: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
