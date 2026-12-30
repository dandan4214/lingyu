import type { CloudBindingEvidence } from '@/server/store';

export interface AutoSyncDeviceSnapshot {
  status: 'active' | 'revoked';
  lastUsedAt: string | null;
}

export type AutoSyncMode =
  | 'desktop_active'
  | 'device_connected'
  | 'device_authorized_pending'
  | 'one_time_only'
  | 'unconnected';

export interface AutoSyncPresentation {
  mode: AutoSyncMode;
  /** 是否存在真实持续采集能力（桌面端运行中，或云端已有活跃设备且收到过真实设备上报） */
  isContinuousSyncConfirmed: boolean;
  /** 是否已有活跃未撤销的云端设备凭证（含等待首次上报） */
  hasActiveDeviceCredential: boolean;
  activeDeviceCount: number;
  lastDeviceReportAt: string | null;
  /** 主状态标签（如「已导入本次用量」「自动同步已连接」） */
  primaryBadge: string;
  /** 次状态标签（如「自动同步未开启」「等待首次上报」） */
  secondaryBadge: string | null;
  /** 面向用户的如实说明（明确区分一次性导入与真实持续采集、说明网页刷新仅拉取云端） */
  summary: string;
  /** 顶栏电源灯与状态条提示 */
  ledTitle: string;
}

export function formatAutoSyncReportTime(iso: string | null | undefined): string {
  if (!iso) return '尚未上报';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '尚未上报';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

function pickLatestIso(values: ReadonlyArray<string | null | undefined>): string | null {
  let latestMs = -Infinity;
  let latestIso: string | null = null;
  for (const val of values) {
    if (!val) continue;
    const ms = Date.parse(val);
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms;
      latestIso = val;
    }
  }
  return latestIso;
}

/**
 * 统一自动同步状态判定（纯函数，单一真相源）：
 * - 严格基于真实活跃设备凭证（cloud_collector_devices）+ 最近真实设备上报时间（last_used_at）；
 * - 绝不凭一次性星球码 receipt、工具偏好、localStorage 标记或历史数据标为「持续在线 / 自动同步中」；
 * - 网页端一次性导入完成后如实呈现「已导入本次用量」+「自动同步未开启」。
 */
export function resolveAutoSyncPresentation(input: {
  cloud: boolean;
  isDesktopApp: boolean;
  bindingEvidence?: CloudBindingEvidence | null;
  /** 若组件已拉取实时 /api/collector/devices 列表，则优先使用实时列表 */
  devices?: ReadonlyArray<AutoSyncDeviceSnapshot> | null;
  /** 是否已完成过一次性星球码导入或拥有历史/今日用量记录 */
  hasImportedUsage?: boolean;
}): AutoSyncPresentation {
  if (input.isDesktopApp) {
    return {
      mode: 'desktop_active',
      isContinuousSyncConfirmed: true,
      hasActiveDeviceCredential: true,
      activeDeviceCount: Math.max(1, input.bindingEvidence?.activeDeviceCount ?? 1),
      lastDeviceReportAt: input.bindingEvidence?.lastDeviceReportAt ?? null,
      primaryBadge: '桌面端自动同步运行中',
      secondaryBadge: null,
      summary: '桌面端内置本机采集运行中（macOS 关闭主窗口后仍常驻菜单栏托盘，自动统计本机用量）。',
      ledTitle: '桌面端本机自动同步运行中',
    };
  }

  if (!input.cloud) {
    return {
      mode: 'desktop_active',
      isContinuousSyncConfirmed: true,
      hasActiveDeviceCredential: true,
      activeDeviceCount: 1,
      lastDeviceReportAt: null,
      primaryBadge: '本机直连服务',
      secondaryBadge: null,
      summary: '当前运行在本地直连模式，可直接扫描本机 AI 工具日志。',
      ledTitle: '本地服务在线',
    };
  }

  const hasLiveDevices = Array.isArray(input.devices);
  const activeDevices = hasLiveDevices
    ? input.devices!.filter((d) => d.status === 'active')
    : [];
  const activeDeviceCount = hasLiveDevices
    ? activeDevices.length
    : (input.bindingEvidence?.activeDeviceCount ?? 0);
  const lastDeviceReportAt = hasLiveDevices
    ? pickLatestIso(activeDevices.map((d) => d.lastUsedAt))
    : (input.bindingEvidence?.lastDeviceReportAt ?? null);

  if (activeDeviceCount > 0 && lastDeviceReportAt) {
    const formatted = formatAutoSyncReportTime(lastDeviceReportAt);
    return {
      mode: 'device_connected',
      isContinuousSyncConfirmed: true,
      hasActiveDeviceCredential: true,
      activeDeviceCount,
      lastDeviceReportAt,
      primaryBadge: '自动同步已连接',
      secondaryBadge: `上次上报 ${formatted}`,
      summary: `已连接 ${activeDeviceCount} 台真实本机采集设备（上次上报 ${formatted}，网页退出登录不影响）；网页端「刷新同步」仅刷新云端最新数据。`,
      ledTitle: `自动同步已连接（上次设备上报 ${formatted}）`,
    };
  }

  if (activeDeviceCount > 0) {
    return {
      mode: 'device_authorized_pending',
      isContinuousSyncConfirmed: false,
      hasActiveDeviceCredential: true,
      activeDeviceCount,
      lastDeviceReportAt: null,
      primaryBadge: '采集设备已授权',
      secondaryBadge: '等待首次上报',
      summary: `已授权 ${activeDeviceCount} 台仅限用量上报的设备，暂未收到真实设备上报；收到本机采集上报后即显示上次时间，网页端「刷新同步」仅刷新云端数据。`,
      ledTitle: '采集设备已授权 · 等待首次上报',
    };
  }

  const hasImported = Boolean(input.hasImportedUsage || input.bindingEvidence?.hasBinding);
  if (hasImported) {
    return {
      mode: 'one_time_only',
      isContinuousSyncConfirmed: false,
      hasActiveDeviceCredential: false,
      activeDeviceCount: 0,
      lastDeviceReportAt: null,
      primaryBadge: '已导入本次用量',
      secondaryBadge: '自动同步未开启',
      summary:
        '星球码为一次性导入，不会在后台持续采集；网页端「刷新同步」仅刷新云端数据，连接真实本机采集设备或开启 macOS 桌面端后才会获取后续新增用量。',
      ledTitle: '已导入本次用量 · 自动同步未开启（网页刷新仅拉取云端）',
    };
  }

  return {
    mode: 'unconnected',
    isContinuousSyncConfirmed: false,
    hasActiveDeviceCredential: false,
    activeDeviceCount: 0,
    lastDeviceReportAt: null,
    primaryBadge: '未连接本机采集',
    secondaryBadge: '自动同步未开启',
    summary:
      '网页端无法直接读取电脑日志，「刷新同步」仅刷新云端数据；如需后续自动更新，请连接真实本机采集设备或下载 macOS 桌面端。',
    ledTitle: '自动同步未开启（网页刷新仅拉取云端）',
  };
}
