'use client';

import { AmbientSoundControl } from './AmbientSoundControl';
import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MemoryPlanetArchiveReceipt } from './MemoryPlanetArchiveReceipt';
import { MemoryPlanetPreviewCanvas } from './MemoryPlanetPreviewCanvas';
import { SyncRecoveryBanner } from './SyncRecoveryBanner';
import type { CollectorToolId, ScanDiagnosticSummary } from '@lingyu/collector';
import { drawRobotSprite2D, type RobotAnimRow } from '@/renderer/companionRobot';
import {
  computeRobotCelebrationMotion,
  drawRobotCelebrationParticles,
  type RobotCelebrationKind,
} from '@/renderer/robotPixelFx';
import type { ArchivedPlanetRecord, PlanetSnapshotResponse } from '@/server/store';
import { trackEvent } from '@/lib/analytics';
import {
  BINDABLE_TOOLS_CATALOG,
  getToolDisplayLabel,
  INITIAL_ROBOT_BINDING_STATE,
  reduceRobotBindingState,
  saveEnabledTools,
  type RobotBindingFlowState,
  type RobotMemoryOffer,
} from '@/lib/robotBinding';
import {
  createNoToolsRecovery,
  createParseOrServerRecovery,
  createPlanetCodeRedeemRecovery,
  createToolsNoLogsRecovery,
  deriveRecoveryFromHttpFailure,
  reportWebDiagnosticBestEffort,
  type FeedbackPrefillPayload,
  type PlanetCodeRedeemFailureReason,
  type SyncRecoveryState,
} from '@/lib/syncRecovery';
import {
  buildPlanetCodeAgentPrompt,
  buildPlanetCodeCommand,
  decodePlanetReceiptKey,
  generatePairId,
  getClientLogicalDate,
  parsePlanetReceiptInput,
  pickMemoryPlanetForMachine,
  savePendingPlanetCodeSync,
  splitPlanetCodeBucketsByToday,
  type PlanetCodeReceiptPayload,
} from '@/lib/planetCodeBridge';

export interface RobotBindingStageProps {
  open: boolean;
  journeySound?: boolean;
  publicDemo?: boolean;
  /** 公网 Web 版星球码绑定模式（无桌面端下载按钮，支持 4 步星球码 → 零号星 3D 预览 → 注册/落档） */
  planetCodeMode?: boolean;
  /** 是否已登录云端账号（true 时 Step 3 确认后直接写云端；false 时暂存 sessionStorage 并衔接注册页） */
  alreadySignedIn?: boolean;
  /** 用户是否已领养当前星球（用于区分「稍后设置，先去领养」与「稍后设置，返回星球」） */
  hasAdoptedPlanet?: boolean;
  /** 入口来源（供公网漏斗归因） */
  entrySource?: 'onboarding' | 'planet_code' | 'profile' | 'settings' | 'status_bar' | 'reauth';
  needsAccount?: boolean;
  onAccountAuth?: (mode: 'register' | 'login', tools: CollectorToolId[]) => void;
  accountForm?: ReactNode;
  accountBusy?: boolean;
  accountAuthenticated?: boolean;
  onContinueWithoutAccount?: () => void;
  onSwitchToLogin?: () => void;
  onProceedToRegister?: () => void;
  onEnterDemo?: () => void;
  onOpenFeedback?: (prefill: FeedbackPrefillPayload) => void;
  resumedToolPreferences?: CollectorToolId[];
  onComplete: (outcome: {
    snapshot?: PlanetSnapshotResponse | null;
    forgedMemoryPlanet?: ArchivedPlanetRecord | null;
    hasRealUsage?: boolean;
  }) => void;
  onSkip: () => void;
}

const BG_STARS = Array.from({ length: 28 }, (_, idx) => ({
  left: ((idx * 41 + 9) % 94) + 3,
  top: ((idx * 59 + 13) % 90) + 5,
  size: idx % 5 === 0 ? 3 : 2,
  color: idx % 3 === 0 ? '#8ef0ff' : idx % 3 === 1 ? '#ffebaa' : '#b8c8e8',
  opacity: idx % 4 === 0 ? 0.38 : 0.2,
}));

const ROBOT_CANVAS_W = 144;
const ROBOT_CANVAS_H = 144;

function formatCompactTokens(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}K`;
  return String(Math.max(0, Math.round(tokens)));
}

export function RobotBindingStage({
  open,
  journeySound,
  publicDemo = false,
  planetCodeMode = false,
  alreadySignedIn = false,
  hasAdoptedPlanet = false,
  entrySource = 'onboarding',
  needsAccount = false,
  onAccountAuth,
  accountForm,
  accountBusy = false,
  accountAuthenticated = false,
  onContinueWithoutAccount,
  onSwitchToLogin,
  onProceedToRegister,
  onEnterDemo,
  onOpenFeedback,
  resumedToolPreferences,
  onComplete,
  onSkip,
}: RobotBindingStageProps) {
  const initialFlow = useMemo<RobotBindingFlowState>(() => {
    if (planetCodeMode) {
      return { ...INITIAL_ROBOT_BINDING_STATE, step: 'code-intro' };
    }
    if (resumedToolPreferences) {
      return { ...INITIAL_ROBOT_BINDING_STATE, step: 'ready', selectedTools: resumedToolPreferences };
    }
    return INITIAL_ROBOT_BINDING_STATE;
  }, [planetCodeMode, resumedToolPreferences]);

  const [flow, setFlow] = useState(initialFlow);
  const [actionBusy, setActionBusy] = useState(false);
  const [latestSnapshot, setLatestSnapshot] = useState<PlanetSnapshotResponse | null>(null);
  const [forgedPlanet, setForgedPlanet] = useState<ArchivedPlanetRecord | null>(null);

  // 公网星球码 4 步绑定状态（默认云端固定 19 位短回执码；无云端 Demo 走离线回退）
  const [sessionMode, setSessionMode] = useState<'idle' | 'loading' | 'short_code' | 'legacy_offline' | 'error'>('idle');
  const [pairId, setPairId] = useState<string>('');
  const [uploadToken, setUploadToken] = useState<string | null>(null);
  const [redeemNonce, setRedeemNonce] = useState<string | null>(null);
  const [sessionTtlMinutes, setSessionTtlMinutes] = useState<number>(10);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [keyError, setKeyError] = useState<string | null>(null);
  const [planetCodeRecovery, setPlanetCodeRecovery] = useState<SyncRecoveryState | null>(null);
  const [lastFinalizeWantMemory, setLastFinalizeWantMemory] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [enrollAutoSync, setEnrollAutoSync] = useState(false);
  const [receipt, setReceipt] = useState<PlanetCodeReceiptPayload | null>(null);
  const copyFeedbackTimerRef = useRef<number | null>(null);
  const sessionReqSeqRef = useRef(0);
  const hadBindingErrorRef = useRef(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stepRef = useRef(flow.step);
  stepRef.current = flow.step;
  const robotBurstRef = useRef<{ startSec: number; kind: RobotCelebrationKind } | null>(null);
  const robotElapsedRef = useRef(0);
  const triggerRobotBurst = useCallback((kind: RobotCelebrationKind) => {
    robotBurstRef.current = { startSec: robotElapsedRef.current, kind };
  }, []);
  const prevFlowStepRef = useRef(flow.step);
  useEffect(() => {
    if (flow.step === prevFlowStepRef.current) return;
    prevFlowStepRef.current = flow.step;
    if (flow.step === 'code-paste') {
      triggerRobotBurst('step');
    } else if (flow.step === 'code-preview' || flow.step === 'ready' || flow.step === 'memory-offer') {
      triggerRobotBurst('love');
    }
  }, [flow.step, triggerRobotBurst]);

  const siteOrigin = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'https://lingyu.dandantv.site';
  }, []);

  const agentPrompt = useMemo(
    () =>
      pairId
        ? buildPlanetCodeAgentPrompt(siteOrigin, pairId, uploadToken, {
            enrollAutoSync: sessionMode === 'short_code' && enrollAutoSync,
          })
        : '',
    [siteOrigin, pairId, uploadToken, sessionMode, enrollAutoSync],
  );
  const previewCommand = useMemo(
    () =>
      pairId
        ? buildPlanetCodeCommand(siteOrigin, pairId, uploadToken, {
            enrollAutoSync: sessionMode === 'short_code' && enrollAutoSync,
          })
        : '',
    [siteOrigin, pairId, uploadToken, sessionMode, enrollAutoSync],
  );
  const curatedMemoryPlanet = useMemo(
    () => (receipt ? pickMemoryPlanetForMachine(receipt.machineHash) : null),
    [receipt],
  );

  const initPlanetCodeSession = useCallback(async () => {
    const seq = ++sessionReqSeqRef.current;
    setSessionMode('loading');
    setSessionError(null);
    setKeyInput('');
    setKeyError(null);
    setPlanetCodeRecovery(null);
    setCopiedCode(false);
    setReceipt(null);
    try {
      const res = await fetch('/api/planet-code/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(10_000),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        mode?: 'short_code' | 'legacy_offline';
        pairId?: string;
        uploadToken?: string;
        redeemNonce?: string;
        ttlSeconds?: number;
        error?: string;
      } | null;
      if (seq !== sessionReqSeqRef.current) return;
      if (!res.ok || !data?.ok) {
        setSessionMode('error');
        setPairId('');
        setUploadToken(null);
        setRedeemNonce(null);
        setSessionError(
          data?.error || '暂时无法获取星球码（网络或服务异常），请检查网络后重试。',
        );
        return;
      }
      if (data.mode === 'short_code' && data.pairId && data.uploadToken && data.redeemNonce) {
        setSessionMode('short_code');
        setPairId(data.pairId);
        setUploadToken(data.uploadToken);
        setRedeemNonce(data.redeemNonce);
        setSessionTtlMinutes(Math.max(1, Math.round((data.ttlSeconds ?? 600) / 60)));
        return;
      }
      // 无云端 Demo 环境安全回退到离线自包含模式
      setSessionMode('legacy_offline');
      setPairId(generatePairId());
      setUploadToken(null);
      setRedeemNonce(null);
    } catch {
      if (seq !== sessionReqSeqRef.current) return;
      setSessionMode('error');
      setPairId('');
      setUploadToken(null);
      setRedeemNonce(null);
      setSessionError('网络连接失败，暂时无法获取星球码。请检查网络后点「重新获取星球码」。');
    }
  }, []);

  useEffect(() => {
    if (open) {
      sessionReqSeqRef.current += 1;
      setFlow(initialFlow);
      setActionBusy(false);
      setLatestSnapshot(null);
      setForgedPlanet(null);
      setSessionMode('idle');
      setPairId('');
      setUploadToken(null);
      setRedeemNonce(null);
      setSessionError(null);
      setKeyInput('');
      setKeyError(null);
      setPlanetCodeRecovery(null);
      setCopiedCode(false);
      setReceipt(null);
      hadBindingErrorRef.current = false;
      trackEvent('binding_start', {
        entry: entrySource,
        mode: planetCodeMode ? 'planet_code' : 'local_scan',
      });
    }
    return () => {
      if (copyFeedbackTimerRef.current) {
        window.clearTimeout(copyFeedbackTimerRef.current);
        copyFeedbackTimerRef.current = null;
      }
    };
  }, [open, initialFlow, entrySource, planetCodeMode]);

  const handleCopyPlanetCode = useCallback(async () => {
    if (!agentPrompt) return;
    try {
      await navigator.clipboard.writeText(agentPrompt);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = agentPrompt;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        return;
      }
    }
    setCopiedCode(true);
    triggerRobotBurst('step');
    if (copyFeedbackTimerRef.current) {
      window.clearTimeout(copyFeedbackTimerRef.current);
    }
    copyFeedbackTimerRef.current = window.setTimeout(() => {
      setCopiedCode(false);
      copyFeedbackTimerRef.current = null;
    }, 2400);
  }, [agentPrompt, triggerRobotBurst]);

  const handleVerifyKey = async () => {
    if (actionBusy || sessionMode === 'loading') return;
    setActionBusy(true);
    setKeyError(null);
    setPlanetCodeRecovery(null);
    try {
      const parsedInput = parsePlanetReceiptInput(keyInput);
      if (parsedInput.kind === 'error') {
        hadBindingErrorRef.current = true;
        setKeyError(parsedInput.error);
        const reason: PlanetCodeRedeemFailureReason =
          parsedInput.code === 'WRONG_DEVICE_PAIR_CODE' || parsedInput.code === 'WRONG_PAIR_ID'
            ? 'wrong_input'
            : 'invalid_format';
        let diagId: string | null = null;
        if (alreadySignedIn) {
          diagId = await reportWebDiagnosticBestEffort({
            stage: 'pairing',
            errorCode: 'PAIR_CODE_INVALID',
            hostCategory: 'web',
            serverResponseCategory: 'none',
          });
        }
        setPlanetCodeRecovery(
          createPlanetCodeRedeemRecovery({
            reason,
            detail: parsedInput.error,
            diagId,
          }),
        );
        return;
      }

      if (parsedInput.kind === 'short_code') {
        if (sessionMode !== 'short_code' || !pairId || !redeemNonce) {
          hadBindingErrorRef.current = true;
          const detail =
            sessionMode === 'legacy_offline'
              ? '当前演示环境未启用云端短回执服务，请点「换一个码」重新获取本地离线命令。'
              : '当前页面的星球码会话尚未就绪或已失效，请点「换一个码」重新获取。';
          setKeyError(detail);
          setPlanetCodeRecovery(
            createPlanetCodeRedeemRecovery({
              reason: 'session_mismatch',
              detail,
            }),
          );
          return;
        }

        try {
          const res = await fetch('/api/planet-code/redeem', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              pairId,
              receiptKey: parsedInput.canonicalKey,
              redeemNonce,
            }),
            signal: AbortSignal.timeout(12_000),
          });
          const data = (await res.json().catch(() => null)) as {
            ok?: boolean;
            payload?: PlanetCodeReceiptPayload;
            error?: string;
            code?: string;
          } | null;

          if (!res.ok || !data?.ok || !data.payload) {
            hadBindingErrorRef.current = true;
            const code = data?.code ?? '';
            let reason: PlanetCodeRedeemFailureReason = 'not_found';
            if (code === 'CODE_EXPIRED' || res.status === 410) {
              reason = 'expired';
            } else if (code === 'ACCOUNT_MISMATCH') {
              reason = 'account_mismatch';
            } else if (code === 'SESSION_MISMATCH' || res.status === 403) {
              reason = 'session_mismatch';
            } else if (code === 'CODE_ALREADY_USED' || res.status === 409) {
              reason = 'already_used';
            } else if (code === 'RATE_LIMITED' || res.status === 429) {
              reason = 'rate_limited';
            } else if (res.status >= 500) {
              reason = 'server_error';
            } else if (code === 'CODE_NOT_FOUND' || res.status === 404) {
              reason = 'not_found';
            } else {
              reason = 'invalid_format';
            }
            let diagId: string | null = null;
            if (alreadySignedIn) {
              diagId = await reportWebDiagnosticBestEffort({
                stage: 'pairing',
                errorCode:
                  reason === 'session_mismatch' || reason === 'account_mismatch'
                    ? 'PAIR_CODE_MISMATCH'
                    : reason === 'server_error' || reason === 'rate_limited'
                      ? 'PAIR_HTTP_ERROR'
                      : 'PAIR_CODE_INVALID',
                hostCategory: 'web',
                serverResponseCategory:
                  res.status >= 500
                    ? 'http_5xx'
                    : res.status === 429
                      ? 'http_429_rate_limit'
                      : res.status === 403
                        ? 'http_403'
                        : 'http_400',
              });
            }
            const detail = data?.error || undefined;
            setKeyError(detail ?? '回执码校验未通过');
            setPlanetCodeRecovery(createPlanetCodeRedeemRecovery({ reason, detail, diagId }));
            return;
          }

          if (hadBindingErrorRef.current) {
            trackEvent('sync_recovered', { stage: 'pairing', surface: 'binding' });
            hadBindingErrorRef.current = false;
          }
          setReceipt(data.payload);
          setFlow((prev) => ({
            ...prev,
            step: 'code-preview',
            detectedTools: data.payload!.detectedTools,
            selectedTools: data.payload!.detectedTools,
            bridgeTodayTokens: data.payload!.todayTokens,
            error: null,
          }));
          return;
        } catch {
          hadBindingErrorRef.current = true;
          const recovery = createPlanetCodeRedeemRecovery({ reason: 'network' });
          setKeyError(recovery.detail);
          setPlanetCodeRecovery(recovery);
          return;
        }
      }

      // 旧版自包含长 LY-KEY- 兼容路径（含无云端公开 Demo 离线模式）
      const decoded = await decodePlanetReceiptKey(parsedInput.rawInput, pairId);
      if (!decoded.ok) {
        hadBindingErrorRef.current = true;
        setKeyError(decoded.error);
        const errorCode = decoded.error.includes('不匹配')
          ? 'PAIR_CODE_MISMATCH'
          : decoded.error.includes('损坏') || decoded.error.includes('解码')
            ? 'PAIR_KEY_CORRUPT'
            : 'PAIR_CODE_INVALID';
        let diagId: string | null = null;
        if (alreadySignedIn) {
          diagId = await reportWebDiagnosticBestEffort({
            stage: 'pairing',
            errorCode,
            hostCategory: 'web',
            serverResponseCategory: 'none',
          });
        }
        setPlanetCodeRecovery(
          createPlanetCodeRedeemRecovery({
            reason: decoded.error.includes('不匹配') ? 'session_mismatch' : 'invalid_format',
            detail: decoded.error,
            diagId,
          }),
        );
        return;
      }
      if (hadBindingErrorRef.current) {
        trackEvent('sync_recovered', { stage: 'pairing', surface: 'binding' });
        hadBindingErrorRef.current = false;
      }
      setReceipt(decoded.payload);
      setFlow((prev) => ({
        ...prev,
        step: 'code-preview',
        detectedTools: decoded.payload.detectedTools,
        selectedTools: decoded.payload.detectedTools,
        bridgeTodayTokens: decoded.payload.todayTokens,
        error: null,
      }));
    } finally {
      setActionBusy(false);
    }
  };

  const handleFinalizePlanetCode = async (wantMemoryPlanet: boolean) => {
    if (!receipt || !curatedMemoryPlanet || actionBusy) return;
    setActionBusy(true);
    setLastFinalizeWantMemory(wantMemoryPlanet);
    setKeyError(null);
    setPlanetCodeRecovery(null);

    if (!alreadySignedIn) {
      savePendingPlanetCodeSync(
        typeof window !== 'undefined' ? window.sessionStorage : null,
        {
          receipt,
          wantMemoryPlanet: wantMemoryPlanet && receipt.pastActiveDays >= 1,
          memoryPlanetSeed: curatedMemoryPlanet.seed,
          memoryPlanetTheme: curatedMemoryPlanet.theme,
          savedAt: new Date().toISOString(),
          redeemNonce: sessionMode === 'short_code' ? redeemNonce : null,
        },
      );
      trackEvent('binding_success', {
        mode: 'planet_code',
        has_memory_planet: wantMemoryPlanet && receipt.pastActiveDays >= 1,
      });
      setActionBusy(false);
      if (onProceedToRegister) {
        onProceedToRegister();
      } else {
        onComplete({ snapshot: null, forgedMemoryPlanet: null, hasRealUsage: receipt.buckets.length > 0 });
      }
      return;
    }

    // 已登录云端用户从「个人信息」补绑星球码：严格仅将今日桶写入正式新星，历史桶仅在勾选时锻造零号回忆星
    const todayLogicalDate =
      receipt.usageInsights?.todayLogicalDate || getClientLogicalDate(new Date());
    const { todayBuckets, historyBuckets } = splitPlanetCodeBucketsByToday(
      receipt.buckets,
      todayLogicalDate,
    );
    try {
      const hourlyRes = await fetch('/api/usage/hourly', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buckets: todayBuckets,
          usageInsights: receipt.usageInsights ?? {
            updatedAt: receipt.generatedAt,
            windowDays: 60,
            todayLogicalDate,
            todayEffectiveTokens: receipt.todayTokens,
            todayCacheReadTokens: 0,
            todayEstimatedUsd: 0,
            totalEffectiveTokens: receipt.todayTokens,
            totalCacheReadTokens: 0,
            totalEstimatedUsd: 0,
            burnRatePerMin: 0,
            todayActiveMinutes: 0,
            byTool: [],
            byModel: [],
            detectedTools: receipt.detectedTools,
          },
          deviceId: `key:${receipt.machineHash}`,
        }),
      });
      const hourlyData = (await hourlyRes.json().catch(() => null)) as {
        snapshot?: PlanetSnapshotResponse | null;
        error?: string;
        code?: string;
        diagId?: string;
      } | null;
      if (!hourlyRes.ok) {
        hadBindingErrorRef.current = true;
        // 将已校验的回执暂存到 sessionStorage，只有确实落入暂存队列才提示「已保存待同步」
        savePendingPlanetCodeSync(
          typeof window !== 'undefined' ? window.sessionStorage : null,
          {
            receipt,
            wantMemoryPlanet: wantMemoryPlanet && historyBuckets.length > 0,
            memoryPlanetSeed: curatedMemoryPlanet.seed,
            memoryPlanetTheme: curatedMemoryPlanet.theme,
            savedAt: new Date().toISOString(),
            redeemNonce: sessionMode === 'short_code' ? redeemNonce : null,
          },
        );
        const rec = deriveRecoveryFromHttpFailure({
          status: hourlyRes.status,
          code: hourlyData?.code,
          diagId: hourlyData?.diagId,
          queuedPending: true,
          retryMode: 'planet_code_verify',
          stage: hourlyRes.status === 401 || hourlyRes.status === 403 ? 'upload' : 'server_validate_merge',
        });
        setPlanetCodeRecovery(rec);
        setKeyError(rec.detail);
        return;
      }

      let finalSnapshot: PlanetSnapshotResponse | null = hourlyData?.snapshot ?? null;
      let memoryPlanet: ArchivedPlanetRecord | null = null;

      if (wantMemoryPlanet && historyBuckets.length > 0) {
        const memRes = await fetch('/api/galaxy/memory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'forge',
            memorySeed: curatedMemoryPlanet.seed,
            memoryTheme: curatedMemoryPlanet.theme,
            historyBuckets,
          }),
        });
        const memData = (await memRes.json().catch(() => null)) as {
          memoryPlanet?: ArchivedPlanetRecord | null;
          snapshot?: PlanetSnapshotResponse | null;
        } | null;
        if (memRes.ok) {
          if (memData?.snapshot) finalSnapshot = memData.snapshot;
          if (memData?.memoryPlanet) memoryPlanet = memData.memoryPlanet;
        }
      } else {
        await fetch('/api/galaxy/memory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'skip' }),
        }).catch(() => undefined);
      }

      if (sessionMode === 'short_code' && redeemNonce) {
        const claim = await fetch('/api/planet-code/claim', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pairId: receipt.pairId,
            redeemNonce,
          }),
          signal: AbortSignal.timeout(6_000),
        }).catch(() => null);
        if (receipt.autoSyncPrepared) {
          const result = claim?.ok ? await claim.json().catch(() => null) : null;
          if (result?.enrollmentStatus !== 'approved' && result?.enrollmentStatus !== 'already_exchanged') {
            throw new Error('设备授权暂未确认');
          }
        }
      }

      if (hadBindingErrorRef.current) {
        trackEvent('sync_recovered', { stage: 'upload', surface: 'binding' });
        hadBindingErrorRef.current = false;
      }
      trackEvent('binding_success', {
        mode: 'planet_code',
        has_memory_planet: Boolean(memoryPlanet),
      });
      if (receipt.todayTokens > 0 || receipt.buckets.length > 0) {
        trackEvent('first_valid_sync', { mode: 'planet_code' });
      }
      onComplete({
        snapshot: finalSnapshot,
        forgedMemoryPlanet: memoryPlanet,
        hasRealUsage: receipt.todayTokens > 0 || receipt.buckets.length > 0,
      });
    } catch {
      hadBindingErrorRef.current = true;
      savePendingPlanetCodeSync(
        typeof window !== 'undefined' ? window.sessionStorage : null,
        {
          receipt,
          wantMemoryPlanet: wantMemoryPlanet && historyBuckets.length > 0,
          memoryPlanetSeed: curatedMemoryPlanet.seed,
          memoryPlanetTheme: curatedMemoryPlanet.theme,
          savedAt: new Date().toISOString(),
          redeemNonce: sessionMode === 'short_code' ? redeemNonce : null,
        },
      );
      const rec = deriveRecoveryFromHttpFailure({
        isNetworkError: true,
        queuedPending: true,
        retryMode: 'planet_code_verify',
        stage: 'upload',
      });
      setPlanetCodeRecovery(rec);
      setKeyError(rec.detail);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSkip = useCallback(() => {
    if (planetCodeMode) {
      if (!alreadySignedIn && onEnterDemo) {
        onEnterDemo();
      } else {
        onSkip();
      }
      return;
    }
    if (flow.step === 'account') {
      onContinueWithoutAccount?.();
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'continue-without-account' }));
      return;
    }
    if (needsAccount && (flow.step === 'consent' || flow.step === 'tools-confirm')) {
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'skip-binding' }));
      return;
    }
    if (flow.step !== 'memory-offer') onSkip();
  }, [planetCodeMode, alreadySignedIn, onEnterDemo, flow.step, needsAccount, onContinueWithoutAccount, onSkip]);

  // 账号步骤的跳过仍保留手动出发一步
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !actionBusy && !accountBusy && !accountAuthenticated) {
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, actionBusy, accountBusy, accountAuthenticated, handleSkip]);

  // 左侧放大锐利像素小机器人演出（无外框，5x 整数像素缩放）
  useEffect(() => {
    if (!open) return;
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let startTs = 0;
    let disposed = false;

    const drawFrame = (elapsedSec: number) => {
      ctx.clearRect(0, 0, ROBOT_CANVAS_W, ROBOT_CANVAS_H);
      ctx.imageSmoothingEnabled = false;

      const cx = Math.floor(ROBOT_CANVAS_W / 2);
      const groundY = ROBOT_CANVAS_H - 20;
      const step = stepRef.current;
      robotElapsedRef.current = elapsedSec;

      let row: RobotAnimRow = 4;
      let frameIdx = 0;
      let liftY = 0;

      if (reducedMotion) {
        row = 4;
        frameIdx = 0;
        liftY = 0;
      } else if (step === 'consent' || step === 'code-intro' || step === 'code-paste') {
        row = 4;
        frameIdx = Math.floor(elapsedSec * 3.2) % 2;
        liftY = Math.round(Math.sin(elapsedSec * 2.2) * 2);
      } else if (step === 'scanning') {
        row = 2;
        frameIdx = Math.floor(elapsedSec * 7.5) % 4;
        liftY = Math.round(8 + Math.sin(elapsedSec * 4.5) * 4);
      } else if (step === 'tools-confirm' || step === 'memory-offer' || step === 'account') {
        row = 0;
        frameIdx = Math.floor(elapsedSec * 3.5) % 4;
        liftY = Math.round(Math.sin(elapsedSec * 2.4) * 2);
      } else {
        // ready / code-preview：开心跳跃亮灯欢呼
        row = 4;
        frameIdx = Math.floor(elapsedSec * 6.5) % 2;
        liftY = Math.round(Math.abs(Math.sin(elapsedSec * 5.2)) * 10);
      }

      const burst = !reducedMotion ? robotBurstRef.current : null;
      let burstAge = -1;
      if (burst) {
        burstAge = elapsedSec - burst.startSec;
        const motion = computeRobotCelebrationMotion(burstAge, burst.kind);
        if (motion.active) {
          liftY += motion.extraLiftY;
          if (motion.overrideRow !== null) {
            row = motion.overrideRow;
            frameIdx = motion.overrideFrame;
          }
        } else if (burstAge > 1.7) {
          robotBurstRef.current = null;
        }
      }

      const shadowShrink = Math.min(8, Math.floor(liftY * 0.7));
      const shadowW = 54 - shadowShrink * 2;
      ctx.fillStyle = 'rgba(5, 8, 18, 0.56)';
      ctx.fillRect(Math.round(cx - shadowW / 2) + 4, groundY - 2, Math.max(16, shadowW - 8), 8);
      ctx.fillRect(Math.round(cx - shadowW / 2), groundY, Math.max(24, shadowW), 4);

      if (!reducedMotion && (step === 'scanning' || step === 'ready' || step === 'code-preview')) {
        const ringColor = step === 'ready' || step === 'code-preview' ? '#ffdb92' : '#7ef3ff';
        ctx.fillStyle = ringColor;
        for (let i = 0; i < 6; i++) {
          const ang = elapsedSec * 2.6 + (i * Math.PI) / 3;
          const rx = cx + Math.round(Math.cos(ang) * 52);
          const ry = groundY - 44 - liftY + Math.round(Math.sin(ang) * 22);
          ctx.fillRect(rx, ry, 3, 3);
        }
      }

      drawRobotSprite2D(ctx, row, frameIdx, cx, groundY - 4 - liftY, 5, {
        outlineColor: '#090e1c',
        emissiveGlow: true,
      });

      if (burst && burstAge >= 0) {
        drawRobotCelebrationParticles(ctx, cx, Math.max(24, groundY - 4 - liftY - 68), burstAge, burst.kind, 3);
      }
    };

    if (reducedMotion) {
      drawFrame(0);
      return;
    }

    const loop = (ts: number) => {
      if (disposed) return;
      if (!startTs) startTs = ts;
      const elapsedSec = Math.max(0, (ts - startTs) / 1000);
      drawFrame(elapsedSec);
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open]);

  if (!open) return null;

  const handleAuthorizeAndScan = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    setFlow((prev) => reduceRobotBindingState(prev, { type: 'start-scan' }));

    try {
      const [syncResp, memRes] = await Promise.all([
        fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ days: 30, intent: 'binding' }),
          signal: AbortSignal.timeout(10000),
        })
          .then(async (r) => ({
            ok: r.ok,
            status: r.status,
            data: (await r.json().catch(() => null)) as Record<string, unknown> | null,
          }))
          .catch(() => ({ ok: false, status: 0, data: null as Record<string, unknown> | null })),
        fetch('/api/galaxy/memory', {
          cache: 'no-store',
          signal: AbortSignal.timeout(6000),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      if (!syncResp.ok) {
        hadBindingErrorRef.current = true;
        const recovery = deriveRecoveryFromHttpFailure({
          status: syncResp.status,
          code: typeof syncResp.data?.code === 'string' ? syncResp.data.code : null,
          diagId: typeof syncResp.data?.diagId === 'string' ? syncResp.data.diagId : null,
          isNetworkError: syncResp.status === 0,
          queuedPending: false,
          retryMode: 'local_scan',
          stage: syncResp.status === 0 ? 'upload' : 'server_validate_merge',
        });
        setFlow((prev) =>
          reduceRobotBindingState(prev, {
            type: 'scan-done',
            detectedTools: [],
            offer: null,
            rawEntriesFound: null,
            totalEffectiveTokens: null,
            recovery,
          }),
        );
        return;
      }

      const syncRes = syncResp.data;
      let detectedTools: CollectorToolId[] = [];
      let rawEntriesFound = 0;
      let totalEffectiveTokens = 0;
      let scanDiagnostics: ScanDiagnosticSummary | null = null;
      let serverDiagId: string | null = null;

      if (syncRes && typeof syncRes === 'object') {
        if ('snapshot' in syncRes && syncRes.snapshot) {
          const snap = syncRes.snapshot as PlanetSnapshotResponse;
          setLatestSnapshot(snap);
          if (Array.isArray(snap.usageInsights?.detectedTools)) {
            detectedTools = snap.usageInsights.detectedTools;
          }
        }
        if (
          detectedTools.length === 0 &&
          'usageInsights' in syncRes &&
          syncRes.usageInsights &&
          Array.isArray((syncRes.usageInsights as { detectedTools?: CollectorToolId[] }).detectedTools)
        ) {
          detectedTools = (syncRes.usageInsights as { detectedTools: CollectorToolId[] }).detectedTools;
        }
        if (typeof syncRes.rawEntriesFound === 'number') {
          rawEntriesFound = syncRes.rawEntriesFound;
        }
        if (typeof syncRes.totalEffectiveTokens === 'number') {
          totalEffectiveTokens = syncRes.totalEffectiveTokens;
        }
        if (syncRes.scanDiagnostics && typeof syncRes.scanDiagnostics === 'object') {
          scanDiagnostics = syncRes.scanDiagnostics as ScanDiagnosticSummary;
        }
        if (typeof syncRes.diagId === 'string') {
          serverDiagId = syncRes.diagId;
        }
      }

      const hasParseOrReadError = Boolean(
        scanDiagnostics &&
          (scanDiagnostics.parseErrors > 0 ||
            scanDiagnostics.readErrors > 0 ||
            scanDiagnostics.sqliteErrors > 0),
      );

      let recovery: SyncRecoveryState | null = null;
      if (hasParseOrReadError) {
        hadBindingErrorRef.current = true;
        recovery = createParseOrServerRecovery({
          isParse: true,
          stage: 'read_parse',
          targetEndpoint: 'local_collector',
          detectedToolsCount: detectedTools.length,
          retryAttempted: Boolean(flow.scanRecovery),
          retryMode: 'local_scan',
          diagId: serverDiagId,
        });
      } else if (detectedTools.length === 0) {
        hadBindingErrorRef.current = true;
        recovery = createNoToolsRecovery('local_scan');
      } else if (rawEntriesFound === 0 && totalEffectiveTokens === 0) {
        hadBindingErrorRef.current = true;
        recovery = createToolsNoLogsRecovery(detectedTools.length, 'local_scan');
      } else if (hadBindingErrorRef.current) {
        trackEvent('sync_recovered', { stage: 'detect_host', surface: 'binding' });
        hadBindingErrorRef.current = false;
      }

      const offer: RobotMemoryOffer | null =
        memRes && typeof memRes === 'object' && memRes.eligible
          ? {
              eligible: true,
              pastDays: Number(memRes.pastDays) || 0,
              totalTokens: Number(memRes.totalTokens) || 0,
              earliestDate: typeof memRes.earliestDate === 'string' ? memRes.earliestDate : null,
              latestDate: typeof memRes.latestDate === 'string' ? memRes.latestDate : null,
            }
          : null;

      setFlow((prev) =>
        reduceRobotBindingState(prev, {
          type: 'scan-done',
          detectedTools,
          offer,
          rawEntriesFound,
          totalEffectiveTokens,
          recovery,
        }),
      );
    } catch {
      hadBindingErrorRef.current = true;
      const recovery = deriveRecoveryFromHttpFailure({
        isNetworkError: true,
        queuedPending: false,
        retryMode: 'local_scan',
        stage: 'upload',
      });
      setFlow((prev) =>
        reduceRobotBindingState(prev, {
          type: 'scan-done',
          detectedTools: [],
          offer: null,
          rawEntriesFound: null,
          totalEffectiveTokens: null,
          recovery,
        }),
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmTools = () => {
    if (!publicDemo && typeof window !== 'undefined') {
      saveEnabledTools(window.localStorage, flow.selectedTools);
    }
    const hasRealUsage =
      (flow.scanTotalEffectiveTokens ?? 0) > 0 || (flow.scanRawEntriesFound ?? 0) > 0;
    if (flow.selectedTools.length > 0 && (!flow.scanRecovery || flow.scanRecovery.kind === 'parse_error')) {
      trackEvent('binding_success', {
        mode: 'local_scan',
        has_memory_planet: Boolean(flow.offer?.eligible),
      });
    }
    if (hasRealUsage) {
      trackEvent('first_valid_sync', { mode: 'local_scan' });
    }
    setFlow((prev) => reduceRobotBindingState(prev, { type: 'confirm-tools', needsAccount }));
  };

  const handleForgeMemory = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch('/api/galaxy/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'forge' }),
      });
      const data = (await res.json().catch(() => null)) as {
        memoryPlanet?: ArchivedPlanetRecord | null;
        snapshot?: PlanetSnapshotResponse | null;
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      if (data?.snapshot) setLatestSnapshot(data.snapshot);
      if (data?.memoryPlanet) setForgedPlanet(data.memoryPlanet);
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'memory-forged', needsAccount }));
    } catch (err) {
      setFlow((prev) =>
        reduceRobotBindingState(prev, {
          type: 'error',
          message: err instanceof Error ? err.message : '生成零号回忆星失败，请重试',
        }),
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSkipMemory = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch('/api/galaxy/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'skip' }),
      });
      const data = (await res.json().catch(() => null)) as {
        snapshot?: PlanetSnapshotResponse | null;
      } | null;
      if (res.ok && data?.snapshot) setLatestSnapshot(data.snapshot);
    } catch {
      // ignore non-blocking skip errors
    } finally {
      setActionBusy(false);
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'memory-skipped', needsAccount }));
    }
  };

  const detectedCatalogItems = BINDABLE_TOOLS_CATALOG.filter((item) =>
    flow.detectedTools.includes(item.id),
  );
  const selectedToolLabels = flow.selectedTools.map(getToolDisplayLabel);
  const detectedToolLabels = flow.detectedTools.map(getToolDisplayLabel);

  return (
    <div
      data-testid="robot-binding-stage"
      data-binding-step={flow.step}
      role="dialog"
      aria-modal="true"
      aria-label="小机器人首次绑定与授权"
      className="fixed inset-0 z-[115] flex h-dvh w-screen flex-col items-center justify-between overflow-y-auto bg-[#13192b] px-5 py-6 text-[#f5efe0] select-none sm:px-10 sm:py-8"
    >
      {/* 全屏极稀疏柔和像素星点 */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {BG_STARS.map((star, idx) => (
          <span
            key={idx}
            className="absolute block"
            style={{
              left: `${star.left}%`,
              top: `${star.top}%`,
              width: `${star.size}px`,
              height: `${star.size}px`,
              backgroundColor: star.color,
              opacity: star.opacity,
            }}
          />
        ))}
      </div>

      {/* 顶部：左声景控制 + 右侧低调操作 */}
      <header className="relative z-10 flex w-full max-w-[880px] shrink-0 items-center justify-between">
        <div>{journeySound && <AmbientSoundControl biome="starlight" isDark compact journey />}</div>
        <div className="flex items-center gap-4">
          {planetCodeMode && !alreadySignedIn && onSwitchToLogin ? (
            <button
              type="button"
              data-testid="planet-code-login-btn"
              disabled={actionBusy}
              onClick={onSwitchToLogin}
              className="min-h-9 cursor-pointer px-2 text-xs text-[#8fa3c7] transition-colors hover:text-[#f5efe0] disabled:opacity-40 sm:text-sm"
            >
              已有账号登录
            </button>
          ) : (
            <button
              type="button"
              data-testid="robot-binding-skip"
              disabled={actionBusy || accountBusy || accountAuthenticated || flow.step === 'memory-offer'}
              onClick={handleSkip}
              className="min-h-9 cursor-pointer px-2 text-xs text-[#8fa3c7] transition-colors hover:text-[#f5efe0] disabled:opacity-40 sm:text-sm"
            >
              跳过
            </button>
          )}
        </div>
      </header>

      {/* 主体：彻底无框的左机器人 + 右轻盈对话提示区 */}
      <main className="relative z-10 flex w-full max-w-[840px] flex-1 flex-col items-center justify-center gap-8 py-4 md:flex-row md:gap-12">
        {/* 左侧：放大锐利的灵屿像素小机器人 */}
        <div className="flex shrink-0 flex-col items-center">
          <canvas
            ref={canvasRef}
            width={ROBOT_CANVAS_W}
            height={ROBOT_CANVAS_H}
            aria-hidden="true"
            className="block [image-rendering:pixelated]"
            style={{ width: '144px', height: '144px' }}
          />
        </div>

        {/* 右侧：干净无外框的像素对话区 */}
        <section className="flex w-full max-w-[540px] flex-col items-center text-center md:items-start md:text-left">
          {forgedPlanet && (flow.step === 'account' || flow.step === 'ready') && (
            <div className="mb-4 w-full">
              <MemoryPlanetArchiveReceipt planetName={forgedPlanet.planetName} />
            </div>
          )}

          {/* 公网星球码 Step 1：支持工具透明告知 */}
          {flow.step === 'code-intro' && (
            <div data-testid="planet-code-step-intro" className="flex w-full flex-col items-center md:items-start">
              <p className="font-pixel-en text-[11px] tracking-[0.2em] text-[#7ef3ff]">STEP 01 · SUPPORTED TOOLS</p>
              <h1 className="mt-1.5 text-xl font-semibold leading-snug tracking-wide text-[#f5efe0] sm:text-2xl">
                欢迎来到灵屿，先来绑定你的本机 AI 编程工具。
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#d9e2f3]">
                目前暂支持以下 7 款本地 AI 编程工具的 Token 采集：Claude Code、Codex、Antigravity、WorkBuddy、Gemini CLI、OpenCode、Cline。如果您的工具在这 7 款之外，请联系作者添加支持（421467016@qq.com）。
              </p>

              <div className="mt-4 flex flex-wrap justify-center gap-1.5 md:justify-start">
                {BINDABLE_TOOLS_CATALOG.map((tool) => (
                  <span
                    key={tool.id}
                    className="border border-[#39486d] bg-[#101729] px-2 py-0.5 text-xs font-medium text-[#c5d4ee]"
                  >
                    {tool.label}
                  </span>
                ))}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                <button
                  type="button"
                  data-testid="planet-code-start-btn"
                  onClick={() => {
                    setFlow((prev) => ({ ...prev, step: 'code-paste' }));
                    void initPlanetCodeSession();
                  }}
                  className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px]"
                >
                  获取我的星球码
                </button>
              </div>

              {!alreadySignedIn && onEnterDemo && (
                <button
                  type="button"
                  data-testid="planet-code-skip-all-btn"
                  onClick={onEnterDemo}
                  className="mt-5 min-h-9 cursor-pointer text-xs text-[#8fa3c7] underline decoration-[#8fa3c7]/45 underline-offset-4 transition-colors hover:text-[#f5efe0]"
                >
                  跳过绑定与注册，看示范星球
                </button>
              )}
            </div>
          )}

          {/* 公网星球码 Step 2：领取专属星球码 & 粘贴固定 19 位短回执码 */}
          {flow.step === 'code-paste' && (
            <div data-testid="planet-code-step-paste" className="flex w-full flex-col items-center md:items-start">
              <p className="font-pixel-en text-[11px] tracking-[0.2em] text-[#7ef3ff]">STEP 02 · PLANET CODE</p>
              <h1 className="mt-1.5 text-xl font-semibold leading-snug tracking-wide text-[#f5efe0] sm:text-2xl">
                这里是您的星球码，复制发给您的本地 Agent 进行绑定。
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-[#9cb0d4] sm:text-sm">
                {sessionMode === 'legacy_offline'
                  ? '仅统计本机有效 Token 数量，绝不读取或上传任何代码、路径、凭证或对话原文。'
                  : enrollAutoSync
                    ? `一步完成绑定并开启自动同步：下载经 SHA-256 校验的官方本机采集组件，为本机已检测到的受支持宿主安装可逆非阻塞钩子，并换取 19 位短回执码（${sessionTtlMinutes} 分钟有效）；确认后自动下发仅限用量上传的受限设备凭证。`
                    : `当前为仅本次导入：仅临时上传本机有效 Token 聚合数字换取 19 位短回执码（${sessionTtlMinutes} 分钟后自动过期），不安装采集组件也不开启自动同步。`}
              </p>

              {sessionMode !== 'legacy_offline' && (
                <label className="mt-3 flex w-full cursor-pointer items-start gap-2.5 border-2 border-[#2f3d5f] bg-[#0e1629] px-3 py-2.5 text-left transition hover:border-[#ffdb92]/70">
                  <input
                    type="checkbox"
                    data-testid="planet-code-auto-sync-checkbox"
                    checked={enrollAutoSync}
                    onChange={(e) => setEnrollAutoSync(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#ebb043]"
                  />
                  <span className="flex flex-col gap-0.5 text-xs">
                    <span className="font-bold text-[#ffdb92]">
                      绑定并开启自动同步（一步完成 · 推荐）
                    </span>
                    <span className="text-[11px] leading-relaxed text-[#9eb0cf]">
                      明确同意后才下载官方采集组件并安装受支持宿主（Claude Code / Codex / Antigravity / Gemini CLI 等）的可逆非阻塞钩子；可随时在网页撤销或本地卸载，绝不上传代码、路径、凭证或对话原文，也不额外调用 AI 模型。
                    </span>
                  </span>
                </label>
              )}

              {/* 专属星球码预览 + 换一个码 */}
              <div className="mt-4 w-full border-2 border-[#2f3d5f] bg-[#0c1222] px-3.5 py-2.5 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7ef3ff]">
                  <span>
                    {sessionMode === 'loading'
                      ? '正在生成专属配对号…'
                      : pairId
                        ? `专属配对号：${pairId}`
                        : '配对号暂未生成'}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[#7e91b8]">
                      {sessionMode === 'legacy_offline'
                        ? '离线演示模式'
                        : `仅当前浏览器 ${sessionTtlMinutes} 分钟有效`}
                    </span>
                    <button
                      type="button"
                      data-testid="planet-code-refresh-btn"
                      disabled={actionBusy || sessionMode === 'loading'}
                      onClick={() => void initPlanetCodeSession()}
                      className="cursor-pointer border border-[#39486d] bg-[#141d34] px-2 py-0.5 text-[11px] font-semibold text-[#ffdb92] transition hover:border-[#ffdb92] disabled:opacity-45"
                    >
                      换一个码
                    </button>
                  </div>
                </div>
                {sessionMode === 'error' ? (
                  <div
                    role="alert"
                    data-testid="planet-code-session-error"
                    className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-[#e05d5d]/70 bg-[#2a151c] px-2.5 py-2 text-xs text-[#ffe1e6]"
                  >
                    <span className="flex-1 leading-relaxed">{sessionError}</span>
                    <button
                      type="button"
                      data-testid="planet-code-session-retry-btn"
                      onClick={() => void initPlanetCodeSession()}
                      className="shrink-0 cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-3 py-1 text-xs font-bold text-[#1a140d] shadow-[2px_2px_0_#090d16]"
                    >
                      重新获取星球码
                    </button>
                  </div>
                ) : (
                  <code
                    data-testid="planet-code-command-preview"
                    className="mt-1.5 block overflow-x-auto whitespace-nowrap font-mono text-xs text-[#d9e2f3]"
                  >
                    {sessionMode === 'loading' ? '正在准备星球码命令…' : previewCommand}
                  </code>
                )}
              </div>

              <div className="mt-4 flex w-full flex-wrap items-center justify-center gap-3 md:justify-start">
                <button
                  type="button"
                  data-testid="planet-code-copy-btn"
                  disabled={sessionMode === 'loading' || sessionMode === 'error' || !agentPrompt}
                  onClick={() => void handleCopyPlanetCode()}
                  className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-default disabled:opacity-45"
                >
                  {copiedCode ? '已复制星球码' : '复制星球码'}
                </button>
              </div>

              {/* 粘贴回执 Key 输入框 + 确认绑定并同步 */}
              <div className="mt-5 flex w-full flex-col gap-2.5 text-left">
                <label className="text-xs font-medium text-[#b4c4e0]" htmlFor="planet-code-key-input">
                  粘贴本地 Agent 返回的 19 位短回执码（LY-KEY-...）
                </label>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                  <textarea
                    id="planet-code-key-input"
                    data-testid="planet-code-key-input"
                    rows={2}
                    value={keyInput}
                    onChange={(e) => {
                      setKeyInput(e.target.value);
                      if (keyError) setKeyError(null);
                      if (planetCodeRecovery) setPlanetCodeRecovery(null);
                    }}
                    placeholder="LY-KEY-7G9K2M4P6Q8R"
                    className="min-h-11 flex-1 resize-none border-2 border-[#39486d] bg-[#0e1424]/92 px-3 py-2 text-xs font-mono text-[#f5efe0] outline-none placeholder:text-[#6f81a6] focus-visible:border-[#ffdb92] sm:text-sm"
                  />
                  <button
                    type="button"
                    data-testid="planet-code-submit-btn"
                    disabled={actionBusy || sessionMode === 'loading' || !keyInput.trim()}
                    onClick={() => void handleVerifyKey()}
                    className="h-11 shrink-0 cursor-pointer border-2 border-[#4a5d87] bg-[#182238] px-4 text-sm font-bold text-[#f5efe0] transition hover:border-[#ffdb92] hover:text-[#ffdb92] disabled:cursor-default disabled:opacity-45"
                  >
                    {actionBusy ? '正在校验…' : '确认绑定并同步'}
                  </button>
                </div>
                {planetCodeRecovery ? (
                  <div className="mt-1">
                    <SyncRecoveryBanner
                      state={planetCodeRecovery}
                      surface="binding"
                      compact
                      busy={actionBusy || sessionMode === 'loading'}
                      onRetry={() => void handleVerifyKey()}
                      onReplaceCode={() => void initPlanetCodeSession()}
                      onOpenFeedback={onOpenFeedback}
                      onBack={() => {
                        setPlanetCodeRecovery(null);
                        setKeyError(null);
                        setFlow((prev) => reduceRobotBindingState(prev, { type: 'go-back' }));
                      }}
                      onLater={() => {
                        if (!alreadySignedIn && onProceedToRegister) {
                          onProceedToRegister();
                        } else {
                          onSkip();
                        }
                      }}
                      laterLabel={
                        alreadySignedIn
                          ? hasAdoptedPlanet
                            ? '稍后设置，返回星球'
                            : '稍后设置，先去领养'
                          : '稍后设置，去注册'
                      }
                    />
                  </div>
                ) : keyError ? (
                  <p role="alert" data-testid="planet-code-error" className="text-xs leading-relaxed text-[#ff9ea8]">
                    {keyError}
                  </p>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-4 md:justify-start">
                <button
                  type="button"
                  data-testid="planet-code-back-btn"
                  disabled={actionBusy}
                  onClick={() => {
                    trackEvent('sync_recovery_action', { action: 'back', stage: 'pairing', surface: 'binding' });
                    setPlanetCodeRecovery(null);
                    setKeyError(null);
                    setFlow((prev) => reduceRobotBindingState(prev, { type: 'go-back' }));
                  }}
                  className="min-h-9 cursor-pointer border border-[#39486d] px-3 text-xs text-[#b4c4e0] transition hover:border-[#8fa3c7] hover:text-[#f5efe0] disabled:opacity-45"
                >
                  返回上一步
                </button>
                <button
                  type="button"
                  data-testid="planet-code-skip-to-register-btn"
                  disabled={actionBusy}
                  onClick={() => {
                    trackEvent('sync_recovery_action', { action: 'later', stage: 'pairing', surface: 'binding' });
                    if (!alreadySignedIn && onProceedToRegister) {
                      onProceedToRegister();
                    } else {
                      onSkip();
                    }
                  }}
                  className="min-h-9 cursor-pointer text-xs text-[#8fa3c7] underline decoration-[#8fa3c7]/45 underline-offset-4 transition-colors hover:text-[#f5efe0] disabled:opacity-45"
                >
                  {alreadySignedIn
                    ? hasAdoptedPlanet
                      ? '稍后设置，返回星球'
                      : '稍后设置／继续领养'
                    : '暂不绑定，直接去注册'}
                </button>
              </div>
            </div>
          )}

          {/* 公网星球码 Step 3：同步结果 & 专属「零号回忆星」3D 预览 */}
          {flow.step === 'code-preview' && receipt && curatedMemoryPlanet && (
            <div data-testid="planet-code-step-preview" className="flex w-full flex-col items-center md:items-start">
              <p className="font-pixel-en text-[11px] tracking-[0.2em] text-[#7ff0a9]">STEP 03 · IMPORTED</p>
              <h1 className="mt-1.5 text-xl font-semibold leading-snug tracking-wide text-[#ffdb92] sm:text-2xl">
                已导入本次用量
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  data-testid="binding-one-time-badge"
                  className="border border-[#52d18c] bg-[#10261b] px-2 py-0.5 text-[11px] font-bold text-[#8ff5b5]"
                >
                  已导入本次用量
                </span>
                {receipt.autoSyncPrepared ? (
                  <span
                    data-testid="binding-autosync-pending-badge"
                    className="border border-[#7ef3ff] bg-[#102436] px-2 py-0.5 text-[11px] font-bold text-[#8ef0ff]"
                  >
                    {alreadySignedIn ? '确认保存后自动开启同步' : '账号确认后自动开启同步'}
                  </span>
                ) : (
                  <span
                    data-testid="binding-autosync-off-badge"
                    className="border border-[#ebb043] bg-[#2a2013] px-2 py-0.5 text-[11px] font-bold text-[#ffe094]"
                  >
                    自动同步未开启
                  </span>
                )}
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#d9e2f3]">
                {receipt.todayTokens > 0
                  ? detectedToolLabels.length > 0
                    ? `发现 ${detectedToolLabels.length} 款工具（${detectedToolLabels.join('、')}），本次读取到今日有效用量 ${formatCompactTokens(receipt.todayTokens)}。`
                    : `已完成本次读取，今日有效用量 ${formatCompactTokens(receipt.todayTokens)}。`
                  : detectedToolLabels.length > 0
                    ? `已发现 ${detectedToolLabels.length} 款工具（${detectedToolLabels.join('、')}），本次暂未读到今日新增用量记录（不会伪造 0 Token）。`
                    : '已完成本次校验，暂未读到今日新增用量记录（不会伪造 0 Token）。'}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9eb0cf]">
                {receipt.autoSyncPrepared
                  ? receipt.preparedHooks && receipt.preparedHooks.length > 0
                    ? `官方本机采集组件${receipt.collectorVersion ? ` v${receipt.collectorVersion}` : ''} 已就绪，并为 ${receipt.preparedHooks.map(getToolDisplayLabel).join('、')} 安装了可逆非阻塞钩子；确认保存后本机将自动换取仅限用量上传的受限凭证并开启持续同步。`
                    : `官方本机采集组件${receipt.collectorVersion ? ` v${receipt.collectorVersion}` : ''} 已就绪，确认保存后本机将自动换取受限设备凭证；未检测到支持钩子的 CLI 目录时可配合灵屿桌面端或本机采集器扫描。`
                  : '本次星球码仅导入当前用量，不会静默安装后台钩子；后续如需持续自动更新，请在「个人信息 / 设置」连接真实本机采集设备或开启桌面端。'}
              </p>

              {receipt.pastActiveDays >= 1 ? (
                <div className="mt-4 flex w-full flex-col items-center gap-4 border-2 border-[#39486d] bg-[#0e1527] p-4 sm:flex-row sm:text-left">
                  <MemoryPlanetPreviewCanvas
                    seed={curatedMemoryPlanet.seed}
                    theme={curatedMemoryPlanet.theme}
                    pastActiveDays={receipt.pastActiveDays}
                    buckets={receipt.buckets}
                    size={148}
                  />
                  <div className="flex flex-1 flex-col gap-1.5">
                    <div className="text-xs font-semibold tracking-wider text-[#7ef3ff]">
                      专属零号回忆星 · {curatedMemoryPlanet.label}
                    </div>
                    <p className="text-sm font-semibold leading-snug text-[#f5efe0]">
                      已读取到你过往 {receipt.pastActiveDays} 天的活跃记录，为你凝结了这颗专属回忆星。
                    </p>
                    <p className="text-xs leading-relaxed text-[#9eb0cf]">
                      收入「我的星系」后随时可旋转观赏；你的第一颗正式星球仍会从今天起重新养成。
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs leading-relaxed text-[#9eb0cf]">
                  确认保存后，本次读取的今日用量将写入你的专属星球档案。
                </p>
              )}

              {planetCodeRecovery ? (
                <div className="mt-3 w-full">
                  <SyncRecoveryBanner
                    state={planetCodeRecovery}
                    surface="binding"
                    compact
                    busy={actionBusy}
                    onRetry={() => void handleFinalizePlanetCode(lastFinalizeWantMemory)}
                    onReauth={
                      planetCodeRecovery.showReauth && onSwitchToLogin
                        ? () => onSwitchToLogin()
                        : undefined
                    }
                    onOpenFeedback={onOpenFeedback}
                    onBack={() => {
                      setPlanetCodeRecovery(null);
                      setKeyError(null);
                      setFlow((prev) => reduceRobotBindingState(prev, { type: 'go-back' }));
                    }}
                    onLater={onSkip}
                    laterLabel={hasAdoptedPlanet ? '稍后设置，返回星球' : '稍后设置／继续领养'}
                  />
                </div>
              ) : keyError ? (
                <p role="alert" className="mt-3 text-xs text-[#ff9ea8]">
                  {keyError}
                </p>
              ) : null}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                {receipt.pastActiveDays >= 1 ? (
                  <>
                    <button
                      type="button"
                      data-testid="planet-code-accept-memory-btn"
                      disabled={actionBusy}
                      onClick={() => void handleFinalizePlanetCode(true)}
                      className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 disabled:opacity-60"
                    >
                      {actionBusy
                        ? '正在保存…'
                        : alreadySignedIn
                          ? '收入零号回忆星并同步'
                          : '收入零号回忆星并去注册'}
                    </button>
                    <button
                      type="button"
                      data-testid="planet-code-skip-memory-btn"
                      disabled={actionBusy}
                      onClick={() => void handleFinalizePlanetCode(false)}
                      className="cursor-pointer border-2 border-[#39486d] bg-transparent px-4 py-2.5 text-sm font-medium text-[#b4c4e0] transition hover:border-[#8fa3c7] hover:text-[#f5efe0] disabled:opacity-60"
                    >
                      {alreadySignedIn ? '暂不需要，仅同步今日' : '暂不需要，直接去注册'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    data-testid="planet-code-next-register-btn"
                    disabled={actionBusy}
                    onClick={() => void handleFinalizePlanetCode(false)}
                    className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 disabled:opacity-60"
                  >
                    {actionBusy
                      ? '正在保存…'
                      : alreadySignedIn
                        ? '同步到我的星球'
                        : '下一步 · 注册账号保存进度'}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="planet-code-preview-back-btn"
                  disabled={actionBusy}
                  onClick={() => {
                    trackEvent('sync_recovery_action', { action: 'back', stage: 'pairing', surface: 'binding' });
                    setPlanetCodeRecovery(null);
                    setKeyError(null);
                    setFlow((prev) => reduceRobotBindingState(prev, { type: 'go-back' }));
                  }}
                  className="cursor-pointer border border-[#39486d] px-3 py-2 text-xs text-[#b4c4e0] transition hover:border-[#8fa3c7] hover:text-[#f5efe0] disabled:opacity-50"
                >
                  返回上一步
                </button>
              </div>
            </div>
          )}

          {flow.step === 'consent' && (
            <>
              <h1 className="text-xl font-semibold leading-snug tracking-wide text-[#f5efe0] sm:text-2xl">
                欢迎来到灵屿，我是你的小机器人管家。
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                {publicDemo
                  ? '目前为示范星球体验态。绑定本机星球码并注册账号，即可每天点亮你的真实星球。'
                  : '请阅读以下事项，并授权我采集本机 Token 读取权限：'}
              </p>
              <ol className="mt-5 space-y-3 text-left text-sm leading-relaxed text-[#d9e2f3]">
                <li className="flex items-start gap-2.5">
                  <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 bg-[#ffdb92]" aria-hidden="true" />
                  <span>
                    只采集本地 AI 编程工具（Claude Code / Codex / Antigravity / WorkBuddy / Gemini CLI / OpenCode / Cline）的 Token 数量；
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 bg-[#7ef3ff]" aria-hidden="true" />
                  <span>绝不读取、绝不上传任何代码文件与对话原文。</span>
                </li>
              </ol>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                {publicDemo ? (
                  <>
                    <button
                      type="button"
                      data-testid="robot-guest-planet-code-btn"
                      onClick={() => {
                        setKeyInput('');
                        setKeyError(null);
                        setPlanetCodeRecovery(null);
                        setFlow((prev) => ({ ...prev, step: 'code-intro' }));
                      }}
                      className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px]"
                    >
                      去绑定本机星球码
                    </button>
                    <button
                      type="button"
                      data-testid="robot-guest-demo-proceed"
                      onClick={() => onComplete({ snapshot: null, forgedMemoryPlanet: null })}
                      className="cursor-pointer border-2 border-[#4a5d87] bg-transparent px-5 py-2.5 text-sm font-semibold text-[#d9e2f3] transition hover:border-[#ffdb92] hover:text-[#ffdb92]"
                    >
                      继续查看示范星球
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    data-testid="robot-binding-confirm"
                    disabled={actionBusy}
                    onClick={() => void handleAuthorizeAndScan()}
                    className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60"
                  >
                    授权并扫描本机工具
                  </button>
                )}
              </div>
            </>
          )}

          {flow.step === 'scanning' && (
            <>
              <h1 className="text-xl font-semibold tracking-wide text-[#ffdb92] sm:text-2xl">
                正在扫描本机 AI 编程工具…
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                正在读取本机工具的用量统计，请稍候。
              </p>
            </>
          )}

          {flow.step === 'tools-confirm' && (
            <>
              <h1 className="text-xl font-semibold leading-snug tracking-wide text-[#f5efe0] sm:text-2xl">
                {flow.scanRecovery &&
                flow.scanRecovery.kind !== 'no_tools' &&
                flow.scanRecovery.kind !== 'tools_no_logs' &&
                flow.scanRecovery.kind !== 'parse_error'
                  ? flow.scanRecovery.title
                  : detectedCatalogItems.length > 0
                    ? flow.scanRecovery?.kind === 'tools_no_logs'
                      ? `已发现 ${detectedCatalogItems.length} 款工具，尚无可用记录`
                      : `已在本机发现 ${detectedCatalogItems.length} 个 AI 编程工具`
                    : '暂未检测到已安装的 AI 编程工具'}
              </h1>

              {flow.scanRecovery ? (
                <div className="mt-3 w-full">
                  <SyncRecoveryBanner
                    state={flow.scanRecovery}
                    surface="binding"
                    busy={actionBusy}
                    onRetry={() => void handleAuthorizeAndScan()}
                    onReauth={
                      flow.scanRecovery.showReauth && onSwitchToLogin
                        ? () => onSwitchToLogin()
                        : undefined
                    }
                    onOpenFeedback={onOpenFeedback}
                    onBack={() =>
                      setFlow((prev) => reduceRobotBindingState(prev, { type: 'go-back' }))
                    }
                    onLater={handleSkip}
                    laterLabel={
                      needsAccount
                        ? '稍后设置，去建账号'
                        : hasAdoptedPlanet
                          ? '稍后设置，返回星球'
                          : '稍后设置／继续领养'
                    }
                  />
                </div>
              ) : (
                <p className="mt-2.5 text-sm leading-relaxed text-[#b4c4e0]">
                  {detectedCatalogItems.length > 0
                    ? '名单来自当前设备的工具目录。勾选你希望统计有效 Token 用量的工具。'
                    : '后续你安装并开始使用 Claude Code、Codex、Antigravity、Gemini CLI、OpenCode 或 Cline 后，我会自动发现并统计。'}
                </p>
              )}

              {detectedCatalogItems.length > 0 && (
                <div
                  data-testid="robot-detected-tools-list"
                  className="mt-5 grid w-full grid-cols-1 gap-2 text-left sm:grid-cols-2"
                >
                  {detectedCatalogItems.map((tool) => {
                    const checked = flow.selectedTools.includes(tool.id);
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        data-testid={`robot-tool-item-${tool.id}`}
                        onClick={() =>
                          setFlow((prev) =>
                            reduceRobotBindingState(prev, { type: 'toggle-tool', tool: tool.id }),
                          )
                        }
                        className={`flex cursor-pointer items-center justify-between gap-2 border-2 px-3 py-2.5 text-left transition ${
                          checked
                            ? 'border-[#ffdb92] bg-[#1a2540] text-[#f5efe0]'
                            : 'border-[#2f3d5f] bg-[#12192c] text-[#8fa3c7] hover:border-[#4b5f8c]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className={`flex h-4 w-4 shrink-0 items-center justify-center border text-[10px] font-bold ${
                              checked
                                ? 'border-[#ffdb92] bg-[#ffdb92] text-[#13192b]'
                                : 'border-[#5a6d96] bg-transparent text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold sm:text-sm">{tool.label}</div>
                            <div className="truncate text-[11px] text-[#8fa3c7]">{tool.hint}</div>
                          </div>
                        </div>
                        <span className="shrink-0 border border-[#52d18c]/65 bg-[#10261b] px-1.5 py-0.5 text-[10px] font-semibold text-[#7ff0a9]">
                          已发现
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                {(!flow.scanRecovery ||
                  flow.scanRecovery.kind === 'tools_no_logs' ||
                  flow.scanRecovery.kind === 'parse_error' ||
                  flow.scanRecovery.kind === 'no_tools') && (
                  <button
                    type="button"
                    data-testid="robot-tools-confirm-btn"
                    onClick={handleConfirmTools}
                    className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px]"
                  >
                    {flow.scanRecovery?.kind === 'no_tools' || flow.scanRecovery?.kind === 'tools_no_logs'
                      ? hasAdoptedPlanet
                        ? '确认绑定'
                        : '确认绑定并继续领养'
                      : '确认绑定'}
                  </button>
                )}
                {!flow.scanRecovery && (
                  <>
                    <button
                      type="button"
                      data-testid="robot-tools-back-btn"
                      onClick={() => {
                        trackEvent('sync_recovery_action', {
                          action: 'back',
                          stage: 'detect_host',
                          surface: 'binding',
                        });
                        setFlow((prev) => reduceRobotBindingState(prev, { type: 'go-back' }));
                      }}
                      className="cursor-pointer border border-[#39486d] px-3 py-2 text-xs text-[#b4c4e0] transition hover:border-[#8fa3c7] hover:text-[#f5efe0]"
                    >
                      返回上一步
                    </button>
                    <button
                      type="button"
                      data-testid="robot-tools-later-btn"
                      onClick={() => {
                        trackEvent('sync_recovery_action', {
                          action: 'later',
                          stage: 'detect_host',
                          surface: 'binding',
                        });
                        handleSkip();
                      }}
                      className="cursor-pointer px-2 py-2 text-xs text-[#8fa3c7] underline decoration-[#8fa3c7]/45 underline-offset-4 transition hover:text-[#f5efe0]"
                    >
                      {hasAdoptedPlanet ? '稍后设置' : '稍后设置／继续领养'}
                    </button>
                  </>
                )}
              </div>
            </>
          )}

          {flow.step === 'memory-offer' && flow.offer && (
            <>
              <h1 className="text-xl font-semibold leading-snug tracking-wide text-[#f5efe0] sm:text-2xl">
                已读取到你前 {flow.offer.pastDays} 天的记录，可以生成你的「零号回忆星」供观赏和游览。
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                可将零号回忆星存入「我的星系」。你的第一颗正式星球仍会从今天开始养成。
              </p>
              {flow.error && (
                <p role="alert" className="mt-3 text-xs text-[#ff9ea8]">
                  {flow.error}
                </p>
              )}
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                <button
                  type="button"
                  data-testid="robot-memory-forge"
                  disabled={actionBusy}
                  onClick={() => void handleForgeMemory()}
                  className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 disabled:opacity-60"
                >
                  {actionBusy ? '正在整理回忆星…' : '将零号回忆星入库'}
                </button>
                <button
                  type="button"
                  data-testid="robot-memory-skip"
                  disabled={actionBusy}
                  onClick={() => void handleSkipMemory()}
                  className="cursor-pointer border-2 border-[#39486d] bg-transparent px-4 py-2.5 text-sm font-medium text-[#b4c4e0] transition hover:border-[#8fa3c7] hover:text-[#f5efe0] disabled:opacity-60"
                >
                  暂不使用，从今天开始
                </button>
              </div>
            </>
          )}

          {flow.step === 'account' && (
            <section aria-labelledby="robot-account-title" className="w-full">
              <h1 id="robot-account-title" className="text-xl font-semibold tracking-wide text-[#ffdb92] sm:text-2xl">
                新建账号
              </h1>
              {accountForm ? (
                <div className="mt-3 text-left">{accountForm}</div>
              ) : (
                <p role={onAccountAuth ? undefined : 'status'} className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                  {onAccountAuth
                    ? '用邮箱新建灵屿账号，即可保存你的星球。已有账号也可以直接登录。'
                    : '此环境未连接云端账号服务，暂不可新建账号或登录。你可以继续前往寻星。'}
                </p>
              )}
              {!accountForm && onAccountAuth && (
                <div className="mt-5 flex flex-wrap justify-center gap-2 md:justify-start">
                  <button type="button" data-testid="robot-account-register" onClick={() => onAccountAuth('register', flow.selectedTools)} className="min-h-11 cursor-pointer border border-[#ffdb92] bg-[#ffdb92] px-4 text-sm font-bold text-[#1a140d] hover:brightness-105">
                    新建账号
                  </button>
                  <button type="button" data-testid="robot-account-login" onClick={() => onAccountAuth('login', flow.selectedTools)} className="min-h-11 cursor-pointer border border-[#4a5d87] px-4 text-sm font-bold text-[#d9e2f3] hover:border-[#ffdb92]">
                    登录已有账号
                  </button>
                </div>
              )}
              {!accountAuthenticated && (
                <button type="button" data-testid="robot-account-continue" disabled={accountBusy} onClick={handleSkip} className="mt-3 min-h-11 cursor-pointer px-2 text-sm text-[#b4c4e0] underline underline-offset-4 hover:text-[#f5efe0] disabled:opacity-45">
                  {publicDemo ? '继续体验' : '稍后再建账号'}
                </button>
              )}
            </section>
          )}

          {flow.step === 'ready' && (
            <>
              <h1 className="text-xl font-semibold leading-snug tracking-wide text-[#ffdb92] sm:text-2xl">
                {resumedToolPreferences
                  ? '账号已连接，准备出发'
                  : planetCodeMode
                    ? '已导入本次用量'
                    : (flow.scanRawEntriesFound ?? 0) === 0 && (flow.scanTotalEffectiveTokens ?? 0) === 0 && flow.scanRawEntriesFound !== null
                      ? '工具偏好已保存，暂未读到用量记录'
                      : '本机采集已连接！'}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                {resumedToolPreferences
                  ? '你的工具选择已保留。准备好了，就去挑选第一颗星球。'
                  : planetCodeMode
                    ? '当前仅为星球码一次性导入，自动同步未开启；如需后续写代码自动更新，可在「个人信息 / 设置」连接本机采集设备或下载桌面端。'
                    : (flow.scanRawEntriesFound ?? 0) === 0 && (flow.scanTotalEffectiveTokens ?? 0) === 0 && flow.scanRawEntriesFound !== null
                      ? '当前尚未采集到真实用量，绝不会伪造 0 Token。你可以先去挑选星球，后续桌面端或本机服务运行期间会按周期同步。'
                      : selectedToolLabels.length > 0
                        ? `已为你连接 ${selectedToolLabels.join('、')} 的本机采集。准备好了，带你去星海挑选你的第一颗星球。`
                        : '桌面端或本机采集运行期间会自动发现工具并统计有效 Token 数字。准备好了，带你去星海挑选你的第一颗星球。'}
              </p>
              <div className="mt-7">
                <button
                  type="button"
                  data-testid="robot-binding-proceed"
                  onClick={() =>
                    onComplete({
                      snapshot: latestSnapshot,
                      forgedMemoryPlanet: forgedPlanet,
                      hasRealUsage:
                        (flow.scanTotalEffectiveTokens ?? 0) > 0 || (flow.scanRawEntriesFound ?? 0) > 0,
                    })
                  }
                  className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px]"
                >
                  出发去寻星
                </button>
              </div>
            </>
          )}
        </section>
      </main>

      {/* 底部对称留白 */}
      <div className="h-6 shrink-0" aria-hidden="true" />
    </div>
  );
}
