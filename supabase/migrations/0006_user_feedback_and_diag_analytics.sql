-- 灵屿（Lingyu）诊断目标端点分类、云端用户反馈持久化与聚合分析迁移（0006）
-- 目标：
-- 1. 为 collector_diagnostics 增加稳定 target_endpoint 枚举（明确区分本地采集/宿主信号/配对/续期/上传/本地同步/网页读状态），不含任何路径或 URL query；
-- 2. 新增公私严格隔离的 public.user_feedback 表，云端持久化用户主动确认的反馈（支持未登录体验、幂等键防重、可选关联 diag_id/阶段/目标端点，严禁公开读权限）；
-- 3. 新增仅授 service_role 的私有反馈查询函数与按日期/阶段/目标端点的失败数/恢复率聚合查询函数，方便后续工作流与维护检索。

alter table public.collector_diagnostics
  add column if not exists target_endpoint text not null default 'unknown'
    check (
      target_endpoint in (
        'local_collector',
        'host_signal',
        'collector_exchange',
        'collector_refresh',
        'usage_hourly',
        'local_sync',
        'web_state_read',
        'unknown'
      )
    );

create index if not exists idx_collector_diagnostics_target_time
  on public.collector_diagnostics (target_endpoint, last_seen_at desc);

-- 根据阶段推导默认目标端点（向后兼容旧客户端未显式传 targetEndpoint 的事件）
create or replace function public.lingyu_diag_infer_target_endpoint(
  p_stage text,
  p_explicit text default null
) returns text
language plpgsql
immutable
as $$
begin
  if p_explicit in (
    'local_collector',
    'host_signal',
    'collector_exchange',
    'collector_refresh',
    'usage_hourly',
    'local_sync',
    'web_state_read',
    'unknown'
  ) then
    return p_explicit;
  end if;
  return case p_stage
    when 'pairing' then 'collector_exchange'
    when 'detect_host' then 'local_collector'
    when 'read_parse' then 'local_collector'
    when 'aggregate' then 'local_collector'
    when 'token_refresh' then 'collector_refresh'
    when 'upload' then 'usage_hourly'
    when 'server_validate_merge' then 'usage_hourly'
    when 'watcher_fallback' then 'host_signal'
    else 'unknown'
  end;
end;
$$;

-- 更新内部 upsert 函数支持 target_endpoint
drop function if exists public.lingyu_diag_upsert_event(uuid, text, text, text, text, text, text, text, text, text, text, text, integer, text, timestamptz);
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
  p_occurred_at timestamptz,
  p_target_endpoint text default null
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
  v_target text := public.lingyu_diag_infer_target_endpoint(p_stage, p_target_endpoint);
begin
  if v_occurred > v_now + interval '5 minutes' or v_occurred < v_now - interval '30 days' then
    v_occurred := v_now;
  end if;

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
        target_endpoint = v_target,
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
    target_endpoint,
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
    v_target,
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

-- 更新设备上报 RPC 以写入 targetEndpoint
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
        nullif(v_item ->> 'occurredAt', '')::timestamptz,
        v_item ->> 'targetEndpoint'
      );
      v_accepted := v_accepted + 1;
      v_diag_ids := v_diag_ids || to_jsonb(v_written_id);
    exception when others then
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

-- 更新会话上报 RPC 以写入 targetEndpoint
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
        nullif(v_item ->> 'occurredAt', '')::timestamptz,
        v_item ->> 'targetEndpoint'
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

-- 更新服务端拒绝记录 RPC 支持 p_target_endpoint
drop function if exists public.lingyu_record_server_diagnostic(text, text, text, text, text, text, text, text, text);
create or replace function public.lingyu_record_server_diagnostic(
  p_diag_id text,
  p_stage text,
  p_error_code text,
  p_host_category text,
  p_server_response_category text,
  p_retry_state text,
  p_compat_version text,
  p_device_id text default null,
  p_token_hash text default null,
  p_target_endpoint text default null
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
  v_target text := public.lingyu_diag_infer_target_endpoint(p_stage, p_target_endpoint);
  v_incident_key text;
  v_written_id text;
begin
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

  v_incident_key := coalesce(p_stage, 'unknown') || ':' || v_target || ':' || coalesce(p_error_code, 'UNKNOWN') || ':' || coalesce(p_host_category, 'unknown');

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
      now(),
      v_target
    );
  exception when others then
    return jsonb_build_object('status', 'invalid');
  end;

  perform public.lingyu_diag_prune_retention(v_uid);

  return jsonb_build_object('status', 'ok', 'diagId', v_written_id);
end;
$$;

-- 更新用户本人诊断列表 RPC，补充返回 targetEndpoint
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
        'targetEndpoint', d.target_endpoint,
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

-- 更新私有后台诊断检索 RPC，支持按 targetEndpoint 检索并返回
drop function if exists public.lingyu_admin_query_diagnostics(text, text, text, text, timestamptz, timestamptz, integer);
create or replace function public.lingyu_admin_query_diagnostics(
  p_diag_id text default null,
  p_stage text default null,
  p_error_code text default null,
  p_event_kind text default null,
  p_since timestamptz default null,
  p_until timestamptz default null,
  p_limit integer default 50,
  p_target_endpoint text default null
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
        'targetEndpoint', d.target_endpoint,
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
      and (p_target_endpoint is null or target_endpoint = p_target_endpoint)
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

-- =====================================================================
-- 云端用户反馈持久化表（不开放公开读权限，支持已登录与未登录体验，幂等防重）
-- =====================================================================
create table if not exists public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  feedback_id text not null unique check (feedback_id ~ '^fb_[a-zA-Z0-9_-]{6,32}$'),
  idempotency_key text unique check (idempotency_key is null or length(idempotency_key) between 8 and 80),
  user_id uuid references auth.users(id) on delete set null,
  category text not null check (category in ('bug', 'missing_tool', 'suggestion')),
  content text not null check (length(content) between 2 and 1000),
  contact text check (contact is null or length(contact) <= 120),
  diag_id text check (diag_id is null or diag_id ~ '^LYD-[A-Z0-9]{6,16}$'),
  diag_stage text check (
    diag_stage is null or diag_stage in (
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
  target_endpoint text check (
    target_endpoint is null or target_endpoint in (
      'local_collector',
      'host_signal',
      'collector_exchange',
      'collector_refresh',
      'usage_hourly',
      'local_sync',
      'web_state_read',
      'unknown'
    )
  ),
  source_surface text not null default 'web' check (source_surface in ('binding', 'studio_status', 'settings', 'profile', 'web')),
  compat_version text not null default '0.2.0' check (compat_version ~ '^[a-zA-Z0-9._-]{1,24}$'),
  created_at timestamptz not null default now()
);

create index if not exists idx_user_feedback_created_at
  on public.user_feedback (created_at desc);

create index if not exists idx_user_feedback_diag_id
  on public.user_feedback (diag_id)
  where diag_id is not null;

create index if not exists idx_user_feedback_stage_created
  on public.user_feedback (diag_stage, created_at desc)
  where diag_stage is not null;

alter table public.user_feedback enable row level security;
revoke all on public.user_feedback from public, anon, authenticated;

-- 用户主动提交反馈 RPC（仅写入，不暴露读取；按 idempotency_key 幂等防重；支持登录与未登录体验）
create or replace function public.lingyu_submit_user_feedback(
  p_feedback_id text,
  p_category text,
  p_content text,
  p_contact text default null,
  p_diag_id text default null,
  p_diag_stage text default null,
  p_target_endpoint text default null,
  p_source_surface text default 'web',
  p_compat_version text default '0.2.0',
  p_idempotency_key text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_existing public.user_feedback%rowtype;
  v_clean_content text := left(btrim(coalesce(p_content, '')), 1000);
  v_clean_contact text := nullif(left(btrim(coalesce(p_contact, '')), 120), '');
  v_clean_key text := nullif(left(btrim(coalesce(p_idempotency_key, '')), 80), '');
  v_bucket text;
begin
  if length(v_clean_content) < 2 then
    return jsonb_build_object('status', 'invalid', 'error', '请填写至少 2 个字的反馈内容');
  end if;

  if v_clean_key is not null and length(v_clean_key) >= 8 then
    select * into v_existing
    from public.user_feedback
    where idempotency_key = v_clean_key
    limit 1;
    if found then
      return jsonb_build_object(
        'status', 'ok',
        'feedbackId', v_existing.feedback_id,
        'createdAt', v_existing.created_at,
        'duplicate', true
      );
    end if;
  end if;

  v_bucket := case
    when v_uid is not null then 'fb_u:' || v_uid::text
    else 'fb_anon:global'
  end;
  if not public.lingyu_diag_check_rate_limit(v_bucket, 600, case when v_uid is not null then 10 else 30 end) then
    return jsonb_build_object('status', 'rate_limited', 'error', '提交过于频繁，请稍后再试');
  end if;

  begin
    insert into public.user_feedback (
      feedback_id,
      idempotency_key,
      user_id,
      category,
      content,
      contact,
      diag_id,
      diag_stage,
      target_endpoint,
      source_surface,
      compat_version
    ) values (
      p_feedback_id,
      case when v_clean_key is not null and length(v_clean_key) >= 8 then v_clean_key else null end,
      v_uid,
      case when p_category in ('bug', 'missing_tool', 'suggestion') then p_category else 'suggestion' end,
      v_clean_content,
      v_clean_contact,
      case when p_diag_id ~ '^LYD-[A-Z0-9]{6,16}$' then p_diag_id else null end,
      case when p_diag_stage in ('pairing','detect_host','read_parse','aggregate','token_refresh','upload','server_validate_merge','watcher_fallback') then p_diag_stage else null end,
      case when p_target_endpoint in ('local_collector','host_signal','collector_exchange','collector_refresh','usage_hourly','local_sync','web_state_read','unknown') then p_target_endpoint else null end,
      case when p_source_surface in ('binding','studio_status','settings','profile','web') then p_source_surface else 'web' end,
      case when p_compat_version ~ '^[a-zA-Z0-9._-]{1,24}$' then p_compat_version else '0.2.0' end
    )
    returning * into v_existing;
  exception when unique_violation then
    if v_clean_key is not null then
      select * into v_existing
      from public.user_feedback
      where idempotency_key = v_clean_key
      limit 1;
      if found then
        return jsonb_build_object(
          'status', 'ok',
          'feedbackId', v_existing.feedback_id,
          'createdAt', v_existing.created_at,
          'duplicate', true
        );
      end if;
    end if;
    return jsonb_build_object('status', 'invalid', 'error', '反馈编号冲突，请重试');
  end;

  return jsonb_build_object(
    'status', 'ok',
    'feedbackId', v_existing.feedback_id,
    'createdAt', v_existing.created_at,
    'duplicate', false
  );
end;
$$;

-- 私有后台按时间/阶段/编号/分类检索用户反馈（仅授 service_role）
create or replace function public.lingyu_admin_query_feedback(
  p_feedback_id text default null,
  p_diag_id text default null,
  p_stage text default null,
  p_target_endpoint text default null,
  p_category text default null,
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
        'feedbackId', f.feedback_id,
        'category', f.category,
        'content', f.content,
        'contact', f.contact,
        'diagId', f.diag_id,
        'diagStage', f.diag_stage,
        'targetEndpoint', f.target_endpoint,
        'sourceSurface', f.source_surface,
        'compatVersion', f.compat_version,
        'hasUser', (f.user_id is not null),
        'createdAt', f.created_at
      )
      order by f.created_at desc
    ),
    '[]'::jsonb
  ) into v_rows
  from (
    select *
    from public.user_feedback
    where (p_feedback_id is null or feedback_id = p_feedback_id)
      and (p_diag_id is null or diag_id = p_diag_id)
      and (p_stage is null or diag_stage = p_stage)
      and (p_target_endpoint is null or target_endpoint = p_target_endpoint)
      and (p_category is null or category = p_category)
      and (p_since is null or created_at >= p_since)
      and (p_until is null or created_at <= p_until)
    order by created_at desc
    limit v_lim
  ) f;

  return jsonb_build_object('status', 'ok', 'items', v_rows);
end;
$$;

-- 面向未来工作流的简洁聚合查询（按 UTC 日期、阶段、目标端点汇总故障数、发生次数、恢复数、恢复率与 401/429/5xx 分布）
create or replace function public.lingyu_admin_diagnostics_summary(
  p_since timestamptz default (now() - interval '7 days'),
  p_until timestamptz default now()
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_since timestamptz := coalesce(p_since, now() - interval '7 days');
  v_until timestamptz := coalesce(p_until, now());
  v_daily jsonb;
  v_totals jsonb;
  v_feedback_total integer := 0;
begin
  select count(*)::integer into v_feedback_total
  from public.user_feedback
  where created_at >= v_since and created_at <= v_until;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'utcDate', r.utc_date,
        'stage', r.stage,
        'targetEndpoint', r.target_endpoint,
        'totalIncidents', r.total_incidents,
        'totalOccurrences', r.total_occurrences,
        'recoveredIncidents', r.recovered_incidents,
        'openIncidents', r.open_incidents,
        'recoveryRate', r.recovery_rate,
        'http401Count', r.http_401_count,
        'http429Count', r.http_429_count,
        'http5xxCount', r.http_5xx_count,
        'networkErrorCount', r.network_error_count
      )
      order by r.utc_date desc, r.total_occurrences desc
    ),
    '[]'::jsonb
  ) into v_daily
  from (
    select
      to_char(last_seen_at at time zone 'UTC', 'YYYY-MM-DD') as utc_date,
      stage,
      target_endpoint,
      count(*)::integer as total_incidents,
      coalesce(sum(occurrence_count), 0)::integer as total_occurrences,
      count(*) filter (where resolved_at is not null)::integer as recovered_incidents,
      count(*) filter (where resolved_at is null)::integer as open_incidents,
      case
        when count(*) > 0 then round((count(*) filter (where resolved_at is not null))::numeric / count(*)::numeric, 4)
        else 0
      end as recovery_rate,
      count(*) filter (where server_response_category in ('http_401_expired','http_401_revoked','http_401_invalid'))::integer as http_401_count,
      count(*) filter (where server_response_category = 'http_429_rate_limit')::integer as http_429_count,
      count(*) filter (where server_response_category = 'http_5xx')::integer as http_5xx_count,
      count(*) filter (where server_response_category in ('network_error','timeout'))::integer as network_error_count
    from public.collector_diagnostics
    where event_kind in ('failure', 'degraded')
      and last_seen_at >= v_since
      and last_seen_at <= v_until
    group by 1, 2, 3
  ) r;

  select jsonb_build_object(
    'totalIncidents', coalesce(count(*), 0)::integer,
    'totalOccurrences', coalesce(sum(occurrence_count), 0)::integer,
    'recoveredIncidents', coalesce(count(*) filter (where resolved_at is not null), 0)::integer,
    'openIncidents', coalesce(count(*) filter (where resolved_at is null), 0)::integer,
    'recoveryRate', case
      when count(*) > 0 then round((count(*) filter (where resolved_at is not null))::numeric / count(*)::numeric, 4)
      else 0
    end,
    'feedbackCount', v_feedback_total
  ) into v_totals
  from public.collector_diagnostics
  where event_kind in ('failure', 'degraded')
    and last_seen_at >= v_since
    and last_seen_at <= v_until;

  return jsonb_build_object(
    'status', 'ok',
    'since', v_since,
    'until', v_until,
    'totals', v_totals,
    'byDateStageEndpoint', v_daily
  );
end;
$$;

-- 严格最小权限函数授权矩阵
revoke all on function public.lingyu_diag_infer_target_endpoint(text, text) from public, anon, authenticated;
revoke all on function public.lingyu_diag_upsert_event(uuid, text, text, text, text, text, text, text, text, text, text, text, integer, text, timestamptz, text) from public, anon, authenticated;

revoke all on function public.lingyu_device_report_diagnostics(text, text, jsonb) from public;
grant execute on function public.lingyu_device_report_diagnostics(text, text, jsonb) to anon, authenticated;

revoke all on function public.lingyu_session_report_diagnostics(jsonb, text) from public, anon;
grant execute on function public.lingyu_session_report_diagnostics(jsonb, text) to authenticated;

revoke all on function public.lingyu_record_server_diagnostic(text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.lingyu_record_server_diagnostic(text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

revoke all on function public.lingyu_user_list_own_diagnostics(integer) from public, anon;
grant execute on function public.lingyu_user_list_own_diagnostics(integer) to authenticated;

revoke all on function public.lingyu_submit_user_feedback(text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.lingyu_submit_user_feedback(text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

-- 私有后台检索与聚合仅授 service_role
revoke all on function public.lingyu_admin_query_diagnostics(text, text, text, text, timestamptz, timestamptz, integer, text) from public, anon, authenticated;
grant execute on function public.lingyu_admin_query_diagnostics(text, text, text, text, timestamptz, timestamptz, integer, text) to service_role;

revoke all on function public.lingyu_admin_query_feedback(text, text, text, text, text, timestamptz, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.lingyu_admin_query_feedback(text, text, text, text, text, timestamptz, timestamptz, integer) to service_role;

revoke all on function public.lingyu_admin_diagnostics_summary(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.lingyu_admin_diagnostics_summary(timestamptz, timestamptz) to service_role;
