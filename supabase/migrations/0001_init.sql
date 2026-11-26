-- 「灵屿」MVP 数据库初始结构（数据极简原则：不存模型、提示词、任务内容）

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique, -- 可选绑定 GitHub / Google Auth；空表示匿名试玩账号
  anon_device_hash text unique,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists planets (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  seq int not null,
  seed text not null,
  engine_version text not null default '1.0.0',
  custom_name text,
  config_json jsonb not null,
  sealed_at timestamptz, -- 30 块全亮封存后写入
  created_at timestamptz not null default now(),
  unique (profile_id, seq)
);

create table if not exists planet_tiles (
  id uuid primary key default gen_random_uuid(),
  planet_id uuid not null references planets(id) on delete cascade,
  tile_index int not null check (tile_index >= 0 and tile_index < 30),
  logical_date date not null,
  medium text not null,
  total_tokens bigint not null default 0,
  ambience text not null default 'noon',
  frozen_at timestamptz, -- 本地 04:00 定格后写入
  unique (planet_id, tile_index),
  unique (planet_id, logical_date)
);

-- 唯一业务原始数据：匿名用户 + 逻辑日期 + 小时 + 不含 cache read 的 Token 数
create table if not exists hourly_token_buckets (
  id bigserial primary key,
  profile_id uuid not null references profiles(id) on delete cascade,
  logical_date date not null,
  hour smallint not null check (hour >= 0 and hour <= 23),
  tokens bigint not null check (tokens >= 0),
  source text not null default 'collector' check (source in ('collector', 'manual')),
  updated_at timestamptz not null default now(),
  unique (profile_id, logical_date, hour)
);
