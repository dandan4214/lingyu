-- 「灵屿」v5.1 多账号独立星球与云端同步扩展迁移（对齐本地 accounts.ts / store.ts 契约）
-- 严格延续数据极简与隐私红线：绝不存储任何代码、对话原文或模型名称。

alter table profiles
  add column if not exists avatar_emoji text not null default '🪐',
  add column if not exists sync_token_hash text unique,
  add column if not exists planet_start_date date,
  add column if not exists archived_dates date[] not null default '{}',
  add column if not exists memory_planet_checked boolean not null default false;

alter table planets
  add column if not exists theme_override text not null default 'auto',
  add column if not exists is_memory_planet boolean not null default false,
  add column if not exists started_at date,
  add column if not exists lit_days int not null default 0,
  add column if not exists total_tokens bigint not null default 0,
  add column if not exists peak_day_tokens bigint not null default 0,
  add column if not exists dominant_ambience text not null default 'noon',
  add column if not exists medium_counts jsonb not null default '{}'::jsonb;

alter table planet_tiles
  add column if not exists landmark_id text,
  add column if not exists easter_egg_unlocked boolean not null default false,
  add column if not exists hourly_json jsonb not null default '{}'::jsonb;

-- 启用行级安全策略（RLS）：每个云端登录账号只能读写自己的星球与地皮档案
alter table profiles enable row level security;
alter table planets enable row level security;
alter table planet_tiles enable row level security;
alter table hourly_token_buckets enable row level security;

drop policy if exists "profiles_owner_rw" on profiles;
create policy "profiles_owner_rw" on profiles
  for all using (auth.uid() = auth_user_id) with check (auth.uid() = auth_user_id);

drop policy if exists "planets_owner_rw" on planets;
create policy "planets_owner_rw" on planets
  for all using (
    exists (select 1 from profiles p where p.id = planets.profile_id and p.auth_user_id = auth.uid())
  ) with check (
    exists (select 1 from profiles p where p.id = planets.profile_id and p.auth_user_id = auth.uid())
  );

drop policy if exists "planet_tiles_owner_rw" on planet_tiles;
create policy "planet_tiles_owner_rw" on planet_tiles
  for all using (
    exists (
      select 1 from planets pl
      join profiles p on p.id = pl.profile_id
      where pl.id = planet_tiles.planet_id and p.auth_user_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from planets pl
      join profiles p on p.id = pl.profile_id
      where pl.id = planet_tiles.planet_id and p.auth_user_id = auth.uid()
    )
  );

drop policy if exists "hourly_buckets_owner_rw" on hourly_token_buckets;
create policy "hourly_buckets_owner_rw" on hourly_token_buckets
  for all using (
    exists (select 1 from profiles p where p.id = hourly_token_buckets.profile_id and p.auth_user_id = auth.uid())
  ) with check (
    exists (select 1 from profiles p where p.id = hourly_token_buckets.profile_id and p.auth_user_id = auth.uid())
  );
