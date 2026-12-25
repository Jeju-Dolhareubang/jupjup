-- Supabase > SQL Editor에 전체를 붙여넣고 Run 하세요. 여러 번 실행해도 괜찮습니다.
create table if not exists public.refs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  data jsonb not null,
  thumb text,
  created_at timestamptz not null default now()
);
create index if not exists refs_user on public.refs (user_id, id);
create table if not exists public.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null
);

-- 본인 데이터만 읽고 쓸 수 있습니다
alter table public.refs enable row level security;
alter table public.settings enable row level security;
drop policy if exists own on public.refs;
create policy own on public.refs for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists own on public.settings;
create policy own on public.settings for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.refs, public.settings from anon;
grant select, insert, update, delete on public.refs, public.settings to authenticated;

-- 썸네일 저장소 (비공개)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thumbs', 'thumbs', false, 2097152, array['image/webp','image/png','image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "drawer thumbs" on storage.objects;
create policy "drawer thumbs" on storage.objects for all to authenticated
  using (bucket_id = 'thumbs' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'thumbs' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 이미지와 영상 원본 저장소 (비공개, 파일당 50MB까지)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 52428800, array['image/webp','image/png','image/jpeg','image/gif','image/avif','video/mp4','video/webm','video/quicktime'])
on conflict (id) do nothing;
drop policy if exists "jupjup media" on storage.objects;
create policy "jupjup media" on storage.objects for all to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
