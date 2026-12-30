-- 灵屿（Lingyu）星球码一步入网与受限设备换证迁移（0009）
-- 目标：
-- 1. 在既有 public.planet_code_sessions 上扩展最小必要的一次性入网字段（仅存本地 claimSecret 的 SHA-256 哈希，不存明文凭证）；
-- 2. 未登录阶段仅登记 pending_approval，绝不提前写入 cloud_collector_devices 或任何账号；
-- 3. 同一浏览器完成账号注册/登录与确认后，凭 HttpOnly Cookie + redeemNonce + auth.uid() 原子批准设备归属；
-- 4. 本机采集组件凭 0600 落盘的 claimSecret 单次兑换仅限 usage:write 的设备级凭证，立即销毁 claimSecret 哈希；
-- 5. 严格保持零公开表权限（仅 SECURITY DEFINER 函数访问）且不改变既有 cloud_account_states / cloud_collector_devices RLS 规则。

alter table public.planet_code_sessions
  add column if not exists enroll_claim_secret_hash text
    check (enroll_claim_secret_hash is null or length(enroll_claim_secret_hash) = 64),
  add column if not exists enroll_device_id text
    check (enroll_device_id is null or length(enroll_device_id) between 4 and 64),
  add column if not exists enroll_device_label text
    check (enroll_device_label is null or length(enroll_device_label) <= 64),
  add column if not exists enroll_collector_version text
    check (enroll_collector_version is null or length(enroll_collector_version) <= 32),
  add column if not exists enroll_status text not null default 'none'
    check (enroll_status in ('none', 'pending_approval', 'approved', 'exchanged')),
  add column if not exists enroll_approved_user_id uuid references auth.users(id) on delete cascade,
  add column if not exists enroll_binding_logical_date text,
  add column if not exists enroll_account_zone text,
  add column if not exists enroll_approved_at timestamptz,
  add column if not exists enroll_exchanged_at timestamptz,
  add column if not exists enroll_expires_at timestamptz;

-- 1. 本机采集步骤在上传短码聚合快照时登记待批准入网（仅保存 claimSecret 哈希，绝不创建账号设备）
create or replace function public.lingyu_planet_code_register_enrollment(
  p_pair_id text,
  p_upload_token_hash text,
  p_claim_secret_hash text,
  p_device_id text,
  p_device_label text,
  p_collector_version text,
  p_enroll_expires_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_sess public.planet_code_sessions%rowtype;
begin
  if p_pair_id is null or p_pair_id !~ '^lyp_[0-9a-f]{16}$'
     or p_upload_token_hash is null or length(p_upload_token_hash) <> 64
     or p_claim_secret_hash is null or length(p_claim_secret_hash) <> 64
     or p_device_id is null or p_device_id !~ '^machine:[0-9a-f]{12}$'
     or p_enroll_expires_at is null or p_enroll_expires_at <= v_now
     or p_enroll_expires_at > v_now + interval '40 minutes' then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_sess
  from public.planet_code_sessions
  where pair_id = p_pair_id
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_sess.upload_token_hash <> p_upload_token_hash then
    return jsonb_build_object('status', 'invalid_token');
  end if;

  if v_sess.expires_at <= v_now then
    return jsonb_build_object('status', 'expired');
  end if;

  if v_sess.enroll_status <> 'none' then
    if v_sess.enroll_claim_secret_hash = p_claim_secret_hash then
      return jsonb_build_object('status', 'ok', 'enroll_expires_at', v_sess.enroll_expires_at);
    end if;
    return jsonb_build_object('status', 'already_registered');
  end if;

  if p_device_id is distinct from ('machine:' || (v_sess.payload ->> 'machineHash')) then
    return jsonb_build_object('status', 'invalid');
  end if;

  update public.planet_code_sessions
  set enroll_claim_secret_hash = p_claim_secret_hash,
      enroll_device_id = p_device_id,
      enroll_device_label = left(coalesce(p_device_label, ''), 64),
      enroll_collector_version = left(coalesce(p_collector_version, ''), 32),
      enroll_status = 'pending_approval',
      enroll_expires_at = p_enroll_expires_at
  where pair_id = p_pair_id;

  return jsonb_build_object(
    'status', 'ok',
    'enroll_expires_at', p_enroll_expires_at
  );
end;
$$;

-- 2. 原浏览器完成账号确认/登录后，凭 HttpOnly Cookie + redeemNonce + auth.uid() 原子批准设备归属
create or replace function public.lingyu_planet_code_approve_enrollment(
  p_pair_id text,
  p_redeem_secret_hash text,
  p_binding_logical_date text,
  p_account_zone text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_uid uuid := auth.uid();
  v_sess public.planet_code_sessions%rowtype;
  v_new_exp timestamptz := v_now + interval '15 minutes';
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  if p_pair_id is null or p_pair_id !~ '^lyp_[0-9a-f]{16}$'
     or p_redeem_secret_hash is null or length(p_redeem_secret_hash) <> 64
     or p_binding_logical_date is null or p_binding_logical_date !~ '^\d{4}-\d{2}-\d{2}$'
     or p_account_zone is null or length(p_account_zone) < 2 or length(p_account_zone) > 64 then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_sess
  from public.planet_code_sessions
  where pair_id = p_pair_id
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_sess.redeem_secret_hash <> p_redeem_secret_hash then
    return jsonb_build_object('status', 'session_mismatch');
  end if;

  if v_sess.bound_user_id is not null and v_sess.bound_user_id <> v_uid then
    return jsonb_build_object('status', 'account_mismatch');
  end if;

  if v_sess.redeemed_by_user_id is not null and v_sess.redeemed_by_user_id <> v_uid then
    return jsonb_build_object('status', 'account_mismatch');
  end if;

  if v_sess.status <> 'redeemed' then
    return jsonb_build_object('status', 'not_redeemed');
  end if;

  if v_sess.enroll_status = 'none' then
    return jsonb_build_object('status', 'no_enrollment');
  end if;

  if v_sess.enroll_status = 'exchanged' then
    if v_sess.enroll_approved_user_id = v_uid then
      return jsonb_build_object('status', 'already_exchanged', 'device_id', v_sess.enroll_device_id);
    end if;
    return jsonb_build_object('status', 'account_mismatch');
  end if;

  if v_sess.enroll_status = 'approved' then
    if v_sess.enroll_approved_user_id = v_uid then
      return jsonb_build_object('status', 'approved', 'device_id', v_sess.enroll_device_id);
    end if;
    return jsonb_build_object('status', 'account_mismatch');
  end if;

  if v_sess.enroll_expires_at is null or v_sess.enroll_expires_at <= v_now then
    return jsonb_build_object('status', 'expired');
  end if;

  update public.planet_code_sessions
  set enroll_status = 'approved',
      redeemed_by_user_id = v_uid,
      enroll_approved_user_id = v_uid,
      enroll_binding_logical_date = p_binding_logical_date,
      enroll_account_zone = p_account_zone,
      enroll_approved_at = v_now,
      enroll_expires_at = greatest(enroll_expires_at, v_new_exp),
      expires_at = greatest(expires_at, v_new_exp)
  where pair_id = p_pair_id;

  return jsonb_build_object(
    'status', 'approved',
    'device_id', v_sess.enroll_device_id,
    'enroll_expires_at', greatest(v_sess.enroll_expires_at, v_new_exp)
  );
end;
$$;

-- 3. 本机采集组件凭 0600 本地 claimSecret 单次兑换 usage:write 受限设备凭证（与 0004 同源防重/防倒灌）
create or replace function public.lingyu_planet_code_exchange_enrollment(
  p_pair_id text,
  p_claim_secret_hash text,
  p_device_id text,
  p_device_label text,
  p_access_hash text,
  p_access_expires_at timestamptz,
  p_refresh_hash text,
  p_refresh_expires_at timestamptz,
  p_ip_bucket_key text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_sess public.planet_code_sessions%rowtype;
  v_dev public.cloud_collector_devices%rowtype;
  v_effective_device_id text;
begin
  if p_pair_id is null or p_pair_id !~ '^lyp_[0-9a-f]{16}$'
     or p_claim_secret_hash is null or length(p_claim_secret_hash) <> 64
     or p_access_hash is null or length(p_access_hash) <> 64
     or p_refresh_hash is null or length(p_refresh_hash) <> 64
     or p_access_expires_at is null or p_access_expires_at <= v_now
     or p_access_expires_at > v_now + interval '7 days'
     or p_refresh_expires_at is null or p_refresh_expires_at <= v_now
     or p_refresh_expires_at > v_now + interval '90 days' then
    return jsonb_build_object('status', 'invalid');
  end if;

  if not public.lingyu_planet_code_check_rate_limit(p_ip_bucket_key, 600, 180) then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  select * into v_sess
  from public.planet_code_sessions
  where pair_id = p_pair_id
  for update;

  if not found or v_sess.enroll_status = 'none' then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_sess.enroll_claim_secret_hash is null or v_sess.enroll_claim_secret_hash <> p_claim_secret_hash then
    return jsonb_build_object('status', 'invalid_secret');
  end if;

  if not public.lingyu_planet_code_check_rate_limit(encode(sha256(convert_to('enroll:' || p_pair_id, 'UTF8')), 'hex'), 600, 150) then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  if v_sess.enroll_expires_at is null or v_sess.enroll_expires_at <= v_now then
    return jsonb_build_object('status', 'expired');
  end if;

  if v_sess.enroll_status = 'exchanged' then
    select * into v_dev
    from public.cloud_collector_devices
    where user_id = v_sess.enroll_approved_user_id
      and device_id = v_sess.enroll_device_id
      and access_token_hash = p_access_hash
      and refresh_token_hash = p_refresh_hash
      and revoked_at is null;
    if not found then
      return jsonb_build_object('status', 'already_exchanged');
    end if;
    return jsonb_build_object(
      'status', 'ok',
      'device_id', v_dev.device_id,
      'binding_logical_date', v_dev.binding_logical_date,
      'account_zone', v_dev.account_zone,
      'access_expires_at', v_dev.access_expires_at,
      'refresh_expires_at', v_dev.refresh_expires_at
    );
  end if;

  if v_sess.enroll_status = 'pending_approval' then
    return jsonb_build_object('status', 'pending_approval');
  end if;

  if v_sess.enroll_status <> 'approved' or v_sess.enroll_approved_user_id is null then
    return jsonb_build_object('status', 'pending_approval');
  end if;

  v_effective_device_id := coalesce(
    nullif(trim(v_sess.enroll_device_id), ''),
    nullif(trim(p_device_id), '')
  );
  if v_effective_device_id is null or length(v_effective_device_id) < 4 or length(v_effective_device_id) > 64 then
    return jsonb_build_object('status', 'invalid');
  end if;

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
    v_sess.enroll_approved_user_id,
    v_effective_device_id,
    left(coalesce(nullif(trim(p_device_label), ''), v_sess.enroll_device_label, ''), 64),
    coalesce(v_sess.enroll_binding_logical_date, to_char(v_now at time zone 'Asia/Shanghai', 'YYYY-MM-DD')),
    coalesce(v_sess.enroll_account_zone, 'Asia/Shanghai'),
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

  -- 保留短期领取哈希用于恢复响应，仅当前凭证可重取，不再签发。
  update public.planet_code_sessions
  set enroll_status = 'exchanged',
      enroll_exchanged_at = v_now
  where pair_id = p_pair_id;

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

revoke all on function public.lingyu_planet_code_register_enrollment(text, text, text, text, text, text, timestamptz) from public;
grant execute on function public.lingyu_planet_code_register_enrollment(text, text, text, text, text, text, timestamptz) to anon, authenticated;

revoke all on function public.lingyu_planet_code_approve_enrollment(text, text, text, text) from public;
grant execute on function public.lingyu_planet_code_approve_enrollment(text, text, text, text) to authenticated;

revoke all on function public.lingyu_planet_code_exchange_enrollment(text, text, text, text, text, timestamptz, text, timestamptz, text) from public;
grant execute on function public.lingyu_planet_code_exchange_enrollment(text, text, text, text, text, timestamptz, text, timestamptz, text) to anon, authenticated;
