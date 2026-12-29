-- 灵屿（Lingyu）第一方结构化采集诊断迁移（0005）
-- 目标：
-- 1. 仅存储严格白名单枚举与非敏感元数据（固定阶段、错误码、兼容版号、宿主类别、服务端返回类别、重试状态/次数、UTC 时间、匿名诊断编号）；
--    在表约束层物理杜绝命令、原始报错文本/堆栈、文件路径、代码、提示词/输出、邮箱、凭证或具体 Token 用量入库；
-- 2. 支持同源故障重复合并、失败与恢复关联（resolved_diag_id）、有限保留（30 天 + 单账号最多 200 条）与窗口限流；
-- 3. 保持设备凭证最小权限：仅允许未撤销且未过期的设备写入自身诊断，被撤销设备严格拒绝且无法借上报重新获权；
-- 4. 后台检索权限最小化：普通匿名与登录用户均无法跨账号查表，私密后台检索函数仅授予 service_role（及库所有者）。

create table if not exists public.collector_diagnostics (
  id uuid primary key default gen_random_uuid(),
  diag_id text not null check (diag_id ~ '^LYD-[A-Z0-9]{6,16}$'),
  incident_key text not null check (length(incident_key) between 3 and 128),
  user_id uuid references auth.users(id) on delete cascade,
  device_id text check (device_id is null or length(device_id) between 4 and 64),
  source text not null check (source in ('client', 'server')),
  event_kind text not null check (event_kind in ('failure', 'degraded', 'recovered')),
  stage text not null check (
    stage in (
      'pairing',
      'detect_host',
      'read_parse',
      'aggregate',
      'token_refresh',
      'upload',
      'server_validate_merge',
      'watcher_fallback'
    )
  ),
  error_code text not null check (error_code ~ '^[A-Z0-9_]{3,48}$'),
  compat_version text not null check (compat_version ~ '^[a-zA-Z0-9._-]{1,24}$'),
  host_category text not null check (
    host_category in (
      'claude-code',
      'codex',
      'antigravity',
      'workbuddy',
      'gemini-cli',
      'opencode',
      'cline',
      'multi',
      'desktop',
      'web',
      'cli',
      'unknown'
    )
  ),
  server_response_category text not null check (
    server_response_category in (
      'none',
      'network_error',
      'timeout',
      'http_2xx',
      'http_400',
      'http_401_expired',
      'http_401_revoked',
      'http_401_invalid',
      'http_403',
      'http_409_conflict',
      'http_429_rate_limit',
      'http_5xx'
    )
  ),
  retry_state text not null check (
    retry_state in (
      'none',
      'scheduled',
      'retrying',
      'exhausted',
      'blocked_auth',
      'degraded_polling',
      'recovered'
    )
  ),
  retry_count integer not null default 0 check (retry_count between 0 and 9999),
  occurrence_count integer not null default 1 check (occurrence_count between 1 and 100000),
  resolved_diag_id text check (resolved_diag_id is null or resolved_diag_id ~ '^LYD-[A-Z0-9]{6,16}$'),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_collector_diagnostics_diag_id
  on public.collector_diagnostics (diag_id);

create index if not exists idx_collector_diagnostics_resolved_diag_id
  on public.collector_diagnostics (resolved_diag_id)
  where resolved_diag_id is not null;

create index if not exists idx_collector_diagnostics_stage_code_time
  on public.collector_diagnostics (stage, error_code, last_seen_at desc);

create index if not exists idx_collector_diagnostics_last_seen
  on public.collector_diagnostics (last_seen_at desc);

create index if not exists idx_collector_diagnostics_user_time
  on public.collector_diagnostics (user_id, last_seen_at desc)
  where user_id is not null;

create index if not exists idx_collector_diagnostics_dedup
  on public.collector_diagnostics (coalesce(device_id, ''), incident_key, event_kind, last_seen_at desc);

create table if not exists public.collector_diagnostic_rate_limits (
  bucket_key text primary key check (length(bucket_key) between 3 and 96),
  window_started_at timestamptz not null default now(),
  request_count integer not null default 1 check (request_count >= 0)
);

alter table public.collector_diagnostics enable row level security;
alter table public.collector_diagnostic_rate_limits enable row level security;

revoke all on public.collector_diagnostics from public, anon, authenticated;
revoke all on public.collector_diagnostic_rate_limits from public, anon, authenticated;

-- 内部辅助：限流门控（仅由 SECURITY DEFINER RPC 调用）
create or replace function public.lingyu_diag_check_rate_limit(
  p_bucket_key text,
  p_window_seconds integer,
  p_max_requests integer
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.collector_diagnostic_rate_limits%rowtype;
  v_now timestamptz := now();
begin
  select * into v_row
  from public.collector_diagnostic_rate_limits
  where bucket_key = p_bucket_key
  for update;

  if not found then
    insert into public.collector_diagnostic_rate_limits (bucket_key, window_started_at, request_count)
    values (p_bucket_key, v_now, 1)
    on conflict (bucket_key) do update set
      window_started_at = case
        when public.collector_diagnostic_rate_limits.window_started_at + make_interval(secs => p_window_seconds) <= v_now
          then v_now
        else public.collector_diagnostic_rate_limits.window_started_at
      end,
      request_count = case
        when public.collector_diagnostic_rate_limits.window_started_at + make_interval(secs => p_window_seconds) <= v_now
          then 1
        else public.collector_diagnostic_rate_limits.request_count + 1
      end;
    return true;
  end if;

  if v_row.window_started_at + make_interval(secs => p_window_seconds) <= v_now then
    update public.collector_diagnostic_rate_limits
    set window_started_at = v_now,
        request_count = 1
    where bucket_key = p_bucket_key;
    return true;
  end if;

  if v_row.request_count >= p_max_requests then
    return false;
  end if;

  update public.collector_diagnostic_rate_limits
  set request_count = request_count + 1
  where bucket_key = p_bucket_key;
  return true;
end;
$$;

-- 内部辅助：单条结构化诊断写入（重复合并 + 恢复关联）
create or replace function public.lingyu_diag_upsert_event(
  p_user_id uuid,
  p_device_id text,
  p_source text,
  p_diag_id text,
  p_incident_key text,
  p_event_kind text,
  p_stage text,
  p_error_code text,
  p_compat_version text,
  p_host_category text,
  p_server_response_category text,
  p_retry_state text,
  p_retry_count integer,
  p_resolved_diag_id text,
  p_occurred_at timestamptz
) returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_occurred timestamptz := coalesce(p_occurred_at, v_now);
  v_existing public.collector_diagnostics%rowtype;
  v_safe_retry integer := greatest(0, least(9999, coalesce(p_retry_count, 0)));
begin
  if v_occurred > v_now + interval '5 minutes' or v_occurred < v_now - interval '30 days' then
    v_occurred := v_now;
  end if;

  -- 若为恢复事件且携带原故障 diag_id，自动回填同归属原故障的 resolved_at 与 retry_state
  if p_event_kind = 'recovered' and p_resolved_diag_id is not null then
    update public.collector_diagnostics
    set resolved_at = coalesce(resolved_at, v_occurred),
        retry_state = 'recovered',
        last_seen_at = greatest(last_seen_at, v_occurred)
    where diag_id = p_resolved_diag_id
      and (
        (p_user_id is not null and user_id = p_user_id)
        or (p_user_id is null and p_device_id is not null and device_id = p_device_id)
      );
  end if;

  -- 6 小时窗口内同归属、同 incident_key、同 event_kind 重复合并（避免轮询与并发重试刷表）
  select * into v_existing
  from public.collector_diagnostics
  where coalesce(device_id, '') = coalesce(p_device_id, '')
    and (
      (p_user_id is not null and user_id = p_user_id)
      or (p_user_id is null and user_id is null)
    )
    and incident_key = p_incident_key
    and event_kind = p_event_kind
    and coalesce(resolved_diag_id, '') = coalesce(p_resolved_diag_id, '')
    and last_seen_at >= v_now - interval '6 hours'
    and (p_event_kind = 'recovered' or resolved_at is null)
  order by last_seen_at desc
  limit 1
  for update;

  if found then
    update public.collector_diagnostics
    set occurrence_count = least(100000, occurrence_count + 1),
        last_seen_at = greatest(last_seen_at, v_occurred),
        retry_state = p_retry_state,
        retry_count = greatest(retry_count, v_safe_retry),
        server_response_category = p_server_response_category,
        compat_version = p_compat_version
    where id = v_existing.id;
    return v_existing.diag_id;
  end if;

  insert into public.collector_diagnostics (
    diag_id,
    incident_key,
    user_id,
    device_id,
    source,
    event_kind,
    stage,
    error_code,
    compat_version,
    host_category,
    server_response_category,
    retry_state,
    retry_count,
    occurrence_count,
    resolved_diag_id,
    first_seen_at,
    last_seen_at,
    resolved_at
  ) values (
    p_diag_id,
    p_incident_key,
    p_user_id,
    p_device_id,
    p_source,
    p_event_kind,
    p_stage,
    p_error_code,
    p_compat_version,
    p_host_category,
    p_server_response_category,
    p_retry_state,
    v_safe_retry,
    1,
    p_resolved_diag_id,
    v_occurred,
    v_occurred,
    case when p_event_kind = 'recovered' then v_occurred else null end
  );
  return p_diag_id;
end;
$$;

-- 内部辅助：有限保留清理（已登录用户 30 天 + 最多 200 条；未归属服务端拒绝 7 天 + 最多 200 条）
create or replace function public.lingyu_diag_prune_retention(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is not null then
    delete from public.collector_diagnostics
    where user_id = p_user_id
      and last_seen_at < now() - interval '30 days';

    delete from public.collector_diagnostics
    where id in (
      select id
      from public.collector_diagnostics
      where user_id = p_user_id
      order by last_seen_at desc
      offset 200
    );
  else
    delete from public.collector_diagnostics
    where user_id is null
      and last_seen_at < now() - interval '7 days';

    delete from public.collector_diagnostics
    where id in (
      select id
      from public.collector_diagnostics
      where user_id is null
      order by last_seen_at desc
      offset 200
    );
  end if;
end;
$$;

-- 1. 设备级受限凭证上报诊断（严格校验未撤销且未过期；撤销设备绝不可借此获权或写库）
create or replace function public.lingyu_device_report_diagnostics(
  p_device_id text,
  p_access_hash text,
  p_events jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dev public.cloud_collector_devices%rowtype;
  v_item jsonb;
  v_count integer := 0;
  v_accepted integer := 0;
  v_diag_ids jsonb := '[]'::jsonb;
  v_written_id text;
begin
  if p_device_id is null or p_access_hash is null or length(p_access_hash) <> 64
     or p_events is null or jsonb_typeof(p_events) <> 'array' then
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

  if not public.lingyu_diag_check_rate_limit('dev:' || v_dev.device_id, 300, 30) then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  for v_item in select * from jsonb_array_elements(p_events)
  loop
    v_count := v_count + 1;
    exit when v_count > 20;
    if jsonb_typeof(v_item) <> 'object' then
      continue;
    end if;
    begin
      v_written_id := public.lingyu_diag_upsert_event(
        v_dev.user_id,
        v_dev.device_id,
        'client',
        v_item ->> 'diagId',
        v_item ->> 'incidentKey',
        v_item ->> 'eventKind',
        v_item ->> 'stage',
        v_item ->> 'errorCode',
        v_item ->> 'compatVersion',
        v_item ->> 'hostCategory',
        v_item ->> 'serverResponseCategory',
        v_item ->> 'retryState',
        coalesce((v_item ->> 'retryCount')::integer, 0),
        v_item ->> 'resolvedDiagId',
        nullif(v_item ->> 'occurredAt', '')::timestamptz
      );
      v_accepted := v_accepted + 1;
      v_diag_ids := v_diag_ids || to_jsonb(v_written_id);
    exception when others then
      -- 单条格式不合规静默丢弃，不阻断同批其他合法事件
      continue;
    end;
  end loop;

  perform public.lingyu_diag_prune_retention(v_dev.user_id);

  return jsonb_build_object(
    'status', 'ok',
    'accepted', v_accepted,
    'diagIds', v_diag_ids
  );
end;
$$;

-- 2. 已登录网页/桌面会话上报诊断（仅限 auth.uid() 本人）
create or replace function public.lingyu_session_report_diagnostics(
  p_events jsonb,
  p_device_id text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_count integer := 0;
  v_accepted integer := 0;
  v_diag_ids jsonb := '[]'::jsonb;
  v_written_id text;
  v_dev text := case when p_device_id is not null and length(p_device_id) between 4 and 64 then p_device_id else null end;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthorized');
  end if;
  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    return jsonb_build_object('status', 'invalid');
  end if;

  if not public.lingyu_diag_check_rate_limit('usr:' || v_uid::text, 300, 30) then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  for v_item in select * from jsonb_array_elements(p_events)
  loop
    v_count := v_count + 1;
    exit when v_count > 20;
    if jsonb_typeof(v_item) <> 'object' then
      continue;
    end if;
    begin
      v_written_id := public.lingyu_diag_upsert_event(
        v_uid,
        v_dev,
        'client',
        v_item ->> 'diagId',
        v_item ->> 'incidentKey',
        v_item ->> 'eventKind',
        v_item ->> 'stage',
        v_item ->> 'errorCode',
        v_item ->> 'compatVersion',
        v_item ->> 'hostCategory',
        v_item ->> 'serverResponseCategory',
        v_item ->> 'retryState',
        coalesce((v_item ->> 'retryCount')::integer, 0),
        v_item ->> 'resolvedDiagId',
        nullif(v_item ->> 'occurredAt', '')::timestamptz
      );
      v_accepted := v_accepted + 1;
      v_diag_ids := v_diag_ids || to_jsonb(v_written_id);
    exception when others then
      continue;
    end;
  end loop;

  perform public.lingyu_diag_prune_retention(v_uid);

  return jsonb_build_object(
    'status', 'ok',
    'accepted', v_accepted,
    'diagIds', v_diag_ids
  );
end;
$$;

-- 3. 服务端拒绝/校验事件记录（仅记录服务端自身拒绝，绝不授予任何设备权限，且严格证明归属后才关联 user_id）
create or replace function public.lingyu_record_server_diagnostic(
  p_diag_id text,
  p_stage text,
  p_error_code text,
  p_host_category text,
  p_server_response_category text,
  p_retry_state text,
  p_compat_version text,
  p_device_id text default null,
  p_token_hash text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_dev text := case when p_device_id is not null and length(p_device_id) between 4 and 64 then p_device_id else null end;
  v_matched_uid uuid;
  v_bucket text;
  v_incident_key text;
  v_written_id text;
begin
  -- 若无会话但携带了与 cloud_collector_devices 哈希匹配的凭证（如已撤销或过期的设备凭证），仅用于内部归属关联，绝不返回或授信
  if v_uid is null and v_dev is not null and p_token_hash is not null and length(p_token_hash) = 64 then
    select user_id into v_matched_uid
    from public.cloud_collector_devices
    where device_id = v_dev
      and (
        access_token_hash = p_token_hash
        or refresh_token_hash = p_token_hash
        or previous_refresh_token_hash = p_token_hash
      )
    limit 1;
    v_uid := v_matched_uid;
  end if;

  v_bucket := case
    when v_uid is not null then 'srv_u:' || v_uid::text
    when v_dev is not null then 'srv_d:' || v_dev
    else 'srv_anon:' || coalesce(p_stage, 'unknown')
  end;

  if not public.lingyu_diag_check_rate_limit(v_bucket, 300, case when v_uid is not null then 40 else 20 end) then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  v_incident_key := coalesce(p_stage, 'unknown') || ':' || coalesce(p_error_code, 'UNKNOWN') || ':' || coalesce(p_host_category, 'unknown');

  begin
    v_written_id := public.lingyu_diag_upsert_event(
      v_uid,
      v_dev,
      'server',
      p_diag_id,
      v_incident_key,
      'failure',
      p_stage,
      p_error_code,
      p_compat_version,
      p_host_category,
      p_server_response_category,
      p_retry_state,
      0,
      null,
      now()
    );
  exception when others then
    return jsonb_build_object('status', 'invalid');
  end;

  perform public.lingyu_diag_prune_retention(v_uid);

  return jsonb_build_object('status', 'ok', 'diagId', v_written_id);
end;
$$;

-- 4. 用户本人查看自身最近同步诊断摘要（仅返回非敏感枚举字段，供 UI 展示当前故障状态与诊断编号）
create or replace function public.lingyu_user_list_own_diagnostics(
  p_limit integer default 10
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_lim integer := greatest(1, least(30, coalesce(p_limit, 10)));
  v_rows jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthorized', 'items', '[]'::jsonb);
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'diagId', d.diag_id,
        'incidentKey', d.incident_key,
        'source', d.source,
        'eventKind', d.event_kind,
        'stage', d.stage,
        'errorCode', d.error_code,
        'compatVersion', d.compat_version,
        'hostCategory', d.host_category,
        'serverResponseCategory', d.server_response_category,
        'retryState', d.retry_state,
        'retryCount', d.retry_count,
        'occurrenceCount', d.occurrence_count,
        'resolvedDiagId', d.resolved_diag_id,
        'deviceId', d.device_id,
        'firstSeenAt', d.first_seen_at,
        'lastSeenAt', d.last_seen_at,
        'resolvedAt', d.resolved_at
      )
      order by d.last_seen_at desc
    ),
    '[]'::jsonb
  ) into v_rows
  from (
    select *
    from public.collector_diagnostics
    where user_id = v_uid
    order by last_seen_at desc
    limit v_lim
  ) d;

  return jsonb_build_object('status', 'ok', 'items', v_rows);
end;
$$;

-- 5. 私有后台最小权限检索函数（按编号、阶段、错误码、类型、时间窗检索排序；严禁 anon / authenticated 调用）
create or replace function public.lingyu_admin_query_diagnostics(
  p_diag_id text default null,
  p_stage text default null,
  p_error_code text default null,
  p_event_kind text default null,
  p_since timestamptz default null,
  p_until timestamptz default null,
  p_limit integer default 50
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lim integer := greatest(1, least(200, coalesce(p_limit, 50)));
  v_rows jsonb;
begin
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'diagId', d.diag_id,
        'incidentKey', d.incident_key,
        'source', d.source,
        'eventKind', d.event_kind,
        'stage', d.stage,
        'errorCode', d.error_code,
        'compatVersion', d.compat_version,
        'hostCategory', d.host_category,
        'serverResponseCategory', d.server_response_category,
        'retryState', d.retry_state,
        'retryCount', d.retry_count,
        'occurrenceCount', d.occurrence_count,
        'resolvedDiagId', d.resolved_diag_id,
        'deviceId', d.device_id,
        'firstSeenAt', d.first_seen_at,
        'lastSeenAt', d.last_seen_at,
        'resolvedAt', d.resolved_at
      )
      order by d.last_seen_at desc
    ),
    '[]'::jsonb
  ) into v_rows
  from (
    select *
    from public.collector_diagnostics
    where (p_diag_id is null or diag_id = p_diag_id or resolved_diag_id = p_diag_id)
      and (p_stage is null or stage = p_stage)
      and (p_error_code is null or error_code = p_error_code)
      and (p_event_kind is null or event_kind = p_event_kind)
      and (p_since is null or last_seen_at >= p_since)
      and (p_until is null or last_seen_at <= p_until)
    order by last_seen_at desc
    limit v_lim
  ) d;

  return jsonb_build_object('status', 'ok', 'items', v_rows);
end;
$$;

-- 严格最小权限函数授权矩阵
revoke all on function public.lingyu_diag_check_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.lingyu_diag_upsert_event(uuid, text, text, text, text, text, text, text, text, text, text, text, integer, text, timestamptz) from public, anon, authenticated;
revoke all on function public.lingyu_diag_prune_retention(uuid) from public, anon, authenticated;

revoke all on function public.lingyu_device_report_diagnostics(text, text, jsonb) from public;
grant execute on function public.lingyu_device_report_diagnostics(text, text, jsonb) to anon, authenticated;

revoke all on function public.lingyu_session_report_diagnostics(jsonb, text) from public, anon;
grant execute on function public.lingyu_session_report_diagnostics(jsonb, text) to authenticated;

revoke all on function public.lingyu_record_server_diagnostic(text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.lingyu_record_server_diagnostic(text, text, text, text, text, text, text, text, text) to anon, authenticated;

revoke all on function public.lingyu_user_list_own_diagnostics(integer) from public, anon;
grant execute on function public.lingyu_user_list_own_diagnostics(integer) to authenticated;

-- 后台检索仅授予 service_role（anon / authenticated 彻底无权调用）
revoke all on function public.lingyu_admin_query_diagnostics(text, text, text, text, timestamptz, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.lingyu_admin_query_diagnostics(text, text, text, text, timestamptz, timestamptz, integer) to service_role;
