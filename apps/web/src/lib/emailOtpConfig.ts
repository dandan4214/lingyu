/**
 * 邮箱验证码单一显式配置源（禁止在各页面与接口分散硬编码位数）：
 * - 默认优先 6 位数字验证码（与 Supabase Auth `auth.email.otp_length = 6` 及确认邮件模板 `{{ .Token }}` 对齐）；
 * - 若托管环境因服务约束暂设为 8 位，可通过 `NEXT_PUBLIC_LINGYU_EMAIL_OTP_LENGTH=8` 统一切换界面提示与主校验；
 * - 过渡期服务端同时兼容 6 位与旧已发出的 8 位数字码验证，绝不自行截断或重算验证码，同时保留确认链接兼容。
 */

export type EmailOtpLength = 6 | 8;

export const DEFAULT_EMAIL_OTP_LENGTH: EmailOtpLength = 6;
export const TRANSITION_ACCEPTED_OTP_LENGTHS: readonly EmailOtpLength[] = [6, 8] as const;

export interface EmailOtpConfig {
  primaryLength: EmailOtpLength;
  acceptedLengths: readonly EmailOtpLength[];
  minDigits: number;
  maxDigits: number;
  inputLabel: string;
  inputPlaceholder: string;
  sentHint: string;
  invalidInputError: string;
}

export function resolveEmailOtpLength(rawOverride?: string | number | null): EmailOtpLength {
  const raw =
    rawOverride !== undefined && rawOverride !== null
      ? String(rawOverride).trim()
      : (typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_LINGYU_EMAIL_OTP_LENGTH : undefined)?.trim();
  if (raw === '8') return 8;
  return DEFAULT_EMAIL_OTP_LENGTH;
}

export function getEmailOtpConfig(rawOverride?: string | number | null): EmailOtpConfig {
  const primaryLength = resolveEmailOtpLength(rawOverride);
  const minDigits = Math.min(...TRANSITION_ACCEPTED_OTP_LENGTHS);
  const maxDigits = Math.max(...TRANSITION_ACCEPTED_OTP_LENGTHS);
  return {
    primaryLength,
    acceptedLengths: TRANSITION_ACCEPTED_OTP_LENGTHS,
    minDigits,
    maxDigits,
    inputLabel: `${primaryLength} 位邮箱验证码（或确认链接）`,
    inputPlaceholder: `输入 ${primaryLength} 位数字验证码，或粘贴确认链接`,
    sentHint: `请复制邮件中的 ${primaryLength} 位数字验证码（或确认链接）粘贴在下面即可继续。`,
    invalidInputError: `请输入 ${primaryLength} 位数字验证码，或粘贴有效的注册确认链接`,
  };
}

export function extractNumericEmailOtp(
  rawInput: string,
  config: EmailOtpConfig = getEmailOtpConfig(),
): string | null {
  const asciiDigits = rawInput.replace(/[０-９]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  );
  const normalized = asciiDigits.replace(/[\s-]+/g, '').trim();
  if (!/^\d+$/.test(normalized)) return null;
  if (config.acceptedLengths.includes(normalized.length as EmailOtpLength)) {
    return normalized;
  }
  return null;
}

export function isPlausibleEmailVerificationInput(
  rawInput: string,
  config: EmailOtpConfig = getEmailOtpConfig(),
): boolean {
  const trimmed = rawInput.trim();
  if (!trimmed) return false;
  if (extractNumericEmailOtp(trimmed, config)) return true;
  if (/^https?:\/\//i.test(trimmed) && trimmed.length >= 20) return true;
  return false;
}
