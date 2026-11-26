export interface RawUsageEntry {
  /** ISO 时间戳 */
  timestamp: string;
  /** 来源工具：claude_code 或 codex（仅本地解析，绝不上传服务端） */
  source: 'claude_code' | 'codex';
  inputTokens?: number;
  outputTokens?: number;
  cacheCreationTokens?: number;
  /** cache read 在本地会被严格排除，不计入有效养成 Token */
  cacheReadTokens?: number;
}

export interface DailyHourlySummary {
  /** 本地日期 YYYY-MM-DD（按 04:00 切日规则归属） */
  logicalDate: string;
  /** 本地小时 0..23 */
  hour: number;
  /** 仅含 input + output + cacheCreation，不含 cacheRead */
  tokens: number;
}

/**
 * 计算单条记录的有效 Token（严格排除 cacheRead）
 */
export function computeEffectiveTokens(entry: RawUsageEntry): number {
  const inp = Math.max(0, Number(entry.inputTokens ?? 0) || 0);
  const out = Math.max(0, Number(entry.outputTokens ?? 0) || 0);
  const cc = Math.max(0, Number(entry.cacheCreationTokens ?? 0) || 0);
  return Math.round(inp + out + cc);
}

/**
 * 按本地凌晨 04:00 切日规则，将一组 Claude Code / Codex 本地记录聚合为可上传的最小匿名小时桶
 * 注意：输出中不包含模型名、项目路径、提示词内容或任何隐私字段。
 */
export function aggregateUsageEntries(entries: ReadonlyArray<RawUsageEntry>): DailyHourlySummary[] {
  const map = new Map<string, DailyHourlySummary>();

  for (const e of entries) {
    const tokens = computeEffectiveTokens(e);
    if (tokens <= 0) continue;
    const dt = new Date(e.timestamp);
    if (Number.isNaN(dt.getTime())) continue;

    // 凌晨 00:00~03:59 归属前一个逻辑日
    const shifted = new Date(dt.getTime() - 4 * 3600 * 1000);
    const yyyy = shifted.getFullYear();
    const mm = String(shifted.getMonth() + 1).padStart(2, '0');
    const dd = String(shifted.getDate()).padStart(2, '0');
    const logicalDate = `${yyyy}-${mm}-${dd}`;
    const hour = dt.getHours();
    const key = `${logicalDate}#${hour}`;

    const cur = map.get(key);
    if (cur) cur.tokens += tokens;
    else map.set(key, { logicalDate, hour, tokens });
  }

  return [...map.values()].sort((a, b) =>
    a.logicalDate === b.logicalDate ? a.hour - b.hour : a.logicalDate.localeCompare(b.logicalDate),
  );
}
