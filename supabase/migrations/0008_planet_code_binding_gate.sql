-- 灵屿（Lingyu）首次注册前本机绑定服务端门控校验函数（0008）
-- 目标：
-- 1. 在 POST /api/cloud/account（action = 'register'）提交前，服务端核验当前浏览器确已完成有效短码绑定（status = 'redeemed'、未过期、未认领、匹配原浏览器 HttpOnly Cookie + redeemNonce）；
-- 2. 不修改既有表结构或任何旧 RLS 策略；老账号登录（login）、验证码（verify）、重发（resend）不受影响。

create or replace function public.lingyu_planet_code_verify_binding(
  p_pair_id text,
  p_redeem_secret_hash text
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
     or p_redeem_secret_hash is null or length(p_redeem_secret_hash) <> 64 then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_sess
  from public.planet_code_sessions
  where pair_id = p_pair_id;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_sess.expires_at <= v_now then
    return jsonb_build_object('status', 'expired');
  end if;

  if v_sess.redeem_secret_hash <> p_redeem_secret_hash then
    return jsonb_build_object('status', 'session_mismatch');
  end if;

  if v_sess.claimed_at is not null or v_sess.redeemed_by_user_id is not null then
    return jsonb_build_object('status', 'already_claimed');
  end if;

  if v_sess.status <> 'redeemed' or v_sess.redeemed_at is null then
    return jsonb_build_object('status', 'not_redeemed');
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'pair_id', v_sess.pair_id,
    'expires_at', v_sess.expires_at
  );
end;
$$;

revoke all on function public.lingyu_planet_code_verify_binding(text, text) from public;
grant execute on function public.lingyu_planet_code_verify_binding(text, text) to anon, authenticated;
