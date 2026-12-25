-- schema.sql 다음에 실행하세요. 초대 코드가 있는 사람만 가입할 수 있게 합니다. 코드 자체는 저장소에 적지 않습니다.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.invites (
  code text primary key,
  note text,
  max_uses int not null default 20,
  used int not null default 0
);
alter table private.invites enable row level security;

-- 초대가 확인된 사람. 여기에 있어야 저장하고 읽을 수 있습니다.
create table if not exists private.members (
  user_id uuid primary key references auth.users on delete cascade,
  joined_at timestamptz not null default now()
);
alter table private.members enable row level security;

-- 이메일 가입은 계정을 만들 때, SNS 가입은 처음 로그인한 뒤에 코드를 확인합니다.
-- provider는 서버만 적는 값이라 가입하는 사람이 바꿀 수 없습니다.
create or replace function private.require_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data->>'provider', '') in ('google', 'kakao') then return new; end if;
  update private.invites set used = used + 1
    where code = new.raw_user_meta_data->>'invite' and used < max_uses;
  if not found then raise exception 'invite required'; end if;
  new.raw_user_meta_data = new.raw_user_meta_data - 'invite'; -- 계정 정보에 코드를 남기지 않습니다
  return new;
end $$;
create or replace function private.add_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data->>'provider', '') not in ('google', 'kakao') then
    insert into private.members (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists require_invite on auth.users;
create trigger require_invite before insert on auth.users for each row execute function private.require_invite();
drop trigger if exists add_member on auth.users;
create trigger add_member after insert on auth.users for each row execute function private.add_member();

create or replace function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.members where user_id = (select auth.uid()));
$$;
create or replace function private.redeem_invite(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then return false; end if;
  insert into private.members (user_id) values (me) on conflict do nothing;
  if not found then return true; end if; -- 이미 확인된 사람은 코드를 또 쓰지 않습니다
  update private.invites i set used = used + 1 where i.code = redeem_invite.code and i.used < i.max_uses;
  if found then return true; end if;
  delete from private.members where user_id = me;
  return false;
end $$;
-- 화면에서 부르는 이름. 권한은 private 쪽 함수가 확인합니다.
create or replace function public.is_member() returns boolean
language sql stable security invoker set search_path = '' as $$ select private.is_member(); $$;
create or replace function public.redeem_invite(code text) returns boolean
language sql security invoker set search_path = '' as $$ select private.redeem_invite(code); $$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.is_member(), public.redeem_invite(text) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_member(), private.redeem_invite(text), public.is_member(), public.redeem_invite(text) to authenticated;

-- 초대가 확인된 사람만, 본인 데이터만
drop policy if exists own on public.refs;
create policy own on public.refs for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_member()))
  with check (user_id = (select auth.uid()) and (select private.is_member()));
drop policy if exists own on public.settings;
create policy own on public.settings for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_member()))
  with check (user_id = (select auth.uid()) and (select private.is_member()));
drop policy if exists "drawer thumbs" on storage.objects;
create policy "drawer thumbs" on storage.objects for all to authenticated
  using (bucket_id = 'thumbs' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_member()))
  with check (bucket_id = 'thumbs' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_member()));
