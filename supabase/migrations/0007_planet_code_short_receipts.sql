-- 灵屿（Lingyu）星球码固定长度短回执会话迁移（0007）
-- 目标：
-- 1. 新增短时匿名临时表 public.planet_code_sessions，替代将压缩用量塞进 ~795+ 字符自包含长 LY-KEY；
-- 2. 短码固定 19 字符（LY-KEY- + 12 位无歧义大写 Crockford Base32，60 bits 随机熵），仅存 SHA-256 哈希与唯一约束；
-- 3. 严格分离 upload_token（脚本上传挑战）与 redeem_secret（原浏览器 HttpOnly Cookie + 会话随机值），服务端锁定 pair_id + browser session + auth.uid()；
-- 4. 零公开数据库读写权限（REVOKE ALL + RLS 无公开策略），仅通过 SECURITY DEFINER 函数按最小权限访问，支持 TTL 过期、频率限制、同会话幂等重试与过期自动清理；
-- 5. 不修改既有 cloud_account_states / cloud_collector_devices / cloud_collector_pairings 表与 RLS 规则，预注册临时数据绝不直接写入账号或授权设备。

create table if not exists public.planet_code_sessions (
  pair_id text primary key check (pair_id ~ '^lyp_[0-9a-f]{16}$'),
  upload_token_hash text not null check (length(upload_token_hash) = 64),
  redeem_secret_hash text not null check (length(redeem_secret_hash) = 64),
  bound_user_id uuid references auth.users(id) on delete cascade,
  status text not null default 'pending_upload' check (status in ('pending_upload', 'uploaded', 'redeemed')),
  short_code_hash text check (short_code_hash is null or length(short_code_hash) = 64),
  payload jsonb check (
    payload is null
    or (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 49152)
  ),
  redeemed_by_user_id uuid references auth.users(id) on delete set null,
  redeem_count integer not null default 0 check (redeem_count >= 0 and redeem_count <= 20),
  upload_count integer not null default 0 check (upload_count >= 0 and upload_count <= 20),
  created_at timestamptz not null default now(),
  uploaded_at timestamptz,
  redeemed_at timestamptz,
  claimed_at timestamptz,
  expires_at timestamptz not null
);

create unique index if not exists idx_planet_code_sessions_short_code_hash
  on public.planet_code_sessions (short_code_hash)
  where short_code_hash is not null;

create index if not exists idx_planet_code_sessions_expires_at
  on public.planet_code_sessions (expires_at asc);

create table if not exists public.planet_code_rate_limits (
  bucket_key text primary key check (length(bucket_key) = 64),
  window_start timestamptz not null,
  hit_count integer not null default 1 check (hit_count >= 1),
  expires_at timestamptz not null
);

create index if not exists idx_planet_code_rate_limits_expires_at
  on public.planet_code_rate_limits (expires_at asc);

alter table public.planet_code_sessions enable row level security;
alter table public.planet_code_rate_limits enable row level security;

-- 严格禁止 anon / authenticated 直接读写原始表（仅允许通过下方 SECURITY DEFINER 函数访问）
revoke all on public.planet_code_sessions from public, anon, authenticated;
revoke all on public.planet_code_rate_limits from public, anon, authenticated;

-- 内部限流助手（不对外暴露）
create or replace function public.lingyu_planet_code_check_rate_limit(
  p_bucket_key text,
  p_window_seconds integer,
  p_max_hits integer
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_window interval := make_interval(secs => greatest(10, least(3600, coalesce(p_window_seconds, 600))));
  v_row public.planet_code_rate_limits%rowtype;
begin
  if p_bucket_key is null or length(p_bucket_key) <> 64 then
    return false;
  end if;

  select * into v_row
  from public.planet_code_rate_limits
  where bucket_key = p_bucket_key
  for update;

  if not found then
    insert into public.planet_code_rate_limits (bucket_key, window_start, hit_count, expires_at)
    values (p_bucket_key, v_now, 1, v_now + v_window)
    on conflict (bucket_key) do update set
      hit_count = case
        when public.planet_code_rate_limits.expires_at <= v_now then 1
        else public.planet_code_rate_limits.hit_count + 1
      end,
      window_start = case
        when public.planet_code_rate_limits.expires_at <= v_now then v_now
        else public.planet_code_rate_limits.window_start
      end,
      expires_at = case
        when public.planet_code_rate_limits.expires_at <= v_now then v_now + v_window
        else public.planet_code_rate_limits.expires_at
      end
    returning * into v_row;
    return v_row.hit_count <= p_max_hits;
  end if;

  if v_row.expires_at <= v_now then
    update public.planet_code_rate_limits
    set window_start = v_now,
        hit_count = 1,
        expires_at = v_now + v_window
    where bucket_key = p_bucket_key;
    return true;
  end if;

  if v_row.hit_count >= p_max_hits then
    return false;
  end if;

  update public.planet_code_rate_limits
  set hit_count = hit_count + 1
  where bucket_key = p_bucket_key;
  return true;
end;
$$;

revoke all on function public.lingyu_planet_code_check_rate_limit(text, integer, integer) from public, anon, authenticated;

-- 清理过期会话与限流记录（内部机会性批量清理 + service_role 运维应急清理）
create or replace function public.lingyu_planet_code_cleanup(
  p_batch_limit integer default 1000
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(10000, coalesce(p_batch_limit, 1000)));
  v_sessions_deleted integer := 0;
  v_limits_deleted integer := 0;
begin
  with expired_sessions as (
    select pair_id
    from public.planet_code_sessions
    where expires_at <= now()
       or (claimed_at is not null and claimed_at <= now() - interval '15 minutes')
    order by expires_at asc
    limit v_limit
  )
  delete from public.planet_code_sessions s
  using expired_sessions e
  where s.pair_id = e.pair_id;
  get diagnostics v_sessions_deleted = row_count;

  with expired_limits as (
    select bucket_key
    from public.planet_code_rate_limits
    where expires_at <= now()
    order by expires_at asc
    limit v_limit
  )
  delete from public.planet_code_rate_limits r
  using expired_limits e
  where r.bucket_key = e.bucket_key;
  get diagnostics v_limits_deleted = row_count;

  return jsonb_build_object(
    'sessions_deleted', v_sessions_deleted,
    'limits_deleted', v_limits_deleted
  );
end;
$$;

revoke all on function public.lingyu_planet_code_cleanup(integer) from public, anon, authenticated;
grant execute on function public.lingyu_planet_code_cleanup(integer) to service_role;

-- 1. 浏览器创建星球码配对会话（自动绑定当前 auth.uid() 若已登录；带限流、总量熔断与机会性过期清理）
create or replace function public.lingyu_planet_code_create_session(
  p_pair_id text,
  p_upload_token_hash text,
  p_redeem_secret_hash text,
  p_expires_at timestamptz,
  p_ip_bucket_key text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_uid uuid := auth.uid();
  v_active_count integer := 0;
begin
  if p_pair_id is null or p_pair_id !~ '^lyp_[0-9a-f]{16}$'
     or p_upload_token_hash is null or length(p_upload_token_hash) <> 64
     or p_redeem_secret_hash is null or length(p_redeem_secret_hash) <> 64
     or p_expires_at is null or p_expires_at <= v_now
     or p_expires_at > v_now + interval '35 minutes' then
    return jsonb_build_object('status', 'invalid');
  end if;

  if not public.lingyu_planet_code_check_rate_limit(p_ip_bucket_key, 600, 30) then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  -- 机会性清理少量过期行，免额外外部任务即可控容
  perform public.lingyu_planet_code_cleanup(50);

  -- 全局活跃临时会话软上限熔断（防止被恶意刷爆云端免费额度）
  select count(*) into v_active_count
  from public.planet_code_sessions
  where expires_at > v_now;

  if v_active_count >= 10000 then
    perform public.lingyu_planet_code_cleanup(1000);
    select count(*) into v_active_count
    from public.planet_code_sessions
    where expires_at > v_now;
    if v_active_count >= 10000 then
      return jsonb_build_object('status', 'capacity_exceeded');
    end if;
  end if;

  begin
    insert into public.planet_code_sessions (
      pair_id,
      upload_token_hash,
      redeem_secret_hash,
      bound_user_id,
      status,
      expires_at
    ) values (
      p_pair_id,
      p_upload_token_hash,
      p_redeem_secret_hash,
      v_uid,
      'pending_upload',
      p_expires_at
    );
  exception when unique_violation then
    return jsonb_build_object('status', 'collision');
  end;

  return jsonb_build_object(
    'status', 'ok',
    'pair_id', p_pair_id,
    'expires_at', p_expires_at
  );
end;
$$;

-- 2. 本机脚本携带 upload_token 上传限定匿名聚合数字并签发短码哈希（原子防并发与碰撞重试）
create or replace function public.lingyu_planet_code_upload(
  p_pair_id text,
  p_upload_token_hash text,
  p_short_code_hash text,
  p_payload jsonb,
  p_ip_bucket_key text,
  p_pair_bucket_key text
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
     or p_short_code_hash is null or length(p_short_code_hash) <> 64
     or p_payload is null or jsonb_typeof(p_payload) <> 'object'
     or octet_length(p_payload::text) > 49152 then
    return jsonb_build_object('status', 'invalid');
  end if;

  if not public.lingyu_planet_code_check_rate_limit(p_ip_bucket_key, 600, 40)
     or not public.lingyu_planet_code_check_rate_limit(p_pair_bucket_key, 600, 8) then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  select * into v_sess
  from public.planet_code_sessions
  where pair_id = p_pair_id
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_sess.expires_at <= v_now then
    return jsonb_build_object('status', 'expired');
  end if;

  if v_sess.upload_token_hash <> p_upload_token_hash then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  if v_sess.status = 'redeemed' or v_sess.claimed_at is not null then
    return jsonb_build_object('status', 'already_redeemed');
  end if;

  if v_sess.upload_count >= 5 then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  begin
    update public.planet_code_sessions
    set status = 'uploaded',
        short_code_hash = p_short_code_hash,
        payload = p_payload,
        uploaded_at = v_now,
        upload_count = upload_count + 1
    where pair_id = v_sess.pair_id;
  exception when unique_violation then
    return jsonb_build_object('status', 'collision');
  end;

  return jsonb_build_object(
    'status', 'ok',
    'expires_at', v_sess.expires_at
  );
end;
$$;

-- 3. 原浏览器携带 pair_id + redeem_secret + short_code 兑换临时聚合数据（支持同浏览器丢包幂等重试，严格拦截跨浏览器/跨账号）
create or replace function public.lingyu_planet_code_redeem(
  p_pair_id text,
  p_short_code_hash text,
  p_redeem_secret_hash text,
  p_ip_bucket_key text,
  p_pair_bucket_key text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_uid uuid := auth.uid();
  v_sess public.planet_code_sessions%rowtype;
  v_cur_pair public.planet_code_sessions%rowtype;
begin
  if p_pair_id is null or p_pair_id !~ '^lyp_[0-9a-f]{16}$'
     or p_short_code_hash is null or length(p_short_code_hash) <> 64
     or p_redeem_secret_hash is null or length(p_redeem_secret_hash) <> 64 then
    return jsonb_build_object('status', 'invalid');
  end if;

  if not public.lingyu_planet_code_check_rate_limit(p_ip_bucket_key, 600, 40)
     or not public.lingyu_planet_code_check_rate_limit(p_pair_bucket_key, 600, 12) then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  select * into v_sess
  from public.planet_code_sessions
  where short_code_hash = p_short_code_hash
  for update;

  if not found then
    -- 检查当前页面的配对会话是否已过期，给出更准确提示
    select * into v_cur_pair
    from public.planet_code_sessions
    where pair_id = p_pair_id;
    if found and v_cur_pair.expires_at <= v_now then
      return jsonb_build_object('status', 'expired');
    end if;
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_sess.expires_at <= v_now then
    return jsonb_build_object('status', 'expired');
  end if;

  -- 严格锁定原浏览器会话与当前 pair_id：短码绝不可单独跨浏览器或跨会话读取
  if v_sess.pair_id <> p_pair_id or v_sess.redeem_secret_hash <> p_redeem_secret_hash then
    return jsonb_build_object('status', 'session_mismatch');
  end if;

  -- 若创建时或已兑换时已关联账号，禁止转移到不同账号
  if v_sess.bound_user_id is not null and (v_uid is null or v_sess.bound_user_id <> v_uid) then
    return jsonb_build_object('status', 'account_mismatch');
  end if;

  if v_sess.redeemed_by_user_id is not null and (v_uid is null or v_sess.redeemed_by_user_id <> v_uid) then
    return jsonb_build_object('status', 'account_mismatch');
  end if;

  -- 已完成账号落档认领的短码不可再次兑换
  if v_sess.claimed_at is not null or v_sess.payload is null then
    return jsonb_build_object('status', 'already_claimed');
  end if;

  if v_sess.status = 'uploaded' then
    update public.planet_code_sessions
    set status = 'redeemed',
        redeemed_at = v_now,
        redeem_count = 1,
        redeemed_by_user_id = coalesce(v_sess.bound_user_id, v_uid)
    where pair_id = v_sess.pair_id;

    return jsonb_build_object(
      'status', 'ok',
      'idempotent_retry', false,
      'payload', v_sess.payload,
      'expires_at', v_sess.expires_at
    );
  end if;

  if v_sess.status = 'redeemed' then
    -- 同一浏览器会话丢失响应时的有限次幂等重试（受 redeem_secret + pair_id + TTL 保护）
    if v_sess.redeem_count >= 5 then
      return jsonb_build_object('status', 'already_claimed');
    end if;

    update public.planet_code_sessions
    set redeem_count = redeem_count + 1,
        redeemed_by_user_id = coalesce(v_sess.redeemed_by_user_id, v_uid)
    where pair_id = v_sess.pair_id;

    return jsonb_build_object(
      'status', 'ok',
      'idempotent_retry', true,
      'payload', v_sess.payload,
      'expires_at', v_sess.expires_at
    );
  end if;

  return jsonb_build_object('status', 'not_found');
end;
$$;

-- 4. 账号完成用量落档后认领并立即擦除临时 payload（锁定归属账号，杜绝迁移至其他账号）
create or replace function public.lingyu_planet_code_claim(
  p_pair_id text,
  p_redeem_secret_hash text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_uid uuid := auth.uid();
  v_sess public.planet_code_sessions%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  if p_pair_id is null or p_pair_id !~ '^lyp_[0-9a-f]{16}$'
     or p_redeem_secret_hash is null or length(p_redeem_secret_hash) <> 64 then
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

  update public.planet_code_sessions
  set redeemed_by_user_id = v_uid,
      claimed_at = coalesce(claimed_at, v_now),
      payload = null
  where pair_id = v_sess.pair_id;

  return jsonb_build_object('status', 'ok');
end;
$$;

revoke all on function public.lingyu_planet_code_create_session(text, text, text, timestamptz, text) from public;
grant execute on function public.lingyu_planet_code_create_session(text, text, text, timestamptz, text) to anon, authenticated;

revoke all on function public.lingyu_planet_code_upload(text, text, text, jsonb, text, text) from public;
grant execute on function public.lingyu_planet_code_upload(text, text, text, jsonb, text, text) to anon, authenticated;

revoke all on function public.lingyu_planet_code_redeem(text, text, text, text, text) from public;
grant execute on function public.lingyu_planet_code_redeem(text, text, text, text, text) to anon, authenticated;

revoke all on function public.lingyu_planet_code_claim(text, text) from public;
grant execute on function public.lingyu_planet_code_claim(text, text) to authenticated;
