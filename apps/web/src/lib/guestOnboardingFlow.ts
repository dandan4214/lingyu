import type { PlanetTheme } from '@lingyu/engine';
import type { PlanetCodeReceiptPayload, SessionStorageLike } from './planetCodeBridge.ts';

export type GuestFlowStep =
  | 'bind-intro'
  | 'bind-code'
  | 'bind-preview'
  | 'register'
  | 'confirm-email'
  | 'login';

export type GuestPreviewTab = 'planet' | 'tile' | 'usage';

export interface GuestBindingSessionSnapshot {
  mode: 'short_code' | 'legacy_offline';
  pairId: string;
  uploadToken: string | null;
  redeemNonce: string | null;
  expiresAt: string | null;
  ttlSeconds: number;
}

export interface GuestOnboardingPersistedState {
  v: 1;
  step: GuestFlowStep;
  bindingVerified: boolean;
  session: GuestBindingSessionSnapshot | null;
  receipt: PlanetCodeReceiptPayload | null;
  wantMemoryPlanet: boolean;
  memoryPlanetSeed: string | null;
  memoryPlanetTheme: PlanetTheme | 'auto' | null;
  /** 仅保存用户输入的邮箱（非密码、非验证码、非本地路径） */
  email: string;
  savedAt: string;
}

export const GUEST_ONBOARDING_STORAGE_KEY = 'lingyu-guest-onboarding-flow-v1';

export interface GuestStepMeta {
  index: number;
  total: number;
  shortLabel: string;
  headline: string;
}

const STEP_META_MAP: Record<GuestFlowStep, GuestStepMeta> = {
  'bind-intro': { index: 1, total: 3, shortLabel: '步骤 1/3 · 绑定工具', headline: '了解并准备本机星球码绑定' },
  'bind-code': { index: 1, total: 3, shortLabel: '步骤 1/3 · 验证短码', headline: '复制星球码并粘贴 19 位短回执码' },
  'bind-preview': { index: 1, total: 3, shortLabel: '步骤 1/3 · 确认用量', headline: '核对本机用量与零号回忆星' },
  register: { index: 2, total: 3, shortLabel: '步骤 2/3 · 创建账号', headline: '用邮箱创建你的灵屿云端账号' },
  'confirm-email': { index: 3, total: 3, shortLabel: '步骤 3/3 · 验证邮箱', headline: '输入确认邮件验证码完成开星' },
  login: { index: 1, total: 1, shortLabel: '已有账号 · 登录', headline: '登录已有灵屿账号继续养成' },
};

export function getGuestStepMeta(step: GuestFlowStep): GuestStepMeta {
  return STEP_META_MAP[step];
}

/**
 * 严格前置守卫：首次正式注册与邮箱确认必须在完成本机绑定之后才能进入。
 * - 老账号登录（login）不受限制，随时可直达；
 * - 未完成绑定时尝试跳转 register / confirm-email，自动收敛到当前应完成的绑定步骤。
 */
export function resolveAllowedGuestStep(
  requested: GuestFlowStep,
  options: {
    bindingVerified: boolean;
    hasReceipt: boolean;
    hasActivePairSession: boolean;
    hasEmailForConfirm?: boolean;
  },
): GuestFlowStep {
  if (requested === 'login') return 'login';
  if (requested === 'confirm-email') {
    if (!options.bindingVerified) {
      return options.hasActivePairSession ? 'bind-code' : 'bind-intro';
    }
    return options.hasEmailForConfirm ? 'confirm-email' : 'register';
  }
  if (requested === 'register') {
    if (!options.bindingVerified) {
      return options.hasReceipt
        ? 'bind-preview'
        : options.hasActivePairSession
          ? 'bind-code'
          : 'bind-intro';
    }
    return 'register';
  }
  if (requested === 'bind-preview') {
    if (!options.hasReceipt) {
      return options.hasActivePairSession ? 'bind-code' : 'bind-intro';
    }
    return 'bind-preview';
  }
  return requested;
}

/**
 * 检查持久化中的短码会话是否已过期（仅用于提示与恢复，服务端仍为最终权威）
 */
export function isGuestBindingSessionExpired(
  session: GuestBindingSessionSnapshot | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!session || session.mode !== 'short_code' || !session.expiresAt) return false;
  const expMs = Date.parse(session.expiresAt);
  if (!Number.isFinite(expMs)) return false;
  return expMs <= nowMs;
}

/**
 * 持久化非敏感引导节点（绝不保存密码、验证码、Cookie 或本地绝对路径）
 */
export function saveGuestOnboardingState(
  storage: SessionStorageLike | null | undefined,
  state: Omit<GuestOnboardingPersistedState, 'v' | 'savedAt'>,
): void {
  if (!storage) return;
  try {
    const safeEmail = typeof state.email === 'string' ? state.email.trim().slice(0, 254) : '';
    const record: GuestOnboardingPersistedState = {
      v: 1,
      step: state.step,
      bindingVerified: Boolean(state.bindingVerified),
      session: state.session
        ? {
            mode: state.session.mode,
            pairId: state.session.pairId,
            uploadToken: state.session.uploadToken,
            redeemNonce: state.session.redeemNonce,
            expiresAt: state.session.expiresAt,
            ttlSeconds: state.session.ttlSeconds,
          }
        : null,
      receipt: state.receipt ?? null,
      wantMemoryPlanet: Boolean(state.wantMemoryPlanet),
      memoryPlanetSeed: state.memoryPlanetSeed ?? null,
      memoryPlanetTheme: state.memoryPlanetTheme ?? null,
      email: safeEmail,
      savedAt: new Date().toISOString(),
    };
    storage.setItem(GUEST_ONBOARDING_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage restrictions
  }
}

export function loadGuestOnboardingState(
  storage: SessionStorageLike | null | undefined,
  nowMs = Date.now(),
): {
  state: GuestOnboardingPersistedState | null;
  expiredSessionNotice: string | null;
} {
  if (!storage) return { state: null, expiredSessionNotice: null };
  try {
    const raw = storage.getItem(GUEST_ONBOARDING_STORAGE_KEY);
    if (!raw) return { state: null, expiredSessionNotice: null };
    const parsed = JSON.parse(raw) as Partial<GuestOnboardingPersistedState>;
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) {
      return { state: null, expiredSessionNotice: null };
    }

    const session = parsed.session ?? null;
    const expired = isGuestBindingSessionExpired(session, nowMs);
    const receipt = expired ? null : (parsed.receipt ?? null);
    const bindingVerified = Boolean(!expired && parsed.bindingVerified && receipt);
    const validSteps: GuestFlowStep[] = [
      'bind-intro',
      'bind-code',
      'bind-preview',
      'register',
      'confirm-email',
      'login',
    ];
    const rawStep = validSteps.includes(parsed.step as GuestFlowStep)
      ? (parsed.step as GuestFlowStep)
      : 'bind-intro';

    const email = typeof parsed.email === 'string' ? parsed.email.trim().slice(0, 254) : '';
    const resolvedStep = resolveAllowedGuestStep(rawStep, {
      bindingVerified,
      hasReceipt: Boolean(receipt),
      hasActivePairSession: Boolean(session && !expired),
      hasEmailForConfirm: Boolean(email),
    });

    const expiredSessionNotice = expired
      ? '上次获取的星球码或绑定凭证已超过 10 分钟有效期，请点「换一个码」重新生成后继续。'
      : null;

    return {
      state: {
        v: 1,
        step: expired && rawStep !== 'login' && rawStep !== 'bind-intro' ? 'bind-code' : resolvedStep,
        bindingVerified,
        session: expired ? null : session,
        receipt,
        wantMemoryPlanet: Boolean(parsed.wantMemoryPlanet),
        memoryPlanetSeed: parsed.memoryPlanetSeed ?? null,
        memoryPlanetTheme: parsed.memoryPlanetTheme ?? null,
        email,
        savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date(nowMs).toISOString(),
      },
      expiredSessionNotice,
    };
  } catch {
    return { state: null, expiredSessionNotice: null };
  }
}

export function clearGuestOnboardingState(storage: SessionStorageLike | null | undefined): void {
  if (!storage) return;
  try {
    storage.removeItem(GUEST_ONBOARDING_STORAGE_KEY);
  } catch {
    // ignore
  }
}
