export type CloudAccountFetchResult =
  | { mode: 'local' }
  | { mode: 'signed-out' }
  | { mode: 'signed-in'; email: string }
  | { mode: 'error' };

export type CloudFetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<{ email?: string }>;
}>;

export const CLOUD_ACCOUNT_RETRY_DELAY_MS = 800;

async function tryFetchCloudAccountOnce(
  fetchImpl: CloudFetchLike,
): Promise<{ terminal: boolean; result: CloudAccountFetchResult }> {
  try {
    const response = await fetchImpl('/api/cloud/account', { cache: 'no-store' });
    if (response.status === 404) {
      return { terminal: true, result: { mode: 'local' } };
    }
    if (response.status === 401) {
      return { terminal: true, result: { mode: 'signed-out' } };
    }
    if (response.ok) {
      const payload = await response.json().catch(() => ({ email: '' }));
      return {
        terminal: true,
        result: { mode: 'signed-in', email: typeof payload?.email === 'string' ? payload.email : '' },
      };
    }
    return { terminal: false, result: { mode: 'error' } };
  } catch {
    return { terminal: false, result: { mode: 'error' } };
  }
}

/**
 * 拉取云端会话状态：遇到 401/404/200 立即返回；
 * 遇到瞬时网络抖动或 5xx 时，先静默等待 800ms 自动重试 1 次，避免部署切换误弹错误页。
 */
export async function fetchCloudAccountWithRetry(
  fetchImpl: CloudFetchLike = (input, init) => fetch(input, init),
  options?: { retryDelayMs?: number; sleep?: (ms: number) => Promise<void> },
): Promise<CloudAccountFetchResult> {
  const first = await tryFetchCloudAccountOnce(fetchImpl);
  if (first.terminal) return first.result;

  const delayMs = options?.retryDelayMs ?? CLOUD_ACCOUNT_RETRY_DELAY_MS;
  const sleep =
    options?.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  if (delayMs > 0) {
    await sleep(delayMs);
  }
  const second = await tryFetchCloudAccountOnce(fetchImpl);
  return second.result;
}
