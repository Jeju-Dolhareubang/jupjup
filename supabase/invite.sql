-- 초대 코드가 있는 사람만 가입할 수 있게 합니다. 코드 자체는 저장소에 적지 않습니다.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.invites (
  code text primary key,
  note text,
  max_uses int not null default 20,
  used int not null default 0
);
alter table private.invites enable row level security;
create or replace function private.require_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update private.invites set used = used + 1
    where code = new.raw_user_meta_data->>'invite' and used < max_uses;
  if not found then raise exception 'invite required'; end if;
  new.raw_user_meta_data = new.raw_user_meta_data - 'invite'; -- 계정 정보에 코드를 남기지 않습니다
  return new;
end $$;
revoke all on function private.require_invite() from public, anon, authenticated;
drop trigger if exists require_invite on auth.users;
create trigger require_invite before insert on auth.users for each row execute function private.require_invite();
