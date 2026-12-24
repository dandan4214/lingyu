import { loadAccounts } from './accounts.ts';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function isAllowedOrigin(rawUrl: string, req: Request): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (LOCAL_HOSTS.has(parsed.hostname.toLowerCase())) return true;
    // 公网托管部署（如 Vercel）下，仅放行与当前请求 Host 严格同源的 Origin/Referer
    if (process.env.VERCEL === '1' || process.env.LINGYU_ALLOW_HOST_ORIGIN === '1') {
      const reqHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      if (reqHost && parsed.host.toLowerCase() === reqHost) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function hasValidSyncToken(req: Request, customDir?: string): boolean {
  const headerTok = req.headers.get('x-lingyu-token')?.trim();
  const auth = req.headers.get('authorization')?.trim();
  const bearerTok = auth && auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  const token = headerTok || bearerTok;
  if (!token) return false;
  const accounts = loadAccounts(customDir);
  return accounts.some((a) => a.syncToken === token);
}

/**
 * 本地写接口防 CSRF / 跨站请求拦截：
 * 1. 若携带有效账号 syncToken（CLI / 桌宠后台采集），直接放行；
 * 2. 若浏览器发送了 Sec-Fetch-Site 且为 cross-site，一律拒绝（403）；
 * 3. 若带有 Origin 或 Referer 头，必须严格来自本机回环地址（127.0.0.1 / localhost / [::1]）；
 * 4. 本机无 Origin 的脚本/Electron 主进程调用放行（服务本身已强制绑定 127.0.0.1）。
 */
export function verifyLocalWriteRequest(
  req: Request,
  options: { customDir?: string; allowSyncToken?: boolean } = {},
): { ok: true } | { ok: false; status: number; error: string } {
  if (options.allowSyncToken !== false && hasValidSyncToken(req, options.customDir)) {
    return { ok: true };
  }

  const fetchSite = req.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return {
      ok: false,
      status: 403,
      error: `已拦截跨站写请求（Sec-Fetch-Site: ${fetchSite}）`,
    };
  }

  const origin = req.headers.get('origin')?.trim();
  if (origin && !isAllowedOrigin(origin, req)) {
    return {
      ok: false,
      status: 403,
      error: `已拦截非本机来源的写请求（Origin: ${origin}）`,
    };
  }

  const referer = req.headers.get('referer')?.trim();
  if (!origin && referer && !isAllowedOrigin(referer, req)) {
    return {
      ok: false,
      status: 403,
      error: '已拦截非本机来源的写请求（Referer 校验未通过）',
    };
  }

  return { ok: true };
}
