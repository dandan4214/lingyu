-- 灵屿（Lingyu）设备级受限采集凭证与一次性配对迁移（0004）
-- 目标：
-- 1. 一次授权、设备独立、仅限 usage:write 的短效 access + 轮换 refresh 凭证，彻底替代将网页 1 小时 Supabase JWT 写入本机；
-- 2. 浏览器退出登录不影响设备凭证，用户在网页一键撤销后设备立刻失效；
-- 3. 服务端锁定可信 binding_logical_date 与 account_zone，配合数据库边界保护非用量字段不被越权篡改；
-- 4. 采集设备与服务端仍无需 service_role 密钥。

create table if not exists public.cloud_collector_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  device_id text not null check (length(device_id) between 4 and 64),
  device_label text not null default '' check (length(device_label) <= 64),
  binding_logical_date text not null check (binding_logical_date ~ '^\d{4}-\d{2}-\d{2}$'),
  account_zone text not null default 'Asia/Shanghai' check (length(account_zone) between 1 and 64),
  scope text not null default 'usage:write' check (scope = 'usage:write'),
  access_token_hash text not null check (length(access_token_hash) = 64),
  access_expires_at timestamptz not null,
  refresh_token_hash text not null check (length(refresh_token_hash) = 64),
  refresh_expires_at timestamptz not null,
  previous_refresh_token_hash text check (previous_refresh_token_hash is null or length(previous_refresh_token_hash) = 64),
  previous_refresh_grace_until timestamptz,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  last_refreshed_at timestamptz,
  revoked_at timestamptz,
  unique (user_id, device_id)
);

create unique index if not exists idx_cloud_collector_devices_access_hash
  on public.cloud_collector_devices (access_token_hash);

create unique index if not exists idx_cloud_collector_devices_refresh_hash
  on public.cloud_collector_devices (refresh_token_hash);

create table if not exists public.cloud_collector_pairings (
  code_hash text primary key check (length(code_hash) = 64),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  binding_logical_date text not null check (binding_logical_date ~ '^\d{4}-\d{2}-\d{2}$'),
  account_zone text not null default 'Asia/Shanghai' check (length(account_zone) between 1 and 64),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.cloud_collector_devices enable row level security;
alter table public.cloud_collector_pairings enable row level security;

revoke all on public.cloud_collector_devices from public, anon, authenticated;
grant select, insert, update on public.cloud_collector_devices to authenticated;

drop policy if exists cloud_collector_devices_read_own on public.cloud_collector_devices;
create policy cloud_collector_devices_read_own on public.cloud_collector_devices
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists cloud_collector_devices_insert_own on public.cloud_collector_devices;
create policy cloud_collector_devices_insert_own on public.cloud_collector_devices
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists cloud_collector_devices_update_own on public.cloud_collector_devices;
create policy cloud_collector_devices_update_own on public.cloud_collector_devices
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.cloud_collector_pairings from public, anon, authenticated;
grant select, insert, delete on public.cloud_collector_pairings to authenticated;

drop policy if exists cloud_collector_pairings_read_own on public.cloud_collector_pairings;
create policy cloud_collector_pairings_read_own on public.cloud_collector_pairings
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists cloud_collector_pairings_insert_own on public.cloud_collector_pairings;
create policy cloud_collector_pairings_insert_own on public.cloud_collector_pairings
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists cloud_collector_pairings_delete_own on public.cloud_collector_pairings;
create policy cloud_collector_pairings_delete_own on public.cloud_collector_pairings
  for delete to authenticated using (auth.uid() = user_id);

-- 1. 一次性配对码兑换设备级 usage:write 凭证（原子消费，仅可用一次）
create or replace function public.lingyu_device_exchange_pair_code(
  p_code_hash text,
  p_device_id text,
  p_device_label text,
  p_access_hash text,
  p_access_expires_at timestamptz,
  p_refresh_hash text,
  p_refresh_expires_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pair public.cloud_collector_pairings%rowtype;
  v_dev public.cloud_collector_devices%rowtype;
begin
  if p_code_hash is null or length(p_code_hash) <> 64
     or p_device_id is null or length(p_device_id) < 4 or length(p_device_id) > 64
     or p_access_hash is null or length(p_access_hash) <> 64
     or p_refresh_hash is null or length(p_refresh_hash) <> 64 then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_pair
  from public.cloud_collector_pairings
  where code_hash = p_code_hash
  for update;

  if not found or v_pair.consumed_at is not null or v_pair.expires_at <= now() then
    return jsonb_build_object('status', 'invalid');
  end if;

  update public.cloud_collector_pairings
  set consumed_at = now()
  where code_hash = v_pair.code_hash;

  insert into public.cloud_collector_devices (
    user_id,
    device_id,
    device_label,
    binding_logical_date,
    account_zone,
    scope,
    access_token_hash,
    access_expires_at,
    refresh_token_hash,
    refresh_expires_at,
    previous_refresh_token_hash,
    previous_refresh_grace_until,
    revoked_at
  ) values (
    v_pair.user_id,
    p_device_id,
    left(coalesce(p_device_label, ''), 64),
    v_pair.binding_logical_date,
    v_pair.account_zone,
    'usage:write',
    p_access_hash,
    p_access_expires_at,
    p_refresh_hash,
    p_refresh_expires_at,
    null,
    null,
    null
  )
  on conflict (user_id, device_id) do update set
    device_label = case when length(excluded.device_label) > 0 then excluded.device_label else public.cloud_collector_devices.device_label end,
    binding_logical_date = case
      when public.cloud_collector_devices.revoked_at is not null then excluded.binding_logical_date
      else least(public.cloud_collector_devices.binding_logical_date, excluded.binding_logical_date)
    end,
    account_zone = excluded.account_zone,
    access_token_hash = excluded.access_token_hash,
    access_expires_at = excluded.access_expires_at,
    refresh_token_hash = excluded.refresh_token_hash,
    refresh_expires_at = excluded.refresh_expires_at,
    previous_refresh_token_hash = null,
    previous_refresh_grace_until = null,
    revoked_at = null
  returning * into v_dev;

  return jsonb_build_object(
    'status', 'ok',
    'user_id', v_dev.user_id,
    'device_id', v_dev.device_id,
    'binding_logical_date', v_dev.binding_logical_date,
    'account_zone', v_dev.account_zone,
    'scope', v_dev.scope,
    'access_expires_at', v_dev.access_expires_at,
    'refresh_expires_at', v_dev.refresh_expires_at
  );
end;
$$;

-- 2. 设备级受限续期（轮换 refresh_token + 短效 access_token，支持 30s 断网宽限并拦截重放）
create or replace function public.lingyu_device_refresh(
  p_device_id text,
  p_refresh_hash text,
  p_new_access_hash text,
  p_new_access_expires_at timestamptz,
  p_new_refresh_hash text,
  p_new_refresh_expires_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dev public.cloud_collector_devices%rowtype;
  v_matched_previous boolean := false;
begin
  if p_device_id is null or p_refresh_hash is null or length(p_refresh_hash) <> 64
     or p_new_access_hash is null or length(p_new_access_hash) <> 64
     or p_new_refresh_hash is null or length(p_new_refresh_hash) <> 64 then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_dev
  from public.cloud_collector_devices
  where device_id = p_device_id
    and (refresh_token_hash = p_refresh_hash or previous_refresh_token_hash = p_refresh_hash)
  limit 1
  for update;

  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;

  if v_dev.revoked_at is not null then
    return jsonb_build_object('status', 'revoked');
  end if;

  v_matched_previous := (v_dev.refresh_token_hash <> p_refresh_hash and v_dev.previous_refresh_token_hash = p_refresh_hash);
  if v_matched_previous then
    if v_dev.previous_refresh_grace_until is null or v_dev.previous_refresh_grace_until < now() then
      -- 检测到过期的旧 refresh token 重放：立即撤销该设备防盗用
      update public.cloud_collector_devices
      set revoked_at = now()
      where id = v_dev.id;
      return jsonb_build_object('status', 'revoked');
    end if;
  end if;

  if v_dev.refresh_expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;

  update public.cloud_collector_devices
  set
    previous_refresh_token_hash = case when v_matched_previous then previous_refresh_token_hash else refresh_token_hash end,
    previous_refresh_grace_until = now() + interval '30 seconds',
    access_token_hash = p_new_access_hash,
    access_expires_at = p_new_access_expires_at,
    refresh_token_hash = p_new_refresh_hash,
    refresh_expires_at = p_new_refresh_expires_at,
    last_refreshed_at = now()
  where id = v_dev.id
  returning * into v_dev;

  return jsonb_build_object(
    'status', 'ok',
    'user_id', v_dev.user_id,
    'device_id', v_dev.device_id,
    'binding_logical_date', v_dev.binding_logical_date,
    'account_zone', v_dev.account_zone,
    'scope', v_dev.scope,
    'access_expires_at', v_dev.access_expires_at,
    'refresh_expires_at', v_dev.refresh_expires_at
  );
end;
$$;

-- 3. 设备级读取用量同步状态（严格校验未撤销且未过期，返回可信 binding_logical_date 与 account_zone）
create or replace function public.lingyu_device_read_usage_state(
  p_device_id text,
  p_access_hash text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dev public.cloud_collector_devices%rowtype;
  v_row public.cloud_account_states%rowtype;
begin
  if p_device_id is null or p_access_hash is null or length(p_access_hash) <> 64 then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_dev
  from public.cloud_collector_devices
  where device_id = p_device_id
    and access_token_hash = p_access_hash
  limit 1;

  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;

  if v_dev.revoked_at is not null then
    return jsonb_build_object('status', 'revoked');
  end if;

  if v_dev.access_expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;

  select * into v_row
  from public.cloud_account_states
  where user_id = v_dev.user_id;

  if not found then
    return jsonb_build_object(
      'status', 'ok',
      'user_id', v_dev.user_id,
      'device_id', v_dev.device_id,
      'binding_logical_date', v_dev.binding_logical_date,
      'account_zone', v_dev.account_zone,
      'scope', v_dev.scope,
      'exists', false,
      'revision', null,
      'state', null
    );
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'user_id', v_dev.user_id,
    'device_id', v_dev.device_id,
    'binding_logical_date', v_dev.binding_logical_date,
    'account_zone', v_dev.account_zone,
    'scope', v_dev.scope,
    'exists', true,
    'revision', v_row.revision,
    'state', v_row.state
  );
end;
$$;

-- 4. 设备级提交用量状态（数据库层强制最小权限：仅允许合并用量与诊断字段，不可改星名/种子/封存/手工记录/时区）
create or replace function public.lingyu_device_commit_usage_state(
  p_device_id text,
  p_access_hash text,
  p_expected_revision bigint,
  p_next_state jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dev public.cloud_collector_devices%rowtype;
  v_cur public.cloud_account_states%rowtype;
  v_cur_profile jsonb;
  v_next_profile jsonb;
  v_safe_profile jsonb;
  v_safe_state jsonb;
  v_new_rev bigint;
begin
  if p_device_id is null or p_access_hash is null or length(p_access_hash) <> 64
     or p_next_state is null or jsonb_typeof(p_next_state) <> 'object' then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_dev
  from public.cloud_collector_devices
  where device_id = p_device_id
    and access_token_hash = p_access_hash
  limit 1;

  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;

  if v_dev.revoked_at is not null then
    return jsonb_build_object('status', 'revoked');
  end if;

  if v_dev.access_expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;

  if p_expected_revision is null then
    begin
      insert into public.cloud_account_states (user_id, revision, state)
      values (v_dev.user_id, 0, p_next_state)
      returning revision into v_new_rev;
    exception when unique_violation then
      return jsonb_build_object('status', 'conflict');
    end;
  else
    select * into v_cur
    from public.cloud_account_states
    where user_id = v_dev.user_id
      and revision = p_expected_revision
    for update;

    if not found then
      return jsonb_build_object('status', 'conflict');
    end if;

    v_cur_profile := coalesce(v_cur.state -> 'profile', '{}'::jsonb);
    v_next_profile := coalesce(p_next_state -> 'profile', '{}'::jsonb);

    -- 严格仅放行用量与诊断子字段，禁止设备 token 改写星名/种子/封存/手工/时区
    v_safe_profile := v_cur_profile;
    if v_next_profile ? 'days' and jsonb_typeof(v_next_profile -> 'days') = 'object' then
      v_safe_profile := jsonb_set(v_safe_profile, '{days}', v_next_profile -> 'days', true);
    end if;
    if v_next_profile ? 'usageInsights' then
      v_safe_profile := jsonb_set(v_safe_profile, '{usageInsights}', v_next_profile -> 'usageInsights', true);
    end if;
    if v_next_profile ? 'lastSyncAt' then
      v_safe_profile := jsonb_set(v_safe_profile, '{lastSyncAt}', v_next_profile -> 'lastSyncAt', true);
    end if;
    if v_next_profile ? 'bridgePastBuckets' then
      v_safe_profile := jsonb_set(v_safe_profile, '{bridgePastBuckets}', v_next_profile -> 'bridgePastBuckets', true);
    else
      v_safe_profile := v_safe_profile - 'bridgePastBuckets';
    end if;
    if v_next_profile ? 'memoryPlanetChecked' then
      v_safe_profile := jsonb_set(v_safe_profile, '{memoryPlanetChecked}', v_next_profile -> 'memoryPlanetChecked', true);
    end if;
    if (v_cur_profile -> 'planetStartDate') is null or jsonb_typeof(v_cur_profile -> 'planetStartDate') = 'null' then
      if v_next_profile ? 'planetStartDate' then
        v_safe_profile := jsonb_set(v_safe_profile, '{planetStartDate}', v_next_profile -> 'planetStartDate', true);
      end if;
    end if;

    v_safe_state := v_cur.state;
    if p_next_state ? 'devices' and jsonb_typeof(p_next_state -> 'devices') = 'object' then
      v_safe_state := jsonb_set(v_safe_state, '{devices}', p_next_state -> 'devices', true);
    end if;
    if p_next_state ? 'deviceHistory' and jsonb_typeof(p_next_state -> 'deviceHistory') = 'object' then
      v_safe_state := jsonb_set(v_safe_state, '{deviceHistory}', p_next_state -> 'deviceHistory', true);
    else
      v_safe_state := v_safe_state - 'deviceHistory';
    end if;
    if p_next_state ? 'legacyHistoryBuckets' and jsonb_typeof(p_next_state -> 'legacyHistoryBuckets') = 'object' then
      v_safe_state := jsonb_set(v_safe_state, '{legacyHistoryBuckets}', p_next_state -> 'legacyHistoryBuckets', true);
    else
      v_safe_state := v_safe_state - 'legacyHistoryBuckets';
    end if;
    if p_next_state ? 'deviceInsights' and jsonb_typeof(p_next_state -> 'deviceInsights') = 'object' then
      v_safe_state := jsonb_set(v_safe_state, '{deviceInsights}', p_next_state -> 'deviceInsights', true);
    end if;
    v_safe_state := jsonb_set(v_safe_state, '{profile}', v_safe_profile, true);

    update public.cloud_account_states
    set revision = p_expected_revision + 1,
        state = v_safe_state
    where user_id = v_dev.user_id
      and revision = p_expected_revision
    returning revision into v_new_rev;

    if not found then
      return jsonb_build_object('status', 'conflict');
    end if;
  end if;

  update public.cloud_collector_devices
  set last_used_at = now()
  where id = v_dev.id;

  return jsonb_build_object('status', 'ok', 'revision', v_new_rev);
end;
$$;

revoke all on function public.lingyu_device_exchange_pair_code(text, text, text, text, timestamptz, text, timestamptz) from public;
grant execute on function public.lingyu_device_exchange_pair_code(text, text, text, text, timestamptz, text, timestamptz) to anon, authenticated;

revoke all on function public.lingyu_device_refresh(text, text, text, timestamptz, text, timestamptz) from public;
grant execute on function public.lingyu_device_refresh(text, text, text, timestamptz, text, timestamptz) to anon, authenticated;

revoke all on function public.lingyu_device_read_usage_state(text, text) from public;
grant execute on function public.lingyu_device_read_usage_state(text, text) to anon, authenticated;

revoke all on function public.lingyu_device_commit_usage_state(text, text, bigint, jsonb) from public;
grant execute on function public.lingyu_device_commit_usage_state(text, text, bigint, jsonb) to anon, authenticated;
