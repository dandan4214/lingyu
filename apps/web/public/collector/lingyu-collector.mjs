#!/usr/bin/env node
/* Lingyu Official Local Collector Bundle v0.2.1 — auditable, zero-dependency, usage:write only, zero code/prompt upload */
import * as __WEBPACK_EXTERNAL_MODULE_node_child_process_7aa195c7__ from "node:child_process";
import * as __WEBPACK_EXTERNAL_MODULE_node_fs_75ed2103__ from "node:fs";
import * as __WEBPACK_EXTERNAL_MODULE_node_path_02319fef__ from "node:path";
import * as __WEBPACK_EXTERNAL_MODULE_node_url_da953c0c__ from "node:url";
import * as __WEBPACK_EXTERNAL_MODULE_node_readline_153c82ca__ from "node:readline";
import * as __WEBPACK_EXTERNAL_MODULE_node_os_e12349cb__ from "node:os";
import * as __WEBPACK_EXTERNAL_MODULE_node_crypto_803ecaf5__ from "node:crypto";
import * as __WEBPACK_EXTERNAL_MODULE_node_module_abdfd1af__ from "node:module";
/******/ // The require scope
/******/ var __webpack_require__ = {};
/******/
/************************************************************************/
/******/ /* webpack/runtime/define property getters */
/******/ (() => {
/******/ 	// define getter functions for harmony exports
/******/ 	__webpack_require__.d = (exports, definition) => {
/******/ 		for(var key in definition) {
/******/ 			if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 				Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 			}
/******/ 		}
/******/ 	};
/******/ })();
/******/
/******/ /* webpack/runtime/hasOwnProperty shorthand */
/******/ (() => {
/******/ 	__webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop))
/******/ })();
/******/
/************************************************************************/

;// external "node:child_process"
var x = (y) => {
	var x = {}; __webpack_require__.d(x, y); return x
}
var y = (x) => (() => (x))
const external_node_child_process_namespaceObject = x({ ["execFileSync"]: () => (__WEBPACK_EXTERNAL_MODULE_node_child_process_7aa195c7__.execFileSync), ["spawn"]: () => (__WEBPACK_EXTERNAL_MODULE_node_child_process_7aa195c7__.spawn) });
;// external "node:fs"
var external_node_fs_x = (y) => {
	var x = {}; __webpack_require__.d(x, y); return x
}
var external_node_fs_y = (x) => (() => (x))
const external_node_fs_namespaceObject = external_node_fs_x({ ["default"]: () => (__WEBPACK_EXTERNAL_MODULE_node_fs_75ed2103__["default"]) });
;// external "node:path"
var external_node_path_x = (y) => {
	var x = {}; __webpack_require__.d(x, y); return x
}
var external_node_path_y = (x) => (() => (x))
const external_node_path_namespaceObject = external_node_path_x({ ["default"]: () => (__WEBPACK_EXTERNAL_MODULE_node_path_02319fef__["default"]) });
;// external "node:url"
var external_node_url_x = (y) => {
	var x = {}; __webpack_require__.d(x, y); return x
}
var external_node_url_y = (x) => (() => (x))
const external_node_url_namespaceObject = external_node_url_x({ ["fileURLToPath"]: () => (__WEBPACK_EXTERNAL_MODULE_node_url_da953c0c__.fileURLToPath) });
;// external "node:readline"
var external_node_readline_x = (y) => {
	var x = {}; __webpack_require__.d(x, y); return x
}
var external_node_readline_y = (x) => (() => (x))
const external_node_readline_namespaceObject = external_node_readline_x({ ["createInterface"]: () => (__WEBPACK_EXTERNAL_MODULE_node_readline_153c82ca__.createInterface) });
;// ../../../../../../../private/var/folders/vt/35n84mzd625_syvcl09ks_6c0000gn/T/lingyu-collector-build-8EKrvT/js/parser.mjs
const HOURLY_HARD_CAP = 20_000_000;
const MODEL_PRICING_PER_MILLION = {
    'claude-opus': { inputPerM: 15, outputPerM: 75, cacheWritePerM: 18.75, cacheReadPerM: 1.5 },
    'claude-sonnet': { inputPerM: 3, outputPerM: 15, cacheWritePerM: 3.75, cacheReadPerM: 0.3 },
    'claude-haiku': { inputPerM: 0.8, outputPerM: 4, cacheWritePerM: 1.0, cacheReadPerM: 0.08 },
    'gpt-5': { inputPerM: 1.25, outputPerM: 10, cacheWritePerM: 1.25, cacheReadPerM: 0.125 },
    'o3/o4': { inputPerM: 2.0, outputPerM: 8.0, cacheWritePerM: 2.0, cacheReadPerM: 0.5 },
    'gpt-4': { inputPerM: 2.5, outputPerM: 10, cacheWritePerM: 2.5, cacheReadPerM: 1.25 },
    'gemini-2.5': { inputPerM: 1.25, outputPerM: 10, cacheWritePerM: 1.25, cacheReadPerM: 0.31 },
    deepseek: { inputPerM: 0.27, outputPerM: 1.1, cacheWritePerM: 0.27, cacheReadPerM: 0.07 },
    qwen: { inputPerM: 0.4, outputPerM: 1.2, cacheWritePerM: 0.4, cacheReadPerM: 0.1 },
    kimi: { inputPerM: 0.6, outputPerM: 2.5, cacheWritePerM: 0.6, cacheReadPerM: 0.15 },
    glm: { inputPerM: 0.6, outputPerM: 2.2, cacheWritePerM: 0.6, cacheReadPerM: 0.11 },
    minimax: { inputPerM: 0.3, outputPerM: 1.2, cacheWritePerM: 0.3, cacheReadPerM: 0.06 },
    other: { inputPerM: 2.5, outputPerM: 10, cacheWritePerM: 3.0, cacheReadPerM: 0.25 },
};
function normalizeToolId(source) {
    switch (source) {
        case 'claude_code':
            return 'claude-code';
        case 'codex':
            return 'codex';
        case 'antigravity':
            return 'antigravity';
        case 'workbuddy':
            return 'workbuddy';
        case 'gemini_cli':
            return 'gemini-cli';
        case 'opencode':
            return 'opencode';
        case 'cline':
            return 'cline';
    }
}
function sanitizeCustomModelName(raw) {
    // 1. 剥离任意供应商路径前缀（取最后一个 / 之后的部分）
    const lastSlash = raw.lastIndexOf('/');
    let name = lastSlash >= 0 ? raw.slice(lastSlash + 1) : raw;
    // 2. 剥离 :free / @latest 等标签后缀
    name = name.replace(/[:@].*$/, '');
    // 3. 剥离末尾常见日期后缀（-20250514 / -2026-01-01 / _20260115）
    name = name.replace(/(?:[-_]\d{4}-\d{2}-\d{2}|[-_]\d{8})+$/, '');
    // 4. 仅保留安全字符并规整首尾分隔符，限制最长 24 字符
    name = name
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/-{2,}/g, '-')
        .replace(/^[-._]+|[-._]+$/g, '')
        .slice(0, 24)
        .replace(/[-._]+$/g, '');
    return name || 'other';
}
function normalizeModelFamily(model, fallbackSource) {
    const raw = (model ?? '').trim().toLowerCase();
    if (raw) {
        if (raw.includes('opus'))
            return 'claude-opus';
        if (raw.includes('sonnet'))
            return 'claude-sonnet';
        if (raw.includes('haiku'))
            return 'claude-haiku';
        if (raw.includes('gpt-5') || raw.includes('gpt5') || raw.includes('codex'))
            return 'gpt-5';
        if (/(^|[-_/])o[134]($|[-_/.])/.test(raw))
            return 'o3/o4';
        if (raw.includes('gpt-4') || raw.includes('gpt4'))
            return 'gpt-4';
        if (raw.includes('gemini-2.5') || raw.includes('gemini-2.0') || raw.includes('gemini-3') || raw.includes('gemini')) {
            return 'gemini-2.5';
        }
        if (raw.includes('deepseek'))
            return 'deepseek';
        if (raw.includes('qwen'))
            return 'qwen';
        if (raw.includes('kimi') || raw.includes('moonshot'))
            return 'kimi';
        if (raw.includes('glm') || raw.includes('chatglm') || raw.includes('zhipu'))
            return 'glm';
        if (raw.includes('minimax') || raw.includes('abab'))
            return 'minimax';
        if (raw.includes('claude'))
            return 'claude-sonnet';
        return sanitizeCustomModelName(raw);
    }
    switch (fallbackSource) {
        case 'claude_code':
            return 'claude-sonnet';
        case 'codex':
            return 'gpt-5';
        case 'antigravity':
        case 'gemini_cli':
            return 'gemini-2.5';
        case 'opencode':
        case 'cline':
            return 'claude-sonnet';
        default:
            return 'other';
    }
}
/**
 * 纯离线静态价目表估算单条记录的等效 API 价值（USD）
 * 仅用于「AI 用量看板」展示，绝不影响地皮成长计算。
 */
function estimateEntryUsd(entry) {
    const family = normalizeModelFamily(entry.model, entry.source);
    const rate = MODEL_PRICING_PER_MILLION[family] ?? MODEL_PRICING_PER_MILLION.other;
    const inp = Math.max(0, Number(entry.inputTokens ?? 0) || 0);
    const out = Math.max(0, Number(entry.outputTokens ?? 0) || 0);
    const cc = Math.max(0, Number(entry.cacheCreationTokens ?? 0) || 0);
    const cr = Math.max(0, Number(entry.cacheReadTokens ?? 0) || 0);
    return ((inp * rate.inputPerM +
        out * rate.outputPerM +
        cc * rate.cacheWritePerM +
        cr * rate.cacheReadPerM) /
        1_000_000);
}
/**
 * 估算单条记录因缓存读取命中相对常规输入节省的 API 费用（USD）
 * 仅用于「AI 用量看板」展示，绝不影响地皮成长计算。
 */
function estimateEntryCacheSavedUsd(entry) {
    const family = normalizeModelFamily(entry.model, entry.source);
    const rate = MODEL_PRICING_PER_MILLION[family] ?? MODEL_PRICING_PER_MILLION.other;
    const cr = Math.max(0, Number(entry.cacheReadTokens ?? 0) || 0);
    const diffPerM = Math.max(0, rate.inputPerM - rate.cacheReadPerM);
    return (cr * diffPerM) / 1_000_000;
}
const zonedFormatterCache = new Map();
function isValidTimeZone(timeZone) {
    if (!timeZone || typeof timeZone !== 'string')
        return false;
    const trimmed = timeZone.trim();
    if (!trimmed || trimmed.length > 64)
        return false;
    try {
        new Intl.DateTimeFormat('en-CA', { timeZone: trimmed });
        return true;
    }
    catch {
        return false;
    }
}
function getZonedFormatter(timeZone) {
    let fmt = zonedFormatterCache.get(timeZone);
    if (!fmt) {
        fmt = new Intl.DateTimeFormat('en-CA', {
            timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        });
        zonedFormatterCache.set(timeZone, fmt);
    }
    return fmt;
}
function getZonedDateTimeParts(dt, timeZone) {
    if (timeZone && isValidTimeZone(timeZone)) {
        const parts = getZonedFormatter(timeZone).formatToParts(dt);
        let year = 0;
        let month = 0;
        let day = 0;
        let hour = 0;
        let minute = 0;
        for (const p of parts) {
            if (p.type === 'year')
                year = Number(p.value);
            else if (p.type === 'month')
                month = Number(p.value);
            else if (p.type === 'day')
                day = Number(p.value);
            else if (p.type === 'hour')
                hour = Number(p.value) % 24;
            else if (p.type === 'minute')
                minute = Number(p.value);
        }
        return { year, month, day, hour, minute };
    }
    return {
        year: dt.getFullYear(),
        month: dt.getMonth() + 1,
        day: dt.getDate(),
        hour: dt.getHours(),
        minute: dt.getMinutes(),
    };
}
function shiftCalendarDate(yyyyMmDd, deltaDays) {
    const [y, m, d] = yyyyMmDd.split('-').map(Number);
    const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
    const yyyy = utc.getUTCFullYear();
    const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(utc.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}
/**
 * 按凌晨 04:00 切日规则计算某时间戳对应的逻辑日 YYYY-MM-DD（支持显式 IANA 时区，跨时区设备严格对齐账号时区）
 */
function getLogicalDateForTime(dt, timeZone) {
    const { year, month, day, hour } = getZonedDateTimeParts(dt, timeZone);
    const baseDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return hour < 4 ? shiftCalendarDate(baseDate, -1) : baseDate;
}
function getHourForTime(dt, timeZone) {
    return getZonedDateTimeParts(dt, timeZone).hour;
}
function computeCacheReadCoverage(params) {
    const cacheReadTokens = Math.max(0, Math.round(params.cacheReadTokens || 0));
    const inputTotalTokens = Math.max(0, Math.round(params.inputTotalTokens || 0));
    const outputTokens = Math.max(0, Math.round(params.outputTokens || 0));
    const reportedEntries = Math.max(0, Math.round(params.reportedEntries ?? 0));
    const missingEntries = Math.max(0, Math.round(params.missingEntries ?? 0));
    const denom = cacheReadTokens + inputTotalTokens + outputTokens;
    if (reportedEntries === 0 && missingEntries > 0 && cacheReadTokens === 0) {
        return { status: 'unknown', cacheReadTokens: 0, reportedEntries: 0, missingEntries, hitRatePct: null };
    }
    if (denom <= 0 && reportedEntries === 0 && missingEntries === 0) {
        return { status: 'empty', cacheReadTokens: 0, reportedEntries: 0, missingEntries: 0, hitRatePct: null };
    }
    const hitRatePct = denom > 0 ? Math.round((cacheReadTokens / denom) * 100) : 0;
    if (missingEntries > 0) {
        return { status: 'partial', cacheReadTokens, reportedEntries, missingEntries, hitRatePct };
    }
    return { status: 'known', cacheReadTokens, reportedEntries, missingEntries: 0, hitRatePct };
}
/**
 * 计算单条记录的有效 Token（严格排除 cacheRead）
 */
function computeEffectiveTokens(entry) {
    const inp = Math.max(0, Number(entry.inputTokens ?? 0) || 0);
    const out = Math.max(0, Number(entry.outputTokens ?? 0) || 0);
    const cc = Math.max(0, Number(entry.cacheCreationTokens ?? 0) || 0);
    return Math.round(inp + out + cc);
}
/**
 * 按本地或账号时区凌晨 04:00 切日规则，将一组本地记录聚合为可上传的最小匿名小时桶
 * 注意：输出中不包含模型名、项目路径、提示词内容或任何隐私字段。
 */
function aggregateUsageEntries(entries, options = {}) {
    const map = new Map();
    const tz = options.timeZone;
    for (const e of entries) {
        const tokens = computeEffectiveTokens(e);
        if (tokens <= 0)
            continue;
        const dt = new Date(e.timestamp);
        if (Number.isNaN(dt.getTime()))
            continue;
        // 凌晨 00:00~03:59 归属前一个逻辑日
        const logicalDate = getLogicalDateForTime(dt, tz);
        const hour = getHourForTime(dt, tz);
        const key = `${logicalDate}#${hour}`;
        const cur = map.get(key);
        if (cur)
            cur.tokens = Math.min(HOURLY_HARD_CAP, cur.tokens + tokens);
        else
            map.set(key, { logicalDate, hour, tokens: Math.min(HOURLY_HARD_CAP, tokens) });
    }
    return [...map.values()].sort((a, b) => a.logicalDate === b.logicalDate ? a.hour - b.hour : a.logicalDate.localeCompare(b.logicalDate));
}
/**
 * 统一规则引擎：严格按 04:00 切日逻辑日拆分「今日」与「前 N 天历史（默认 30 天）」。
 * 历史桶绝不能直接点亮第 1 颗正式新星，必须与今日桶严格分流。
 */
function splitUsageBucketsByLogicalToday(buckets, options = {}) {
    const now = options.now ?? new Date();
    const maxHistoryDays = Math.max(1, Math.min(90, options.maxHistoryDays ?? 30));
    const todayLogicalDate = getLogicalDateForTime(now, options.timeZone);
    const oldestHistoryDate = shiftCalendarDate(todayLogicalDate, -maxHistoryDays);
    const todayBuckets = [];
    const historyBuckets = [];
    let ignoredFutureCount = 0;
    for (const raw of buckets) {
        if (!raw || typeof raw.logicalDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.logicalDate))
            continue;
        if (!Number.isInteger(raw.hour) || raw.hour < 0 || raw.hour > 23)
            continue;
        const tokens = Math.min(HOURLY_HARD_CAP, Math.max(0, Math.round(Number(raw.tokens) || 0)));
        if (tokens <= 0)
            continue;
        if (raw.logicalDate === todayLogicalDate) {
            todayBuckets.push({ logicalDate: raw.logicalDate, hour: raw.hour, tokens });
        }
        else if (raw.logicalDate < todayLogicalDate) {
            if (raw.logicalDate >= oldestHistoryDate) {
                historyBuckets.push({ logicalDate: raw.logicalDate, hour: raw.hour, tokens });
            }
        }
        else {
            ignoredFutureCount += 1;
        }
    }
    const sortFn = (a, b) => a.logicalDate === b.logicalDate ? a.hour - b.hour : a.logicalDate.localeCompare(b.logicalDate);
    todayBuckets.sort(sortFn);
    historyBuckets.sort(sortFn);
    return {
        todayLogicalDate,
        todayBuckets,
        historyBuckets,
        ignoredFutureCount,
    };
}
function roundUsd(val) {
    return Math.round(val * 10_000) / 10_000;
}
function getLogicalMinuteOfDay(dt, timeZone) {
    const { hour, minute } = getZonedDateTimeParts(dt, timeZone);
    return ((hour - 4 + 24) % 24) * 60 + minute;
}
/**
 * 聚合看板指标摘要（按工具/模型分布、最近 1 小时燃烧速率、缓存命中节省、每小时分布、昨日同比与离线等效 API 价值）
 * 注意：缓存命中量与费用仅用于看板展示，绝不改变地皮成长口径。
 */
function summarizeUsageInsights(entries, options = {}) {
    const now = options.now ?? new Date();
    const nowMs = now.getTime();
    const tz = options.timeZone;
    const oneHourAgoMs = nowMs - 60 * 60 * 1000;
    const todayLogicalDate = getLogicalDateForTime(now, tz);
    const yesterdayLogicalDate = shiftCalendarDate(todayLogicalDate, -1);
    const nowLogicalMinute = getLogicalMinuteOfDay(now, tz);
    const windowDays = Math.max(1, Math.min(90, options.windowDays ?? 30));
    const toolMap = new Map();
    const modelMap = new Map();
    const detectedSet = new Set(options.detectedTools ?? []);
    const todayActiveMinuteBuckets = new Set();
    const activeLogicalDates = new Set();
    const hourlyToday = Array.from({ length: 24 }, () => 0);
    const hourlyWindowSum = Array.from({ length: 24 }, () => 0);
    const hourlyWindowActiveDays = Array.from({ length: 24 }, () => new Set());
    let todayEffectiveTokens = 0;
    let todayInputTokens = 0;
    let todayOutputTokens = 0;
    let todayCacheCreationTokens = 0;
    let todayCacheReadTokens = 0;
    let todayCacheReadReportedEntries = 0;
    let todayCacheReadMissingEntries = 0;
    let todayEstimatedUsd = 0;
    let todayCacheSavedUsd = 0;
    let todayRequestsCount = 0;
    let totalEffectiveTokens = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalCacheCreationTokens = 0;
    let totalCacheReadTokens = 0;
    let cacheReadReportedEntries = 0;
    let cacheReadMissingEntries = 0;
    let totalEstimatedUsd = 0;
    let totalCacheSavedUsd = 0;
    let requestsCount = 0;
    let lastHourEffectiveTokens = 0;
    let hasYesterdayData = false;
    let yesterdaySameTimeEffectiveTokens = 0;
    for (const e of entries) {
        const dt = new Date(e.timestamp);
        const ms = dt.getTime();
        if (!Number.isFinite(ms))
            continue;
        const inp = Math.max(0, Math.round(Number(e.inputTokens ?? 0) || 0));
        const out = Math.max(0, Math.round(Number(e.outputTokens ?? 0) || 0));
        const cc = Math.max(0, Math.round(Number(e.cacheCreationTokens ?? 0) || 0));
        const eff = inp + out + cc;
        const hasCacheReadField = typeof e.cacheReadTokens === 'number' && Number.isFinite(e.cacheReadTokens);
        const cacheRead = hasCacheReadField ? Math.max(0, Math.round(e.cacheReadTokens)) : 0;
        if (eff <= 0 && cacheRead <= 0)
            continue;
        const usd = estimateEntryUsd(e);
        const savedUsd = estimateEntryCacheSavedUsd(e);
        const tool = normalizeToolId(e.source);
        const modelFamily = normalizeModelFamily(e.model, e.source);
        const logicalDate = getLogicalDateForTime(dt, tz);
        const hour = getHourForTime(dt, tz);
        detectedSet.add(tool);
        activeLogicalDates.add(logicalDate);
        requestsCount += 1;
        totalEffectiveTokens += eff;
        totalInputTokens += inp;
        totalOutputTokens += out;
        totalCacheCreationTokens += cc;
        totalCacheReadTokens += cacheRead;
        if (hasCacheReadField)
            cacheReadReportedEntries += 1;
        else
            cacheReadMissingEntries += 1;
        totalEstimatedUsd += usd;
        totalCacheSavedUsd += savedUsd;
        if (eff > 0 && hour >= 0 && hour < 24) {
            hourlyWindowSum[hour] += eff;
            hourlyWindowActiveDays[hour].add(logicalDate);
        }
        if (logicalDate === todayLogicalDate) {
            todayRequestsCount += 1;
            todayEffectiveTokens += eff;
            todayInputTokens += inp;
            todayOutputTokens += out;
            todayCacheCreationTokens += cc;
            todayCacheReadTokens += cacheRead;
            if (hasCacheReadField)
                todayCacheReadReportedEntries += 1;
            else
                todayCacheReadMissingEntries += 1;
            todayEstimatedUsd += usd;
            todayCacheSavedUsd += savedUsd;
            todayActiveMinuteBuckets.add(Math.floor(ms / 60_000));
            if (eff > 0 && hour >= 0 && hour < 24) {
                hourlyToday[hour] += eff;
            }
        }
        else if (logicalDate === yesterdayLogicalDate) {
            hasYesterdayData = true;
            if (getLogicalMinuteOfDay(dt, tz) <= nowLogicalMinute) {
                yesterdaySameTimeEffectiveTokens += eff;
            }
        }
        if (ms >= oneHourAgoMs && ms <= nowMs + 60_000) {
            lastHourEffectiveTokens += eff;
        }
        const prevTool = toolMap.get(tool);
        if (prevTool) {
            prevTool.effectiveTokens += eff;
            prevTool.cacheReadTokens += cacheRead;
            prevTool.estimatedUsd += usd;
            prevTool.entriesCount += 1;
            prevTool.cacheReadReportedEntries = (prevTool.cacheReadReportedEntries ?? 0) + (hasCacheReadField ? 1 : 0);
            prevTool.cacheReadMissingEntries = (prevTool.cacheReadMissingEntries ?? 0) + (hasCacheReadField ? 0 : 1);
        }
        else {
            toolMap.set(tool, {
                tool,
                effectiveTokens: eff,
                cacheReadTokens: cacheRead,
                estimatedUsd: usd,
                entriesCount: 1,
                cacheReadReportedEntries: hasCacheReadField ? 1 : 0,
                cacheReadMissingEntries: hasCacheReadField ? 0 : 1,
            });
        }
        const prevModel = modelMap.get(modelFamily);
        if (prevModel) {
            prevModel.effectiveTokens += eff;
            prevModel.cacheReadTokens += cacheRead;
            prevModel.estimatedUsd += usd;
            prevModel.entriesCount += 1;
        }
        else {
            modelMap.set(modelFamily, {
                modelFamily,
                effectiveTokens: eff,
                cacheReadTokens: cacheRead,
                estimatedUsd: usd,
                entriesCount: 1,
            });
        }
    }
    const activeDayDenom = Math.max(1, activeLogicalDates.size);
    const hourlyAvg30d = hourlyWindowSum.map((sum) => Math.round(sum / activeDayDenom));
    // 水平平均基线：取窗口内所有有活跃记录的小时桶平均值（反映典型活跃小时的水平参考线）
    let totalActiveHourSlots = 0;
    for (let h = 0; h < 24; h++) {
        totalActiveHourSlots += hourlyWindowActiveDays[h].size;
    }
    const hourlyBaselineAvg = totalActiveHourSlots > 0 ? Math.round(totalEffectiveTokens / totalActiveHourSlots) : 0;
    let busiestHour = null;
    let busiestTokens = 0;
    let todayActiveHours = 0;
    for (let h = 0; h < 24; h++) {
        const v = hourlyToday[h];
        if (v > 0) {
            todayActiveHours += 1;
            if (v > busiestTokens) {
                busiestTokens = v;
                busiestHour = h;
            }
        }
    }
    const todayVsYesterdayPct = hasYesterdayData && yesterdaySameTimeEffectiveTokens > 0
        ? Math.round(((todayEffectiveTokens - yesterdaySameTimeEffectiveTokens) / yesterdaySameTimeEffectiveTokens) * 100)
        : null;
    const byTool = [...toolMap.values()]
        .map((item) => ({ ...item, estimatedUsd: roundUsd(item.estimatedUsd) }))
        .sort((a, b) => b.effectiveTokens - a.effectiveTokens || b.cacheReadTokens - a.cacheReadTokens);
    const byModel = [...modelMap.values()]
        .map((item) => ({ ...item, estimatedUsd: roundUsd(item.estimatedUsd) }))
        .sort((a, b) => b.effectiveTokens - a.effectiveTokens || b.cacheReadTokens - a.cacheReadTokens);
    return {
        updatedAt: now.toISOString(),
        windowDays,
        todayLogicalDate,
        todayEffectiveTokens,
        todayInputTokens,
        todayOutputTokens,
        todayCacheCreationTokens,
        todayCacheReadTokens,
        todayEstimatedUsd: roundUsd(todayEstimatedUsd),
        todayCacheSavedUsd: roundUsd(todayCacheSavedUsd),
        todayRequestsCount,
        todayAvgTokensPerRequest: todayRequestsCount > 0 ? Math.round(todayEffectiveTokens / todayRequestsCount) : 0,
        totalEffectiveTokens,
        totalInputTokens,
        totalOutputTokens,
        totalCacheCreationTokens,
        totalCacheReadTokens,
        totalEstimatedUsd: roundUsd(totalEstimatedUsd),
        totalCacheSavedUsd: roundUsd(totalCacheSavedUsd),
        requestsCount,
        avgTokensPerRequest: requestsCount > 0 ? Math.round(totalEffectiveTokens / requestsCount) : 0,
        cacheReadReportedEntries,
        cacheReadMissingEntries,
        todayCacheReadReportedEntries,
        todayCacheReadMissingEntries,
        burnRatePerMin: Math.round(lastHourEffectiveTokens / 60),
        todayActiveMinutes: todayActiveMinuteBuckets.size,
        hourlyToday,
        hourlyAvg30d,
        hourlyBaselineAvg,
        busiestHour,
        todayActiveHours,
        yesterdaySameTimeEffectiveTokens: hasYesterdayData ? yesterdaySameTimeEffectiveTokens : null,
        todayVsYesterdayPct,
        byTool,
        byModel,
        detectedTools: [...detectedSet],
    };
}

;// external "node:os"
var external_node_os_x = (y) => {
	var x = {}; __webpack_require__.d(x, y); return x
}
var external_node_os_y = (x) => (() => (x))
const external_node_os_namespaceObject = external_node_os_x({ ["default"]: () => (__WEBPACK_EXTERNAL_MODULE_node_os_e12349cb__["default"]) });
;// ../../../../../../../private/var/folders/vt/35n84mzd625_syvcl09ks_6c0000gn/T/lingyu-collector-build-8EKrvT/js/harness/registry.mjs




/**
 * 七类 Harness 统一适配矩阵（只读元信息，不含任何隐私路径内容）
 */
const HARNESS_ADAPTER_SPECS = [
    {
        id: 'claude-code',
        displayName: 'Claude Code',
        triggerMode: 'hook-signal+local-collector',
        officialEvents: ['Stop'],
        primaryStorageFormat: 'JSONL (~/.claude/projects/**/*.jsonl)',
        requiresLocalCollector: true,
        nonBlockingContract: 'Stop hook 仅写本地轻量信号文件并立即返回 {} 退出 0，不在宿主关键路径做网络请求或注入提示词',
        subModes: [
            {
                subId: 'claude-code-cli',
                label: 'Claude Code CLI',
                hookEvent: 'Stop',
                hookConfigHint: 'settings.json -> hooks.Stop',
                storageFormat: 'JSONL (message.usage, 按 message.id 跨文件去重)',
                storagePaths: ['~/.claude/projects'],
                requiresLocalCollector: true,
                notes: '支持 Stop 钩子触发信号；若未安装钩子仍可由统一本地采集进程增量扫描。',
            },
        ],
    },
    {
        id: 'codex',
        displayName: 'Codex',
        triggerMode: 'log-watch+optional-hook-or-app-server',
        officialEvents: ['Stop (config.toml hooks)', 'app-server turn/completed & token_count'],
        primaryStorageFormat: 'JSONL (~/.codex/sessions/**/*.jsonl)',
        requiresLocalCollector: true,
        nonBlockingContract: '优先监听本机 sessions JSONL 或 App Server 通知；可选 Stop 钩子仅发信号不阻塞',
        subModes: [
            {
                subId: 'codex-cli-logs',
                label: 'Codex CLI / Sessions 日志',
                hookEvent: 'Stop (需 [features] hooks = true 与 hook trust)',
                hookConfigHint: 'config.toml -> [[hooks.Stop]]',
                storageFormat: 'JSONL (total_token_usage 增量差值防重复广播 + last_token_usage 兜底)',
                storagePaths: ['~/.codex/sessions'],
                requiresLocalCollector: true,
                notes: '本机已安装 codex-cli；默认可由统一本地采集进程零配置增量扫描，亦可叠加 Stop 钩子或 App Server 事件。',
            },
            {
                subId: 'codex-app-server',
                label: 'Codex App Server 事件流',
                hookEvent: 'turn/completed / token_count (JSON-RPC notification)',
                hookConfigHint: 'codex app-server 事件桥接输入',
                storageFormat: 'JSON-RPC 通知信号 + sessions JSONL 权威落盘对账',
                storagePaths: ['~/.codex/sessions'],
                requiresLocalCollector: true,
                notes: '事件流仅作低延迟唤醒信号，权威计数仍走统一规则引擎解析落盘日志，避免重复计数。',
            },
        ],
    },
    {
        id: 'antigravity',
        displayName: 'Antigravity / Kettu',
        triggerMode: 'hook-signal+local-collector',
        officialEvents: ['PostInvocation', 'Stop'],
        primaryStorageFormat: 'JSONL (transcript.jsonl，严格跳过 transcript_full.jsonl)',
        requiresLocalCollector: true,
        nonBlockingContract: 'hooks.json 钩子按 protojson 严格输出 {}，仅发本地信号，绝不返回 injectSteps 或 force_continue',
        subModes: [
            {
                subId: 'antigravity-app',
                label: 'Antigravity 桌面版',
                hookEvent: 'Stop / PostInvocation',
                hookConfigHint: 'hooks.json (flat handler list)',
                storageFormat: 'JSONL (~/.gemini/antigravity/brain/**/.system_generated/logs/transcript.jsonl)',
                storagePaths: ['~/.gemini/antigravity/brain'],
                requiresLocalCollector: true,
                notes: 'Antigravity 2.x 桌面应用日志目录；严格排除 transcript_full.jsonl。',
            },
            {
                subId: 'antigravity-kettu-cli',
                label: 'Antigravity CLI (agy) / Kettu 子模式',
                hookEvent: 'Stop / PostInvocation',
                hookConfigHint: 'hooks.json (flat handler list)',
                storageFormat: 'JSONL (~/.gemini/antigravity-cli/brain/**/.system_generated/logs/transcript.jsonl)',
                storagePaths: ['~/.gemini/antigravity-cli/brain'],
                requiresLocalCollector: true,
                notes: 'Kettu 与 agy CLI 共用 antigravity-cli/brain 目录；单独标注覆盖，避免与 Antigravity App 混淆。',
            },
        ],
    },
    {
        id: 'workbuddy',
        displayName: 'WorkBuddy',
        triggerMode: 'local-collector-scan+optional-hook',
        officialEvents: ['Stop (仅 WorkBuddy / CodeBuddy Code CLI)'],
        primaryStorageFormat: 'JSONL (~/.workbuddy-ai/projects/**/*.jsonl 与 ~/.codebuddy/projects/**/*.jsonl)',
        requiresLocalCollector: true,
        nonBlockingContract: 'WorkBuddy Code CLI 可选 Stop 信号钩子；个人桌面版 WorkBuddy AI.app 无公开 CLI Stop 钩子，必须由统一本地采集进程增量扫描 JSONL（绝不触碰 SQLite）',
        subModes: [
            {
                subId: 'workbuddy-desktop',
                label: 'WorkBuddy AI 个人桌面版',
                hookEvent: null,
                hookConfigHint: null,
                storageFormat: 'JSONL (~/.workbuddy-ai/projects/**/*.jsonl，绝不读取私有 SQLite)',
                storagePaths: ['~/.workbuddy-ai/projects'],
                requiresLocalCollector: true,
                notes: '桌面版没有公开 CLI Stop 钩子，必须依赖统一已授权本地采集进程增量扫描 JSONL。',
            },
            {
                subId: 'workbuddy-code-cli',
                label: 'WorkBuddy / CodeBuddy Code CLI',
                hookEvent: 'Stop',
                hookConfigHint: '.codebuddy/settings.json -> hooks.Stop',
                storageFormat: 'JSONL (~/.codebuddy/projects/**/*.jsonl)',
                storagePaths: ['~/.codebuddy/projects'],
                requiresLocalCollector: true,
                notes: 'CLI 的 Stop 钩子能力仅覆盖 Code CLI，不代表个人桌面版。',
            },
        ],
    },
    {
        id: 'gemini-cli',
        displayName: 'Gemini CLI',
        triggerMode: 'hook-signal+local-collector',
        officialEvents: ['AfterAgent'],
        primaryStorageFormat: 'JSON (~/.gemini/tmp/<hash>/chats/session-*.json)',
        requiresLocalCollector: true,
        nonBlockingContract: 'AfterAgent 钩子对齐本轮结束，仅写信号并向 stdout 输出 {} 退出 0（绝不退出 2 触发模型重试）',
        subModes: [
            {
                subId: 'gemini-cli',
                label: 'Gemini CLI',
                hookEvent: 'AfterAgent',
                hookConfigHint: '.gemini/settings.json -> hooks.AfterAgent',
                storageFormat: 'JSON (messages[].tokens / usageMetadata)',
                storagePaths: ['~/.gemini/tmp'],
                requiresLocalCollector: true,
                notes: '若本机未安装 Gemini CLI，仅作 fixture 验证，不计入实机通过。',
            },
        ],
    },
    {
        id: 'opencode',
        displayName: 'OpenCode',
        triggerMode: 'plugin-signal+sqlite-readonly',
        officialEvents: ['session.idle', 'message.updated (plugin)'],
        primaryStorageFormat: 'SQLite 只读 (~/.local/share/opencode/opencode.db) + 历史 JSON (storage/message/**/*.json)',
        requiresLocalCollector: true,
        nonBlockingContract: '只读打开 opencode.db（绝不写入或绕过私有存储），与旧 JSON 按消息 ID 去重；可选插件仅在 session.idle 发轻量信号',
        subModes: [
            {
                subId: 'opencode-sqlite',
                label: 'OpenCode 新版 SQLite (v1.x)',
                hookEvent: 'session.idle (plugin)',
                hookConfigHint: '.opencode/plugins/lingyu-signal.js',
                storageFormat: 'SQLite readonly (message 表 JSON data.tokens)',
                storagePaths: ['~/.local/share/opencode/opencode.db'],
                requiresLocalCollector: true,
                notes: '新版 OpenCode.app 1.4.x 已迁移至 SQLite opencode.db，旧 storage/message 目录可能不存在。',
            },
            {
                subId: 'opencode-legacy-json',
                label: 'OpenCode 历史 JSON 存储',
                hookEvent: null,
                hookConfigHint: null,
                storageFormat: 'JSON (~/.local/share/opencode/storage/message/<session>/<msg>.json)',
                storagePaths: ['~/.local/share/opencode/storage/message'],
                requiresLocalCollector: true,
                notes: '兼容历史版本；若与 SQLite 同时存在，按 message.id 全局去重绝不双计。',
            },
        ],
    },
    {
        id: 'cline',
        displayName: 'Cline / Roo Code',
        triggerMode: 'local-collector-scan+optional-hook',
        officialEvents: ['TaskComplete (optional hook)'],
        primaryStorageFormat: 'JSON (tasks/<id>/ui_messages.json 优先，api_conversation_history.json 兜底)',
        requiresLocalCollector: true,
        nonBlockingContract: '沿用现有任务日志回退扫描；可选 TaskComplete 钩子仅发信号。Cline 与 Roo Code 扩展分别核查与区分',
        subModes: [
            {
                subId: 'cline-extension',
                label: 'Cline (saoudrizwan.claude-dev)',
                hookEvent: 'TaskComplete (optional)',
                hookConfigHint: 'Cline hooks/TaskComplete',
                storageFormat: 'JSON (VS Code / Cursor globalStorage/saoudrizwan.claude-dev/tasks)',
                storagePaths: [
                    '~/Library/Application Support/Code/User/globalStorage/saoudrizwan.claude-dev/tasks',
                    '~/Library/Application Support/Cursor/User/globalStorage/saoudrizwan.claude-dev/tasks',
                ],
                requiresLocalCollector: true,
                notes: '按 task 目录优先读 ui_messages.json，避免与 api_conversation_history.json 双计。',
            },
            {
                subId: 'roo-code-extension',
                label: 'Roo Code (rooveterinaryinc.roo-cline)',
                hookEvent: null,
                hookConfigHint: null,
                storageFormat: 'JSON (VS Code / Cursor globalStorage/rooveterinaryinc.roo-cline/tasks)',
                storagePaths: [
                    '~/Library/Application Support/Code/User/globalStorage/rooveterinaryinc.roo-cline/tasks',
                    '~/Library/Application Support/Cursor/User/globalStorage/rooveterinaryinc.roo-cline/tasks',
                ],
                requiresLocalCollector: true,
                notes: '独立区分于 Cline，未安装扩展时仅走 fixture 验收。',
            },
        ],
    },
];
function tryReadCommandVersion(cmd, args = ['--version']) {
    try {
        const out = (0,external_node_child_process_namespaceObject.execFileSync)(cmd, args, {
            encoding: 'utf8',
            timeout: 2500,
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        const first = out.trim().split('\n')[0]?.trim();
        return first || null;
    }
    catch {
        return null;
    }
}
function tryReadMacAppVersion(appPath) {
    const plist = external_node_path_namespaceObject["default"].join(appPath, 'Contents', 'Info.plist');
    if (!external_node_fs_namespaceObject["default"].existsSync(plist))
        return null;
    try {
        const out = (0,external_node_child_process_namespaceObject.execFileSync)('defaults', ['read', plist, 'CFBundleShortVersionString'], {
            encoding: 'utf8',
            timeout: 2000,
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        return out.trim() || null;
    }
    catch {
        return 'installed';
    }
}
function findExtensionVersion(extDirs, prefix) {
    for (const dir of extDirs) {
        if (!external_node_fs_namespaceObject["default"].existsSync(dir))
            continue;
        try {
            const match = external_node_fs_namespaceObject["default"].readdirSync(dir)
                .filter((name) => name.toLowerCase().startsWith(prefix.toLowerCase()))
                .sort()
                .pop();
            if (match)
                return match.slice(prefix.length).replace(/^-/, '') || 'installed';
        }
        catch {
            // ignore
        }
    }
    return null;
}
/**
 * 只读探测本机 7 类 Harness 的安装版本与日志可用性（不读取日志正文，不修改任何配置，不调用模型）
 */
function probeLocalHarnesses(home = external_node_os_namespaceObject["default"].homedir()) {
    const claudeVer = tryReadCommandVersion('claude');
    const codexVer = tryReadCommandVersion('codex');
    const agyVer = tryReadCommandVersion('agy');
    const geminiVer = tryReadCommandVersion('gemini');
    const opencodeCliVer = tryReadCommandVersion('opencode');
    const workbuddyCliVer = tryReadCommandVersion('codebuddy') ?? tryReadCommandVersion('workbuddy');
    const antigravityAppVer = tryReadMacAppVersion('/Applications/Antigravity.app');
    const kettuAppVer = tryReadMacAppVersion('/Applications/Kettu.app');
    const workbuddyAppVer = tryReadMacAppVersion('/Applications/WorkBuddy AI.app');
    const opencodeAppVer = tryReadMacAppVersion('/Applications/OpenCode.app');
    const extDirs = [external_node_path_namespaceObject["default"].join(home, '.vscode', 'extensions'), external_node_path_namespaceObject["default"].join(home, '.cursor', 'extensions')];
    const clineExtVer = findExtensionVersion(extDirs, 'saoudrizwan.claude-dev');
    const rooExtVer = findExtensionVersion(extDirs, 'rooveterinaryinc.roo-cline');
    const hasClaudeDir = external_node_fs_namespaceObject["default"].existsSync(external_node_path_namespaceObject["default"].join(home, '.claude', 'projects'));
    const hasCodexDir = external_node_fs_namespaceObject["default"].existsSync(external_node_path_namespaceObject["default"].join(home, '.codex', 'sessions'));
    const hasAntigravityAppDir = external_node_fs_namespaceObject["default"].existsSync(external_node_path_namespaceObject["default"].join(home, '.gemini', 'antigravity', 'brain'));
    const hasKettuCliDir = external_node_fs_namespaceObject["default"].existsSync(external_node_path_namespaceObject["default"].join(home, '.gemini', 'antigravity-cli', 'brain'));
    const hasWorkbuddyDesktopDir = external_node_fs_namespaceObject["default"].existsSync(external_node_path_namespaceObject["default"].join(home, '.workbuddy-ai', 'projects'));
    const hasWorkbuddyCliDir = external_node_fs_namespaceObject["default"].existsSync(external_node_path_namespaceObject["default"].join(home, '.codebuddy', 'projects'));
    const hasGeminiDir = external_node_fs_namespaceObject["default"].existsSync(external_node_path_namespaceObject["default"].join(home, '.gemini', 'tmp'));
    const hasOpencodeSqlite = external_node_fs_namespaceObject["default"].existsSync(external_node_path_namespaceObject["default"].join(home, '.local', 'share', 'opencode', 'opencode.db'));
    const hasOpencodeLegacy = external_node_fs_namespaceObject["default"].existsSync(external_node_path_namespaceObject["default"].join(home, '.local', 'share', 'opencode', 'storage', 'message'));
    const hasClineTasks = [
        external_node_path_namespaceObject["default"].join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
        external_node_path_namespaceObject["default"].join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
    ].some((d) => external_node_fs_namespaceObject["default"].existsSync(d));
    const hasRooTasks = [
        external_node_path_namespaceObject["default"].join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
        external_node_path_namespaceObject["default"].join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
    ].some((d) => external_node_fs_namespaceObject["default"].existsSync(d));
    const agParts = [];
    if (antigravityAppVer)
        agParts.push(`Antigravity.app ${antigravityAppVer}`);
    if (agyVer)
        agParts.push(`agy ${agyVer}`);
    if (kettuAppVer)
        agParts.push(`Kettu.app ${kettuAppVer}`);
    const wbParts = [];
    if (workbuddyAppVer)
        wbParts.push(`WorkBuddy AI.app ${workbuddyAppVer}`);
    if (workbuddyCliVer)
        wbParts.push(`Code CLI ${workbuddyCliVer}`);
    const ocParts = [];
    if (opencodeAppVer)
        ocParts.push(`OpenCode.app ${opencodeAppVer}`);
    if (opencodeCliVer)
        ocParts.push(`opencode CLI ${opencodeCliVer}`);
    const clineParts = [];
    if (clineExtVer)
        clineParts.push(`Cline ${clineExtVer}`);
    if (rooExtVer)
        clineParts.push(`Roo Code ${rooExtVer}`);
    return [
        {
            id: 'claude-code',
            displayName: 'Claude Code',
            installed: Boolean(claudeVer || hasClaudeDir),
            detectedVersion: claudeVer,
            detectedStorage: hasClaudeDir,
            subModesDetected: { 'claude-code-cli': Boolean(claudeVer || hasClaudeDir) },
            hookSupported: true,
            requiresLocalCollector: true,
            notes: claudeVer ? '支持 Stop 轻量信号钩子与本地 JSONL 增量扫描' : '未探测到 claude CLI',
        },
        {
            id: 'codex',
            displayName: 'Codex',
            installed: Boolean(codexVer || hasCodexDir),
            detectedVersion: codexVer,
            detectedStorage: hasCodexDir,
            subModesDetected: { 'codex-cli-logs': hasCodexDir, 'codex-app-server': Boolean(codexVer) },
            hookSupported: true,
            requiresLocalCollector: true,
            notes: codexVer ? '支持本地 sessions JSONL 增量扫描、Stop 钩子及 App Server 事件信号' : '未探测到 codex CLI',
        },
        {
            id: 'antigravity',
            displayName: 'Antigravity / Kettu',
            installed: agParts.length > 0 || hasAntigravityAppDir || hasKettuCliDir,
            detectedVersion: agParts.length > 0 ? agParts.join(' · ') : null,
            detectedStorage: hasAntigravityAppDir || hasKettuCliDir,
            subModesDetected: {
                'antigravity-app': Boolean(antigravityAppVer || hasAntigravityAppDir),
                'antigravity-kettu-cli': Boolean(agyVer || kettuAppVer || hasKettuCliDir),
            },
            hookSupported: true,
            requiresLocalCollector: true,
            notes: '支持 hooks.json (Stop / PostInvocation) 信号与 transcript.jsonl 只读扫描（自动跳过 transcript_full.jsonl）',
        },
        {
            id: 'workbuddy',
            displayName: 'WorkBuddy',
            installed: wbParts.length > 0 || hasWorkbuddyDesktopDir || hasWorkbuddyCliDir,
            detectedVersion: wbParts.length > 0 ? wbParts.join(' · ') : null,
            detectedStorage: hasWorkbuddyDesktopDir || hasWorkbuddyCliDir,
            subModesDetected: {
                'workbuddy-desktop': Boolean(workbuddyAppVer || hasWorkbuddyDesktopDir),
                'workbuddy-code-cli': Boolean(workbuddyCliVer || hasWorkbuddyCliDir),
            },
            hookSupported: Boolean(workbuddyCliVer),
            requiresLocalCollector: true,
            notes: workbuddyCliVer
                ? '已探测到 Code CLI（支持 Stop 钩子）与桌面日志'
                : '本机仅安装 WorkBuddy AI 个人桌面版（无公开 CLI Stop 钩子），由统一本地采集进程增量扫描 JSONL',
        },
        {
            id: 'gemini-cli',
            displayName: 'Gemini CLI',
            installed: Boolean(geminiVer || hasGeminiDir),
            detectedVersion: geminiVer,
            detectedStorage: hasGeminiDir,
            subModesDetected: { 'gemini-cli': Boolean(geminiVer || hasGeminiDir) },
            hookSupported: true,
            requiresLocalCollector: true,
            notes: geminiVer ? '支持 AfterAgent 钩子与 session-*.json 扫描' : '本机未安装 Gemini CLI（原型仅以 fixture 验证）',
        },
        {
            id: 'opencode',
            displayName: 'OpenCode',
            installed: ocParts.length > 0 || hasOpencodeSqlite || hasOpencodeLegacy,
            detectedVersion: ocParts.length > 0 ? ocParts.join(' · ') : null,
            detectedStorage: hasOpencodeSqlite || hasOpencodeLegacy,
            subModesDetected: {
                'opencode-sqlite': hasOpencodeSqlite,
                'opencode-legacy-json': hasOpencodeLegacy,
            },
            hookSupported: true,
            requiresLocalCollector: true,
            notes: hasOpencodeSqlite
                ? '已探测新版 opencode.db（只读 SQLite 解析 + 可选插件 session.idle 信号）'
                : hasOpencodeLegacy
                    ? '已探测历史 storage/message JSON 目录'
                    : '未探测到 OpenCode 日志',
        },
        {
            id: 'cline',
            displayName: 'Cline / Roo Code',
            installed: clineParts.length > 0 || hasClineTasks || hasRooTasks,
            detectedVersion: clineParts.length > 0 ? clineParts.join(' · ') : null,
            detectedStorage: hasClineTasks || hasRooTasks,
            subModesDetected: {
                'cline-extension': Boolean(clineExtVer || hasClineTasks),
                'roo-code-extension': Boolean(rooExtVer || hasRooTasks),
            },
            hookSupported: false,
            requiresLocalCollector: true,
            notes: clineParts.length > 0
                ? '已探测扩展，支持任务日志回退扫描与可选 TaskComplete 信号'
                : '本机 VS Code/Cursor 未安装 Cline 或 Roo Code 扩展（原型仅以 fixture 验证）',
        },
    ];
}
function isProtectedUserGlobalDir(targetDir, home = external_node_os_namespaceObject["default"].homedir()) {
    const resolved = external_node_path_namespaceObject["default"].resolve(targetDir);
    const protectedRoots = [
        external_node_path_namespaceObject["default"].join(home, '.claude'),
        external_node_path_namespaceObject["default"].join(home, '.codex'),
        external_node_path_namespaceObject["default"].join(home, '.gemini'),
        external_node_path_namespaceObject["default"].join(home, '.codebuddy'),
        external_node_path_namespaceObject["default"].join(home, '.workbuddy-ai'),
        external_node_path_namespaceObject["default"].join(home, '.opencode'),
        external_node_path_namespaceObject["default"].join(home, '.config', 'opencode'),
        external_node_path_namespaceObject["default"].join(home, 'Library', 'Application Support', 'Code'),
        external_node_path_namespaceObject["default"].join(home, 'Library', 'Application Support', 'Cursor'),
    ].map((p) => external_node_path_namespaceObject["default"].resolve(p));
    return (resolved === external_node_path_namespaceObject["default"].resolve(home) ||
        protectedRoots.some((root) => resolved === root || resolved.startsWith(`${root}${external_node_path_namespaceObject["default"].sep}`)));
}
/**
 * 仅向显式隔离目录生成七类 Harness 的信号型配置模板（绝不修改用户正在使用的全局宿主配置）。
 * 所有钩子/插件均严格遵循：仅发本地信号、零网络阻塞、零提示词注入、零模型调用。
 */
function generateIsolatedHarnessConfigs(options) {
    const { sandboxDir, signalCommandPrefix, harnessHomeDir } = options;
    if (!sandboxDir || !sandboxDir.trim()) {
        throw new Error('sandboxDir 不能为空');
    }
    if (isProtectedUserGlobalDir(sandboxDir, options.homeDirForGuard)) {
        throw new Error('安全拦截：原型阶段禁止向用户真实全局宿主配置目录写入文件，请指定独立隔离目录');
    }
    external_node_fs_namespaceObject["default"].mkdirSync(sandboxDir, { recursive: true });
    const root = external_node_fs_namespaceObject["default"].realpathSync(sandboxDir);
    if (isProtectedUserGlobalDir(root, options.homeDirForGuard)) {
        throw new Error('安全拦截：隔离目录指向真实全局配置目录');
    }
    const envPrefix = `LINGYU_HARNESS_HOME=${JSON.stringify(external_node_path_namespaceObject["default"].resolve(harnessHomeDir))}`;
    const mkSignalCmd = (harness, event) => `${envPrefix} ${signalCommandPrefix} signal --harness ${harness} --event ${event}`;
    const written = [];
    const writeArtifact = (harness, subMode, relativePath, triggerEvent, note, content) => {
        const abs = external_node_path_namespaceObject["default"].join(root, relativePath);
        let dir = root;
        for (const segment of external_node_path_namespaceObject["default"].dirname(relativePath).split(external_node_path_namespaceObject["default"].sep)) {
            dir = external_node_path_namespaceObject["default"].join(dir, segment);
            external_node_fs_namespaceObject["default"].mkdirSync(dir, { recursive: true });
            if (external_node_fs_namespaceObject["default"].realpathSync(dir) !== dir) {
                throw new Error('安全拦截：配置模板目录不能通过符号链接写入');
            }
        }
        const flags = external_node_fs_namespaceObject["default"].constants.O_CREAT | external_node_fs_namespaceObject["default"].constants.O_WRONLY |
            external_node_fs_namespaceObject["default"].constants.O_TRUNC | external_node_fs_namespaceObject["default"].constants.O_NOFOLLOW;
        const fd = external_node_fs_namespaceObject["default"].openSync(abs, flags, 0o600);
        try {
            external_node_fs_namespaceObject["default"].writeFileSync(fd, content, 'utf8');
        }
        finally {
            external_node_fs_namespaceObject["default"].closeSync(fd);
        }
        written.push({ harness, subMode, relativePath, absolutePath: abs, triggerEvent, note });
    };
    // 1. Claude Code Stop hook
    writeArtifact('claude-code', 'claude-code-cli', 'claude-code/.claude/settings.json', 'Stop', 'Claude Code Stop 信号钩子（仅写信号队列，stdout 输出 {}，退出 0，不阻塞网络）', JSON.stringify({
        hooks: {
            Stop: [
                {
                    matcher: '',
                    hooks: [
                        {
                            type: 'command',
                            command: mkSignalCmd('claude-code', 'Stop'),
                            timeout: 5,
                        },
                    ],
                },
            ],
        },
    }, null, 2) + '\n');
    // 2. Codex CLI Stop hook (config.toml fragment; log-watch & app-server also supported)
    writeArtifact('codex', 'codex-cli-logs', 'codex/.codex/config.toml', 'Stop', 'Codex CLI Stop 信号钩子片段（需信任钩子；未启用时亦可由统一本地采集进程直接扫 ~/.codex/sessions 或接收 app-server 事件）', [
        '# Lingyu isolated prototype Codex hook config (signal-only, non-blocking)',
        '[features]',
        'hooks = true',
        '',
        '[[hooks.Stop]]',
        'matcher = ".*"',
        '[[hooks.Stop.hooks]]',
        'type = "command"',
        `command = ${JSON.stringify(mkSignalCmd('codex', 'Stop'))}`,
        'timeout = 5',
        '',
    ].join('\n'));
    // 3. Antigravity / Kettu hooks.json (Stop + optional PostInvocation, strict protojson {})
    writeArtifact('antigravity', 'antigravity-app+kettu-cli', 'antigravity/.agents/hooks.json', 'Stop / PostInvocation', 'Antigravity 与 Kettu/agy 统一 hooks.json（仅输出 {}，不注入 injectSteps、不 force_continue）', JSON.stringify({
        'lingyu-usage-signal': {
            enabled: true,
            PostInvocation: [
                {
                    type: 'command',
                    command: mkSignalCmd('antigravity', 'PostInvocation'),
                    timeout: 5,
                },
            ],
            Stop: [
                {
                    type: 'command',
                    command: mkSignalCmd('antigravity', 'Stop'),
                    timeout: 5,
                },
            ],
        },
    }, null, 2) + '\n');
    // 4. WorkBuddy Code CLI Stop hook (explicitly noting desktop app uses collector polling)
    writeArtifact('workbuddy', 'workbuddy-code-cli', 'workbuddy/.codebuddy/settings.json', 'Stop (仅 Code CLI；个人桌面版走统一采集器增量扫描)', 'WorkBuddy / CodeBuddy Code CLI Stop 钩子；WorkBuddy AI 个人桌面版无公开 CLI Stop 钩子，需统一本地采集进程增量扫描 JSONL', JSON.stringify({
        hooks: {
            Stop: [
                {
                    matcher: '',
                    hooks: [
                        {
                            type: 'command',
                            command: mkSignalCmd('workbuddy', 'Stop'),
                            timeout: 5,
                        },
                    ],
                },
            ],
        },
    }, null, 2) + '\n');
    // 5. Gemini CLI AfterAgent hook
    writeArtifact('gemini-cli', 'gemini-cli', 'gemini-cli/.gemini/settings.json', 'AfterAgent', 'Gemini CLI AfterAgent 回合结束钩子（stdout 输出 {}，退出 0，绝不返回 exit 2 触发重试）', JSON.stringify({
        hooks: {
            AfterAgent: [
                {
                    matcher: '*',
                    sequential: false,
                    hooks: [
                        {
                            name: 'lingyu-usage-signal',
                            type: 'command',
                            command: mkSignalCmd('gemini-cli', 'AfterAgent'),
                            timeout: 5000,
                            description: 'Signal local Lingyu collector after turn completion (non-blocking, zero model call).',
                        },
                    ],
                },
            ],
        },
    }, null, 2) + '\n');
    // 6. OpenCode lightweight signal-only plugin
    writeArtifact('opencode', 'opencode-sqlite+plugin', 'opencode/.opencode/plugins/lingyu-signal.js', 'session.idle', 'OpenCode 轻量信号插件（仅监听 session.idle 写本地信号文件，不阻塞关键路径；权威统计走只读 SQLite opencode.db）', [
        "import fs from 'node:fs';",
        "import path from 'node:path';",
        '',
        `const HARNESS_HOME = ${JSON.stringify(external_node_path_namespaceObject["default"].resolve(harnessHomeDir))};`,
        '',
        'export const LingyuSignalPlugin = async () => ({',
        '  event: async ({ event }) => {',
        "    if (!event || (event.type !== 'session.idle' && event.type !== 'message.updated')) return;",
        '    try {',
        '      fs.mkdirSync(HARNESS_HOME, { recursive: true, mode: 0o700 });',
        "      const line = JSON.stringify({ harness: 'opencode', event: event.type, receivedAt: new Date().toISOString() }) + '\\n';",
        "      fs.appendFileSync(path.join(HARNESS_HOME, 'signals.ndjson'), line, { encoding: 'utf8', mode: 0o600 });",
        '    } catch {',
        '      // Never disrupt host critical path',
        '    }',
        '  },',
        '});',
        '',
    ].join('\n'));
    // 7. Cline TaskComplete. Roo Code uses the task log scanner.
    for (const variant of [
        { subMode: 'cline-extension', rel: 'cline/cline-hooks/TaskComplete' },
    ]) {
        writeArtifact('cline', variant.subMode, variant.rel, 'TaskComplete (optional; fallback: ui_messages.json scan)', `${variant.subMode} 可选 TaskComplete 信号脚本；无钩子时由统一本地采集进程增量扫描任务日志`, [
            '#!/usr/bin/env sh',
            `${mkSignalCmd('cline', 'TaskComplete')} >/dev/null 2>&1 || true`,
            'printf "{}\\n"',
            'exit 0',
            '',
        ].join('\n'));
        try {
            external_node_fs_namespaceObject["default"].chmodSync(external_node_path_namespaceObject["default"].join(root, variant.rel), 0o755);
        }
        catch {
            // ignore chmod errors on unsupported fs
        }
    }
    return written;
}

;// external "node:crypto"
var external_node_crypto_x = (y) => {
	var x = {}; __webpack_require__.d(x, y); return x
}
var external_node_crypto_y = (x) => (() => (x))
const external_node_crypto_namespaceObject = external_node_crypto_x({ ["default"]: () => (__WEBPACK_EXTERNAL_MODULE_node_crypto_803ecaf5__["default"]) });
;// external "node:module"
var external_node_module_x = (y) => {
	var x = {}; __webpack_require__.d(x, y); return x
}
var external_node_module_y = (x) => (() => (x))
const external_node_module_namespaceObject = external_node_module_x({ ["createRequire"]: () => (__WEBPACK_EXTERNAL_MODULE_node_module_abdfd1af__.createRequire) });
;// ../../../../../../../private/var/folders/vt/35n84mzd625_syvcl09ks_6c0000gn/T/lingyu-collector-build-8EKrvT/js/scanner.mjs






/**
 * 与星球码 / sync-script / 桌面端共享的稳定匿名设备指纹（仅对主机特征单向 SHA-256 截断 12 位，不含任何隐私明文）
 */
function computeStableMachineHash(opts) {
    const raw = [
        opts?.hostname ?? external_node_os_namespaceObject["default"].hostname(),
        opts?.homedir ?? external_node_os_namespaceObject["default"].homedir(),
        opts?.platform ?? external_node_os_namespaceObject["default"].platform(),
        opts?.arch ?? external_node_os_namespaceObject["default"].arch(),
    ].join('|');
    return external_node_crypto_namespaceObject["default"].createHash('sha256').update(raw).digest('hex').slice(0, 12);
}
/**
 * 同一机器在桌面采集、Harness 运行时与星球码入口共享的规范设备标识（machine:<12hex>）
 */
function scanner_computeStableMachineDeviceId(opts) {
    const explicit = process.env.LINGYU_DEVICE_ID?.trim();
    if (explicit) {
        const cleaned = explicit.replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 48);
        if (cleaned.length >= 4)
            return cleaned;
    }
    return `machine:${computeStableMachineHash(opts)}`;
}
const claudeFileCache = new Map();
const codexFileCache = new Map();
const antigravityFileCache = new Map();
const workbuddyFileCache = new Map();
const geminiFileCache = new Map();
const opencodeFileCache = new Map();
const opencodeSqliteCache = new Map();
const clineFileCache = new Map();
/** 清空增量扫描缓存（主要用于测试隔离或手动强制全量重扫） */
function clearScanCache() {
    claudeFileCache.clear();
    codexFileCache.clear();
    antigravityFileCache.clear();
    workbuddyFileCache.clear();
    geminiFileCache.clear();
    opencodeFileCache.clear();
    opencodeSqliteCache.clear();
    clineFileCache.clear();
}
/**
 * 读取可选非负数值：所有候选字段均缺失时严格返回 undefined，避免把缺字段误判为 0。
 */
function readOptionalNonNegNumber(...values) {
    for (const val of values) {
        if (val === undefined || val === null || val === '')
            continue;
        const n = Number(val);
        if (Number.isFinite(n) && n >= 0)
            return n;
    }
    return undefined;
}
const requireFromHere = (0,external_node_module_namespaceObject.createRequire)("file:///private/var/folders/vt/35n84mzd625_syvcl09ks_6c0000gn/T/lingyu-collector-build-8EKrvT/js/scanner.mjs");
let cachedSqliteModule;
function loadNodeSqliteSync() {
    if (cachedSqliteModule !== undefined)
        return cachedSqliteModule;
    try {
        const mod = requireFromHere('node:sqlite');
        cachedSqliteModule = mod && typeof mod.DatabaseSync === 'function' ? mod : null;
    }
    catch {
        cachedSqliteModule = null;
    }
    return cachedSqliteModule;
}
function collectFilesByPredicate(rootDir, cutoffMs, predicate, onError) {
    if (!rootDir || !external_node_fs_namespaceObject["default"].existsSync(rootDir))
        return [];
    const results = [];
    const stack = [rootDir];
    while (stack.length > 0) {
        const cur = stack.pop();
        let entries;
        try {
            entries = external_node_fs_namespaceObject["default"].readdirSync(cur, { withFileTypes: true });
        }
        catch {
            onError?.('dir');
            continue;
        }
        for (const ent of entries) {
            const full = external_node_path_namespaceObject["default"].join(cur, ent.name);
            if (ent.isDirectory()) {
                stack.push(full);
            }
            else if (ent.isFile() && predicate(ent.name, full)) {
                try {
                    const st = external_node_fs_namespaceObject["default"].statSync(full);
                    if (st.mtimeMs >= cutoffMs) {
                        results.push({ filePath: full, mtimeMs: st.mtimeMs, size: st.size });
                    }
                }
                catch {
                    onError?.('file');
                }
            }
        }
    }
    return results;
}
function toTimestampInfo(raw, fallbackMs) {
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
        const ms = raw < 1e12 ? raw * 1000 : raw;
        return { ts: new Date(ms).toISOString(), ms };
    }
    if (typeof raw === 'string' && raw.trim()) {
        const ms = Date.parse(raw);
        if (Number.isFinite(ms))
            return { ts: new Date(ms).toISOString(), ms };
    }
    if (Number.isFinite(fallbackMs) && fallbackMs > 0) {
        return { ts: new Date(fallbackMs).toISOString(), ms: fallbackMs };
    }
    return null;
}
function parseClaudeFileForCache(meta) {
    const anonymousEntries = [];
    const localByMsgId = new Map();
    let parseErrors = 0;
    let content;
    try {
        content = external_node_fs_namespaceObject["default"].readFileSync(meta.filePath, 'utf8');
    }
    catch {
        return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, anonymousEntries: [], byMsgId: [] };
    }
    for (const line of content.split('\n')) {
        if (!line || !line.includes('usage'))
            continue;
        let obj;
        try {
            obj = JSON.parse(line);
        }
        catch {
            parseErrors += 1;
            continue;
        }
        const ts = typeof obj.timestamp === 'string' ? obj.timestamp : null;
        if (!ts)
            continue;
        const ms = Date.parse(ts);
        if (!Number.isFinite(ms))
            continue;
        const msg = obj.message;
        const usage = (msg?.usage ?? obj.usage);
        if (!usage || typeof usage !== 'object')
            continue;
        const model = typeof msg?.model === 'string'
            ? msg.model
            : typeof obj.model === 'string'
                ? obj.model
                : undefined;
        const cacheReadOpt = readOptionalNonNegNumber(usage.cache_read_input_tokens);
        const entry = {
            timestamp: ts,
            source: 'claude_code',
            model,
            inputTokens: Number(usage.input_tokens ?? 0) || 0,
            outputTokens: Number(usage.output_tokens ?? 0) || 0,
            cacheCreationTokens: Number(usage.cache_creation_input_tokens ?? 0) || 0,
            // 严格排除 cache_read_input_tokens（仅保留用于看板诊断；缺字段保持 undefined）
            ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
        };
        const msgId = typeof msg?.id === 'string' ? msg.id : null;
        const reqId = typeof obj.requestId === 'string' ? obj.requestId : null;
        const dedupKey = msgId ? `msg:${msgId}` : reqId ? `req:${reqId}` : null;
        if (dedupKey) {
            const prev = localByMsgId.get(dedupKey);
            const prevSum = (prev?.entry.inputTokens ?? 0) + (prev?.entry.outputTokens ?? 0) + (prev?.entry.cacheCreationTokens ?? 0);
            const curSum = (entry.inputTokens ?? 0) + (entry.outputTokens ?? 0) + (entry.cacheCreationTokens ?? 0);
            if (!prev || curSum >= prevSum)
                localByMsgId.set(dedupKey, { ms, entry });
        }
        else {
            anonymousEntries.push({ ms, entry });
        }
    }
    return {
        mtimeMs: meta.mtimeMs,
        size: meta.size,
        readErrors: 0,
        parseErrors,
        anonymousEntries,
        byMsgId: Array.from(localByMsgId.entries()).map(([key, v]) => ({ key, ms: v.ms, entry: v.entry })),
    };
}
function parseCodexFileForCache(meta) {
    const out = [];
    let parseErrors = 0;
    let content;
    try {
        content = external_node_fs_namespaceObject["default"].readFileSync(meta.filePath, 'utf8');
    }
    catch {
        return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, entries: [] };
    }
    // P1-1：跟踪上一条 total_token_usage，过滤 Codex 重复广播的相同 token_count 事件
    let prevTotal = null;
    let currentModel;
    for (const line of content.split('\n')) {
        if (!line)
            continue;
        if (!line.includes('token') && !line.includes('usage') && !line.includes('model'))
            continue;
        let obj;
        try {
            obj = JSON.parse(line);
        }
        catch {
            parseErrors += 1;
            continue;
        }
        const payload = obj.payload;
        const info = payload?.info;
        const candidateModel = (typeof info?.model === 'string' && info.model) ||
            (typeof payload?.model === 'string' && payload.model) ||
            (typeof obj.model === 'string' && obj.model) ||
            undefined;
        if (candidateModel)
            currentModel = candidateModel;
        const ts = typeof obj.timestamp === 'string' ? obj.timestamp : null;
        if (!ts)
            continue;
        const ms = Date.parse(ts);
        if (!Number.isFinite(ms))
            continue;
        const totalUsage = info?.total_token_usage;
        const lastUsage = (info?.last_token_usage ?? payload?.usage ?? obj.usage);
        if (totalUsage && typeof totalUsage === 'object') {
            const hasCachedField = readOptionalNonNegNumber(totalUsage.cached_input_tokens, totalUsage.cache_read_input_tokens) !== undefined;
            const curTotal = {
                input: Number(totalUsage.input_tokens ?? 0) || 0,
                cached: Number(totalUsage.cached_input_tokens ?? totalUsage.cache_read_input_tokens ?? 0) || 0,
                output: Number(totalUsage.output_tokens ?? 0) || 0,
                total: Number(totalUsage.total_tokens ?? 0) || 0,
            };
            if (prevTotal &&
                curTotal.input === prevTotal.input &&
                curTotal.cached === prevTotal.cached &&
                curTotal.output === prevTotal.output &&
                curTotal.total === prevTotal.total) {
                continue;
            }
            let rawInput;
            let cachedInput;
            let output;
            if (prevTotal &&
                curTotal.input >= prevTotal.input &&
                curTotal.cached >= prevTotal.cached &&
                curTotal.output >= prevTotal.output) {
                rawInput = curTotal.input - prevTotal.input;
                cachedInput = hasCachedField ? curTotal.cached - prevTotal.cached : undefined;
                output = curTotal.output - prevTotal.output;
            }
            else if (lastUsage && typeof lastUsage === 'object') {
                rawInput = Number(lastUsage.input_tokens ?? 0) || 0;
                cachedInput = readOptionalNonNegNumber(lastUsage.cached_input_tokens, lastUsage.cache_read_input_tokens);
                output = Number(lastUsage.output_tokens ?? 0) || 0;
            }
            else {
                rawInput = curTotal.input;
                cachedInput = hasCachedField ? curTotal.cached : undefined;
                output = curTotal.output;
            }
            prevTotal = curTotal;
            const effectiveInput = Math.max(0, rawInput - (cachedInput ?? 0));
            if (effectiveInput + output <= 0 && (cachedInput ?? 0) <= 0)
                continue;
            out.push({
                ms,
                entry: {
                    timestamp: ts,
                    source: 'codex',
                    model: currentModel,
                    inputTokens: effectiveInput,
                    outputTokens: output,
                    ...(cachedInput !== undefined ? { cacheReadTokens: cachedInput } : {}),
                },
            });
            continue;
        }
        if (!lastUsage || typeof lastUsage !== 'object')
            continue;
        const rawInput = Number(lastUsage.input_tokens ?? 0) || 0;
        const cachedInput = readOptionalNonNegNumber(lastUsage.cached_input_tokens, lastUsage.cache_read_input_tokens);
        const effectiveInput = Math.max(0, rawInput - (cachedInput ?? 0));
        const output = Number(lastUsage.output_tokens ?? 0) || 0;
        if (effectiveInput + output <= 0 && (cachedInput ?? 0) <= 0)
            continue;
        out.push({
            ms,
            entry: {
                timestamp: ts,
                source: 'codex',
                model: currentModel,
                inputTokens: effectiveInput,
                outputTokens: output,
                ...(cachedInput !== undefined ? { cacheReadTokens: cachedInput } : {}),
            },
        });
    }
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors, entries: out };
}
/**
 * 解析 Gemini CLI 本地会话 JSON（~/.gemini/tmp/<hash>/chats/session-*.json 等）
 * 仅提取时间戳、模型名与 token 数值，绝不读取对话文本。
 */
function parseGeminiFileForCache(meta) {
    const out = [];
    let text;
    try {
        text = external_node_fs_namespaceObject["default"].readFileSync(meta.filePath, 'utf8');
    }
    catch {
        return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, entries: [] };
    }
    let raw;
    try {
        raw = JSON.parse(text);
    }
    catch {
        return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors: 1, entries: [] };
    }
    const rootObj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
    const fallbackModel = typeof rootObj?.model === 'string' ? rootObj.model : undefined;
    const messages = Array.isArray(raw)
        ? raw
        : Array.isArray(rootObj?.messages)
            ? rootObj.messages
            : Array.isArray(rootObj?.history)
                ? rootObj.history
                : rootObj && (rootObj.tokens || rootObj.usageMetadata)
                    ? [rootObj]
                    : [];
    const seenIds = new Set();
    for (const item of messages) {
        if (!item || typeof item !== 'object')
            continue;
        const rec = item;
        if (typeof rec.id === 'string' && rec.id) {
            if (seenIds.has(rec.id))
                continue;
            seenIds.add(rec.id);
        }
        const tokensObj = (rec.tokens ?? rec.usageMetadata ?? rec.usage);
        if (!tokensObj || typeof tokensObj !== 'object')
            continue;
        const rawInput = Number(tokensObj.input ?? tokensObj.promptTokenCount ?? tokensObj.input_tokens ?? 0) || 0;
        const cachedOpt = readOptionalNonNegNumber(tokensObj.cached, tokensObj.cachedContentTokenCount, tokensObj.cache_read_input_tokens);
        const rawOut = Number(tokensObj.output ?? tokensObj.candidatesTokenCount ?? tokensObj.output_tokens ?? 0) || 0;
        const thoughts = Number(tokensObj.thoughts ?? tokensObj.thoughtsTokenCount ?? 0) || 0;
        const toolTok = Number(tokensObj.tool ?? tokensObj.toolUsePromptTokenCount ?? 0) || 0;
        const effectiveInput = Math.max(0, rawInput - (cachedOpt ?? 0));
        const effectiveOutput = Math.max(0, rawOut + thoughts + toolTok);
        if (effectiveInput + effectiveOutput <= 0 && (cachedOpt ?? 0) <= 0)
            continue;
        const tsInfo = toTimestampInfo(rec.timestamp ?? rec.createdAt ?? rootObj?.lastUpdated ?? rootObj?.startTime, meta.mtimeMs);
        if (!tsInfo)
            continue;
        const model = typeof rec.model === 'string' ? rec.model : fallbackModel;
        out.push({
            ms: tsInfo.ms,
            entry: {
                timestamp: tsInfo.ts,
                source: 'gemini_cli',
                model,
                inputTokens: effectiveInput,
                outputTokens: effectiveOutput,
                ...(cachedOpt !== undefined ? { cacheReadTokens: cachedOpt } : {}),
            },
        });
    }
    return { mtimeMs: meta.mtimeMs, size: meta.size, entries: out };
}
/**
 * 解析单条 OpenCode 消息对象（兼容历史 JSON 文件与新版 opencode.db SQLite message.data）。
 * 仅提取消息 ID、时间戳、modelID 与 tokens 数值，绝不读取消息正文或文件路径。
 */
function parseOpenCodeMessageRecord(rec, fallbackId, fallbackMs) {
    const tokensObj = (rec.tokens ?? rec.usage);
    if (!tokensObj || typeof tokensObj !== 'object')
        return null;
    const cacheObj = tokensObj.cache;
    const input = Number(tokensObj.input ?? tokensObj.input_tokens ?? 0) || 0;
    const output = Number(tokensObj.output ?? tokensObj.output_tokens ?? 0) || 0;
    const reasoning = Number(tokensObj.reasoning ?? tokensObj.reasoning_tokens ?? 0) || 0;
    const cacheWrite = Number(cacheObj?.write ?? tokensObj.cacheWrite ?? tokensObj.cache_creation_input_tokens ?? 0) || 0;
    const cacheReadOpt = readOptionalNonNegNumber(cacheObj?.read, tokensObj.cacheRead, tokensObj.cache_read_input_tokens);
    if (input + output + reasoning + cacheWrite <= 0 && (cacheReadOpt ?? 0) <= 0)
        return null;
    const timeObj = rec.time;
    const tsInfo = toTimestampInfo(timeObj?.completed ?? timeObj?.created ?? rec.timestamp ?? rec.createdAt, fallbackMs);
    if (!tsInfo)
        return null;
    const model = typeof rec.modelID === 'string'
        ? rec.modelID
        : typeof rec.model === 'string'
            ? rec.model
            : undefined;
    const msgId = typeof rec.id === 'string' && rec.id.trim()
        ? rec.id.trim()
        : fallbackId && fallbackId.trim()
            ? fallbackId.trim()
            : null;
    return {
        key: msgId ? `oc:${msgId}` : null,
        ms: tsInfo.ms,
        entry: {
            timestamp: tsInfo.ts,
            source: 'opencode',
            ...(msgId ? { entryId: `oc:${msgId}` } : {}),
            model,
            inputTokens: input,
            outputTokens: output + reasoning,
            cacheCreationTokens: cacheWrite,
            ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
        },
    };
}
/**
 * 解析 OpenCode 本地消息 JSON（~/.local/share/opencode/storage/message/<session>/<msg>.json）
 * 仅提取时间戳、modelID 与 tokens，绝不读取消息正文。
 */
function parseOpenCodeFileForCache(meta) {
    const anonymousEntries = [];
    const localByKey = new Map();
    let text;
    try {
        text = external_node_fs_namespaceObject["default"].readFileSync(meta.filePath, 'utf8');
    }
    catch {
        return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, anonymousEntries: [], byKey: [] };
    }
    let raw;
    try {
        raw = JSON.parse(text);
    }
    catch {
        return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors: 1, anonymousEntries: [], byKey: [] };
    }
    const items = Array.isArray(raw)
        ? raw
        : raw && typeof raw === 'object'
            ? Array.isArray(raw.messages)
                ? raw.messages
                : [raw]
            : [];
    const fileBaseId = external_node_path_namespaceObject["default"].basename(meta.filePath, '.json');
    for (const item of items) {
        if (!item || typeof item !== 'object')
            continue;
        const parsed = parseOpenCodeMessageRecord(item, items.length === 1 ? fileBaseId : null, meta.mtimeMs);
        if (!parsed)
            continue;
        if (parsed.key) {
            const prev = localByKey.get(parsed.key);
            const prevSum = (prev?.entry.inputTokens ?? 0) + (prev?.entry.outputTokens ?? 0) + (prev?.entry.cacheCreationTokens ?? 0);
            const curSum = (parsed.entry.inputTokens ?? 0) + (parsed.entry.outputTokens ?? 0) + (parsed.entry.cacheCreationTokens ?? 0);
            if (!prev || curSum >= prevSum)
                localByKey.set(parsed.key, { ms: parsed.ms, entry: parsed.entry });
        }
        else {
            anonymousEntries.push({ ms: parsed.ms, entry: parsed.entry });
        }
    }
    return {
        mtimeMs: meta.mtimeMs,
        size: meta.size,
        anonymousEntries,
        byKey: Array.from(localByKey.entries()).map(([key, v]) => ({ key, ms: v.ms, entry: v.entry })),
    };
}
/**
 * 严格只读解析新版 OpenCode SQLite（~/.local/share/opencode/opencode.db -> message 表）。
 * 绝不写入、绝不尝试绕过加密或私有受限存储；若运行环境不支持 node:sqlite 或库不可读则静默降级。
 */
function parseOpenCodeSqliteForCache(dbPath, cutoffMs) {
    if (!dbPath || !external_node_fs_namespaceObject["default"].existsSync(dbPath))
        return null;
    let dbStat;
    try {
        dbStat = external_node_fs_namespaceObject["default"].statSync(dbPath);
        if (!dbStat.isFile())
            return null;
    }
    catch {
        return {
            cached: { fingerprint: '', cutoffBucketMs: 0, rowsScanned: 0, anonymousEntries: [], byKey: [] },
            cacheHit: false,
            sqliteError: true,
        };
    }
    let walSig = 'nowal';
    try {
        const walStat = external_node_fs_namespaceObject["default"].statSync(`${dbPath}-wal`);
        walSig = `${walStat.mtimeMs}:${walStat.size}`;
    }
    catch {
        // ignore missing wal
    }
    const fingerprint = `${dbStat.mtimeMs}:${dbStat.size}:${walSig}`;
    // 按小时对齐 cutoff 缓存键，避免每毫秒都令 SQLite 查询缓存失效
    const cutoffBucketMs = Math.floor(cutoffMs / 3_600_000) * 3_600_000;
    const prev = opencodeSqliteCache.get(dbPath);
    if (prev && prev.fingerprint === fingerprint && prev.cutoffBucketMs <= cutoffBucketMs) {
        return { cached: prev, cacheHit: true };
    }
    const sqlite = loadNodeSqliteSync();
    if (!sqlite) {
        return {
            cached: { fingerprint, cutoffBucketMs, rowsScanned: 0, anonymousEntries: [], byKey: [] },
            cacheHit: false,
            sqliteUnavailable: true,
        };
    }
    const anonymousEntries = [];
    const byKey = new Map();
    let rowsScanned = 0;
    let parseErrors = 0;
    let db = null;
    try {
        db = new sqlite.DatabaseSync(dbPath, { readOnly: true });
        // 兼容毫秒与秒两种时间戳存储
        const cutoffSec = Math.floor(cutoffBucketMs / 1000);
        const rows = db
            .prepare(`SELECT id, time_created, time_updated, data
         FROM message
         WHERE (time_updated >= ? OR time_created >= ? OR (time_updated < 1000000000000 AND time_updated >= ?))
           AND data LIKE '%tokens%'`)
            .all(cutoffBucketMs, cutoffBucketMs, cutoffSec);
        rowsScanned = rows.length;
        for (const row of rows) {
            const dataStr = typeof row.data === 'string' ? row.data : null;
            if (!dataStr)
                continue;
            let parsedData;
            try {
                parsedData = JSON.parse(dataStr);
            }
            catch {
                parseErrors += 1;
                continue;
            }
            const fallbackRawTs = row.time_updated ?? row.time_created;
            const fallbackInfo = toTimestampInfo(fallbackRawTs, dbStat.mtimeMs);
            const fallbackMs = fallbackInfo?.ms ?? dbStat.mtimeMs;
            const rowId = typeof row.id === 'string' ? row.id : null;
            const parsed = parseOpenCodeMessageRecord(parsedData, rowId, fallbackMs);
            if (!parsed)
                continue;
            if (parsed.key) {
                const cur = byKey.get(parsed.key);
                const prevSum = (cur?.entry.inputTokens ?? 0) + (cur?.entry.outputTokens ?? 0) + (cur?.entry.cacheCreationTokens ?? 0);
                const curSum = (parsed.entry.inputTokens ?? 0) + (parsed.entry.outputTokens ?? 0) + (parsed.entry.cacheCreationTokens ?? 0);
                if (!cur || curSum >= prevSum)
                    byKey.set(parsed.key, { ms: parsed.ms, entry: parsed.entry });
            }
            else {
                anonymousEntries.push({ ms: parsed.ms, entry: parsed.entry });
            }
        }
    }
    catch {
        return {
            cached: { fingerprint, cutoffBucketMs, rowsScanned: 0, parseErrors, anonymousEntries: [], byKey: [] },
            cacheHit: false,
            sqliteError: true,
        };
    }
    finally {
        try {
            db?.close();
        }
        catch {
            // ignore close error
        }
    }
    const cached = {
        fingerprint,
        cutoffBucketMs,
        rowsScanned,
        parseErrors,
        anonymousEntries,
        byKey: Array.from(byKey.entries()).map(([key, v]) => ({ key, ms: v.ms, entry: v.entry })),
    };
    opencodeSqliteCache.set(dbPath, cached);
    return { cached, cacheHit: false };
}
/**
 * 解析 Cline / Roo Code 任务文件（ui_messages.json 或 api_conversation_history.json）
 * 仅提取 api_req_started / usage 数值字段，绝不读取提示词与代码。
 */
function parseClineFileForCache(meta) {
    const out = [];
    let text;
    try {
        text = external_node_fs_namespaceObject["default"].readFileSync(meta.filePath, 'utf8');
    }
    catch {
        return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, entries: [] };
    }
    let raw;
    try {
        raw = JSON.parse(text);
    }
    catch {
        return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors: 1, entries: [] };
    }
    if (!Array.isArray(raw)) {
        return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors: 0, entries: [] };
    }
    const baseName = external_node_path_namespaceObject["default"].basename(meta.filePath);
    if (baseName === 'ui_messages.json') {
        for (const item of raw) {
            if (!item || typeof item !== 'object')
                continue;
            const rec = item;
            if (rec.say !== 'api_req_started')
                continue;
            let payload = null;
            if (typeof rec.text === 'string' && rec.text.trim().startsWith('{')) {
                try {
                    payload = JSON.parse(rec.text);
                }
                catch {
                    payload = null;
                }
            }
            else if (rec.text && typeof rec.text === 'object') {
                payload = rec.text;
            }
            if (!payload)
                continue;
            const input = Number(payload.tokensIn ?? payload.inputTokens ?? payload.input_tokens ?? 0) || 0;
            const output = Number(payload.tokensOut ?? payload.outputTokens ?? payload.output_tokens ?? 0) || 0;
            const cacheWrite = Number(payload.cacheWrites ?? payload.cacheCreationTokens ?? payload.cache_creation_input_tokens ?? 0) || 0;
            const cacheReadOpt = readOptionalNonNegNumber(payload.cacheReads, payload.cacheReadTokens, payload.cache_read_input_tokens);
            if (input + output + cacheWrite <= 0 && (cacheReadOpt ?? 0) <= 0)
                continue;
            const tsInfo = toTimestampInfo(rec.ts ?? rec.timestamp, meta.mtimeMs);
            if (!tsInfo)
                continue;
            const model = typeof payload.model === 'string'
                ? payload.model
                : typeof payload.apiModelId === 'string'
                    ? payload.apiModelId
                    : undefined;
            out.push({
                ms: tsInfo.ms,
                entry: {
                    timestamp: tsInfo.ts,
                    source: 'cline',
                    model,
                    inputTokens: input,
                    outputTokens: output,
                    cacheCreationTokens: cacheWrite,
                    ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
                },
            });
        }
    }
    else {
        // api_conversation_history.json 兜底解析
        for (const item of raw) {
            if (!item || typeof item !== 'object')
                continue;
            const rec = item;
            const usage = rec.usage;
            if (!usage || typeof usage !== 'object')
                continue;
            const input = Number(usage.input_tokens ?? usage.inputTokens ?? 0) || 0;
            const output = Number(usage.output_tokens ?? usage.outputTokens ?? 0) || 0;
            const cacheWrite = Number(usage.cache_creation_input_tokens ?? usage.cacheWrites ?? 0) || 0;
            const cacheReadOpt = readOptionalNonNegNumber(usage.cache_read_input_tokens, usage.cacheReads);
            if (input + output + cacheWrite <= 0 && (cacheReadOpt ?? 0) <= 0)
                continue;
            const tsInfo = toTimestampInfo(rec.timestamp ?? rec.ts, meta.mtimeMs);
            if (!tsInfo)
                continue;
            out.push({
                ms: tsInfo.ms,
                entry: {
                    timestamp: tsInfo.ts,
                    source: 'cline',
                    model: typeof rec.model === 'string' ? rec.model : undefined,
                    inputTokens: input,
                    outputTokens: output,
                    cacheCreationTokens: cacheWrite,
                    ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
                },
            });
        }
    }
    return { mtimeMs: meta.mtimeMs, size: meta.size, entries: out };
}
/**
 * 解析 Antigravity / Kettu 本地对话日志（~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl 等）
 * 仅提取时间戳、模型名与 token 数值字段，绝不读取或透传对话内容；
 * 调用方严格仅传入 transcript.jsonl（跳过 transcript_full.jsonl）防止双重计数。
 */
function parseAntigravityFileForCache(meta) {
    const out = [];
    let parseErrors = 0;
    let content;
    try {
        content = external_node_fs_namespaceObject["default"].readFileSync(meta.filePath, 'utf8');
    }
    catch {
        return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, entries: [] };
    }
    for (const line of content.split('\n')) {
        if (!line)
            continue;
        if (!line.includes('input_tokens') && !line.includes('output_tokens') && !line.includes('cache_read_tokens')) {
            continue;
        }
        let obj;
        try {
            obj = JSON.parse(line);
        }
        catch {
            parseErrors += 1;
            continue;
        }
        // Antigravity transcript.jsonl 中 input_tokens 已为非缓存增量输入，cache_read_tokens 单独计数
        const input = Number(obj.input_tokens ?? 0) || 0;
        const output = Number(obj.output_tokens ?? 0) || 0;
        const cacheCreation = Number(obj.cache_creation_tokens ?? obj.cache_creation_input_tokens ?? 0) || 0;
        const cacheReadOpt = readOptionalNonNegNumber(obj.cache_read_tokens, obj.cache_read_input_tokens);
        if (input + output + cacheCreation <= 0 && (cacheReadOpt ?? 0) <= 0)
            continue;
        const tsInfo = toTimestampInfo(obj.created_at ?? obj.timestamp, meta.mtimeMs);
        if (!tsInfo)
            continue;
        const model = typeof obj.model === 'string' ? obj.model : undefined;
        out.push({
            ms: tsInfo.ms,
            entry: {
                timestamp: tsInfo.ts,
                source: 'antigravity',
                model,
                inputTokens: input,
                outputTokens: output,
                cacheCreationTokens: cacheCreation,
                ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
            },
        });
    }
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors, entries: out };
}
/**
 * 解析 WorkBuddy 本地 JSONL 日志（~/.workbuddy-ai/projects/<project>/<session>.jsonl，绝不触碰 SQLite）
 * 仅提取时间戳、模型名、去重键与 token 数值字段，绝不读取或透传对话原文；
 * 当 input_tokens + output_tokens === total_tokens（或含 prompt_cache_miss_tokens）时，
 * 精确扣除 cache_read_input_tokens，严格满足地皮成长口径红线。
 */
function parseWorkbuddyFileForCache(meta) {
    const anonymousEntries = [];
    const byDedupKey = new Map();
    let parseErrors = 0;
    let content;
    try {
        content = external_node_fs_namespaceObject["default"].readFileSync(meta.filePath, 'utf8');
    }
    catch {
        return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, anonymousEntries: [], byKey: [] };
    }
    for (const line of content.split('\n')) {
        if (!line || !line.includes('usage'))
            continue;
        let obj;
        try {
            obj = JSON.parse(line);
        }
        catch {
            parseErrors += 1;
            continue;
        }
        const msg = obj.message && typeof obj.message === 'object' ? obj.message : undefined;
        const providerData = obj.providerData && typeof obj.providerData === 'object'
            ? obj.providerData
            : undefined;
        const usage = (msg?.usage ?? obj.usage ?? providerData?.usage);
        if (!usage || typeof usage !== 'object')
            continue;
        const rawUsage = providerData?.rawUsage && typeof providerData.rawUsage === 'object'
            ? providerData.rawUsage
            : undefined;
        const rawInput = Number(usage.input_tokens ?? 0) || 0;
        const output = Number(usage.output_tokens ?? 0) || 0;
        const totalTokens = Number(usage.total_tokens ?? 0) || 0;
        const cacheCreation = Number(usage.cache_creation_input_tokens ??
            rawUsage?.cache_creation_input_tokens ??
            rawUsage?.prompt_cache_write_tokens ??
            0) || 0;
        const cacheReadOpt = readOptionalNonNegNumber(usage.cache_read_input_tokens, rawUsage?.cache_read_input_tokens, rawUsage?.prompt_cache_hit_tokens);
        // 区分 OpenAI 风格（input_tokens 已含 cache_read）与 Anthropic 风格（input_tokens 已扣 cache_read）
        let effectiveInput;
        if (typeof rawUsage?.prompt_cache_miss_tokens === 'number' &&
            Number.isFinite(rawUsage.prompt_cache_miss_tokens) &&
            rawUsage.prompt_cache_miss_tokens >= 0) {
            effectiveInput = Math.round(rawUsage.prompt_cache_miss_tokens);
        }
        else if (totalTokens > 0 && rawInput + output === totalTokens && (cacheReadOpt ?? 0) <= rawInput) {
            effectiveInput = Math.max(0, rawInput - (cacheReadOpt ?? 0));
        }
        else {
            effectiveInput = rawInput;
        }
        if (effectiveInput + output + cacheCreation <= 0 && (cacheReadOpt ?? 0) <= 0)
            continue;
        const tsInfo = toTimestampInfo(obj.timestamp ?? obj.createdAt, meta.mtimeMs);
        if (!tsInfo)
            continue;
        const providerModel = typeof providerData?.model === 'string' && providerData.model.trim() && providerData.model !== 'default-model'
            ? providerData.model
            : undefined;
        const model = providerModel ??
            (typeof providerData?.requestModelName === 'string' && providerData.requestModelName !== 'Auto'
                ? providerData.requestModelName
                : undefined) ??
            (typeof msg?.model === 'string' ? msg.model : undefined) ??
            (typeof obj.model === 'string' ? obj.model : undefined);
        const entry = {
            timestamp: tsInfo.ts,
            source: 'workbuddy',
            model,
            inputTokens: effectiveInput,
            outputTokens: output,
            cacheCreationTokens: cacheCreation,
            ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
        };
        const msgId = typeof msg?.id === 'string' && msg.id ? msg.id : null;
        const providerMsgId = typeof providerData?.messageId === 'string' && providerData.messageId ? providerData.messageId : null;
        const reqId = typeof obj.requestId === 'string' && obj.requestId ? obj.requestId : null;
        const topId = typeof obj.id === 'string' && obj.id ? obj.id : null;
        const dedupKey = msgId
            ? `msg:${msgId}`
            : providerMsgId
                ? `pmsg:${providerMsgId}`
                : reqId
                    ? `req:${reqId}`
                    : topId
                        ? `id:${topId}`
                        : null;
        if (dedupKey) {
            const prev = byDedupKey.get(dedupKey);
            const prevSum = (prev?.entry.inputTokens ?? 0) + (prev?.entry.outputTokens ?? 0) + (prev?.entry.cacheCreationTokens ?? 0);
            const curSum = (entry.inputTokens ?? 0) + (entry.outputTokens ?? 0) + (entry.cacheCreationTokens ?? 0);
            if (!prev || curSum >= prevSum)
                byDedupKey.set(dedupKey, { ms: tsInfo.ms, entry });
        }
        else {
            anonymousEntries.push({ ms: tsInfo.ms, entry });
        }
    }
    return {
        mtimeMs: meta.mtimeMs,
        size: meta.size,
        readErrors: 0,
        parseErrors,
        anonymousEntries,
        byKey: Array.from(byDedupKey.entries()).map(([key, v]) => ({ key, ms: v.ms, entry: v.entry })),
    };
}
function defaultWorkbuddyDirs(home) {
    return [
        external_node_path_namespaceObject["default"].join(home, '.workbuddy-ai', 'projects'),
        external_node_path_namespaceObject["default"].join(home, '.codebuddy', 'projects'),
    ];
}
function defaultAntigravityDirs(home) {
    return [
        external_node_path_namespaceObject["default"].join(home, '.gemini', 'antigravity-cli', 'brain'),
        external_node_path_namespaceObject["default"].join(home, '.gemini', 'antigravity', 'brain'),
    ];
}
function defaultClineTaskDirs(home) {
    return [
        external_node_path_namespaceObject["default"].join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
        external_node_path_namespaceObject["default"].join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
        external_node_path_namespaceObject["default"].join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
        external_node_path_namespaceObject["default"].join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
        external_node_path_namespaceObject["default"].join(home, '.config', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
        external_node_path_namespaceObject["default"].join(home, '.config', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
    ];
}
function pruneCacheUnderRoot(cache, rootDir, activePaths) {
    for (const key of cache.keys()) {
        if (key.startsWith(rootDir) && !activePaths.has(key)) {
            cache.delete(key);
        }
    }
}
/**
 * 本地扫描 Claude Code / Codex / Antigravity / Gemini CLI / OpenCode / Cline 日志并聚合为纯匿名小时桶与本地看板摘要
 * 绝不读取/上传任何提示词或代码原文；支持按文件 mtimeMs + size 自动增量缓存。
 */
function scanLocalUsage(options = {}) {
    const days = Math.max(1, Math.min(90, options.days ?? 30));
    const now = options.now ?? new Date();
    const cutoffMs = now.getTime() - days * 24 * 3600 * 1000;
    const home = external_node_os_namespaceObject["default"].homedir();
    // 若调用方显式指定了任意自定义目录（如单测夹具），未指定的其他工具不扫描本机真实目录，保证严格隔离
    const hasCustomDirs = options.claudeDir !== undefined ||
        options.codexDir !== undefined ||
        options.antigravityDir !== undefined ||
        options.antigravityDirs !== undefined ||
        options.workbuddyDir !== undefined ||
        options.workbuddyDirs !== undefined ||
        options.geminiDir !== undefined ||
        options.opencodeDir !== undefined ||
        options.opencodeDbPath !== undefined ||
        options.clineDir !== undefined ||
        options.clineDirs !== undefined;
    const claudeDir = options.claudeDir ?? (hasCustomDirs ? '' : external_node_path_namespaceObject["default"].join(home, '.claude', 'projects'));
    const codexDir = options.codexDir ?? (hasCustomDirs ? '' : external_node_path_namespaceObject["default"].join(home, '.codex', 'sessions'));
    const antigravityDirs = options.antigravityDirs
        ? options.antigravityDirs
        : options.antigravityDir
            ? [options.antigravityDir]
            : hasCustomDirs
                ? []
                : defaultAntigravityDirs(home);
    const workbuddyDirs = options.workbuddyDirs
        ? options.workbuddyDirs
        : options.workbuddyDir
            ? [options.workbuddyDir]
            : hasCustomDirs
                ? []
                : defaultWorkbuddyDirs(home);
    const geminiDir = options.geminiDir ?? (hasCustomDirs ? '' : external_node_path_namespaceObject["default"].join(home, '.gemini', 'tmp'));
    const opencodeDir = options.opencodeDir ?? (hasCustomDirs ? '' : external_node_path_namespaceObject["default"].join(home, '.local', 'share', 'opencode', 'storage', 'message'));
    const opencodeDbPath = options.opencodeDbPath ?? (hasCustomDirs ? '' : external_node_path_namespaceObject["default"].join(home, '.local', 'share', 'opencode', 'opencode.db'));
    const clineDirs = options.clineDirs
        ? options.clineDirs
        : options.clineDir
            ? [options.clineDir]
            : hasCustomDirs
                ? []
                : defaultClineTaskDirs(home);
    const harnessSubtypes = {
        antigravityApp: antigravityDirs.some((d) => d && !d.includes('antigravity-cli') && external_node_fs_namespaceObject["default"].existsSync(d)),
        antigravityKettuCli: antigravityDirs.some((d) => d && d.includes('antigravity-cli') && external_node_fs_namespaceObject["default"].existsSync(d)),
        workbuddyDesktop: workbuddyDirs.some((d) => d && !d.includes('.codebuddy') && external_node_fs_namespaceObject["default"].existsSync(d)),
        workbuddyCodeCli: workbuddyDirs.some((d) => d && d.includes('.codebuddy') && external_node_fs_namespaceObject["default"].existsSync(d)),
        opencodeSqlite: Boolean(opencodeDbPath && external_node_fs_namespaceObject["default"].existsSync(opencodeDbPath)),
        opencodeLegacyJson: Boolean(opencodeDir && external_node_fs_namespaceObject["default"].existsSync(opencodeDir)),
        clineExtension: clineDirs.some((d) => d && !d.includes('roo-cline') && external_node_fs_namespaceObject["default"].existsSync(d)),
        rooCodeExtension: clineDirs.some((d) => d && d.includes('roo-cline') && external_node_fs_namespaceObject["default"].existsSync(d)),
    };
    const detectedTools = [];
    if (claudeDir && external_node_fs_namespaceObject["default"].existsSync(claudeDir))
        detectedTools.push('claude-code');
    if (codexDir && external_node_fs_namespaceObject["default"].existsSync(codexDir))
        detectedTools.push('codex');
    if (antigravityDirs.some((d) => d && external_node_fs_namespaceObject["default"].existsSync(d)))
        detectedTools.push('antigravity');
    if (workbuddyDirs.some((d) => d && external_node_fs_namespaceObject["default"].existsSync(d)))
        detectedTools.push('workbuddy');
    if (geminiDir && external_node_fs_namespaceObject["default"].existsSync(geminiDir))
        detectedTools.push('gemini-cli');
    if (harnessSubtypes.opencodeSqlite || harnessSubtypes.opencodeLegacyJson)
        detectedTools.push('opencode');
    if (clineDirs.some((d) => d && external_node_fs_namespaceObject["default"].existsSync(d)))
        detectedTools.push('cline');
    let diagReadErrors = 0;
    let diagParseErrors = 0;
    let diagSqliteErrors = 0;
    let diagUnreadableDirs = 0;
    const diagAffectedTools = new Set();
    const recordCollectError = (tool) => (kind) => {
        diagAffectedTools.add(tool);
        if (kind === 'dir')
            diagUnreadableDirs += 1;
        else
            diagReadErrors += 1;
    };
    const recordParsedDiagnostics = (tool, parsed) => {
        if (parsed.readErrors && parsed.readErrors > 0) {
            diagReadErrors += parsed.readErrors;
            diagAffectedTools.add(tool);
        }
        if (parsed.parseErrors && parsed.parseErrors > 0) {
            diagParseErrors += parsed.parseErrors;
            diagAffectedTools.add(tool);
        }
    };
    const claudeFiles = collectFilesByPredicate(claudeDir, cutoffMs, (name) => name.endsWith('.jsonl'), recordCollectError('claude-code'));
    const codexFiles = collectFilesByPredicate(codexDir, cutoffMs, (name) => name.endsWith('.jsonl'), recordCollectError('codex'));
    const antigravityFiles = [];
    for (const dir of antigravityDirs) {
        // 严格仅匹配 transcript.jsonl，跳过 transcript_full.jsonl 防止双重计数
        antigravityFiles.push(...collectFilesByPredicate(dir, cutoffMs, (name) => name === 'transcript.jsonl', recordCollectError('antigravity')));
    }
    const workbuddyFiles = [];
    for (const dir of workbuddyDirs) {
        workbuddyFiles.push(...collectFilesByPredicate(dir, cutoffMs, (name) => name.endsWith('.jsonl'), recordCollectError('workbuddy')));
    }
    const geminiFiles = collectFilesByPredicate(geminiDir, cutoffMs, (name) => name.endsWith('.json'), recordCollectError('gemini-cli'));
    const opencodeFiles = collectFilesByPredicate(opencodeDir, cutoffMs, (name) => name.endsWith('.json'), recordCollectError('opencode'));
    const clineRawFiles = [];
    for (const dir of clineDirs) {
        clineRawFiles.push(...collectFilesByPredicate(dir, cutoffMs, (name) => name === 'ui_messages.json' || name === 'api_conversation_history.json', recordCollectError('cline')));
    }
    const allEntries = [];
    const claudeByMsgId = new Map();
    let cacheHits = 0;
    // 1. 增量解析并跨文件全局去重 Claude Code 日志
    const activeClaudePaths = new Set();
    for (const meta of claudeFiles) {
        activeClaudePaths.add(meta.filePath);
        let parsed = claudeFileCache.get(meta.filePath);
        if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
            cacheHits += 1;
        }
        else {
            parsed = parseClaudeFileForCache(meta);
            claudeFileCache.set(meta.filePath, parsed);
        }
        recordParsedDiagnostics('claude-code', parsed);
        for (const item of parsed.anonymousEntries) {
            if (item.ms >= cutoffMs)
                allEntries.push(item.entry);
        }
        for (const item of parsed.byMsgId) {
            if (item.ms < cutoffMs)
                continue;
            const prev = claudeByMsgId.get(item.key);
            const prevSum = (prev?.inputTokens ?? 0) + (prev?.outputTokens ?? 0) + (prev?.cacheCreationTokens ?? 0);
            const curSum = (item.entry.inputTokens ?? 0) + (item.entry.outputTokens ?? 0) + (item.entry.cacheCreationTokens ?? 0);
            if (!prev || curSum >= prevSum)
                claudeByMsgId.set(item.key, item.entry);
        }
    }
    allEntries.push(...claudeByMsgId.values());
    if (claudeDir)
        pruneCacheUnderRoot(claudeFileCache, claudeDir, activeClaudePaths);
    // 2. 增量解析 Codex 日志
    const activeCodexPaths = new Set();
    for (const meta of codexFiles) {
        activeCodexPaths.add(meta.filePath);
        let parsed = codexFileCache.get(meta.filePath);
        if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
            cacheHits += 1;
        }
        else {
            parsed = parseCodexFileForCache(meta);
            codexFileCache.set(meta.filePath, parsed);
        }
        recordParsedDiagnostics('codex', parsed);
        for (const item of parsed.entries) {
            if (item.ms >= cutoffMs)
                allEntries.push(item.entry);
        }
    }
    if (codexDir)
        pruneCacheUnderRoot(codexFileCache, codexDir, activeCodexPaths);
    // 2.5 增量解析 Antigravity / Kettu 日志（仅 transcript.jsonl）
    const activeAntigravityPaths = new Set();
    for (const meta of antigravityFiles) {
        activeAntigravityPaths.add(meta.filePath);
        let parsed = antigravityFileCache.get(meta.filePath);
        if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
            cacheHits += 1;
        }
        else {
            parsed = parseAntigravityFileForCache(meta);
            antigravityFileCache.set(meta.filePath, parsed);
        }
        recordParsedDiagnostics('antigravity', parsed);
        for (const item of parsed.entries) {
            if (item.ms >= cutoffMs)
                allEntries.push(item.entry);
        }
    }
    for (const dir of antigravityDirs) {
        if (dir)
            pruneCacheUnderRoot(antigravityFileCache, dir, activeAntigravityPaths);
    }
    // 2.6 增量解析并跨文件全局去重 WorkBuddy JSONL 日志（~/.workbuddy-ai/projects 与 ~/.codebuddy/projects）
    const activeWorkbuddyPaths = new Set();
    const workbuddyByKey = new Map();
    for (const meta of workbuddyFiles) {
        activeWorkbuddyPaths.add(meta.filePath);
        let parsed = workbuddyFileCache.get(meta.filePath);
        if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
            cacheHits += 1;
        }
        else {
            parsed = parseWorkbuddyFileForCache(meta);
            workbuddyFileCache.set(meta.filePath, parsed);
        }
        recordParsedDiagnostics('workbuddy', parsed);
        for (const item of parsed.anonymousEntries) {
            if (item.ms >= cutoffMs)
                allEntries.push(item.entry);
        }
        for (const item of parsed.byKey) {
            if (item.ms < cutoffMs)
                continue;
            const prev = workbuddyByKey.get(item.key);
            const prevSum = (prev?.inputTokens ?? 0) + (prev?.outputTokens ?? 0) + (prev?.cacheCreationTokens ?? 0);
            const curSum = (item.entry.inputTokens ?? 0) + (item.entry.outputTokens ?? 0) + (item.entry.cacheCreationTokens ?? 0);
            if (!prev || curSum >= prevSum)
                workbuddyByKey.set(item.key, item.entry);
        }
    }
    allEntries.push(...workbuddyByKey.values());
    for (const dir of workbuddyDirs) {
        if (dir)
            pruneCacheUnderRoot(workbuddyFileCache, dir, activeWorkbuddyPaths);
    }
    // 3. 增量解析 Gemini CLI 日志
    const activeGeminiPaths = new Set();
    for (const meta of geminiFiles) {
        activeGeminiPaths.add(meta.filePath);
        let parsed = geminiFileCache.get(meta.filePath);
        if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
            cacheHits += 1;
        }
        else {
            parsed = parseGeminiFileForCache(meta);
            geminiFileCache.set(meta.filePath, parsed);
        }
        recordParsedDiagnostics('gemini-cli', parsed);
        for (const item of parsed.entries) {
            if (item.ms >= cutoffMs)
                allEntries.push(item.entry);
        }
    }
    if (geminiDir)
        pruneCacheUnderRoot(geminiFileCache, geminiDir, activeGeminiPaths);
    // 4. 增量解析 OpenCode 日志（同时支持新版只读 SQLite opencode.db 与历史 storage/message JSON，按消息 ID 全局去重防双计）
    const activeOpenCodePaths = new Set();
    const opencodeByKey = new Map();
    let opencodeSqliteRowsScanned = 0;
    let opencodeSourcesScanned = opencodeFiles.length;
    for (const meta of opencodeFiles) {
        activeOpenCodePaths.add(meta.filePath);
        let parsed = opencodeFileCache.get(meta.filePath);
        if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
            cacheHits += 1;
        }
        else {
            parsed = parseOpenCodeFileForCache(meta);
            opencodeFileCache.set(meta.filePath, parsed);
        }
        recordParsedDiagnostics('opencode', parsed);
        for (const item of parsed.anonymousEntries) {
            if (item.ms >= cutoffMs)
                allEntries.push(item.entry);
        }
        for (const item of parsed.byKey) {
            if (item.ms < cutoffMs)
                continue;
            const prev = opencodeByKey.get(item.key);
            const prevSum = (prev?.inputTokens ?? 0) + (prev?.outputTokens ?? 0) + (prev?.cacheCreationTokens ?? 0);
            const curSum = (item.entry.inputTokens ?? 0) + (item.entry.outputTokens ?? 0) + (item.entry.cacheCreationTokens ?? 0);
            if (!prev || curSum >= prevSum)
                opencodeByKey.set(item.key, item.entry);
        }
    }
    if (opencodeDir)
        pruneCacheUnderRoot(opencodeFileCache, opencodeDir, activeOpenCodePaths);
    if (opencodeDbPath) {
        const sqliteRes = parseOpenCodeSqliteForCache(opencodeDbPath, cutoffMs);
        if (sqliteRes) {
            opencodeSourcesScanned += 1;
            opencodeSqliteRowsScanned = sqliteRes.cached.rowsScanned;
            if (sqliteRes.cacheHit)
                cacheHits += 1;
            if (sqliteRes.sqliteError) {
                diagSqliteErrors += 1;
                diagAffectedTools.add('opencode');
            }
            if (sqliteRes.cached.parseErrors && sqliteRes.cached.parseErrors > 0) {
                diagParseErrors += sqliteRes.cached.parseErrors;
                diagAffectedTools.add('opencode');
            }
            for (const item of sqliteRes.cached.anonymousEntries) {
                if (item.ms >= cutoffMs)
                    allEntries.push(item.entry);
            }
            for (const item of sqliteRes.cached.byKey) {
                if (item.ms < cutoffMs)
                    continue;
                const prev = opencodeByKey.get(item.key);
                const prevSum = (prev?.inputTokens ?? 0) + (prev?.outputTokens ?? 0) + (prev?.cacheCreationTokens ?? 0);
                const curSum = (item.entry.inputTokens ?? 0) + (item.entry.outputTokens ?? 0) + (item.entry.cacheCreationTokens ?? 0);
                if (!prev || curSum >= prevSum)
                    opencodeByKey.set(item.key, item.entry);
            }
        }
    }
    allEntries.push(...opencodeByKey.values());
    // 5. 增量解析 Cline / Roo Code 日志（同一 task 目录优先 ui_messages.json，避免与 api_conversation_history.json 双重计数）
    const activeClinePaths = new Set();
    const clineByTaskDir = new Map();
    for (const meta of clineRawFiles) {
        const taskDir = external_node_path_namespaceObject["default"].dirname(meta.filePath);
        const group = clineByTaskDir.get(taskDir) ?? {};
        if (external_node_path_namespaceObject["default"].basename(meta.filePath) === 'ui_messages.json')
            group.ui = meta;
        else
            group.history = meta;
        clineByTaskDir.set(taskDir, group);
    }
    let clineFilesScanned = 0;
    for (const group of clineByTaskDir.values()) {
        let yieldedFromUi = false;
        if (group.ui) {
            clineFilesScanned += 1;
            activeClinePaths.add(group.ui.filePath);
            let parsed = clineFileCache.get(group.ui.filePath);
            if (parsed && parsed.mtimeMs === group.ui.mtimeMs && parsed.size === group.ui.size) {
                cacheHits += 1;
            }
            else {
                parsed = parseClineFileForCache(group.ui);
                clineFileCache.set(group.ui.filePath, parsed);
            }
            recordParsedDiagnostics('cline', parsed);
            for (const item of parsed.entries) {
                if (item.ms >= cutoffMs) {
                    allEntries.push(item.entry);
                    yieldedFromUi = true;
                }
            }
        }
        if (!yieldedFromUi && group.history) {
            clineFilesScanned += 1;
            activeClinePaths.add(group.history.filePath);
            let parsed = clineFileCache.get(group.history.filePath);
            if (parsed && parsed.mtimeMs === group.history.mtimeMs && parsed.size === group.history.size) {
                cacheHits += 1;
            }
            else {
                parsed = parseClineFileForCache(group.history);
                clineFileCache.set(group.history.filePath, parsed);
            }
            recordParsedDiagnostics('cline', parsed);
            for (const item of parsed.entries) {
                if (item.ms >= cutoffMs)
                    allEntries.push(item.entry);
            }
        }
    }
    for (const dir of clineDirs) {
        if (dir)
            pruneCacheUnderRoot(clineFileCache, dir, activeClinePaths);
    }
    const buckets = aggregateUsageEntries(allEntries, { timeZone: options.timeZone });
    const totalEffectiveTokens = buckets.reduce((acc, b) => acc + b.tokens, 0);
    const insights = summarizeUsageInsights(allEntries, {
        now,
        windowDays: days,
        detectedTools,
        timeZone: options.timeZone,
    });
    const filesExamined = claudeFiles.length +
        codexFiles.length +
        antigravityFiles.length +
        workbuddyFiles.length +
        geminiFiles.length +
        opencodeSourcesScanned +
        clineFilesScanned;
    return {
        buckets,
        claudeFilesScanned: claudeFiles.length,
        codexFilesScanned: codexFiles.length,
        antigravityFilesScanned: antigravityFiles.length,
        workbuddyFilesScanned: workbuddyFiles.length,
        geminiFilesScanned: geminiFiles.length,
        opencodeFilesScanned: opencodeSourcesScanned,
        opencodeSqliteRowsScanned,
        clineFilesScanned,
        rawEntriesFound: allEntries.length,
        totalEffectiveTokens,
        cacheHits,
        harnessSubtypes,
        diagnostics: {
            readErrors: diagReadErrors,
            parseErrors: diagParseErrors,
            sqliteErrors: diagSqliteErrors,
            unreadableDirs: diagUnreadableDirs,
            affectedTools: [...diagAffectedTools],
            filesExamined,
        },
        insights,
    };
}

;// ../../../../../../../private/var/folders/vt/35n84mzd625_syvcl09ks_6c0000gn/T/lingyu-collector-build-8EKrvT/js/harness/diagnostics.mjs

const DIAGNOSTIC_COMPAT_VERSION = '0.2.0';
const MAX_LOCAL_DIAG_QUEUE = 50;
const MAX_DIAG_BATCH_SIZE = 20;
const DIAGNOSTIC_STAGES = [
    'pairing',
    'detect_host',
    'read_parse',
    'aggregate',
    'token_refresh',
    'upload',
    'server_validate_merge',
    'watcher_fallback',
];
const DIAGNOSTIC_ERROR_CODES = [
    // pairing
    'PAIR_CODE_INVALID',
    'PAIR_CODE_MISMATCH',
    'PAIR_KEY_CORRUPT',
    'PAIR_NETWORK_ERROR',
    'PAIR_HTTP_ERROR',
    // detect_host
    'NO_TOOLS_DETECTED',
    'TOOLS_NO_USAGE_LOGS',
    'HOST_DIR_UNREADABLE',
    // read_parse
    'LOG_READ_ERROR',
    'LOG_PARSE_ERROR',
    'SQLITE_READ_ERROR',
    'SQLITE_UNAVAILABLE',
    // aggregate
    'AGGREGATE_ERROR',
    // token_refresh
    'TOKEN_EXPIRED',
    'REFRESH_EXPIRED',
    'DEVICE_REVOKED',
    'AUTH_INVALID',
    'REFRESH_NETWORK_ERROR',
    'REFRESH_HTTP_ERROR',
    // upload
    'UPLOAD_NETWORK_ERROR',
    'UPLOAD_TIMEOUT',
    'UPLOAD_CONFLICT',
    'UPLOAD_RATE_LIMITED',
    'UPLOAD_SERVER_ERROR',
    'UPLOAD_CLIENT_ERROR',
    // web state read
    'WEB_STATE_READ_ERROR',
    // server_validate_merge
    'SERVER_INVALID_PAYLOAD',
    'SERVER_BUCKET_REJECTED',
    'SERVER_MERGE_CONFLICT',
    'SERVER_DB_ERROR',
    'SERVER_AUTH_REJECTED',
    // watcher_fallback
    'WATCHER_INIT_ERROR',
    'WATCHER_ASYNC_ERROR',
    // recovery
    'SYNC_RECOVERED',
    'AUTH_RECOVERED',
    'WATCHER_RECOVERED',
];
const DIAGNOSTIC_HOST_CATEGORIES = [
    'claude-code',
    'codex',
    'antigravity',
    'workbuddy',
    'gemini-cli',
    'opencode',
    'cline',
    'multi',
    'desktop',
    'web',
    'cli',
    'unknown',
];
const DIAGNOSTIC_SERVER_RESPONSE_CATEGORIES = [
    'none',
    'network_error',
    'timeout',
    'http_2xx',
    'http_400',
    'http_401_expired',
    'http_401_revoked',
    'http_401_invalid',
    'http_403',
    'http_409_conflict',
    'http_429_rate_limit',
    'http_5xx',
];
const DIAGNOSTIC_RETRY_STATES = [
    'none',
    'scheduled',
    'retrying',
    'exhausted',
    'blocked_auth',
    'degraded_polling',
    'recovered',
];
const DIAGNOSTIC_TARGET_ENDPOINTS = [
    'local_collector',
    'host_signal',
    'collector_exchange',
    'collector_refresh',
    'usage_hourly',
    'local_sync',
    'web_state_read',
    'unknown',
];
const DIAGNOSTIC_EVENT_KINDS = ['failure', 'degraded', 'recovered'];
const STAGE_SET = new Set(DIAGNOSTIC_STAGES);
const TARGET_ENDPOINT_SET = new Set(DIAGNOSTIC_TARGET_ENDPOINTS);
const ERROR_CODE_SET = new Set(DIAGNOSTIC_ERROR_CODES);
const HOST_CATEGORY_SET = new Set(DIAGNOSTIC_HOST_CATEGORIES);
const SERVER_RESP_SET = new Set(DIAGNOSTIC_SERVER_RESPONSE_CATEGORIES);
const RETRY_STATE_SET = new Set(DIAGNOSTIC_RETRY_STATES);
const EVENT_KIND_SET = new Set(DIAGNOSTIC_EVENT_KINDS);
const DIAG_ID_RE = /^LYD-[A-Z0-9]{6,16}$/;
const COMPAT_VERSION_RE = /^[a-zA-Z0-9._-]{1,24}$/;
const SAFE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateDiagnosticId() {
    const bytes = external_node_crypto_namespaceObject["default"].randomBytes(8);
    let suffix = '';
    for (let i = 0; i < bytes.length; i++) {
        suffix += SAFE_ALPHABET[bytes[i] % SAFE_ALPHABET.length];
    }
    return `LYD-${suffix}`;
}
function isValidDiagnosticId(raw) {
    return typeof raw === 'string' && DIAG_ID_RE.test(raw.trim());
}
function inferTargetEndpointFromStage(stage) {
    switch (stage) {
        case 'pairing':
            return 'collector_exchange';
        case 'detect_host':
        case 'read_parse':
        case 'aggregate':
            return 'local_collector';
        case 'token_refresh':
            return 'collector_refresh';
        case 'upload':
        case 'server_validate_merge':
            return 'usage_hourly';
        case 'watcher_fallback':
            return 'host_signal';
        default:
            return 'unknown';
    }
}
function buildDiagnosticIncidentKey(stage, errorCode, hostCategory, targetEndpoint) {
    const endpoint = targetEndpoint ?? inferTargetEndpointFromStage(stage);
    return `${stage}:${endpoint}:${errorCode}:${hostCategory}`;
}
function deriveHostCategoryFromTools(tools, fallback = 'unknown') {
    const unique = [...new Set(tools ?? [])];
    if (unique.length === 1 && HOST_CATEGORY_SET.has(unique[0])) {
        return unique[0];
    }
    if (unique.length > 1)
        return 'multi';
    return fallback;
}
function classifyServerResponseCategory(status, code, isTimeout = false) {
    if (isTimeout)
        return 'timeout';
    if (status === null || status === undefined || status === 0)
        return 'network_error';
    if (status >= 200 && status < 300)
        return 'http_2xx';
    if (status === 400)
        return 'http_400';
    if (status === 401) {
        if (code === 'DEVICE_REVOKED')
            return 'http_401_revoked';
        if (code === 'TOKEN_EXPIRED' || code === 'REFRESH_EXPIRED')
            return 'http_401_expired';
        return 'http_401_invalid';
    }
    if (status === 403)
        return 'http_403';
    if (status === 409)
        return 'http_409_conflict';
    if (status === 429)
        return 'http_429_rate_limit';
    if (status >= 500)
        return 'http_5xx';
    return 'http_400';
}
function isTimeoutError(err) {
    if (!err || typeof err !== 'object')
        return false;
    const name = 'name' in err ? String(err.name) : '';
    const code = 'code' in err ? String(err.code) : '';
    return name === 'TimeoutError' || name === 'AbortError' || code === 'ETIMEDOUT' || code === 'UND_ERR_CONNECT_TIMEOUT';
}
/**
 * 严格白名单重建诊断事件：丢弃任何额外/未知字段，拒绝任意非白名单枚举值。
 */
function sanitizeDiagnosticEvent(raw, fallbackNow = new Date()) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return null;
    const rec = raw;
    const stage = typeof rec.stage === 'string' && STAGE_SET.has(rec.stage) ? rec.stage : null;
    const errorCode = typeof rec.errorCode === 'string' && ERROR_CODE_SET.has(rec.errorCode)
        ? rec.errorCode
        : null;
    if (!stage || !errorCode)
        return null;
    const eventKind = typeof rec.eventKind === 'string' && EVENT_KIND_SET.has(rec.eventKind)
        ? rec.eventKind
        : errorCode === 'SYNC_RECOVERED' || errorCode === 'AUTH_RECOVERED' || errorCode === 'WATCHER_RECOVERED'
            ? 'recovered'
            : stage === 'watcher_fallback'
                ? 'degraded'
                : 'failure';
    const hostCategory = typeof rec.hostCategory === 'string' && HOST_CATEGORY_SET.has(rec.hostCategory)
        ? rec.hostCategory
        : 'unknown';
    const targetEndpoint = typeof rec.targetEndpoint === 'string' && TARGET_ENDPOINT_SET.has(rec.targetEndpoint)
        ? rec.targetEndpoint
        : inferTargetEndpointFromStage(stage);
    const serverResponseCategory = typeof rec.serverResponseCategory === 'string' && SERVER_RESP_SET.has(rec.serverResponseCategory)
        ? rec.serverResponseCategory
        : 'none';
    const retryState = typeof rec.retryState === 'string' && RETRY_STATE_SET.has(rec.retryState)
        ? rec.retryState
        : eventKind === 'recovered'
            ? 'recovered'
            : 'none';
    const rawRetry = Number(rec.retryCount ?? 0);
    const retryCount = Number.isFinite(rawRetry) ? Math.max(0, Math.min(9999, Math.round(rawRetry))) : 0;
    const compatVersion = typeof rec.compatVersion === 'string' && COMPAT_VERSION_RE.test(rec.compatVersion.trim())
        ? rec.compatVersion.trim()
        : DIAGNOSTIC_COMPAT_VERSION;
    const diagId = isValidDiagnosticId(rec.diagId) ? rec.diagId.trim() : generateDiagnosticId();
    const resolvedDiagId = isValidDiagnosticId(rec.resolvedDiagId) ? rec.resolvedDiagId.trim() : null;
    const occurredMs = typeof rec.occurredAt === 'string' ? Date.parse(rec.occurredAt) : Number.NaN;
    const nowMs = fallbackNow.getTime();
    // 防止未来或过于陈旧的时间戳污染排序（允许前后偏差最多 30 天 / 5 分钟）
    const safeMs = Number.isFinite(occurredMs) && occurredMs <= nowMs + 5 * 60_000 && occurredMs >= nowMs - 30 * 86_400_000
        ? occurredMs
        : nowMs;
    return {
        diagId,
        incidentKey: buildDiagnosticIncidentKey(stage, errorCode, hostCategory, targetEndpoint),
        eventKind,
        stage,
        targetEndpoint,
        errorCode,
        compatVersion,
        hostCategory,
        serverResponseCategory,
        retryState,
        retryCount,
        occurredAt: new Date(safeMs).toISOString(),
        ...(resolvedDiagId ? { resolvedDiagId } : {}),
    };
}
/**
 * 合并一条新的本地待报诊断事件到有限队列（重复合并 + 上限裁剪 + 保持原 diagId 稳定可关联）
 */
function mergeDiagnosticEventIntoQueue(queue, incoming, maxSize = MAX_LOCAL_DIAG_QUEUE) {
    const next = queue.map((item) => ({ ...item }));
    const existingIdx = next.findIndex((item) => item.incidentKey === incoming.incidentKey &&
        item.eventKind === incoming.eventKind &&
        (item.resolvedDiagId ?? null) === (incoming.resolvedDiagId ?? null));
    if (existingIdx >= 0) {
        const prev = next[existingIdx];
        next[existingIdx] = {
            ...incoming,
            // 保留首次生成的 diagId，使前后端与用户看到的诊断编号稳定一致
            diagId: prev.diagId,
            retryCount: Math.max(prev.retryCount, incoming.retryCount),
        };
        return next;
    }
    next.push(incoming);
    if (next.length > maxSize) {
        return next.slice(next.length - maxSize);
    }
    return next;
}

;// ../../../../../../../private/var/folders/vt/35n84mzd625_syvcl09ks_6c0000gn/T/lingyu-collector-build-8EKrvT/js/harness/runtime.mjs







const DEFAULT_MERGE_WINDOW_MS = 30 * 60 * 1000; // 30 分钟合并窗口
const DEFAULT_SIGNAL_DEBOUNCE_MS = 1500;
const MAX_RETRY_BACKOFF_MS = 15 * 60 * 1000;
const ACCESS_REFRESH_LEAD_MS = 60 * 1000; // 到期前 60s 主动续期
const DIAG_FLUSH_MIN_INTERVAL_MS = 5_000;
const DIAG_RATE_LIMIT_BACKOFF_MS = 60_000;
const VALID_TOOL_IDS = new Set([
    'claude-code',
    'codex',
    'antigravity',
    'workbuddy',
    'gemini-cli',
    'opencode',
    'cline',
]);
// 进程内按 harnessHome 串行化的单次续期锁，杜绝并发刷新风暴
const activeRefreshLocks = new Map();
function resolveHarnessHomeDir(customHome) {
    const chosen = customHome ?? process.env.LINGYU_HARNESS_HOME;
    if (chosen && chosen.trim()) {
        return external_node_path_namespaceObject["default"].resolve(chosen.trim());
    }
    return external_node_path_namespaceObject["default"].join(external_node_os_namespaceObject["default"].homedir(), '.lingyu-harness');
}
function redactToken(raw) {
    return raw ? '***' : '(none)';
}
/**
 * 清理字符串中可能泄露凭证或本机路径的信息（绝不让凭证或完整路径进入日志/状态摘要）
 */
function sanitizeErrorMessage(err, secrets = []) {
    let msg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
    for (const s of secrets) {
        if (s && s.length >= 6) {
            msg = msg.split(s).join('***');
        }
    }
    // 脱敏可能误入报错的 Bearer/JWT/设备凭证/配对码/路径
    msg = msg.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***');
    msg = msg.replace(/ly_tok_[A-Za-z0-9_-]+/gi, 'ly_tok_***');
    msg = msg.replace(/lyd_(?:at|rt)_[A-Za-z0-9_-]+/gi, 'lyd_***');
    msg = msg.replace(/lyp_pair_[A-Za-z0-9_-]+/gi, 'lyp_pair_***');
    msg = msg.replace(/(\/Users\/|\/home\/|[A-Za-z]:\\)[^\s"']+/g, '<local-path>');
    return msg.slice(0, 240);
}
function writeJsonAtomic(filePath, data, mode = 0o600) {
    external_node_fs_namespaceObject["default"].mkdirSync(external_node_path_namespaceObject["default"].dirname(filePath), { recursive: true, mode: 0o700 });
    const tmp = `${filePath}.${process.pid}.${external_node_crypto_namespaceObject["default"].randomBytes(4).toString('hex')}.tmp`;
    external_node_fs_namespaceObject["default"].writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { encoding: 'utf8', mode });
    external_node_fs_namespaceObject["default"].renameSync(tmp, filePath);
}
function createEmptyCursorState() {
    return {
        version: 1,
        initialHistorySynced: false,
        committedTodayBuckets: {},
        pendingTodayBuckets: {},
        committedHistoryBuckets: {},
        pendingHistoryBuckets: {},
        pendingInsights: null,
        committedInsightsFingerprint: null,
        pendingInsightsDirty: false,
        authStatus: 'ok',
        authErrorCode: null,
        revokedAt: null,
        lastRejectedFormalKeys: [],
        signalOffsetBytes: 0,
        mergeWindowStartedAtMs: null,
        lastSignalAt: null,
        lastScannedAt: null,
        lastUploadedAt: null,
        retryCount: 0,
        nextRetryAtMs: null,
        lastError: null,
        lastDetectedTools: [],
        lastTodayLogicalDate: null,
        lastTodayEffectiveTokens: 0,
        activeIncident: null,
        lastResolvedIncident: null,
        watcherDegraded: false,
        watcherDiagId: null,
        diagNextFlushAtMs: null,
    };
}
function loadDiagnosticQueue(harnessHome) {
    const filePath = external_node_path_namespaceObject["default"].join(resolveHarnessHomeDir(harnessHome), 'diag-queue.json');
    if (!external_node_fs_namespaceObject["default"].existsSync(filePath))
        return [];
    try {
        const parsed = JSON.parse(external_node_fs_namespaceObject["default"].readFileSync(filePath, 'utf8'));
        if (!Array.isArray(parsed))
            return [];
        const out = [];
        for (const item of parsed.slice(-MAX_LOCAL_DIAG_QUEUE)) {
            const clean = sanitizeDiagnosticEvent(item);
            if (clean)
                out.push(clean);
        }
        return out;
    }
    catch {
        return [];
    }
}
function saveDiagnosticQueue(queue, harnessHome) {
    const filePath = external_node_path_namespaceObject["default"].join(resolveHarnessHomeDir(harnessHome), 'diag-queue.json');
    const bounded = queue.slice(-MAX_LOCAL_DIAG_QUEUE);
    try {
        writeJsonAtomic(filePath, bounded, 0o600);
    }
    catch {
        // 诊断落盘失败绝不影响主流程
    }
}
function enqueueLocalDiagnostic(input, harnessHome) {
    try {
        const now = input.now ?? new Date();
        const clean = sanitizeDiagnosticEvent({
            diagId: isValidDiagnosticId(input.diagId) ? input.diagId : generateDiagnosticId(),
            eventKind: input.eventKind ?? 'failure',
            stage: input.stage,
            ...(input.targetEndpoint ? { targetEndpoint: input.targetEndpoint } : {}),
            errorCode: input.errorCode,
            compatVersion: DIAGNOSTIC_COMPAT_VERSION,
            hostCategory: input.hostCategory ?? 'cli',
            serverResponseCategory: input.serverResponseCategory ?? 'none',
            retryState: input.retryState ?? 'none',
            retryCount: input.retryCount ?? 0,
            occurredAt: now.toISOString(),
            resolvedDiagId: input.resolvedDiagId ?? null,
        }, now);
        if (!clean)
            return null;
        const prev = loadDiagnosticQueue(harnessHome);
        const merged = mergeDiagnosticEventIntoQueue(prev, clean, MAX_LOCAL_DIAG_QUEUE);
        saveDiagnosticQueue(merged, harnessHome);
        return (merged.find((item) => item.incidentKey === clean.incidentKey &&
            item.eventKind === clean.eventKind &&
            (item.resolvedDiagId ?? null) === (clean.resolvedDiagId ?? null)) ?? clean);
    }
    catch {
        return null;
    }
}
function validateEndpointUrl(rawEndpoint) {
    const endpoint = rawEndpoint.trim().replace(/\/+$/, '');
    const url = URL.parse(endpoint);
    if (!url ||
        url.username ||
        url.password ||
        url.pathname !== '/' ||
        url.search ||
        url.hash ||
        (url.protocol !== 'https:' &&
            !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
        throw new Error('同步地址需要 HTTPS 站点或本机 HTTP 站点');
    }
    return endpoint;
}
function sanitizeDeviceIdInput(raw) {
    const cleaned = (raw?.trim() || scanner_computeStableMachineDeviceId())
        .replace(/[^a-zA-Z0-9._:-]/g, '')
        .slice(0, 48);
    return cleaned.length >= 4 ? cleaned : scanner_computeStableMachineDeviceId();
}
function loadBindingConfig(harnessHome) {
    const filePath = external_node_path_namespaceObject["default"].join(resolveHarnessHomeDir(harnessHome), 'binding.json');
    if (!external_node_fs_namespaceObject["default"].existsSync(filePath))
        return null;
    try {
        const parsed = JSON.parse(external_node_fs_namespaceObject["default"].readFileSync(filePath, 'utf8'));
        const token = parsed.accessToken || parsed.syncToken;
        if (!parsed.endpoint || !token || !parsed.deviceId)
            return null;
        const isDevice = parsed.authMode === 'device' ||
            Boolean(parsed.refreshToken) ||
            token.startsWith('lyd_at_');
        return {
            version: isDevice ? 2 : 1,
            authMode: isDevice ? 'device' : 'legacy_token',
            endpoint: parsed.endpoint.replace(/\/+$/, ''),
            deviceId: parsed.deviceId,
            deviceLabel: parsed.deviceLabel ?? null,
            syncToken: token,
            accessToken: token,
            accessExpiresAt: parsed.accessExpiresAt ?? null,
            refreshToken: parsed.refreshToken ?? null,
            refreshExpiresAt: parsed.refreshExpiresAt ?? null,
            bindingLogicalDate: typeof parsed.bindingLogicalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.bindingLogicalDate)
                ? parsed.bindingLogicalDate
                : null,
            accountZone: isValidTimeZone(parsed.accountZone) ? parsed.accountZone : null,
            scope: isDevice ? 'usage:write' : 'legacy',
            boundAt: parsed.boundAt ?? new Date().toISOString(),
            accountHint: parsed.accountHint ?? null,
        };
    }
    catch {
        return null;
    }
}
function saveBindingConfig(config, harnessHome) {
    const filePath = external_node_path_namespaceObject["default"].join(resolveHarnessHomeDir(harnessHome), 'binding.json');
    writeJsonAtomic(filePath, config, 0o600);
}
/**
 * 一次性授权/配对：
 * - 优先使用设备级 usage:write 凭证（accessToken + refreshToken + 服务端可信 bindingLogicalDate + accountZone）；
 * - 默认复用本机规范设备身份 `machine:<12hex>`，与桌面端和星球码完全幂等；
 * - 若原设备已撤销或需重新授权，允许原地重绑并保留待发桶队列不丢数据。
 */
function bindHarnessCollector(input) {
    const endpoint = validateEndpointUrl(input.endpoint);
    const accessToken = (input.accessToken ?? input.syncToken ?? '').trim();
    const refreshToken = input.refreshToken?.trim() || null;
    if (!accessToken || accessToken.length < 8 || /\s/.test(accessToken)) {
        throw new Error('无效的同步凭证');
    }
    if (refreshToken && (refreshToken.length < 16 || /\s/.test(refreshToken))) {
        throw new Error('无效的设备续期凭证');
    }
    const existing = loadBindingConfig(input.harnessHome);
    const cursor = loadCursorState(input.harnessHome);
    const canRebindExisting = Boolean(input.allowRebind || cursor.authStatus === 'revoked' || cursor.authStatus === 'reauth_required');
    const nextDeviceId = sanitizeDeviceIdInput(input.deviceId ?? existing?.deviceId);
    if (existing && !canRebindExisting) {
        const sameCredentials = existing.endpoint === endpoint &&
            existing.syncToken === accessToken &&
            existing.deviceId === nextDeviceId &&
            (existing.refreshToken ?? null) === refreshToken;
        if (!sameCredentials) {
            throw new Error('此采集目录已绑定，请为另一份凭证使用独立的采集目录');
        }
        return existing;
    }
    const isDevice = Boolean(refreshToken) || accessToken.startsWith('lyd_at_');
    const accountZone = isValidTimeZone(input.accountZone) ? input.accountZone : existing?.accountZone ?? null;
    const bindingLogicalDate = typeof input.bindingLogicalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.bindingLogicalDate)
        ? input.bindingLogicalDate
        : existing?.bindingLogicalDate ?? null;
    const config = {
        version: isDevice ? 2 : 1,
        authMode: isDevice ? 'device' : 'legacy_token',
        endpoint,
        deviceId: nextDeviceId,
        deviceLabel: input.deviceLabel?.trim().slice(0, 64) || existing?.deviceLabel || null,
        syncToken: accessToken,
        accessToken,
        accessExpiresAt: input.accessExpiresAt ?? null,
        refreshToken,
        refreshExpiresAt: input.refreshExpiresAt ?? null,
        bindingLogicalDate,
        accountZone,
        scope: isDevice ? 'usage:write' : 'legacy',
        boundAt: existing && canRebindExisting && existing.endpoint === endpoint ? existing.boundAt : (input.now ?? new Date()).toISOString(),
        accountHint: input.accountHint ?? existing?.accountHint ?? null,
    };
    saveBindingConfig(config, input.harnessHome);
    // 重新授权成功后清除撤销/认证阻塞标记，同时完整保留 pendingTodayBuckets / pendingHistoryBuckets 队列
    // 并关联恢复事件（若此前存在活跃认证或配对故障）
    if (cursor.authStatus !== 'ok' || cursor.lastError || (cursor.activeIncident && (cursor.activeIncident.stage === 'pairing' || cursor.activeIncident.stage === 'token_refresh' || cursor.activeIncident.errorCode === 'DEVICE_REVOKED' || cursor.activeIncident.errorCode === 'AUTH_INVALID'))) {
        const prevIncident = cursor.activeIncident;
        const now = input.now ?? new Date();
        if (prevIncident && (cursor.authStatus !== 'ok' || prevIncident.stage === 'pairing' || prevIncident.stage === 'token_refresh')) {
            enqueueLocalDiagnostic({
                eventKind: 'recovered',
                stage: prevIncident.stage,
                errorCode: 'AUTH_RECOVERED',
                hostCategory: prevIncident.hostCategory,
                serverResponseCategory: 'http_2xx',
                retryState: 'recovered',
                retryCount: prevIncident.retryCount,
                resolvedDiagId: prevIncident.diagId,
                now,
            }, input.harnessHome);
            cursor.lastResolvedIncident = {
                diagId: prevIncident.diagId,
                stage: prevIncident.stage,
                errorCode: prevIncident.errorCode,
                resolvedAt: now.toISOString(),
            };
            cursor.activeIncident = null;
        }
        cursor.authStatus = 'ok';
        cursor.authErrorCode = null;
        cursor.revokedAt = null;
        cursor.retryCount = 0;
        cursor.nextRetryAtMs = null;
        cursor.lastError = null;
        saveCursorState(cursor, input.harnessHome);
    }
    return config;
}
/**
 * 一次性配对码兑换：采集器向服务端提交短效一次性 pairCode，换取仅限 usage:write 的设备独立凭证并 0600 落盘
 */
async function pairHarnessCollectorWithCode(input) {
    const endpoint = validateEndpointUrl(input.endpoint);
    const pairCode = input.pairCode.trim();
    const now = input.now ?? new Date();
    if (!pairCode || pairCode.length < 16 || /\s/.test(pairCode)) {
        const evt = enqueueLocalDiagnostic({
            stage: 'pairing',
            errorCode: 'PAIR_CODE_INVALID',
            hostCategory: 'cli',
            serverResponseCategory: 'none',
            retryState: 'none',
            now,
        }, input.harnessHome);
        const cursor = loadCursorState(input.harnessHome);
        if (evt) {
            cursor.activeIncident = {
                diagId: evt.diagId,
                stage: 'pairing',
                errorCode: 'PAIR_CODE_INVALID',
                hostCategory: 'cli',
                serverResponseCategory: 'none',
                retryState: 'none',
                retryCount: 0,
                startedAt: now.toISOString(),
                lastOccurredAt: now.toISOString(),
                queuedPending: Object.keys(cursor.pendingTodayBuckets).length > 0,
            };
            saveCursorState(cursor, input.harnessHome);
        }
        throw new Error('无效的一次性配对码');
    }
    const deviceId = sanitizeDeviceIdInput(input.deviceId);
    const deviceLabel = (input.deviceLabel?.trim() || external_node_os_namespaceObject["default"].hostname() || 'Local Device').slice(0, 64);
    const fetchFn = input.fetchImpl ?? globalThis.fetch;
    let res;
    try {
        res = await fetchFn(`${endpoint}/api/collector/exchange`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pairCode, deviceId, deviceLabel }),
            signal: AbortSignal.timeout(15_000),
            redirect: 'error',
        });
    }
    catch (err) {
        const timeout = isTimeoutError(err);
        const evt = enqueueLocalDiagnostic({
            stage: 'pairing',
            errorCode: 'PAIR_NETWORK_ERROR',
            hostCategory: 'cli',
            serverResponseCategory: timeout ? 'timeout' : 'network_error',
            retryState: 'none',
            now,
        }, input.harnessHome);
        const cursor = loadCursorState(input.harnessHome);
        if (evt) {
            cursor.activeIncident = {
                diagId: evt.diagId,
                stage: 'pairing',
                errorCode: 'PAIR_NETWORK_ERROR',
                hostCategory: 'cli',
                serverResponseCategory: timeout ? 'timeout' : 'network_error',
                retryState: 'none',
                retryCount: 0,
                startedAt: now.toISOString(),
                lastOccurredAt: now.toISOString(),
                queuedPending: Object.keys(cursor.pendingTodayBuckets).length > 0,
            };
            saveCursorState(cursor, input.harnessHome);
        }
        throw new Error(sanitizeErrorMessage(err, [pairCode]));
    }
    const body = (await res.json().catch(() => null));
    if (!res.ok || !body?.accessToken || !body?.refreshToken) {
        const errCode = res.status === 400 || res.status === 401 || body?.code === 'INVALID_PAIR_CODE'
            ? 'PAIR_CODE_INVALID'
            : 'PAIR_HTTP_ERROR';
        const respCat = classifyServerResponseCategory(res.status, body?.code);
        let diagId = isValidDiagnosticId(body?.diagId) ? body.diagId : null;
        if (!body?.diagRecorded) {
            const evt = enqueueLocalDiagnostic({
                diagId,
                stage: 'pairing',
                errorCode: errCode,
                hostCategory: 'cli',
                serverResponseCategory: respCat,
                retryState: 'none',
                now,
            }, input.harnessHome);
            diagId = evt?.diagId ?? diagId;
        }
        const cursor = loadCursorState(input.harnessHome);
        if (diagId) {
            cursor.activeIncident = {
                diagId,
                stage: 'pairing',
                errorCode: errCode,
                hostCategory: 'cli',
                serverResponseCategory: respCat,
                retryState: 'none',
                retryCount: 0,
                startedAt: now.toISOString(),
                lastOccurredAt: now.toISOString(),
                queuedPending: Object.keys(cursor.pendingTodayBuckets).length > 0,
            };
            saveCursorState(cursor, input.harnessHome);
        }
        throw new Error(sanitizeErrorMessage(body?.error || `配对失败（HTTP ${res.status}）`, [pairCode]));
    }
    return bindHarnessCollector({
        endpoint,
        deviceId: body.deviceId || deviceId,
        deviceLabel,
        accessToken: body.accessToken,
        accessExpiresAt: body.accessExpiresAt ?? null,
        refreshToken: body.refreshToken,
        refreshExpiresAt: body.refreshExpiresAt ?? null,
        bindingLogicalDate: body.bindingLogicalDate ?? null,
        accountZone: body.accountZone ?? null,
        allowRebind: input.allowRebind ?? true,
        harnessHome: input.harnessHome,
        now,
    });
}
function loadCursorState(harnessHome) {
    const filePath = external_node_path_namespaceObject["default"].join(resolveHarnessHomeDir(harnessHome), 'state.json');
    if (!external_node_fs_namespaceObject["default"].existsSync(filePath))
        return createEmptyCursorState();
    try {
        const parsed = JSON.parse(external_node_fs_namespaceObject["default"].readFileSync(filePath, 'utf8'));
        const authStatus = parsed.authStatus === 'revoked' || parsed.authStatus === 'reauth_required' ? parsed.authStatus : 'ok';
        return {
            ...createEmptyCursorState(),
            ...parsed,
            authStatus,
            authErrorCode: typeof parsed.authErrorCode === 'string' ? parsed.authErrorCode : null,
            revokedAt: typeof parsed.revokedAt === 'string' ? parsed.revokedAt : null,
            committedInsightsFingerprint: typeof parsed.committedInsightsFingerprint === 'string' ? parsed.committedInsightsFingerprint : null,
            pendingInsightsDirty: Boolean(parsed.pendingInsightsDirty),
            lastRejectedFormalKeys: Array.isArray(parsed.lastRejectedFormalKeys) ? parsed.lastRejectedFormalKeys : [],
            committedTodayBuckets: parsed.committedTodayBuckets && typeof parsed.committedTodayBuckets === 'object' ? parsed.committedTodayBuckets : {},
            pendingTodayBuckets: parsed.pendingTodayBuckets && typeof parsed.pendingTodayBuckets === 'object' ? parsed.pendingTodayBuckets : {},
            committedHistoryBuckets: parsed.committedHistoryBuckets && typeof parsed.committedHistoryBuckets === 'object' ? parsed.committedHistoryBuckets : {},
            pendingHistoryBuckets: parsed.pendingHistoryBuckets && typeof parsed.pendingHistoryBuckets === 'object' ? parsed.pendingHistoryBuckets : {},
            lastDetectedTools: Array.isArray(parsed.lastDetectedTools) ? parsed.lastDetectedTools : [],
            activeIncident: parsed.activeIncident && typeof parsed.activeIncident === 'object' ? parsed.activeIncident : null,
            lastResolvedIncident: parsed.lastResolvedIncident && typeof parsed.lastResolvedIncident === 'object'
                ? parsed.lastResolvedIncident
                : null,
            watcherDegraded: Boolean(parsed.watcherDegraded),
            watcherDiagId: typeof parsed.watcherDiagId === 'string' ? parsed.watcherDiagId : null,
            diagNextFlushAtMs: typeof parsed.diagNextFlushAtMs === 'number' && Number.isFinite(parsed.diagNextFlushAtMs)
                ? parsed.diagNextFlushAtMs
                : null,
        };
    }
    catch {
        return createEmptyCursorState();
    }
}
function saveCursorState(state, harnessHome) {
    const filePath = external_node_path_namespaceObject["default"].join(resolveHarnessHomeDir(harnessHome), 'state.json');
    writeJsonAtomic(filePath, state, 0o600);
}
// ===== 单一本机采集运行时锁（Electron / daemon / one-shot 协同互斥 + 真实存活检测） =====
function isPidAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0)
        return false;
    try {
        process.kill(pid, 0);
        return true;
    }
    catch (err) {
        return err?.code === 'EPERM';
    }
}
function inspectRuntimeLock(harnessHome) {
    const lockFile = external_node_path_namespaceObject["default"].join(resolveHarnessHomeDir(harnessHome), 'runtime.lock');
    if (!external_node_fs_namespaceObject["default"].existsSync(lockFile)) {
        return { alive: false, pid: null, owner: null, startedAt: null, heartbeatAt: null };
    }
    try {
        const parsed = JSON.parse(external_node_fs_namespaceObject["default"].readFileSync(lockFile, 'utf8'));
        const pid = typeof parsed.pid === 'number' ? parsed.pid : null;
        const alive = pid !== null && isPidAlive(pid);
        return {
            alive,
            pid: alive ? pid : null,
            owner: alive && parsed.owner ? parsed.owner : null,
            startedAt: alive ? (parsed.startedAt ?? null) : null,
            heartbeatAt: alive ? (parsed.heartbeatAt ?? null) : null,
        };
    }
    catch {
        return { alive: false, pid: null, owner: null, startedAt: null, heartbeatAt: null };
    }
}
function acquireRuntimeLock(owner, harnessHome) {
    const home = resolveHarnessHomeDir(harnessHome);
    const lockFile = external_node_path_namespaceObject["default"].join(home, 'runtime.lock');
    external_node_fs_namespaceObject["default"].mkdirSync(home, { recursive: true, mode: 0o700 });
    const existing = inspectRuntimeLock(home);
    if (existing.alive && existing.pid !== process.pid) {
        return {
            acquired: false,
            release: () => { },
            touch: () => { },
            existing,
        };
    }
    const token = external_node_crypto_namespaceObject["default"].randomBytes(6).toString('hex');
    const startedAt = new Date().toISOString();
    const writeLock = () => {
        writeJsonAtomic(lockFile, { pid: process.pid, owner, token, startedAt, heartbeatAt: new Date().toISOString() }, 0o600);
    };
    writeLock();
    const release = () => {
        try {
            if (!external_node_fs_namespaceObject["default"].existsSync(lockFile))
                return;
            const cur = JSON.parse(external_node_fs_namespaceObject["default"].readFileSync(lockFile, 'utf8'));
            if (cur.token === token)
                external_node_fs_namespaceObject["default"].unlinkSync(lockFile);
        }
        catch {
            // ignore cleanup errors
        }
    };
    return {
        acquired: true,
        release,
        touch: writeLock,
        existing: { alive: true, pid: process.pid, owner, startedAt, heartbeatAt: startedAt },
    };
}
/**
 * 轻量非阻塞 Hook 信号写入：
 * - 只记录 { harness, event, receivedAt }；
 * - 严格丢弃任何原始提示词、代码、路径或模型输出；
 * - 不做任何网络请求，毫秒级返回，保护宿主关键路径。
 */
function recordHookSignal(input) {
    const normalizedHarness = VALID_TOOL_IDS.has(input.harness)
        ? input.harness
        : 'claude-code';
    const cleanEvent = (input.event || 'Stop').replace(/[^a-zA-Z0-9._:/-]/g, '').slice(0, 48) || 'Stop';
    const record = {
        harness: normalizedHarness,
        event: cleanEvent,
        receivedAt: (input.now ?? new Date()).toISOString(),
    };
    const home = resolveHarnessHomeDir(input.harnessHome);
    external_node_fs_namespaceObject["default"].mkdirSync(home, { recursive: true, mode: 0o700 });
    const signalFile = external_node_path_namespaceObject["default"].join(home, 'signals.ndjson');
    external_node_fs_namespaceObject["default"].appendFileSync(signalFile, JSON.stringify(record) + '\n', { encoding: 'utf8', mode: 0o600 });
    return record;
}
/**
 * 解析 Codex App Server JSON-RPC 通知行（仅提取是否为回合完成/用量通知信号，绝不保留对话正文）
 */
function parseCodexAppServerSignalLine(rawLine) {
    const trimmed = rawLine.trim();
    if (!trimmed || !trimmed.startsWith('{'))
        return null;
    let obj;
    try {
        obj = JSON.parse(trimmed);
    }
    catch {
        return null;
    }
    const method = typeof obj.method === 'string' ? obj.method : typeof obj.type === 'string' ? obj.type : '';
    if (method === 'turn/completed' ||
        method === 'thread/tokenUsage/updated' ||
        method === 'codex/event/token_count' ||
        method === 'token_count' ||
        method === 'task_complete') {
        return { harness: 'codex', event: method };
    }
    return null;
}
function consumeSignalQueue(harnessHome, prevOffset) {
    const signalFile = external_node_path_namespaceObject["default"].join(harnessHome, 'signals.ndjson');
    if (!external_node_fs_namespaceObject["default"].existsSync(signalFile))
        return { signals: [], nextOffset: 0 };
    let stat;
    try {
        stat = external_node_fs_namespaceObject["default"].statSync(signalFile);
    }
    catch {
        return { signals: [], nextOffset: prevOffset };
    }
    const startOffset = stat.size < prevOffset ? 0 : prevOffset;
    if (stat.size <= startOffset) {
        return { signals: [], nextOffset: stat.size };
    }
    const len = stat.size - startOffset;
    const buf = Buffer.alloc(len);
    const fd = external_node_fs_namespaceObject["default"].openSync(signalFile, 'r');
    try {
        external_node_fs_namespaceObject["default"].readSync(fd, buf, 0, len, startOffset);
    }
    finally {
        external_node_fs_namespaceObject["default"].closeSync(fd);
    }
    const text = buf.toString('utf8');
    const signals = [];
    for (const line of text.split('\n')) {
        const t = line.trim();
        if (!t)
            continue;
        try {
            const parsed = JSON.parse(t);
            if (parsed.harness && VALID_TOOL_IDS.has(parsed.harness)) {
                signals.push({
                    harness: parsed.harness,
                    event: typeof parsed.event === 'string' ? parsed.event : 'Stop',
                    receivedAt: typeof parsed.receivedAt === 'string' ? parsed.receivedAt : new Date().toISOString(),
                });
            }
        }
        catch {
            // ignore malformed line
        }
    }
    if (stat.size > 256 * 1024) {
        try {
            external_node_fs_namespaceObject["default"].truncateSync(signalFile, 0);
            return { signals, nextOffset: 0 };
        }
        catch {
            // fallback to keeping offset
        }
    }
    return { signals, nextOffset: stat.size };
}
function bucketKey(b) {
    return `${b.logicalDate}#${b.hour}`;
}
function parseBucketKey(key, tokens) {
    const [logicalDate, hourStr] = key.split('#');
    const hour = Number(hourStr);
    if (!logicalDate || !/^\d{4}-\d{2}-\d{2}$/.test(logicalDate))
        return null;
    if (!Number.isInteger(hour) || hour < 0 || hour > 23)
        return null;
    const safe = Math.min(HOURLY_HARD_CAP, Math.max(0, Math.round(tokens)));
    if (safe <= 0)
        return null;
    return { logicalDate, hour, tokens: safe };
}
/**
 * 严格脱敏上传载荷：仅保留归一化数字与统计字段，绝不含代码、提示词、日志、路径或凭证
 */
function sanitizeInsightsPayload(insights) {
    return {
        updatedAt: insights.updatedAt,
        windowDays: insights.windowDays,
        todayLogicalDate: insights.todayLogicalDate,
        todayEffectiveTokens: Math.max(0, Math.round(insights.todayEffectiveTokens)),
        todayInputTokens: insights.todayInputTokens,
        todayOutputTokens: insights.todayOutputTokens,
        todayCacheCreationTokens: insights.todayCacheCreationTokens,
        todayCacheReadTokens: Math.max(0, Math.round(insights.todayCacheReadTokens)),
        todayEstimatedUsd: insights.todayEstimatedUsd,
        todayCacheSavedUsd: insights.todayCacheSavedUsd,
        todayRequestsCount: insights.todayRequestsCount,
        todayAvgTokensPerRequest: insights.todayAvgTokensPerRequest,
        totalEffectiveTokens: Math.max(0, Math.round(insights.totalEffectiveTokens)),
        totalInputTokens: insights.totalInputTokens,
        totalOutputTokens: insights.totalOutputTokens,
        totalCacheCreationTokens: insights.totalCacheCreationTokens,
        totalCacheReadTokens: Math.max(0, Math.round(insights.totalCacheReadTokens)),
        totalEstimatedUsd: insights.totalEstimatedUsd,
        totalCacheSavedUsd: insights.totalCacheSavedUsd,
        requestsCount: insights.requestsCount,
        avgTokensPerRequest: insights.avgTokensPerRequest,
        cacheReadReportedEntries: insights.cacheReadReportedEntries,
        cacheReadMissingEntries: insights.cacheReadMissingEntries,
        todayCacheReadReportedEntries: insights.todayCacheReadReportedEntries,
        todayCacheReadMissingEntries: insights.todayCacheReadMissingEntries,
        burnRatePerMin: insights.burnRatePerMin,
        todayActiveMinutes: insights.todayActiveMinutes,
        hourlyToday: insights.hourlyToday,
        hourlyAvg30d: insights.hourlyAvg30d,
        hourlyBaselineAvg: insights.hourlyBaselineAvg,
        busiestHour: insights.busiestHour,
        todayActiveHours: insights.todayActiveHours,
        yesterdaySameTimeEffectiveTokens: insights.yesterdaySameTimeEffectiveTokens,
        todayVsYesterdayPct: insights.todayVsYesterdayPct,
        byTool: insights.byTool.map((t) => ({
            tool: t.tool,
            effectiveTokens: Math.max(0, Math.round(t.effectiveTokens)),
            cacheReadTokens: Math.max(0, Math.round(t.cacheReadTokens)),
            estimatedUsd: t.estimatedUsd,
            entriesCount: t.entriesCount,
            cacheReadReportedEntries: t.cacheReadReportedEntries,
            cacheReadMissingEntries: t.cacheReadMissingEntries,
        })),
        byModel: insights.byModel.map((m) => ({
            modelFamily: m.modelFamily.slice(0, 32),
            effectiveTokens: Math.max(0, Math.round(m.effectiveTokens)),
            cacheReadTokens: Math.max(0, Math.round(m.cacheReadTokens)),
            estimatedUsd: m.estimatedUsd,
            entriesCount: m.entriesCount,
        })),
        detectedTools: [...new Set(insights.detectedTools)],
    };
}
/**
 * 计算诊断摘要的内容指纹（排除 updatedAt），使「仅 cacheRead / 请求数 / 模型 / 缺失字段标记」变化也能准确触发同步
 */
function computeInsightsDiagnosticFingerprint(insights) {
    const payload = {
        d: insights.todayLogicalDate,
        te: insights.todayEffectiveTokens,
        ti: insights.todayInputTokens ?? 0,
        to: insights.todayOutputTokens ?? 0,
        tcc: insights.todayCacheCreationTokens ?? 0,
        tcr: insights.todayCacheReadTokens,
        tr: insights.todayRequestsCount ?? 0,
        trr: insights.todayCacheReadReportedEntries ?? 0,
        trm: insights.todayCacheReadMissingEntries ?? 0,
        we: insights.totalEffectiveTokens,
        wi: insights.totalInputTokens ?? 0,
        wo: insights.totalOutputTokens ?? 0,
        wcc: insights.totalCacheCreationTokens ?? 0,
        wcr: insights.totalCacheReadTokens,
        wr: insights.requestsCount ?? 0,
        wrr: insights.cacheReadReportedEntries ?? 0,
        wrm: insights.cacheReadMissingEntries ?? 0,
        bt: insights.byTool,
        bm: insights.byModel,
        dt: [...insights.detectedTools].sort(),
    };
    return external_node_crypto_namespaceObject["default"].createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 24);
}
function hasMeaningfulDiagnostics(insights) {
    return (insights.todayEffectiveTokens > 0 ||
        insights.todayCacheReadTokens > 0 ||
        (insights.todayRequestsCount ?? 0) > 0 ||
        insights.totalEffectiveTokens > 0 ||
        insights.totalCacheReadTokens > 0 ||
        (insights.requestsCount ?? 0) > 0 ||
        (insights.cacheReadMissingEntries ?? 0) > 0);
}
function isAccessTokenExpiringSoon(expiresAt, nowMs) {
    if (!expiresAt)
        return false;
    const expMs = Date.parse(expiresAt);
    if (!Number.isFinite(expMs))
        return false;
    return expMs - nowMs <= ACCESS_REFRESH_LEAD_MS;
}
/**
 * 统一本地采集与可靠同步引擎：
 * 1. 复用统一规则引擎 scanLocalUsage + splitUsageBucketsByLogicalToday，统一对齐账号时区 04:00 切日；
 * 2. 支持设备级 usage:write 凭证自动单飞续期，严格区分网络错误重试、设备撤销与需重新授权，绝不循环刷新；
 * 3. 首次同步将前 30 天历史桶与绑定日起正式桶严格分流，并按服务端实际回执（receipt）推进游标，断网跨 04:00 绝不丢正式桶；
 * 4. 仅 cache 或诊断字段变化时也能准确上报更新；
 * 5. 写入成功前绝不推进 committed 游标，撤销/断网完整保护待发队列。
 */
class HarnessSyncEngine {
    harnessHome;
    constructor(harnessHome) {
        this.harnessHome = resolveHarnessHomeDir(harnessHome);
    }
    getBinding() {
        return loadBindingConfig(this.harnessHome);
    }
    getState() {
        return loadCursorState(this.harnessHome);
    }
    /**
     * 仅本地扫描与规则归一化（不上传，供只读 MCP 与诊断使用）
     */
    scanOnly(options = {}) {
        const now = options.now ?? new Date();
        const days = Math.max(1, Math.min(90, options.days ?? 30));
        const tz = options.timeZone ?? options.scanOptions?.timeZone ?? this.getBinding()?.accountZone ?? undefined;
        const scan = scanLocalUsage({
            ...(options.scanOptions ?? {}),
            days,
            now,
            ...(tz ? { timeZone: tz } : {}),
        });
        const split = splitUsageBucketsByLogicalToday(scan.buckets, { now, maxHistoryDays: days, timeZone: tz });
        return { scan, split };
    }
    async refreshDeviceCredentialSingleFlight(binding, fetchFn) {
        if (binding.authMode !== 'device' || !binding.refreshToken) {
            return {
                ok: false,
                kind: 'reauth_required',
                code: 'NO_REFRESH_TOKEN',
                message: '当前绑定缺少设备续期凭证，请在灵屿网页重新授权',
            };
        }
        const existingPromise = activeRefreshLocks.get(this.harnessHome);
        if (existingPromise)
            return existingPromise;
        const task = (async () => {
            const secrets = [binding.syncToken, binding.accessToken ?? '', binding.refreshToken ?? ''].filter(Boolean);
            try {
                const res = await fetchFn(`${binding.endpoint}/api/collector/refresh`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        deviceId: binding.deviceId,
                        refreshToken: binding.refreshToken,
                    }),
                    signal: AbortSignal.timeout(15_000),
                    redirect: 'error',
                });
                const body = (await res.json().catch(() => null));
                if (res.status === 401 || res.status === 403) {
                    const code = body?.code || 'INVALID_TOKEN';
                    if (code === 'DEVICE_REVOKED') {
                        return {
                            ok: false,
                            kind: 'revoked',
                            code,
                            message: sanitizeErrorMessage(body?.error || '该设备授权已被撤销', secrets),
                            serverStatus: res.status,
                            diagId: isValidDiagnosticId(body?.diagId) ? body.diagId : null,
                            diagRecorded: Boolean(body?.diagRecorded),
                        };
                    }
                    return {
                        ok: false,
                        kind: 'reauth_required',
                        code,
                        message: sanitizeErrorMessage(body?.error || '设备授权已失效，请在灵屿网页重新授权', secrets),
                        serverStatus: res.status,
                        diagId: isValidDiagnosticId(body?.diagId) ? body.diagId : null,
                        diagRecorded: Boolean(body?.diagRecorded),
                    };
                }
                if (!res.ok || !body?.accessToken || !body?.refreshToken) {
                    return {
                        ok: false,
                        kind: 'transient',
                        code: `HTTP_${res.status}`,
                        message: sanitizeErrorMessage(body?.error || `HTTP ${res.status}`, secrets),
                        serverStatus: res.status,
                        diagId: isValidDiagnosticId(body?.diagId) ? body.diagId : null,
                        diagRecorded: Boolean(body?.diagRecorded),
                    };
                }
                const updated = {
                    ...binding,
                    version: 2,
                    authMode: 'device',
                    deviceId: body.deviceId || binding.deviceId,
                    syncToken: body.accessToken,
                    accessToken: body.accessToken,
                    accessExpiresAt: body.accessExpiresAt ?? null,
                    refreshToken: body.refreshToken,
                    refreshExpiresAt: body.refreshExpiresAt ?? binding.refreshExpiresAt ?? null,
                    bindingLogicalDate: body.bindingLogicalDate ?? binding.bindingLogicalDate ?? null,
                    accountZone: isValidTimeZone(body.accountZone) ? body.accountZone : binding.accountZone ?? null,
                    scope: 'usage:write',
                };
                saveBindingConfig(updated, this.harnessHome);
                return { ok: true, binding: updated };
            }
            catch (err) {
                return {
                    ok: false,
                    kind: 'transient',
                    code: 'NETWORK_ERROR',
                    message: sanitizeErrorMessage(err, secrets),
                    serverStatus: 0,
                    isTimeout: isTimeoutError(err),
                };
            }
        })();
        activeRefreshLocks.set(this.harnessHome, task);
        try {
            return await task;
        }
        finally {
            if (activeRefreshLocks.get(this.harnessHome) === task) {
                activeRefreshLocks.delete(this.harnessHome);
            }
        }
    }
    /**
     * 将本地有限队列中的结构化诊断补报到灵屿第一方后台（非阻塞、限流、防递归）：
     * - 上报失败绝不影响用量同步，绝不产生新的诊断事件，避免递归风暴；
     * - 撤销或认证失效时保留队列不动，待重新授权后再补报。
     */
    async flushDiagnosticQueue(options = {}) {
        const queue = loadDiagnosticQueue(this.harnessHome);
        if (queue.length === 0)
            return { flushed: 0, remaining: 0, skippedReason: 'empty' };
        const binding = this.getBinding();
        const state = this.getState();
        if (!binding || state.authStatus !== 'ok') {
            return { flushed: 0, remaining: queue.length, skippedReason: 'auth_or_unbound' };
        }
        const now = options.now ?? new Date();
        const nowMs = now.getTime();
        if (!options.force && state.diagNextFlushAtMs !== null && nowMs < state.diagNextFlushAtMs) {
            return { flushed: 0, remaining: queue.length, skippedReason: 'rate_limited' };
        }
        const batch = queue.slice(0, MAX_DIAG_BATCH_SIZE);
        const fetchFn = options.fetchImpl ?? globalThis.fetch;
        const activeToken = binding.accessToken || binding.syncToken;
        try {
            const res = await fetchFn(`${binding.endpoint}/api/collector/diagnostics`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-lingyu-token': activeToken,
                },
                body: JSON.stringify({
                    deviceId: binding.deviceId,
                    events: batch,
                }),
                signal: AbortSignal.timeout(8_000),
                redirect: 'error',
            });
            if (res.status === 429) {
                state.diagNextFlushAtMs = nowMs + DIAG_RATE_LIMIT_BACKOFF_MS;
                saveCursorState(state, this.harnessHome);
                return { flushed: 0, remaining: queue.length, skippedReason: 'http_429' };
            }
            if (!res.ok) {
                await res.body?.cancel?.().catch?.(() => undefined);
                state.diagNextFlushAtMs = nowMs + DIAG_FLUSH_MIN_INTERVAL_MS;
                saveCursorState(state, this.harnessHome);
                return { flushed: 0, remaining: queue.length, skippedReason: `http_${res.status}` };
            }
            const remaining = queue.slice(batch.length);
            saveDiagnosticQueue(remaining, this.harnessHome);
            state.diagNextFlushAtMs = nowMs + DIAG_FLUSH_MIN_INTERVAL_MS;
            saveCursorState(state, this.harnessHome);
            return { flushed: batch.length, remaining: remaining.length };
        }
        catch {
            // 网络异常或任意报错静默保留在本地有限队列，绝不递归写诊断
            state.diagNextFlushAtMs = nowMs + DIAG_FLUSH_MIN_INTERVAL_MS;
            saveCursorState(state, this.harnessHome);
            return { flushed: 0, remaining: queue.length, skippedReason: 'network_error' };
        }
    }
    async runSyncCycle(options = {}) {
        const now = options.now ?? new Date();
        const nowMs = now.getTime();
        let binding = this.getBinding();
        const accountZone = binding?.accountZone ?? options.scanOptions?.timeZone ?? undefined;
        const todayLogicalDate = getLogicalDateForTime(now, accountZone);
        const state = this.getState();
        // 消费已到达的轻量钩子信号（连击信号一次性折叠）
        const consumed = consumeSignalQueue(this.harnessHome, state.signalOffsetBytes);
        state.signalOffsetBytes = consumed.nextOffset;
        if (consumed.signals.length > 0) {
            state.lastSignalAt = consumed.signals[consumed.signals.length - 1].receivedAt;
        }
        if (!binding) {
            saveCursorState(state, this.harnessHome);
            return {
                status: 'unbound',
                authStatus: state.authStatus,
                todayLogicalDate,
                signalsConsumed: consumed.signals.length,
                todayBucketsUploaded: 0,
                historyBucketsUploaded: 0,
                insightsUploaded: false,
                refreshedToken: false,
                rejectedFormalCount: 0,
                pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
                pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
                totalEffectiveToday: 0,
                detectedTools: state.lastDetectedTools,
                retryCount: state.retryCount,
                nextRetryAt: state.nextRetryAtMs ? new Date(state.nextRetryAtMs).toISOString() : null,
                error: '尚未完成一次性绑定',
                diagId: state.activeIncident?.diagId ?? null,
                diagStage: state.activeIncident?.stage ?? null,
                diagErrorCode: state.activeIncident?.errorCode ?? null,
                diagQueueLength: loadDiagnosticQueue(this.harnessHome).length,
                diagnosticsFlushed: 0,
            };
        }
        const recordClientIncident = (params) => {
            const sameActive = state.activeIncident &&
                state.activeIncident.stage === params.stage &&
                state.activeIncident.errorCode === params.errorCode &&
                state.activeIncident.hostCategory === params.hostCategory;
            const stableDiagId = isValidDiagnosticId(params.serverDiagId)
                ? params.serverDiagId
                : sameActive
                    ? state.activeIncident.diagId
                    : generateDiagnosticId();
            if (!params.alreadyRecordedByServer) {
                enqueueLocalDiagnostic({
                    diagId: stableDiagId,
                    eventKind: params.eventKind ?? 'failure',
                    stage: params.stage,
                    errorCode: params.errorCode,
                    hostCategory: params.hostCategory,
                    serverResponseCategory: params.serverResponseCategory,
                    retryState: params.retryState,
                    retryCount: params.retryCount,
                    now,
                }, this.harnessHome);
            }
            state.activeIncident = {
                diagId: stableDiagId,
                stage: params.stage,
                errorCode: params.errorCode,
                hostCategory: params.hostCategory,
                serverResponseCategory: params.serverResponseCategory,
                retryState: params.retryState,
                retryCount: params.retryCount,
                startedAt: sameActive ? state.activeIncident.startedAt : now.toISOString(),
                lastOccurredAt: now.toISOString(),
                queuedPending: params.queuedPending,
            };
            return stableDiagId;
        };
        // 扫描近 N 天日志并严格按账号时区 04:00 切日分离「今日」与「前 N 天历史」
        const days = Math.max(1, Math.min(90, options.days ?? 30));
        let scan;
        let split;
        try {
            const scanned = this.scanOnly({
                days,
                now,
                timeZone: accountZone,
                scanOptions: options.scanOptions,
            });
            scan = scanned.scan;
            split = scanned.split;
        }
        catch {
            const diagId = recordClientIncident({
                stage: 'aggregate',
                errorCode: 'AGGREGATE_ERROR',
                hostCategory: deriveHostCategoryFromTools(state.lastDetectedTools, 'cli'),
                serverResponseCategory: 'none',
                retryState: 'scheduled',
                retryCount: state.retryCount + 1,
                queuedPending: Object.keys(state.pendingTodayBuckets).length > 0,
            });
            state.retryCount += 1;
            state.nextRetryAtMs = nowMs + Math.min(MAX_RETRY_BACKOFF_MS, 5_000 * Math.pow(2, Math.min(state.retryCount - 1, 8)));
            state.lastError = '本地用量聚合异常';
            saveCursorState(state, this.harnessHome);
            return {
                status: 'retry_scheduled',
                authStatus: state.authStatus,
                todayLogicalDate,
                signalsConsumed: consumed.signals.length,
                todayBucketsUploaded: 0,
                historyBucketsUploaded: 0,
                insightsUploaded: false,
                refreshedToken: false,
                rejectedFormalCount: 0,
                pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
                pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
                totalEffectiveToday: state.lastTodayEffectiveTokens,
                detectedTools: state.lastDetectedTools,
                retryCount: state.retryCount,
                nextRetryAt: new Date(state.nextRetryAtMs).toISOString(),
                error: state.lastError,
                diagId,
                diagStage: 'aggregate',
                diagErrorCode: 'AGGREGATE_ERROR',
                diagQueueLength: loadDiagnosticQueue(this.harnessHome).length,
                diagnosticsFlushed: 0,
            };
        }
        state.lastScannedAt = now.toISOString();
        state.lastDetectedTools = scan.insights.detectedTools;
        state.lastTodayLogicalDate = split.todayLogicalDate;
        state.lastTodayEffectiveTokens = split.todayBuckets.reduce((sum, b) => sum + b.tokens, 0);
        // 捕获读取/解析与宿主探测阶段的结构化诊断（不阻塞已成功解析的有效桶）
        const scanDiag = scan.diagnostics;
        const hostCat = deriveHostCategoryFromTools(scan.insights.detectedTools, 'cli');
        if (scanDiag) {
            const affectedCat = deriveHostCategoryFromTools(scanDiag.affectedTools, hostCat);
            if (scanDiag.sqliteErrors > 0) {
                recordClientIncident({
                    stage: 'read_parse',
                    errorCode: 'SQLITE_READ_ERROR',
                    hostCategory: 'opencode',
                    serverResponseCategory: 'none',
                    retryState: 'none',
                    retryCount: 0,
                    queuedPending: Object.keys(state.pendingTodayBuckets).length > 0,
                });
            }
            else if (scanDiag.readErrors > 0) {
                recordClientIncident({
                    stage: 'read_parse',
                    errorCode: 'LOG_READ_ERROR',
                    hostCategory: affectedCat,
                    serverResponseCategory: 'none',
                    retryState: 'none',
                    retryCount: 0,
                    queuedPending: Object.keys(state.pendingTodayBuckets).length > 0,
                });
            }
            else if (scanDiag.parseErrors > 0) {
                recordClientIncident({
                    stage: 'read_parse',
                    errorCode: 'LOG_PARSE_ERROR',
                    hostCategory: affectedCat,
                    serverResponseCategory: 'none',
                    retryState: 'none',
                    retryCount: 0,
                    queuedPending: Object.keys(state.pendingTodayBuckets).length > 0,
                });
            }
            else if (scanDiag.unreadableDirs > 0) {
                recordClientIncident({
                    stage: 'detect_host',
                    errorCode: 'HOST_DIR_UNREADABLE',
                    hostCategory: affectedCat,
                    serverResponseCategory: 'none',
                    retryState: 'none',
                    retryCount: 0,
                    queuedPending: Object.keys(state.pendingTodayBuckets).length > 0,
                });
            }
            else if (scan.insights.detectedTools.length === 0 && scan.rawEntriesFound === 0) {
                // 仅在首次进入未发现工具状态时记录一次，避免轮询刷屏
                if (state.activeIncident?.errorCode !== 'NO_TOOLS_DETECTED') {
                    recordClientIncident({
                        stage: 'detect_host',
                        errorCode: 'NO_TOOLS_DETECTED',
                        hostCategory: 'unknown',
                        serverResponseCategory: 'none',
                        retryState: 'none',
                        retryCount: 0,
                        queuedPending: false,
                    });
                }
            }
            else if (scan.insights.detectedTools.length > 0 &&
                scan.rawEntriesFound === 0 &&
                Object.keys(state.committedTodayBuckets).length === 0 &&
                Object.keys(state.pendingTodayBuckets).length === 0) {
                if (state.activeIncident?.errorCode !== 'TOOLS_NO_USAGE_LOGS') {
                    recordClientIncident({
                        stage: 'detect_host',
                        errorCode: 'TOOLS_NO_USAGE_LOGS',
                        hostCategory: hostCat,
                        serverResponseCategory: 'none',
                        retryState: 'none',
                        retryCount: 0,
                        queuedPending: false,
                    });
                }
            }
        }
        // 1. 将绑定日起的新增或增长正式桶并入待发队列（单调取最大值，断网跨日也能保留）
        let discoveredDelta = false;
        const bindingDate = binding.bindingLogicalDate ?? getLogicalDateForTime(new Date(binding.boundAt), accountZone);
        const lateFormalBuckets = split.historyBuckets.filter((b) => b.logicalDate >= bindingDate);
        for (const b of [...lateFormalBuckets, ...split.todayBuckets]) {
            const k = bucketKey(b);
            const committed = state.committedTodayBuckets[k] ?? 0;
            const pending = state.pendingTodayBuckets[k] ?? 0;
            if (b.tokens > committed && b.tokens > pending) {
                state.pendingTodayBuckets[k] = b.tokens;
                discoveredDelta = true;
            }
        }
        // 2. 首次同步时将早于绑定日的历史桶放入独立 pendingHistoryBuckets（绝不点亮第 1 颗正式新星）
        const shouldIncludeHistory = options.includeInitialHistory !== false && !state.initialHistorySynced;
        if (shouldIncludeHistory) {
            for (const b of split.historyBuckets) {
                if (b.logicalDate >= bindingDate)
                    continue;
                const k = bucketKey(b);
                const committed = state.committedHistoryBuckets[k] ?? 0;
                const pending = state.pendingHistoryBuckets[k] ?? 0;
                if (b.tokens > committed && b.tokens > pending) {
                    state.pendingHistoryBuckets[k] = b.tokens;
                    discoveredDelta = true;
                }
            }
        }
        // 清理已提交且早于今日的残留键，未提交的跨日正式桶完整保留直到收到服务端回执
        for (const [k, tokens] of Object.entries(state.pendingTodayBuckets)) {
            const d = k.slice(0, 10);
            if (d < split.todayLogicalDate && (state.committedTodayBuckets[k] ?? 0) >= tokens) {
                delete state.pendingTodayBuckets[k];
            }
        }
        // 3. 诊断/仅缓存变化检测：即便有效 Token 未增加，只要 cacheRead / 模型 / 请求数等诊断变化即触发更新
        const sanitizedInsights = sanitizeInsightsPayload(scan.insights);
        const insightsFingerprint = computeInsightsDiagnosticFingerprint(sanitizedInsights);
        if (hasMeaningfulDiagnostics(sanitizedInsights) &&
            insightsFingerprint !== state.committedInsightsFingerprint) {
            state.pendingInsightsDirty = true;
            state.pendingInsights = sanitizedInsights;
            discoveredDelta = true;
        }
        if (discoveredDelta ||
            Object.keys(state.pendingTodayBuckets).length > 0 ||
            Object.keys(state.pendingHistoryBuckets).length > 0 ||
            state.pendingInsightsDirty) {
            state.pendingInsights = sanitizedInsights;
            if (state.mergeWindowStartedAtMs === null) {
                state.mergeWindowStartedAtMs = nowMs;
            }
        }
        // 若设备已撤销或需重新授权：立刻停止发网重试，同时完整保护所有已排队待发桶！
        if (state.authStatus === 'revoked' || state.authStatus === 'reauth_required') {
            saveCursorState(state, this.harnessHome);
            return {
                status: state.authStatus === 'revoked' ? 'revoked' : 'auth_required',
                authStatus: state.authStatus,
                todayLogicalDate,
                signalsConsumed: consumed.signals.length,
                todayBucketsUploaded: 0,
                historyBucketsUploaded: 0,
                insightsUploaded: false,
                refreshedToken: false,
                rejectedFormalCount: 0,
                pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
                pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
                totalEffectiveToday: state.lastTodayEffectiveTokens,
                detectedTools: state.lastDetectedTools,
                retryCount: state.retryCount,
                nextRetryAt: null,
                error: state.lastError,
            };
        }
        const pendingTodayKeys = Object.keys(state.pendingTodayBuckets);
        const pendingHistoryKeys = Object.keys(state.pendingHistoryBuckets);
        const hasPending = pendingTodayKeys.length > 0 || pendingHistoryKeys.length > 0 || state.pendingInsightsDirty;
        if (!hasPending) {
            state.mergeWindowStartedAtMs = null;
            saveCursorState(state, this.harnessHome);
            let diagnosticsFlushed = 0;
            if (!options.skipDiagnosticFlush && loadDiagnosticQueue(this.harnessHome).length > 0) {
                const flushedRes = await this.flushDiagnosticQueue({
                    now,
                    fetchImpl: options.fetchImpl,
                    force: Boolean(options.forceFlush),
                });
                diagnosticsFlushed = flushedRes.flushed;
            }
            return {
                status: 'noop',
                authStatus: state.authStatus,
                todayLogicalDate,
                signalsConsumed: consumed.signals.length,
                todayBucketsUploaded: 0,
                historyBucketsUploaded: 0,
                insightsUploaded: false,
                refreshedToken: false,
                rejectedFormalCount: 0,
                pendingTodayCount: 0,
                pendingHistoryCount: 0,
                totalEffectiveToday: state.lastTodayEffectiveTokens,
                detectedTools: state.lastDetectedTools,
                retryCount: state.retryCount,
                nextRetryAt: null,
                error: null,
                diagId: state.activeIncident?.diagId ?? null,
                diagStage: state.activeIncident?.stage ?? null,
                diagErrorCode: state.activeIncident?.errorCode ?? null,
                diagQueueLength: loadDiagnosticQueue(this.harnessHome).length,
                diagnosticsFlushed,
            };
        }
        // 断网重试退避门控（forceFlush 可立即重试）
        if (!options.forceFlush && state.nextRetryAtMs !== null && nowMs < state.nextRetryAtMs) {
            saveCursorState(state, this.harnessHome);
            return {
                status: 'backoff',
                authStatus: state.authStatus,
                todayLogicalDate,
                signalsConsumed: consumed.signals.length,
                todayBucketsUploaded: 0,
                historyBucketsUploaded: 0,
                insightsUploaded: false,
                refreshedToken: false,
                rejectedFormalCount: 0,
                pendingTodayCount: pendingTodayKeys.length,
                pendingHistoryCount: pendingHistoryKeys.length,
                totalEffectiveToday: state.lastTodayEffectiveTokens,
                detectedTools: state.lastDetectedTools,
                retryCount: state.retryCount,
                nextRetryAt: new Date(state.nextRetryAtMs).toISOString(),
                error: state.lastError,
            };
        }
        // 30 分钟合并窗口门控（首次绑定未上传过时或 forceFlush 时立即发送；常规增量按 30 分钟窗口合并）
        const mergeWindowMs = Math.max(0, options.mergeWindowMs ?? DEFAULT_MERGE_WINDOW_MS);
        const isFirstEverUpload = !state.lastUploadedAt;
        const windowElapsed = state.mergeWindowStartedAtMs !== null && nowMs - state.mergeWindowStartedAtMs >= mergeWindowMs;
        if (!options.forceFlush && !isFirstEverUpload && mergeWindowMs > 0 && !windowElapsed) {
            saveCursorState(state, this.harnessHome);
            return {
                status: 'coalesced',
                authStatus: state.authStatus,
                todayLogicalDate,
                signalsConsumed: consumed.signals.length,
                todayBucketsUploaded: 0,
                historyBucketsUploaded: 0,
                insightsUploaded: false,
                refreshedToken: false,
                rejectedFormalCount: 0,
                pendingTodayCount: pendingTodayKeys.length,
                pendingHistoryCount: pendingHistoryKeys.length,
                totalEffectiveToday: state.lastTodayEffectiveTokens,
                detectedTools: state.lastDetectedTools,
                retryCount: state.retryCount,
                nextRetryAt: null,
                error: null,
            };
        }
        const todayToSend = [];
        for (const [k, tokens] of Object.entries(state.pendingTodayBuckets)) {
            const parsed = parseBucketKey(k, tokens);
            if (parsed)
                todayToSend.push(parsed);
        }
        const historyToSend = [];
        for (const [k, tokens] of Object.entries(state.pendingHistoryBuckets)) {
            const parsed = parseBucketKey(k, tokens);
            if (parsed)
                historyToSend.push(parsed);
        }
        // 写入前先持久化 pending 队列，保证崩溃/断网时游标与待发数据绝不丢失
        saveCursorState(state, this.harnessHome);
        const fetchFn = options.fetchImpl ?? globalThis.fetch;
        let refreshedToken = false;
        const markAuthBlocked = (kind, code, message, diagMeta) => {
            state.authStatus = kind;
            state.authErrorCode = code;
            if (kind === 'revoked')
                state.revokedAt = now.toISOString();
            state.nextRetryAtMs = null;
            state.lastError = message;
            const errCode = kind === 'revoked' || code === 'DEVICE_REVOKED'
                ? 'DEVICE_REVOKED'
                : code === 'REFRESH_EXPIRED'
                    ? 'REFRESH_EXPIRED'
                    : code === 'TOKEN_EXPIRED'
                        ? 'TOKEN_EXPIRED'
                        : 'AUTH_INVALID';
            const diagId = recordClientIncident({
                stage: diagMeta?.stage ?? 'upload',
                errorCode: errCode,
                hostCategory: hostCat,
                serverResponseCategory: classifyServerResponseCategory(diagMeta?.serverStatus ?? 401, code),
                retryState: 'blocked_auth',
                retryCount: state.retryCount,
                queuedPending: Object.keys(state.pendingTodayBuckets).length > 0 ||
                    Object.keys(state.pendingHistoryBuckets).length > 0,
                serverDiagId: diagMeta?.serverDiagId ?? null,
                alreadyRecordedByServer: Boolean(diagMeta?.alreadyRecordedByServer),
            });
            saveCursorState(state, this.harnessHome);
            return {
                status: kind === 'revoked' ? 'revoked' : 'auth_required',
                authStatus: state.authStatus,
                todayLogicalDate,
                signalsConsumed: consumed.signals.length,
                todayBucketsUploaded: 0,
                historyBucketsUploaded: 0,
                insightsUploaded: false,
                refreshedToken,
                rejectedFormalCount: 0,
                pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
                pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
                totalEffectiveToday: state.lastTodayEffectiveTokens,
                detectedTools: state.lastDetectedTools,
                retryCount: state.retryCount,
                nextRetryAt: null,
                error: state.lastError,
                diagId,
                diagStage: diagMeta?.stage ?? 'upload',
                diagErrorCode: errCode,
                diagQueueLength: loadDiagnosticQueue(this.harnessHome).length,
                diagnosticsFlushed: 0,
            };
        };
        const scheduleTransientRetry = (errMsg, diagMeta) => {
            state.retryCount += 1;
            const backoffMs = Math.min(MAX_RETRY_BACKOFF_MS, 5_000 * Math.pow(2, Math.min(state.retryCount - 1, 8)));
            state.nextRetryAtMs = nowMs + backoffMs;
            state.lastError = errMsg;
            const stage = diagMeta?.stage ?? 'upload';
            const errorCode = diagMeta?.errorCode ?? 'UPLOAD_NETWORK_ERROR';
            const diagId = recordClientIncident({
                stage,
                errorCode,
                hostCategory: hostCat,
                serverResponseCategory: diagMeta?.serverResponseCategory ?? 'network_error',
                retryState: 'scheduled',
                retryCount: state.retryCount,
                queuedPending: Object.keys(state.pendingTodayBuckets).length > 0 ||
                    Object.keys(state.pendingHistoryBuckets).length > 0,
                serverDiagId: diagMeta?.serverDiagId ?? null,
                alreadyRecordedByServer: Boolean(diagMeta?.alreadyRecordedByServer),
            });
            saveCursorState(state, this.harnessHome);
            return {
                status: 'retry_scheduled',
                authStatus: state.authStatus,
                todayLogicalDate,
                signalsConsumed: consumed.signals.length,
                todayBucketsUploaded: 0,
                historyBucketsUploaded: 0,
                insightsUploaded: false,
                refreshedToken,
                rejectedFormalCount: 0,
                pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
                pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
                totalEffectiveToday: state.lastTodayEffectiveTokens,
                detectedTools: state.lastDetectedTools,
                retryCount: state.retryCount,
                nextRetryAt: new Date(state.nextRetryAtMs).toISOString(),
                error: state.lastError,
                diagId,
                diagStage: stage,
                diagErrorCode: errorCode,
                diagQueueLength: loadDiagnosticQueue(this.harnessHome).length,
                diagnosticsFlushed: 0,
            };
        };
        // 主动续期：若短效 accessToken 将在 60s 内到期或已到期，先单飞续期一次
        if (binding.authMode === 'device' &&
            binding.refreshToken &&
            isAccessTokenExpiringSoon(binding.accessExpiresAt, nowMs)) {
            const refRes = await this.refreshDeviceCredentialSingleFlight(binding, fetchFn);
            if (!refRes.ok) {
                if (refRes.kind === 'revoked' || refRes.kind === 'reauth_required') {
                    return markAuthBlocked(refRes.kind, refRes.code, refRes.message, {
                        stage: 'token_refresh',
                        serverStatus: refRes.serverStatus,
                        serverDiagId: refRes.diagId,
                        alreadyRecordedByServer: refRes.diagRecorded,
                    });
                }
                return scheduleTransientRetry(refRes.message, {
                    stage: 'token_refresh',
                    errorCode: refRes.code === 'NETWORK_ERROR' ? 'REFRESH_NETWORK_ERROR' : 'REFRESH_HTTP_ERROR',
                    serverResponseCategory: classifyServerResponseCategory(refRes.serverStatus, refRes.code, refRes.isTimeout),
                    serverDiagId: refRes.diagId,
                    alreadyRecordedByServer: refRes.diagRecorded,
                });
            }
            binding = refRes.binding;
            refreshedToken = true;
        }
        const postUploadOnce = async (activeBinding) => {
            const url = `${activeBinding.endpoint}/api/usage/hourly`;
            const activeToken = activeBinding.accessToken || activeBinding.syncToken;
            return fetchFn(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-lingyu-token': activeToken,
                },
                body: JSON.stringify({
                    buckets: todayToSend,
                    ...(historyToSend.length > 0 ? { historyBuckets: historyToSend } : {}),
                    mode: 'set',
                    deviceId: activeBinding.deviceId,
                    usageInsights: state.pendingInsights ?? sanitizedInsights,
                }),
                signal: AbortSignal.timeout(15_000),
                redirect: 'error',
            });
        };
        const allSecrets = () => [binding.syncToken, binding.accessToken ?? '', binding.refreshToken ?? ''].filter(Boolean);
        try {
            let res = await postUploadOnce(binding);
            // 若服务端返回 401 TOKEN_EXPIRED 且本轮尚未续期过：仅允许自动续期一次并重发，杜绝循环刷新
            if (res.status === 401) {
                const errBody = (await res.json().catch(() => null));
                const code = errBody?.code || 'INVALID_TOKEN';
                if (code === 'DEVICE_REVOKED') {
                    return markAuthBlocked('revoked', code, sanitizeErrorMessage(errBody?.error || '该设备授权已被撤销', allSecrets()), {
                        stage: 'upload',
                        serverStatus: 401,
                        serverDiagId: errBody?.diagId,
                        alreadyRecordedByServer: errBody?.diagRecorded,
                    });
                }
                if (code === 'TOKEN_EXPIRED' &&
                    !refreshedToken &&
                    binding.authMode === 'device' &&
                    binding.refreshToken) {
                    const refRes = await this.refreshDeviceCredentialSingleFlight(binding, fetchFn);
                    if (!refRes.ok) {
                        if (refRes.kind === 'revoked' || refRes.kind === 'reauth_required') {
                            return markAuthBlocked(refRes.kind, refRes.code, refRes.message, {
                                stage: 'token_refresh',
                                serverStatus: refRes.serverStatus,
                                serverDiagId: refRes.diagId,
                                alreadyRecordedByServer: refRes.diagRecorded,
                            });
                        }
                        return scheduleTransientRetry(refRes.message, {
                            stage: 'token_refresh',
                            errorCode: refRes.code === 'NETWORK_ERROR' ? 'REFRESH_NETWORK_ERROR' : 'REFRESH_HTTP_ERROR',
                            serverResponseCategory: classifyServerResponseCategory(refRes.serverStatus, refRes.code, refRes.isTimeout),
                            serverDiagId: refRes.diagId,
                            alreadyRecordedByServer: refRes.diagRecorded,
                        });
                    }
                    binding = refRes.binding;
                    refreshedToken = true;
                    res = await postUploadOnce(binding);
                }
                else {
                    return markAuthBlocked('reauth_required', code, sanitizeErrorMessage(errBody?.error || `同步凭证无效或已过期（HTTP 401）`, allSecrets()), {
                        stage: 'upload',
                        serverStatus: 401,
                        serverDiagId: errBody?.diagId,
                        alreadyRecordedByServer: errBody?.diagRecorded,
                    });
                }
            }
            if (res.status === 401 || res.status === 403) {
                const errBody = (await res.json().catch(() => null));
                const code = errBody?.code || 'INVALID_TOKEN';
                if (code === 'DEVICE_REVOKED') {
                    return markAuthBlocked('revoked', code, sanitizeErrorMessage(errBody?.error || '该设备授权已被撤销', allSecrets()), {
                        stage: 'upload',
                        serverStatus: res.status,
                        serverDiagId: errBody?.diagId,
                        alreadyRecordedByServer: errBody?.diagRecorded,
                    });
                }
                return markAuthBlocked('reauth_required', code, sanitizeErrorMessage(errBody?.error || `同步凭证无效或已过期（HTTP ${res.status}）`, allSecrets()), {
                    stage: 'upload',
                    serverStatus: res.status,
                    serverDiagId: errBody?.diagId,
                    alreadyRecordedByServer: errBody?.diagRecorded,
                });
            }
            if (!res.ok) {
                const errBody = (await res.json().catch(() => null));
                const errorCode = res.status === 429
                    ? 'UPLOAD_RATE_LIMITED'
                    : res.status === 409
                        ? 'UPLOAD_CONFLICT'
                        : res.status >= 500
                            ? 'UPLOAD_SERVER_ERROR'
                            : 'UPLOAD_CLIENT_ERROR';
                return scheduleTransientRetry(sanitizeErrorMessage(errBody?.error || `HTTP ${res.status}`, allSecrets()), {
                    stage: 'upload',
                    errorCode,
                    serverResponseCategory: classifyServerResponseCategory(res.status, errBody?.code),
                    serverDiagId: errBody?.diagId,
                    alreadyRecordedByServer: Boolean(errBody?.diagRecorded),
                });
            }
            const okBody = (await res.json().catch(() => null));
            const receipt = okBody?.receipt;
            // 按服务端实际接收回执（receipt）推进游标；无 receipt 时兼容旧版服务端按 HTTP 2xx 推进
            let acceptedFormalCount = 0;
            let acceptedHistoryCount = 0;
            const rejectedFormalTerminal = [];
            if (receipt && Array.isArray(receipt.acceptedFormalKeys)) {
                const acceptedSet = new Set(receipt.acceptedFormalKeys);
                const rejectedMap = new Map((receipt.rejectedFormalKeys ?? []).map((item) => [item.key, item.reason]));
                for (const b of todayToSend) {
                    const k = bucketKey(b);
                    if (acceptedSet.has(k)) {
                        state.committedTodayBuckets[k] = Math.max(state.committedTodayBuckets[k] ?? 0, b.tokens);
                        if ((state.pendingTodayBuckets[k] ?? 0) <= b.tokens) {
                            delete state.pendingTodayBuckets[k];
                        }
                        acceptedFormalCount += 1;
                    }
                    else if (rejectedMap.has(k)) {
                        const reason = rejectedMap.get(k);
                        if (reason === 'archived' || reason === 'before_start' || reason === 'invalid') {
                            // 终态拒绝：不再死循环重发，但也绝不错误记入 committedTodayBuckets
                            delete state.pendingTodayBuckets[k];
                            rejectedFormalTerminal.push(`${k}:${reason}`);
                        }
                        // reason === 'future'：保留在 pending 等待时钟追上后再发
                    }
                }
                const acceptedHistSet = new Set(receipt.acceptedHistoryKeys ?? []);
                const rejectedHistMap = new Map((receipt.rejectedHistoryKeys ?? []).map((item) => [item.key, item.reason]));
                for (const b of historyToSend) {
                    const k = bucketKey(b);
                    if (acceptedHistSet.has(k)) {
                        state.committedHistoryBuckets[k] = Math.max(state.committedHistoryBuckets[k] ?? 0, b.tokens);
                        if ((state.pendingHistoryBuckets[k] ?? 0) <= b.tokens) {
                            delete state.pendingHistoryBuckets[k];
                        }
                        acceptedHistoryCount += 1;
                    }
                    else if (rejectedHistMap.has(k)) {
                        const reason = rejectedHistMap.get(k);
                        if (reason === 'archived' || reason === 'memory_closed' || reason === 'too_old' || reason === 'invalid') {
                            delete state.pendingHistoryBuckets[k];
                        }
                    }
                }
                if (receipt.accountZone && isValidTimeZone(receipt.accountZone) && receipt.accountZone !== binding.accountZone) {
                    binding = { ...binding, accountZone: receipt.accountZone };
                    saveBindingConfig(binding, this.harnessHome);
                }
            }
            else {
                // 兼容旧版未返回 receipt 的服务端
                for (const b of todayToSend) {
                    const k = bucketKey(b);
                    state.committedTodayBuckets[k] = Math.max(state.committedTodayBuckets[k] ?? 0, b.tokens);
                    if ((state.pendingTodayBuckets[k] ?? 0) <= b.tokens) {
                        delete state.pendingTodayBuckets[k];
                    }
                    acceptedFormalCount += 1;
                }
                for (const b of historyToSend) {
                    const k = bucketKey(b);
                    state.committedHistoryBuckets[k] = Math.max(state.committedHistoryBuckets[k] ?? 0, b.tokens);
                    if ((state.pendingHistoryBuckets[k] ?? 0) <= b.tokens) {
                        delete state.pendingHistoryBuckets[k];
                    }
                    acceptedHistoryCount += 1;
                }
            }
            if ((historyToSend.length > 0 && Object.keys(state.pendingHistoryBuckets).length === 0) ||
                split.historyBuckets.filter((b) => b.logicalDate < bindingDate).length === 0) {
                state.initialHistorySynced = true;
            }
            const insightsUploaded = Boolean(state.pendingInsightsDirty || receipt?.insightsUpdated);
            state.committedInsightsFingerprint = insightsFingerprint;
            state.pendingInsightsDirty = false;
            state.pendingInsights = null;
            state.lastRejectedFormalKeys = rejectedFormalTerminal;
            state.mergeWindowStartedAtMs =
                Object.keys(state.pendingTodayBuckets).length > 0 || Object.keys(state.pendingHistoryBuckets).length > 0
                    ? nowMs
                    : null;
            state.lastUploadedAt = now.toISOString();
            state.authStatus = 'ok';
            state.authErrorCode = null;
            state.retryCount = 0;
            state.nextRetryAtMs = null;
            state.lastError = null;
            // 恢复关联：若本轮上传成功，且此前存在活跃故障（排除仍存在的本次读取/解析错误），记录 recovered 事件并关联原 diagId
            const hasCurrentScanError = Boolean(scanDiag && (scanDiag.readErrors > 0 || scanDiag.parseErrors > 0 || scanDiag.sqliteErrors > 0));
            if (state.activeIncident && (!hasCurrentScanError || state.activeIncident.stage !== 'read_parse')) {
                const resolved = state.activeIncident;
                enqueueLocalDiagnostic({
                    eventKind: 'recovered',
                    stage: resolved.stage,
                    errorCode: 'SYNC_RECOVERED',
                    hostCategory: resolved.hostCategory,
                    serverResponseCategory: 'http_2xx',
                    retryState: 'recovered',
                    retryCount: resolved.retryCount,
                    resolvedDiagId: resolved.diagId,
                    now,
                }, this.harnessHome);
                state.lastResolvedIncident = {
                    diagId: resolved.diagId,
                    stage: resolved.stage,
                    errorCode: resolved.errorCode,
                    resolvedAt: now.toISOString(),
                };
                state.activeIncident = null;
            }
            saveCursorState(state, this.harnessHome);
            let diagnosticsFlushed = 0;
            if (!options.skipDiagnosticFlush && loadDiagnosticQueue(this.harnessHome).length > 0) {
                const flushedRes = await this.flushDiagnosticQueue({
                    now,
                    fetchImpl: options.fetchImpl,
                    force: Boolean(options.forceFlush),
                });
                diagnosticsFlushed = flushedRes.flushed;
            }
            return {
                status: 'uploaded',
                authStatus: state.authStatus,
                todayLogicalDate,
                signalsConsumed: consumed.signals.length,
                todayBucketsUploaded: acceptedFormalCount,
                historyBucketsUploaded: acceptedHistoryCount,
                insightsUploaded,
                refreshedToken,
                rejectedFormalCount: rejectedFormalTerminal.length,
                pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
                pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
                totalEffectiveToday: state.lastTodayEffectiveTokens,
                detectedTools: state.lastDetectedTools,
                retryCount: 0,
                nextRetryAt: null,
                error: null,
                diagId: state.activeIncident?.diagId ?? null,
                diagStage: state.activeIncident?.stage ?? null,
                diagErrorCode: state.activeIncident?.errorCode ?? null,
                diagQueueLength: loadDiagnosticQueue(this.harnessHome).length,
                diagnosticsFlushed,
            };
        }
        catch (err) {
            const timeout = isTimeoutError(err);
            return scheduleTransientRetry(sanitizeErrorMessage(err, allSecrets()), {
                stage: 'upload',
                errorCode: timeout ? 'UPLOAD_TIMEOUT' : 'UPLOAD_NETWORK_ERROR',
                serverResponseCategory: timeout ? 'timeout' : 'network_error',
            });
        }
    }
}
/**
 * 启动统一本地采集常驻循环（单一运行时互斥锁，仅前台/Electron 托管运行，绝不自行注册系统 launchd/cron 任务）
 */
function startHarnessDaemon(options) {
    const engine = new HarnessSyncEngine(options.harnessHome);
    const lock = acquireRuntimeLock(options.owner ?? 'daemon', engine.harnessHome);
    const pollIntervalMs = Math.max(20, options.pollIntervalMs ?? 15_000);
    const mergeWindowMs = options.mergeWindowMs ?? DEFAULT_MERGE_WINDOW_MS;
    const debounceMs = Math.max(0, options.debounceMs ?? DEFAULT_SIGNAL_DEBOUNCE_MS);
    const watchFn = options.watchImpl ?? external_node_fs_namespaceObject["default"].watch;
    let stopped = false;
    let running = false;
    let debounceTimer = null;
    let watcher = null;
    const clearDebounceTimer = () => {
        if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
        }
    };
    const closeWatcherOnce = () => {
        if (!watcher)
            return;
        const target = watcher;
        watcher = null;
        try {
            target.close();
        }
        catch {
            // ignore close error
        }
    };
    const notifyWatchErrorSafely = (err) => {
        if (!options.onWatchError)
            return;
        try {
            options.onWatchError(err);
        }
        catch {
            // ignore observer error
        }
    };
    const run = async (forceFlush = false) => {
        if (running) {
            const s = engine.getState();
            return {
                status: 'noop',
                authStatus: s.authStatus,
                todayLogicalDate: getLogicalDateForTime(new Date(), engine.getBinding()?.accountZone ?? undefined),
                signalsConsumed: 0,
                todayBucketsUploaded: 0,
                historyBucketsUploaded: 0,
                insightsUploaded: false,
                refreshedToken: false,
                rejectedFormalCount: 0,
                pendingTodayCount: Object.keys(s.pendingTodayBuckets).length,
                pendingHistoryCount: Object.keys(s.pendingHistoryBuckets).length,
                totalEffectiveToday: s.lastTodayEffectiveTokens,
                detectedTools: s.lastDetectedTools,
                retryCount: s.retryCount,
                nextRetryAt: s.nextRetryAtMs ? new Date(s.nextRetryAtMs).toISOString() : null,
                error: s.lastError,
            };
        }
        running = true;
        try {
            if (lock.acquired)
                lock.touch();
            const res = await engine.runSyncCycle({
                forceFlush,
                mergeWindowMs,
                scanOptions: options.scanOptions,
                fetchImpl: options.fetchImpl,
            });
            options.onCycle?.(res);
            return res;
        }
        finally {
            running = false;
        }
    };
    if (!lock.acquired) {
        return {
            stop: () => {
                stopped = true;
            },
            triggerNow: (forceFlush = true) => run(forceFlush),
            lockAcquired: false,
        };
    }
    const recordWatcherFallbackDiagnostic = (code) => {
        try {
            const evt = enqueueLocalDiagnostic({
                eventKind: 'degraded',
                stage: 'watcher_fallback',
                errorCode: code,
                hostCategory: options.owner === 'electron' ? 'desktop' : 'cli',
                serverResponseCategory: 'none',
                retryState: 'degraded_polling',
                retryCount: 0,
            }, engine.harnessHome);
            const cur = engine.getState();
            cur.watcherDegraded = true;
            cur.watcherDiagId = evt?.diagId ?? cur.watcherDiagId;
            saveCursorState(cur, engine.harnessHome);
        }
        catch {
            // 监听降级诊断失败绝不影响定时轮询兜底
        }
    };
    external_node_fs_namespaceObject["default"].mkdirSync(engine.harnessHome, { recursive: true, mode: 0o700 });
    try {
        const resolvedHome = external_node_fs_namespaceObject["default"].realpathSync(engine.harnessHome);
        const created = watchFn(resolvedHome, (_eventType, filename) => {
            if (stopped)
                return;
            const name = typeof filename === 'string' ? filename : filename?.toString('utf8');
            if (name && name !== 'signals.ndjson')
                return;
            clearDebounceTimer();
            debounceTimer = setTimeout(() => {
                debounceTimer = null;
                if (!stopped)
                    void run(false);
            }, debounceMs);
        });
        watcher = created;
        if (created && typeof created.on === 'function') {
            created.on('error', (err) => {
                // 异步监听错误（如 EMFILE）：安全关闭并清理 watcher，静默降级为下方定时轮询，并记录结构化降级诊断
                clearDebounceTimer();
                closeWatcherOnce();
                recordWatcherFallbackDiagnostic('WATCHER_ASYNC_ERROR');
                notifyWatchErrorSafely(err);
            });
        }
    }
    catch (err) {
        // 某些环境不支持 fs.watch 时自动退化为定时轮询，并记录结构化降级诊断
        clearDebounceTimer();
        closeWatcherOnce();
        recordWatcherFallbackDiagnostic('WATCHER_INIT_ERROR');
        notifyWatchErrorSafely(err);
    }
    const timer = setInterval(() => {
        if (!stopped)
            void run(false);
    }, pollIntervalMs);
    void run(false);
    return {
        stop: () => {
            if (stopped)
                return;
            stopped = true;
            clearInterval(timer);
            clearDebounceTimer();
            closeWatcherOnce();
            lock.release();
        },
        triggerNow: (forceFlush = true) => run(forceFlush),
        lockAcquired: true,
    };
}

;// ../../../../../../../private/var/folders/vt/35n84mzd625_syvcl09ks_6c0000gn/T/lingyu-collector-build-8EKrvT/js/harness/mcpServer.mjs




const READONLY_MCP_TOOLS = [
    {
        name: 'lingyu_get_today_usage',
        description: '只读查询今日（按 04:00 切日）归一化 AI Token 用量：仅返回有效成长口径（input + output + cacheCreation，排除 cacheRead）、缓存诊断计数与按工具/模型族汇总，绝不返回代码、提示词、日志或路径。',
        inputSchema: {
            type: 'object',
            properties: {},
            additionalProperties: false,
        },
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    },
    {
        name: 'lingyu_get_30d_usage',
        description: '只读查询近 N 天（默认 30 天，按 04:00 切日）归一化用量统计，严格区分今日与前 30 天历史，仅返回日期数字与工具/模型族汇总，绝不触发同步或模型调用。',
        inputSchema: {
            type: 'object',
            properties: {
                days: {
                    type: 'integer',
                    minimum: 1,
                    maximum: 30,
                    description: '查询天数（1-30，默认 30）',
                },
            },
            additionalProperties: false,
        },
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    },
    {
        name: 'lingyu_get_harness_status',
        description: '只读查询灵屿本地 7 类 Harness 采集绑定与游标健康状态（已脱敏，不含任何凭证、路径或对话内容）。',
        inputSchema: {
            type: 'object',
            properties: {},
            additionalProperties: false,
        },
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    },
];
function summarizeDailyBuckets(buckets) {
    const byDate = new Map();
    for (const b of buckets) {
        byDate.set(b.logicalDate, (byDate.get(b.logicalDate) ?? 0) + b.tokens);
    }
    return [...byDate.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([logicalDate, effectiveTokens]) => ({ logicalDate, effectiveTokens }));
}
function safeEndpointHost(endpoint) {
    if (!endpoint)
        return null;
    try {
        return new URL(endpoint).host;
    }
    catch {
        return null;
    }
}
/**
 * 纯函数 MCP 请求处理器（严格只读、绝不写盘、绝不发网、绝不泄露路径/提示词/凭证）
 */
function handleReadOnlyMcpRequest(req, options = {}) {
    const id = req.id ?? null;
    if (req.method === 'notifications/initialized' || req.method === 'notifications/cancelled') {
        return null;
    }
    if (req.method === 'initialize') {
        return {
            jsonrpc: '2.0',
            id,
            result: {
                protocolVersion: '2024-11-05',
                capabilities: {
                    tools: { listChanged: false },
                },
                serverInfo: {
                    name: 'lingyu-readonly-usage-mcp',
                    version: '0.1.0',
                },
            },
        };
    }
    if (req.method === 'ping') {
        return { jsonrpc: '2.0', id, result: {} };
    }
    if (req.method === 'tools/list') {
        return {
            jsonrpc: '2.0',
            id,
            result: {
                tools: READONLY_MCP_TOOLS,
            },
        };
    }
    if (req.method === 'tools/call') {
        const params = req.params ?? {};
        const toolName = typeof params.name === 'string' ? params.name : '';
        const args = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {});
        const engine = new HarnessSyncEngine(options.harnessHome);
        const now = options.now ?? new Date();
        if (toolName === 'lingyu_get_today_usage') {
            const { scan, split } = engine.scanOnly({ days: 2, now, scanOptions: options.scanOptions });
            const ins = scan.insights;
            const payload = {
                readonly: true,
                rules: {
                    formula: 'input_excluding_cache_read + output + cache_creation',
                    cutoffHourLocal: 4,
                    hourlyHardCap: HOURLY_HARD_CAP,
                    cacheReadExcludedFromGrowth: true,
                },
                todayLogicalDate: split.todayLogicalDate,
                todayEffectiveTokens: ins.todayEffectiveTokens,
                breakdown: {
                    inputTokens: ins.todayInputTokens ?? 0,
                    outputTokens: ins.todayOutputTokens ?? 0,
                    cacheCreationTokens: ins.todayCacheCreationTokens ?? 0,
                },
                cacheReadDiagnostics: {
                    cacheReadTokens: ins.todayCacheReadTokens,
                    reportedEntries: ins.todayCacheReadReportedEntries ?? 0,
                    missingFieldEntries: ins.todayCacheReadMissingEntries ?? 0,
                    cacheSavedUsdEstimate: ins.todayCacheSavedUsd ?? 0,
                },
                todayRequestsCount: ins.todayRequestsCount ?? 0,
                burnRatePerMin: ins.burnRatePerMin,
                todayEstimatedUsd: ins.todayEstimatedUsd,
                hourlyToday: ins.hourlyToday ?? Array.from({ length: 24 }, () => 0),
                todayHourlyBuckets: split.todayBuckets,
                byTool: ins.byTool.map((t) => ({
                    tool: t.tool,
                    effectiveTokens: t.effectiveTokens,
                    cacheReadTokens: t.cacheReadTokens,
                    entriesCount: t.entriesCount,
                    cacheReadReportedEntries: t.cacheReadReportedEntries ?? 0,
                    cacheReadMissingEntries: t.cacheReadMissingEntries ?? 0,
                })),
                byModel: ins.byModel.map((m) => ({
                    modelFamily: m.modelFamily,
                    effectiveTokens: m.effectiveTokens,
                    cacheReadTokens: m.cacheReadTokens,
                    entriesCount: m.entriesCount,
                })),
                detectedTools: ins.detectedTools,
            };
            return {
                jsonrpc: '2.0',
                id,
                result: {
                    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
                    structuredContent: payload,
                },
            };
        }
        if (toolName === 'lingyu_get_30d_usage') {
            const rawDays = Number(args.days);
            const days = Number.isFinite(rawDays) ? Math.max(1, Math.min(30, Math.round(rawDays))) : 30;
            const { scan, split } = engine.scanOnly({ days, now, scanOptions: options.scanOptions });
            const ins = scan.insights;
            const historyDaily = summarizeDailyBuckets(split.historyBuckets);
            const todayEffectiveFromBuckets = split.todayBuckets.reduce((s, b) => s + b.tokens, 0);
            const historyEffectiveTotal = historyDaily.reduce((s, d) => s + d.effectiveTokens, 0);
            const payload = {
                readonly: true,
                windowDays: days,
                todayLogicalDate: split.todayLogicalDate,
                today: {
                    effectiveTokens: todayEffectiveFromBuckets,
                    hourlyBucketsCount: split.todayBuckets.length,
                },
                history: {
                    note: '历史数据与今日严格分离，绝不自动点亮第 1 颗正式新星',
                    activeDays: historyDaily.length,
                    effectiveTokens: historyEffectiveTotal,
                    dailyTotals: historyDaily,
                },
                totals: {
                    effectiveTokens: ins.totalEffectiveTokens,
                    cacheReadTokens: ins.totalCacheReadTokens,
                    cacheReadReportedEntries: ins.cacheReadReportedEntries ?? 0,
                    cacheReadMissingEntries: ins.cacheReadMissingEntries ?? 0,
                    requestsCount: ins.requestsCount ?? 0,
                    estimatedUsd: ins.totalEstimatedUsd,
                },
                byTool: ins.byTool.map((t) => ({
                    tool: t.tool,
                    effectiveTokens: t.effectiveTokens,
                    cacheReadTokens: t.cacheReadTokens,
                    entriesCount: t.entriesCount,
                    cacheReadReportedEntries: t.cacheReadReportedEntries ?? 0,
                    cacheReadMissingEntries: t.cacheReadMissingEntries ?? 0,
                })),
                byModel: ins.byModel.map((m) => ({
                    modelFamily: m.modelFamily,
                    effectiveTokens: m.effectiveTokens,
                    cacheReadTokens: m.cacheReadTokens,
                    entriesCount: m.entriesCount,
                })),
                detectedTools: ins.detectedTools,
            };
            return {
                jsonrpc: '2.0',
                id,
                result: {
                    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
                    structuredContent: payload,
                },
            };
        }
        if (toolName === 'lingyu_get_harness_status') {
            const binding = engine.getBinding();
            const state = engine.getState();
            const runtime = inspectRuntimeLock(options.harnessHome);
            const detectedSet = new Set(state.lastDetectedTools);
            const payload = {
                readonly: true,
                bound: Boolean(binding),
                authMode: binding?.authMode ?? null,
                scope: binding?.scope ?? null,
                authStatus: state.authStatus,
                authErrorCode: state.authErrorCode,
                revokedAt: state.revokedAt,
                endpointHost: safeEndpointHost(binding?.endpoint),
                deviceId: binding?.deviceId ?? null,
                bindingLogicalDate: binding?.bindingLogicalDate ?? null,
                accountZone: binding?.accountZone ?? null,
                boundAt: binding?.boundAt ?? null,
                runtimeActive: runtime.alive,
                runtimeOwner: runtime.owner,
                runtimeHeartbeatAt: runtime.heartbeatAt,
                initialHistorySynced: state.initialHistorySynced,
                pendingTodayBucketsCount: Object.keys(state.pendingTodayBuckets).length,
                pendingHistoryBucketsCount: Object.keys(state.pendingHistoryBuckets).length,
                pendingInsightsDirty: state.pendingInsightsDirty,
                committedTodayBucketsCount: Object.keys(state.committedTodayBuckets).length,
                lastSignalAt: state.lastSignalAt,
                lastScannedAt: state.lastScannedAt,
                lastUploadedAt: state.lastUploadedAt,
                retryCount: state.retryCount,
                nextRetryAt: state.nextRetryAtMs ? new Date(state.nextRetryAtMs).toISOString() : null,
                harnesses: HARNESS_ADAPTER_SPECS.map((spec) => ({
                    id: spec.id,
                    displayName: spec.displayName,
                    triggerMode: spec.triggerMode,
                    officialEvents: spec.officialEvents,
                    requiresLocalCollector: spec.requiresLocalCollector,
                    detectedInLastScan: detectedSet.has(spec.id),
                })),
            };
            return {
                jsonrpc: '2.0',
                id,
                result: {
                    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
                    structuredContent: payload,
                },
            };
        }
        return {
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Unknown read-only tool: ${toolName}` },
        };
    }
    return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${req.method}` },
    };
}
/**
 * 启动 stdio JSON-RPC 2.0 只读 MCP 服务（严格仅限本机 stdio，绝不监听公网端口）
 */
function startReadOnlyMcpStdioServer(options = {}) {
    const rl = (0,external_node_readline_namespaceObject.createInterface)({ input: process.stdin, crlfDelay: Infinity });
    rl.on('line', (line) => {
        const trimmed = line.trim();
        if (!trimmed)
            return;
        let parsed;
        try {
            parsed = JSON.parse(trimmed);
        }
        catch {
            process.stdout.write(JSON.stringify({
                jsonrpc: '2.0',
                id: null,
                error: { code: -32700, message: 'Parse error' },
            }) + '\n');
            return;
        }
        const resp = handleReadOnlyMcpRequest(parsed, options);
        if (resp) {
            process.stdout.write(JSON.stringify(resp) + '\n');
        }
    });
}

;// ../../../../../../../private/var/folders/vt/35n84mzd625_syvcl09ks_6c0000gn/T/lingyu-collector-build-8EKrvT/js/harness/installer.mjs





const COLLECTOR_BUNDLE_VERSION = '0.2.1';
const LINGYU_HOOK_MARKER = 'lingyu-collector';
const TOML_BLOCK_START = '# >>> lingyu-collector-hook >>>';
const TOML_BLOCK_END = '# <<< lingyu-collector-hook <<<';
const PENDING_ENROLLMENT_FILE = 'pending-enrollment.json';
const INSTALL_MANIFEST_FILE = 'install-manifest.json';
function writeAtomicPrivateJson(filePath, data) {
    const dir = external_node_path_namespaceObject["default"].dirname(filePath);
    external_node_fs_namespaceObject["default"].mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    external_node_fs_namespaceObject["default"].writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
    external_node_fs_namespaceObject["default"].renameSync(tmp, filePath);
    try {
        external_node_fs_namespaceObject["default"].chmodSync(filePath, 0o600);
    }
    catch {
        // ignore on platforms without POSIX chmod
    }
}
function writeAtomicText(filePath, content, mode = 0o644) {
    const dir = external_node_path_namespaceObject["default"].dirname(filePath);
    external_node_fs_namespaceObject["default"].mkdirSync(dir, { recursive: true });
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    external_node_fs_namespaceObject["default"].writeFileSync(tmp, content, { encoding: 'utf8', mode });
    external_node_fs_namespaceObject["default"].renameSync(tmp, filePath);
    try {
        external_node_fs_namespaceObject["default"].chmodSync(filePath, mode);
    }
    catch {
        // ignore
    }
}
function getPendingEnrollmentPath(harnessHome) {
    return external_node_path_namespaceObject["default"].join(resolveHarnessHomeDir(harnessHome), PENDING_ENROLLMENT_FILE);
}
function getInstallManifestPath(harnessHome) {
    return external_node_path_namespaceObject["default"].join(resolveHarnessHomeDir(harnessHome), INSTALL_MANIFEST_FILE);
}
function normalizeEndpoint(raw) {
    const parsed = new URL(raw.trim());
    const isLoopback = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(parsed.hostname);
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback)) {
        throw new Error('仅允许 HTTPS 云端地址或本机回环地址');
    }
    return parsed.origin;
}
function normalizeDeviceId(raw) {
    const cleaned = (raw ?? '').trim().replace(/[^a-zA-Z0-9._:-]/g, '');
    if (cleaned.length >= 4 && cleaned.length <= 64)
        return cleaned;
    return computeStableMachineDeviceId();
}
function savePendingEnrollment(record, harnessHome) {
    const endpoint = normalizeEndpoint(record.endpoint);
    if (!/^lyp_[0-9a-f]{16}$/i.test(record.pairId)) {
        throw new Error('无效的配对号');
    }
    if (!record.claimSecret || record.claimSecret.length < 20 || /\s/.test(record.claimSecret)) {
        throw new Error('无效的本地入网凭证');
    }
    writeAtomicPrivateJson(getPendingEnrollmentPath(harnessHome), {
        ...record,
        endpoint,
        pairId: record.pairId.toLowerCase(),
        deviceId: normalizeDeviceId(record.deviceId),
    });
}
function loadPendingEnrollment(harnessHome) {
    const filePath = getPendingEnrollmentPath(harnessHome);
    if (!external_node_fs_namespaceObject["default"].existsSync(filePath))
        return null;
    try {
        const raw = JSON.parse(external_node_fs_namespaceObject["default"].readFileSync(filePath, 'utf8'));
        if (raw?.version !== 1 ||
            typeof raw.endpoint !== 'string' ||
            typeof raw.pairId !== 'string' ||
            typeof raw.claimSecret !== 'string' ||
            typeof raw.deviceId !== 'string' ||
            typeof raw.expiresAt !== 'string') {
            return null;
        }
        return {
            version: 1,
            endpoint: raw.endpoint,
            pairId: raw.pairId,
            claimSecret: raw.claimSecret,
            deviceId: raw.deviceId,
            deviceLabel: typeof raw.deviceLabel === 'string' && raw.deviceLabel ? raw.deviceLabel : external_node_os_namespaceObject["default"].hostname() || 'Local Device',
            collectorVersion: typeof raw.collectorVersion === 'string' ? raw.collectorVersion : COLLECTOR_BUNDLE_VERSION,
            expiresAt: raw.expiresAt,
            createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
        };
    }
    catch {
        return null;
    }
}
function clearPendingEnrollment(harnessHome) {
    const filePath = getPendingEnrollmentPath(harnessHome);
    try {
        if (external_node_fs_namespaceObject["default"].existsSync(filePath))
            external_node_fs_namespaceObject["default"].unlinkSync(filePath);
    }
    catch {
        // ignore
    }
}
function loadInstallManifest(harnessHome) {
    const filePath = getInstallManifestPath(harnessHome);
    if (!external_node_fs_namespaceObject["default"].existsSync(filePath))
        return null;
    try {
        return JSON.parse(external_node_fs_namespaceObject["default"].readFileSync(filePath, 'utf8'));
    }
    catch {
        return null;
    }
}
/**
 * 尝试把本机 0600 落盘的 pending-enrollment 兑换为正式受限设备凭证（usage:write）。
 * 凭证全程仅走 HTTPS 请求体与本地 0600 落盘，绝不出现在 stdout、Agent 对话或命令参数中。
 */
async function tryCompletePendingEnrollment(options = {}) {
    const harnessHome = resolveHarnessHomeDir(options.harnessHome);
    const existing = loadBindingConfig(harnessHome);
    const pending = loadPendingEnrollment(harnessHome);
    if (!pending) {
        if (existing)
            return { status: 'already_bound', deviceId: existing.deviceId };
        return { status: 'none' };
    }
    const now = options.now ?? new Date();
    const expMs = Date.parse(pending.expiresAt);
    if (Number.isFinite(expMs) && expMs <= now.getTime()) {
        clearPendingEnrollment(harnessHome);
        return { status: 'expired', error: '本地入网授权已过期，请在灵屿网页重新发起绑定' };
    }
    const fetchFn = options.fetchImpl ?? globalThis.fetch;
    let res;
    try {
        res = await fetchFn(`${pending.endpoint}/api/planet-code/enroll-exchange`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                pairId: pending.pairId,
                claimSecret: pending.claimSecret,
                deviceId: pending.deviceId,
                deviceLabel: pending.deviceLabel,
            }),
            signal: AbortSignal.timeout(12_000),
            redirect: 'error',
        });
    }
    catch (err) {
        return {
            status: 'network_error',
            error: err instanceof Error ? err.message : '网络连接失败',
        };
    }
    const body = (await res.json().catch(() => null));
    if (res.status === 202 || body?.status === 'pending_approval' || body?.code === 'ENROLL_PENDING_APPROVAL') {
        return { status: 'pending', retryAfterMs: 1800 };
    }
    if (res.ok && body?.ok && body.accessToken && body.refreshToken) {
        const saved = bindHarnessCollector({
            endpoint: pending.endpoint,
            syncToken: body.accessToken,
            accessToken: body.accessToken,
            accessExpiresAt: body.accessExpiresAt,
            refreshToken: body.refreshToken,
            refreshExpiresAt: body.refreshExpiresAt,
            bindingLogicalDate: body.bindingLogicalDate,
            accountZone: body.accountZone,
            deviceId: body.deviceId || pending.deviceId,
            deviceLabel: pending.deviceLabel,
            harnessHome,
            now,
        });
        clearPendingEnrollment(harnessHome);
        return {
            status: 'bound',
            deviceId: saved.deviceId,
            bindingLogicalDate: saved.bindingLogicalDate,
            accountZone: saved.accountZone,
        };
    }
    if (res.status === 410 ||
        res.status === 404 ||
        res.status === 403 ||
        body?.code === 'CODE_EXPIRED' ||
        body?.code === 'ENROLL_ALREADY_EXCHANGED' ||
        body?.code === 'ENROLL_SECRET_INVALID') {
        clearPendingEnrollment(harnessHome);
        return {
            status: 'expired',
            error: body?.error || '入网会话已失效或已被消费',
        };
    }
    return {
        status: 'network_error',
        error: body?.error || `HTTP ${res.status}`,
    };
}
function buildSignalCommand(collectorBinPath, collectorHomeDir, harness, event) {
    const nodeBin = process.execPath || 'node';
    return `${JSON.stringify(nodeBin)} ${JSON.stringify(external_node_path_namespaceObject["default"].resolve(collectorBinPath))} signal --harness ${harness} --event ${event} --home ${JSON.stringify(external_node_path_namespaceObject["default"].resolve(collectorHomeDir))}`;
}
function isLingyuCommandString(cmd) {
    return typeof cmd === 'string' && (cmd.includes(LINGYU_HOOK_MARKER) || cmd.includes('lingyu-collector.mjs'));
}
function readJsonObjectSafe(filePath) {
    if (!external_node_fs_namespaceObject["default"].existsSync(filePath))
        return {};
    const raw = external_node_fs_namespaceObject["default"].readFileSync(filePath, 'utf8').trim();
    if (!raw)
        return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error(`配置文件不是合法 JSON 对象: ${external_node_path_namespaceObject["default"].basename(filePath)}`);
    }
    return parsed;
}
/** 幂等写入 Claude Code / CodeBuddy 样式 hooks.<Event>（保留用户原有所有配置与钩子） */
function upsertClaudeStyleStopHook(settingsPath, command, eventName = 'Stop') {
    const root = readJsonObjectSafe(settingsPath);
    const hooksObj = root.hooks && typeof root.hooks === 'object' && !Array.isArray(root.hooks)
        ? ({ ...root.hooks })
        : {};
    const prevList = Array.isArray(hooksObj[eventName]) ? ([...hooksObj[eventName]]) : [];
    // 先移除旧版 Lingyu 钩子项（保证完全幂等，不重复追加）
    const filtered = prevList.filter((item) => {
        if (!item || typeof item !== 'object')
            return true;
        const rec = item;
        if (!Array.isArray(rec.hooks))
            return true;
        const onlyLingyu = rec.hooks.every((h) => h && typeof h === 'object' && isLingyuCommandString(h.command));
        return !onlyLingyu;
    });
    filtered.push({
        matcher: '',
        hooks: [
            {
                type: 'command',
                command,
                timeout: 5,
            },
        ],
    });
    hooksObj[eventName] = filtered;
    root.hooks = hooksObj;
    writeAtomicText(settingsPath, JSON.stringify(root, null, 2) + '\n', 0o600);
}
function removeClaudeStyleStopHook(settingsPath, eventName = 'Stop') {
    if (!external_node_fs_namespaceObject["default"].existsSync(settingsPath))
        return false;
    const root = readJsonObjectSafe(settingsPath);
    if (!root.hooks || typeof root.hooks !== 'object' || Array.isArray(root.hooks))
        return false;
    const hooksObj = { ...root.hooks };
    const prevList = Array.isArray(hooksObj[eventName]) ? hooksObj[eventName] : null;
    if (!prevList)
        return false;
    const filtered = prevList.filter((item) => {
        if (!item || typeof item !== 'object')
            return true;
        const rec = item;
        if (!Array.isArray(rec.hooks))
            return true;
        return !rec.hooks.every((h) => h && typeof h === 'object' && isLingyuCommandString(h.command));
    });
    if (filtered.length === prevList.length)
        return false;
    if (filtered.length === 0)
        delete hooksObj[eventName];
    else
        hooksObj[eventName] = filtered;
    if (Object.keys(hooksObj).length === 0)
        delete root.hooks;
    else
        root.hooks = hooksObj;
    writeAtomicText(settingsPath, JSON.stringify(root, null, 2) + '\n', 0o600);
    return true;
}
/** 幂等写入 Gemini CLI AfterAgent 钩子 */
function upsertGeminiAfterAgentHook(settingsPath, command) {
    const root = readJsonObjectSafe(settingsPath);
    const hooksObj = root.hooks && typeof root.hooks === 'object' && !Array.isArray(root.hooks)
        ? ({ ...root.hooks })
        : {};
    const prevList = Array.isArray(hooksObj.AfterAgent) ? ([...hooksObj.AfterAgent]) : [];
    const filtered = prevList.filter((item) => {
        if (!item || typeof item !== 'object')
            return true;
        const rec = item;
        if (!Array.isArray(rec.hooks))
            return true;
        return !rec.hooks.every((h) => h &&
            typeof h === 'object' &&
            (h.name === 'lingyu-usage-signal' ||
                isLingyuCommandString(h.command)));
    });
    filtered.push({
        matcher: '*',
        sequential: false,
        hooks: [
            {
                name: 'lingyu-usage-signal',
                type: 'command',
                command,
                timeout: 5000,
                description: 'Signal local Lingyu collector after turn completion (non-blocking, zero model call).',
            },
        ],
    });
    hooksObj.AfterAgent = filtered;
    root.hooks = hooksObj;
    writeAtomicText(settingsPath, JSON.stringify(root, null, 2) + '\n', 0o600);
}
function removeGeminiAfterAgentHook(settingsPath) {
    if (!external_node_fs_namespaceObject["default"].existsSync(settingsPath))
        return false;
    const root = readJsonObjectSafe(settingsPath);
    if (!root.hooks || typeof root.hooks !== 'object' || Array.isArray(root.hooks))
        return false;
    const hooksObj = { ...root.hooks };
    const prevList = Array.isArray(hooksObj.AfterAgent) ? hooksObj.AfterAgent : null;
    if (!prevList)
        return false;
    const filtered = prevList.filter((item) => {
        if (!item || typeof item !== 'object')
            return true;
        const rec = item;
        if (!Array.isArray(rec.hooks))
            return true;
        return !rec.hooks.every((h) => h &&
            typeof h === 'object' &&
            (h.name === 'lingyu-usage-signal' ||
                isLingyuCommandString(h.command)));
    });
    if (filtered.length === prevList.length)
        return false;
    if (filtered.length === 0)
        delete hooksObj.AfterAgent;
    else
        hooksObj.AfterAgent = filtered;
    if (Object.keys(hooksObj).length === 0)
        delete root.hooks;
    else
        root.hooks = hooksObj;
    writeAtomicText(settingsPath, JSON.stringify(root, null, 2) + '\n', 0o600);
    return true;
}
/** 幂等写入 Antigravity / Kettu hooks.json（仅操作 lingyu-usage-signal 键） */
function upsertAntigravityHook(hooksJsonPath, stopCmd, postCmd) {
    const root = readJsonObjectSafe(hooksJsonPath);
    root['lingyu-usage-signal'] = {
        enabled: true,
        PostInvocation: [{ type: 'command', command: postCmd, timeout: 5 }],
        Stop: [{ type: 'command', command: stopCmd, timeout: 5 }],
    };
    writeAtomicText(hooksJsonPath, JSON.stringify(root, null, 2) + '\n', 0o600);
}
function removeAntigravityHook(hooksJsonPath) {
    if (!external_node_fs_namespaceObject["default"].existsSync(hooksJsonPath))
        return false;
    const root = readJsonObjectSafe(hooksJsonPath);
    if (!('lingyu-usage-signal' in root))
        return false;
    delete root['lingyu-usage-signal'];
    writeAtomicText(hooksJsonPath, JSON.stringify(root, null, 2) + '\n', 0o600);
    return true;
}
/** 幂等写入 Codex CLI config.toml（使用显式起止标记块，绝不破坏用户原有 TOML 配置） */
function upsertCodexStopHook(configTomlPath, command) {
    let content = external_node_fs_namespaceObject["default"].existsSync(configTomlPath) ? external_node_fs_namespaceObject["default"].readFileSync(configTomlPath, 'utf8') : '';
    const blockRe = new RegExp(`\\n?${TOML_BLOCK_START}[\\s\\S]*?${TOML_BLOCK_END}\\n?`, 'g');
    content = content.replace(blockRe, '\n').trimEnd();
    const blockLines = [
        TOML_BLOCK_START,
        '[[hooks.Stop]]',
        '[[hooks.Stop.hooks]]',
        'type = "command"',
        `command = ${JSON.stringify(command)}`,
        'timeout = 5',
        TOML_BLOCK_END,
    ];
    const next = (content ? `${content}\n\n` : '') + blockLines.join('\n') + '\n';
    writeAtomicText(configTomlPath, next, 0o600);
}
function removeCodexStopHook(configTomlPath) {
    if (!external_node_fs_namespaceObject["default"].existsSync(configTomlPath))
        return false;
    const prev = external_node_fs_namespaceObject["default"].readFileSync(configTomlPath, 'utf8');
    const blockRe = new RegExp(`\\n?${TOML_BLOCK_START}[\\s\\S]*?${TOML_BLOCK_END}\\n?`, 'g');
    let next = prev.replace(blockRe, '\n');
    next = next.replace(/^\s*hooks\s*=\s*true\s*#\s*lingyu-collector-hook\s*\n?/gm, '');
    next = next.replace(/\n{3,}/g, '\n\n').trimEnd();
    if (next === prev.trimEnd())
        return false;
    writeAtomicText(configTomlPath, next ? `${next}\n` : '', 0o600);
    return true;
}
/**
 * 幂等安装受支持且本机已检测到的宿主信号钩子：
 * - 绝不静默向真实用户全局目录写入（测试必须传隔离 hostHomeDir，真实运行需显式 allowRealUserHome=true）；
 * - 仅写入用户已安装/存在目录的宿主，不强行创建无关目录；
 * - 完整记录 install-manifest.json 供 uninstall 一键可逆卸载。
 */
function installHostHooks(options) {
    const hostHome = external_node_path_namespaceObject["default"].resolve(options.hostHomeDir);
    const realHome = external_node_path_namespaceObject["default"].resolve(external_node_os_namespaceObject["default"].homedir());
    if (!options.allowRealUserHome && hostHome === realHome && process.env.LINGYU_ALLOW_HOST_HOOK_INSTALL !== '1') {
        throw new Error('安全拦截：默认禁止在未显式授权时修改真实用户主目录宿主配置，请传入隔离 hostHomeDir 或显式授权');
    }
    const collectorHome = external_node_path_namespaceObject["default"].resolve(options.collectorHomeDir);
    const binPath = external_node_path_namespaceObject["default"].resolve(options.collectorBinPath);
    const nowIso = new Date().toISOString();
    const installedHooks = [];
    const skippedHosts = [];
    // 1. Claude Code (~/.claude)
    const claudeDir = external_node_path_namespaceObject["default"].join(hostHome, '.claude');
    if (external_node_fs_namespaceObject["default"].existsSync(claudeDir)) {
        const cfg = external_node_path_namespaceObject["default"].join(claudeDir, 'settings.json');
        try {
            upsertClaudeStyleStopHook(cfg, buildSignalCommand(binPath, collectorHome, 'claude-code', 'Stop'), 'Stop');
            installedHooks.push({
                harness: 'claude-code',
                subMode: 'claude-code-cli',
                configPath: cfg,
                triggerEvent: 'Stop',
                format: 'json_claude_hooks',
                installedAt: nowIso,
            });
        }
        catch (err) {
            skippedHosts.push({ harness: 'claude-code', reason: err instanceof Error ? err.message : '写入失败' });
        }
    }
    else {
        skippedHosts.push({ harness: 'claude-code', reason: '未检测到 .claude 目录' });
    }
    // 2. Codex CLI (~/.codex)
    const codexDir = external_node_path_namespaceObject["default"].join(hostHome, '.codex');
    if (external_node_fs_namespaceObject["default"].existsSync(codexDir)) {
        const cfg = external_node_path_namespaceObject["default"].join(codexDir, 'config.toml');
        try {
            upsertCodexStopHook(cfg, buildSignalCommand(binPath, collectorHome, 'codex', 'Stop'));
            installedHooks.push({
                harness: 'codex',
                subMode: 'codex-cli-logs',
                configPath: cfg,
                triggerEvent: 'Stop',
                format: 'toml_codex_hooks',
                installedAt: nowIso,
            });
        }
        catch (err) {
            skippedHosts.push({ harness: 'codex', reason: err instanceof Error ? err.message : '写入失败' });
        }
    }
    else {
        skippedHosts.push({ harness: 'codex', reason: '未检测到 .codex 目录' });
    }
    // 3. Antigravity App & Antigravity CLI / Kettu
    const agyDirs = [
        { subMode: 'antigravity-app', dir: external_node_path_namespaceObject["default"].join(hostHome, '.gemini', 'antigravity') },
        { subMode: 'antigravity-kettu-cli', dir: external_node_path_namespaceObject["default"].join(hostHome, '.gemini', 'antigravity-cli') },
    ];
    let anyAgy = false;
    for (const target of agyDirs) {
        if (!external_node_fs_namespaceObject["default"].existsSync(target.dir))
            continue;
        anyAgy = true;
        const cfg = external_node_path_namespaceObject["default"].join(target.dir, 'hooks.json');
        try {
            upsertAntigravityHook(cfg, buildSignalCommand(binPath, collectorHome, 'antigravity', 'Stop'), buildSignalCommand(binPath, collectorHome, 'antigravity', 'PostInvocation'));
            installedHooks.push({
                harness: 'antigravity',
                subMode: target.subMode,
                configPath: cfg,
                triggerEvent: 'Stop / PostInvocation',
                format: 'json_antigravity_hooks',
                installedAt: nowIso,
            });
        }
        catch (err) {
            skippedHosts.push({ harness: 'antigravity', reason: err instanceof Error ? err.message : '写入失败' });
        }
    }
    if (!anyAgy) {
        skippedHosts.push({ harness: 'antigravity', reason: '未检测到 Antigravity/Kettu 目录' });
    }
    // 4. Gemini CLI (~/.gemini/tmp 或 ~/.gemini/settings.json)
    const geminiSettings = external_node_path_namespaceObject["default"].join(hostHome, '.gemini', 'settings.json');
    const geminiTmp = external_node_path_namespaceObject["default"].join(hostHome, '.gemini', 'tmp');
    if (external_node_fs_namespaceObject["default"].existsSync(geminiTmp) || external_node_fs_namespaceObject["default"].existsSync(geminiSettings)) {
        try {
            upsertGeminiAfterAgentHook(geminiSettings, buildSignalCommand(binPath, collectorHome, 'gemini-cli', 'AfterAgent'));
            installedHooks.push({
                harness: 'gemini-cli',
                subMode: 'gemini-cli',
                configPath: geminiSettings,
                triggerEvent: 'AfterAgent',
                format: 'json_gemini_hooks',
                installedAt: nowIso,
            });
        }
        catch (err) {
            skippedHosts.push({ harness: 'gemini-cli', reason: err instanceof Error ? err.message : '写入失败' });
        }
    }
    else {
        skippedHosts.push({ harness: 'gemini-cli', reason: '未检测到 Gemini CLI 目录' });
    }
    // 5. WorkBuddy / CodeBuddy Code CLI (~/.codebuddy；桌面版 WorkBuddy AI.app 明确标为无 CLI Stop 钩子)
    const codebuddyDir = external_node_path_namespaceObject["default"].join(hostHome, '.codebuddy');
    if (external_node_fs_namespaceObject["default"].existsSync(codebuddyDir)) {
        const cfg = external_node_path_namespaceObject["default"].join(codebuddyDir, 'settings.json');
        try {
            upsertClaudeStyleStopHook(cfg, buildSignalCommand(binPath, collectorHome, 'workbuddy', 'Stop'), 'Stop');
            installedHooks.push({
                harness: 'workbuddy',
                subMode: 'workbuddy-code-cli',
                configPath: cfg,
                triggerEvent: 'Stop',
                format: 'json_claude_hooks',
                installedAt: nowIso,
            });
        }
        catch (err) {
            skippedHosts.push({ harness: 'workbuddy', reason: err instanceof Error ? err.message : '写入失败' });
        }
    }
    else {
        skippedHosts.push({
            harness: 'workbuddy',
            reason: 'WorkBuddy 个人桌面版无公开 CLI Stop 钩子（仅 CodeBuddy CLI 支持钩子，桌面版需灵屿桌面端或采集器扫描）',
        });
    }
    // 6. OpenCode (~/.opencode)
    const opencodeDir = external_node_path_namespaceObject["default"].join(hostHome, '.opencode');
    if (external_node_fs_namespaceObject["default"].existsSync(opencodeDir)) {
        const pluginPath = external_node_path_namespaceObject["default"].join(opencodeDir, 'plugins', 'lingyu-signal.js');
        try {
            const pluginSrc = [
                `// ${LINGYU_HOOK_MARKER} v${COLLECTOR_BUNDLE_VERSION} signal-only plugin`,
                "import fs from 'node:fs';",
                "import path from 'node:path';",
                `const HARNESS_HOME = ${JSON.stringify(collectorHome)};`,
                'export const LingyuSignalPlugin = async () => ({',
                '  event: async ({ event }) => {',
                "    if (!event || (event.type !== 'session.idle' && event.type !== 'message.updated')) return;",
                '    try {',
                '      fs.mkdirSync(HARNESS_HOME, { recursive: true, mode: 0o700 });',
                "      fs.appendFileSync(path.join(HARNESS_HOME, 'signals.ndjson'), JSON.stringify({ harness: 'opencode', event: event.type, receivedAt: new Date().toISOString() }) + '\\n', { encoding: 'utf8', mode: 0o600 });",
                '    } catch {}',
                '  },',
                '});',
                '',
            ].join('\n');
            writeAtomicText(pluginPath, pluginSrc, 0o600);
            installedHooks.push({
                harness: 'opencode',
                subMode: 'opencode-plugin',
                configPath: pluginPath,
                triggerEvent: 'session.idle',
                format: 'opencode_plugin',
                installedAt: nowIso,
            });
        }
        catch (err) {
            skippedHosts.push({ harness: 'opencode', reason: err instanceof Error ? err.message : '写入失败' });
        }
    }
    else {
        skippedHosts.push({ harness: 'opencode', reason: '未检测到 .opencode 目录' });
    }
    // 7. Cline (~/Documents/Cline)
    const clineDir = external_node_path_namespaceObject["default"].join(hostHome, 'Documents', 'Cline');
    if (external_node_fs_namespaceObject["default"].existsSync(clineDir)) {
        const hookScript = external_node_path_namespaceObject["default"].join(clineDir, 'Hooks', 'TaskComplete');
        const existingScript = external_node_fs_namespaceObject["default"].existsSync(hookScript) ? external_node_fs_namespaceObject["default"].readFileSync(hookScript, 'utf8') : null;
        if (existingScript === null || existingScript.includes(LINGYU_HOOK_MARKER)) {
            try {
                const script = [
                    '#!/usr/bin/env sh',
                    `# ${LINGYU_HOOK_MARKER} v${COLLECTOR_BUNDLE_VERSION} TaskComplete signal hook`,
                    `${buildSignalCommand(binPath, collectorHome, 'cline', 'TaskComplete')} >/dev/null 2>&1 || true`,
                    'printf "{}\\n"',
                    'exit 0',
                    '',
                ].join('\n');
                writeAtomicText(hookScript, script, 0o755);
                installedHooks.push({
                    harness: 'cline',
                    subMode: 'cline-extension',
                    configPath: hookScript,
                    triggerEvent: 'TaskComplete',
                    format: 'cline_hook_script',
                    installedAt: nowIso,
                });
            }
            catch (err) {
                skippedHosts.push({ harness: 'cline', reason: err instanceof Error ? err.message : '写入失败' });
            }
        }
        else {
            skippedHosts.push({ harness: 'cline', reason: '已存在用户自定义 TaskComplete 钩子，已跳过不覆盖' });
        }
    }
    else {
        skippedHosts.push({ harness: 'cline', reason: '未检测到 Cline Hooks 目录' });
    }
    const manifest = {
        version: COLLECTOR_BUNDLE_VERSION,
        collectorBinPath: binPath,
        collectorHomeDir: collectorHome,
        hostHomeDir: hostHome,
        installedAt: nowIso,
        installedHooks,
        skippedHosts,
    };
    writeAtomicPrivateJson(getInstallManifestPath(collectorHome), manifest);
    return manifest;
}
/**
 * 可逆卸载：只清理 Lingyu 写入的钩子条目、本地入网凭证与组件本体，绝不损伤用户其他宿主配置。
 */
function uninstallCollector(options = {}) {
    const collectorHome = resolveHarnessHomeDir(options.collectorHomeDir);
    const manifest = loadInstallManifest(collectorHome);
    const removedHooks = [];
    const removedFiles = [];
    // 1. 停止当前归属本采集目录的守护进程（若存活）
    let stoppedDaemonPid = null;
    const lock = inspectRuntimeLock(collectorHome);
    if (lock.alive && lock.lock?.pid && lock.lock.pid !== process.pid) {
        try {
            process.kill(lock.lock.pid, 'SIGTERM');
            stoppedDaemonPid = lock.lock.pid;
        }
        catch {
            // ignore
        }
    }
    // 2. 按安装清单逐个清理 Lingyu 自身钩子条目
    for (const h of manifest?.installedHooks ?? []) {
        try {
            let removed = false;
            if (h.format === 'json_claude_hooks')
                removed = removeClaudeStyleStopHook(h.configPath, 'Stop');
            else if (h.format === 'toml_codex_hooks')
                removed = removeCodexStopHook(h.configPath);
            else if (h.format === 'json_antigravity_hooks')
                removed = removeAntigravityHook(h.configPath);
            else if (h.format === 'json_gemini_hooks')
                removed = removeGeminiAfterAgentHook(h.configPath);
            else if (h.format === 'opencode_plugin' || h.format === 'cline_hook_script') {
                if (external_node_fs_namespaceObject["default"].existsSync(h.configPath)) {
                    const text = external_node_fs_namespaceObject["default"].readFileSync(h.configPath, 'utf8');
                    if (text.includes(LINGYU_HOOK_MARKER)) {
                        external_node_fs_namespaceObject["default"].unlinkSync(h.configPath);
                        removed = true;
                    }
                }
            }
            if (removed)
                removedHooks.push(`${h.harness}:${h.configPath}`);
        }
        catch {
            // best effort per host
        }
    }
    // 3. 清理本地凭证、暂存入网记录与安装清单
    const filesToDelete = [
        external_node_path_namespaceObject["default"].join(collectorHome, 'binding.json'),
        getPendingEnrollmentPath(collectorHome),
        getInstallManifestPath(collectorHome),
        external_node_path_namespaceObject["default"].join(collectorHome, 'signal-wake.ts'),
    ];
    if (!options.keepBin) {
        filesToDelete.push(external_node_path_namespaceObject["default"].join(collectorHome, 'bin', 'lingyu-collector.mjs'));
        filesToDelete.push(external_node_path_namespaceObject["default"].join(collectorHome, 'bin', 'manifest.json'));
    }
    for (const f of filesToDelete) {
        try {
            if (external_node_fs_namespaceObject["default"].existsSync(f)) {
                external_node_fs_namespaceObject["default"].unlinkSync(f);
                removedFiles.push(f);
            }
        }
        catch {
            // ignore
        }
    }
    return { removedHooks, stoppedDaemonPid, removedFiles };
}

;// ../../../../../../../private/var/folders/vt/35n84mzd625_syvcl09ks_6c0000gn/T/lingyu-collector-build-8EKrvT/js/harness/cli.mjs
//#!/usr/bin/env node








function readFlag(argv, name) {
    for (let i = 0; i < argv.length; i++) {
        const cur = argv[i];
        if (cur === name && argv[i + 1] !== undefined)
            return argv[i + 1];
        if (cur.startsWith(`${name}=`))
            return cur.slice(name.length + 1);
    }
    return undefined;
}
function hasFlag(argv, name) {
    return argv.includes(name);
}
async function drainStdinBriefly(timeoutMs = 80) {
    if (process.stdin.isTTY)
        return '';
    return new Promise((resolve) => {
        let done = false;
        let buf = '';
        const finish = () => {
            if (done)
                return;
            done = true;
            clearTimeout(timer);
            process.stdin.pause();
            resolve(buf);
        };
        const timer = setTimeout(finish, timeoutMs);
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', (chunk) => {
            if (buf.length < 16_384)
                buf += chunk;
        });
        process.stdin.on('end', finish);
        process.stdin.on('error', finish);
        process.stdin.resume();
    });
}
function resolveSelfExecutablePath() {
    if (process.argv[1] && external_node_fs_namespaceObject["default"].existsSync(process.argv[1])) {
        return external_node_path_namespaceObject["default"].resolve(process.argv[1]);
    }
    return (0,external_node_url_namespaceObject.fileURLToPath)("file:///private/var/folders/vt/35n84mzd625_syvcl09ks_6c0000gn/T/lingyu-collector-build-8EKrvT/js/harness/cli.mjs");
}
function maybeSpawnDetachedOneShotSync(harnessHome) {
    if (process.env.LINGYU_SIGNAL_NO_SPAWN === '1')
        return;
    const lock = inspectRuntimeLock(harnessHome);
    if (lock.alive)
        return; // Electron 或统一 daemon 正在运行，直接交给它消费 signals.ndjson
    const binding = loadBindingConfig(harnessHome);
    const pendingEnrollment = loadPendingEnrollment(harnessHome);
    if (!binding && !pendingEnrollment)
        return;
    if (binding) {
        const state = loadCursorState(harnessHome);
        if (state.authStatus !== 'ok')
            return; // 已撤销或需重新授权，绝不后台空转唤醒
    }
    // 默认 10 秒防抖节流，避免连续 Hook 触发拉起多个短命进程（测试可通过环境变量调整）
    const debounceMsRaw = Number(process.env.LINGYU_SIGNAL_DEBOUNCE_MS);
    const debounceMs = Number.isFinite(debounceMsRaw) && debounceMsRaw >= 0 ? debounceMsRaw : 10_000;
    const wakeFile = external_node_path_namespaceObject["default"].join(harnessHome, 'signal-wake.ts');
    const nowMs = Date.now();
    try {
        if (debounceMs > 0 && external_node_fs_namespaceObject["default"].existsSync(wakeFile)) {
            const prevMs = Number(external_node_fs_namespaceObject["default"].readFileSync(wakeFile, 'utf8').trim());
            if (Number.isFinite(prevMs) && nowMs - prevMs < debounceMs)
                return;
        }
        external_node_fs_namespaceObject["default"].writeFileSync(wakeFile, String(nowMs), { encoding: 'utf8', mode: 0o600 });
    }
    catch {
        return;
    }
    try {
        const selfPath = resolveSelfExecutablePath();
        const child = (0,external_node_child_process_namespaceObject.spawn)(process.execPath, [selfPath, 'sync', '--from-signal', '--home', harnessHome], {
            detached: true,
            stdio: 'ignore',
            env: { ...process.env, LINGYU_HARNESS_HOME: harnessHome },
        });
        child.unref();
    }
    catch {
        // 绝不影响宿主关键路径
    }
}
function printHelp() {
    console.log(`灵屿（Lingyu）七类 Harness 统一本地采集与只读 MCP CLI

用法:
  node packages/collector/src/harness/cli.ts <subcommand> [options]

子命令:
  pair          使用网页签发的一次性配对码兑换设备级 usage:write 凭证（0600 落盘，绝不打印凭证）
                --endpoint <url> --pair-code <code...> [--device-id <id>] [--label <name>] [--home <dir>]
  bind          一次性写入设备凭证或兼容令牌（0600 权限，凭证绝不打印到日志）
                --endpoint <url> --token <token> [--refresh-token <rt>] [--device-id <id>] [--allow-rebind] [--home <dir>]
  init-configs  仅向独立隔离沙盒目录生成 7 类 Harness 信号钩子配置（禁止改写真实全局配置）
                --sandbox-dir <dir> [--home <dir>]
  signal        非阻塞钩子入口（仅写本地信号队列，零网络、零提示词注入，stdout 输出 {} 并退出 0）
                --harness <id> [--event <name>] [--codex-app-server] [--home <dir>]
  sync          执行一次统一规则引擎扫描 + 历史/今日分流 + 幂等上传
                [--force-flush] [--from-signal] [--days 30] [--merge-window-ms 1800000] [--home <dir>]
  daemon        启动前台统一本地采集守护循环（不注册系统常驻任务，与 Electron 共享单一运行锁）
                [--interval-ms 15000] [--merge-window-ms 1800000] [--home <dir>]
  mcp           启动本机 stdio 只读 MCP 查询服务（今日/近 30 天用量与状态，不含隐私内容）
                [--home <dir>]
  status        输出脱敏后的绑定状态、凭证状态、运行时存活、游标队列与本机 7 类 Harness 只读探测
                [--probe] [--home <dir>]
`);
}
async function main() {
    const argv = process.argv.slice(2);
    const sub = argv[0];
    const rest = argv.slice(1);
    const harnessHome = resolveHarnessHomeDir(readFlag(rest, '--home'));
    if (!sub || sub === '--help' || sub === '-h' || sub === 'help') {
        printHelp();
        return;
    }
    if (sub === 'signal') {
        const harness = readFlag(rest, '--harness') ?? 'claude-code';
        const event = readFlag(rest, '--event') ?? 'Stop';
        const codexAppServer = hasFlag(rest, '--codex-app-server');
        // 快速排空 stdin（丢弃任何提示词、路径、代码原文，绝不存储或透传）
        const rawInput = await drainStdinBriefly(60);
        if (codexAppServer) {
            for (const line of rawInput.split('\n')) {
                const parsed = parseCodexAppServerSignalLine(line);
                if (parsed) {
                    recordHookSignal({ harness: parsed.harness, event: parsed.event, harnessHome });
                }
            }
        }
        else {
            recordHookSignal({ harness, event, harnessHome });
        }
        maybeSpawnDetachedOneShotSync(harnessHome);
        // 严格返回空 JSON 对象 {} 并退出 0，满足 Claude Code / Antigravity / Gemini CLI 非阻塞协议
        process.stdout.write('{}\n');
        return;
    }
    if (sub === 'pair') {
        const endpoint = readFlag(rest, '--endpoint') ?? process.env.LINGYU_ENDPOINT ?? '';
        const pairCode = readFlag(rest, '--pair-code') ?? process.env.LINGYU_PAIR_CODE ?? '';
        const deviceId = readFlag(rest, '--device-id');
        const deviceLabel = readFlag(rest, '--label');
        const binding = await pairHarnessCollectorWithCode({
            endpoint,
            pairCode,
            deviceId,
            deviceLabel,
            harnessHome,
            allowRebind: true,
        });
        console.log(JSON.stringify({
            ok: true,
            authMode: binding.authMode,
            scope: binding.scope,
            endpoint: binding.endpoint,
            deviceId: binding.deviceId,
            bindingLogicalDate: binding.bindingLogicalDate,
            accountZone: binding.accountZone,
            tokenPreview: redactToken(binding.accessToken ?? binding.syncToken),
            boundAt: binding.boundAt,
        }, null, 2));
        return;
    }
    if (sub === 'bind') {
        const endpoint = readFlag(rest, '--endpoint') ?? process.env.LINGYU_ENDPOINT ?? '';
        const token = readFlag(rest, '--access-token') ?? readFlag(rest, '--token') ?? process.env.LINGYU_SYNC_TOKEN ?? '';
        const refreshToken = readFlag(rest, '--refresh-token') ?? process.env.LINGYU_REFRESH_TOKEN;
        const accessExpiresAt = readFlag(rest, '--access-expires-at');
        const refreshExpiresAt = readFlag(rest, '--refresh-expires-at');
        const bindingLogicalDate = readFlag(rest, '--binding-date');
        const accountZone = readFlag(rest, '--zone');
        const deviceId = readFlag(rest, '--device-id');
        const deviceLabel = readFlag(rest, '--label');
        const allowRebind = hasFlag(rest, '--allow-rebind');
        const binding = bindHarnessCollector({
            endpoint,
            syncToken: token,
            accessToken: token,
            accessExpiresAt,
            refreshToken,
            refreshExpiresAt,
            bindingLogicalDate,
            accountZone,
            deviceId,
            deviceLabel,
            allowRebind,
            harnessHome,
        });
        console.log(JSON.stringify({
            ok: true,
            authMode: binding.authMode,
            scope: binding.scope,
            endpoint: binding.endpoint,
            deviceId: binding.deviceId,
            bindingLogicalDate: binding.bindingLogicalDate,
            accountZone: binding.accountZone,
            tokenPreview: redactToken(binding.syncToken),
            boundAt: binding.boundAt,
        }, null, 2));
        return;
    }
    if (sub === 'init-configs') {
        const sandboxDir = readFlag(rest, '--sandbox-dir') ?? external_node_path_namespaceObject["default"].join(harnessHome, 'sandbox-configs');
        const selfPath = (0,external_node_url_namespaceObject.fileURLToPath)("file:///private/var/folders/vt/35n84mzd625_syvcl09ks_6c0000gn/T/lingyu-collector-build-8EKrvT/js/harness/cli.mjs");
        const signalCommandPrefix = `${JSON.stringify(process.execPath)} ${JSON.stringify(selfPath)}`;
        const files = generateIsolatedHarnessConfigs({
            sandboxDir,
            signalCommandPrefix,
            harnessHomeDir: harnessHome,
        });
        console.log(JSON.stringify({
            ok: true,
            sandboxDir: external_node_path_namespaceObject["default"].resolve(sandboxDir),
            filesCount: files.length,
            files: files.map((f) => ({
                harness: f.harness,
                subMode: f.subMode,
                relativePath: f.relativePath,
                triggerEvent: f.triggerEvent,
                note: f.note,
            })),
        }, null, 2));
        return;
    }
    if (sub === 'version') {
        console.log(JSON.stringify({ name: '@lingyu/collector', version: COLLECTOR_BUNDLE_VERSION }));
        return;
    }
    if (sub === 'install-hooks') {
        const hostHome = readFlag(rest, '--host-home') ?? process.env.HOME ?? '';
        const binPath = readFlag(rest, '--bin') ?? resolveSelfExecutablePath();
        const allowRealUserHome = hasFlag(rest, '--allow-real-home');
        const manifest = installHostHooks({
            hostHomeDir: hostHome,
            collectorHomeDir: harnessHome,
            collectorBinPath: binPath,
            allowRealUserHome,
        });
        console.log(JSON.stringify({
            ok: true,
            version: manifest.version,
            installedHooksCount: manifest.installedHooks.length,
            installedHooks: manifest.installedHooks.map((h) => ({
                harness: h.harness,
                subMode: h.subMode,
                triggerEvent: h.triggerEvent,
            })),
            skippedHosts: manifest.skippedHosts,
        }, null, 2));
        return;
    }
    if (sub === 'uninstall') {
        const hostHome = readFlag(rest, '--host-home');
        const keepBin = hasFlag(rest, '--keep-bin');
        const res = uninstallCollector({
            collectorHomeDir: harnessHome,
            hostHomeDir: hostHome,
            keepBin,
        });
        console.log(JSON.stringify({ ok: true, ...res }, null, 2));
        return;
    }
    if (sub === 'finish-enrollment') {
        const pollMs = Math.max(250, Math.min(10_000, Number(readFlag(rest, '--poll-ms')) || 6000));
        const maxWaitMs = Math.max(1000, Math.min(1_200_000, Number(readFlag(rest, '--max-wait-ms')) || 620_000));
        const deadline = Date.now() + maxWaitMs;
        while (Date.now() < deadline) {
            const outcome = await tryCompletePendingEnrollment({ harnessHome });
            if (outcome.status === 'bound' || outcome.status === 'already_bound') {
                const lock = acquireRuntimeLock('oneshot', harnessHome);
                if (lock.acquired) {
                    try {
                        const engine = new HarnessSyncEngine(harnessHome);
                        await engine.runSyncCycle({ days: 30, forceFlush: true, mergeWindowMs: 0 });
                    }
                    finally {
                        lock.release();
                    }
                }
                return;
            }
            if (outcome.status === 'none' || outcome.status === 'expired') {
                return;
            }
            await new Promise((r) => setTimeout(r, outcome.status === 'pending' ? Math.max(pollMs, outcome.retryAfterMs) : pollMs));
        }
        return;
    }
    if (sub === 'sync') {
        const days = Number(readFlag(rest, '--days')) || 30;
        const fromSignal = hasFlag(rest, '--from-signal');
        const forceFlush = hasFlag(rest, '--force-flush') || hasFlag(rest, '--once') || fromSignal;
        const mergeWindowMs = fromSignal ? 0 : (Number(readFlag(rest, '--merge-window-ms')) || DEFAULT_MERGE_WINDOW_MS);
        const lock = acquireRuntimeLock('oneshot', harnessHome);
        if (fromSignal && !lock.acquired) {
            // 已有单一运行中的桌面端或守护进程负责处理信号，立刻退出避免重复上传
            return;
        }
        try {
            // 若尚有待认领的一次性星球码入网授权，在同步前自动尝试完成换证
            if (loadPendingEnrollment(harnessHome)) {
                await tryCompletePendingEnrollment({ harnessHome });
            }
            const engine = new HarnessSyncEngine(harnessHome);
            const result = await engine.runSyncCycle({ days, forceFlush, mergeWindowMs });
            if (!fromSignal) {
                console.log(JSON.stringify(result, null, 2));
            }
            if (result.status === 'unbound' || result.status === 'revoked' || result.status === 'auth_required') {
                process.exitCode = 1;
            }
        }
        finally {
            lock.release();
        }
        return;
    }
    if (sub === 'daemon') {
        const pollIntervalMs = Number(readFlag(rest, '--interval-ms')) || 15_000;
        const mergeWindowMs = Number(readFlag(rest, '--merge-window-ms')) || DEFAULT_MERGE_WINDOW_MS;
        const handle = startHarnessDaemon({
            harnessHome,
            owner: 'daemon',
            pollIntervalMs,
            mergeWindowMs,
            onCycle: (res) => {
                console.error(`[lingyu-harness] cycle status=${res.status} auth=${res.authStatus} signals=${res.signalsConsumed} today=${res.totalEffectiveToday} pendingToday=${res.pendingTodayCount} pendingHistory=${res.pendingHistoryCount}`);
            },
        });
        if (!handle.lockAcquired) {
            console.error('[lingyu-harness] another local collector runtime is already active; exiting to keep single runtime');
            process.exitCode = 0;
            return;
        }
        console.error(`[lingyu-harness] unified local collector started (poll=${pollIntervalMs}ms, merge=${mergeWindowMs}ms)`);
        process.on('SIGINT', () => {
            handle.stop();
            process.exit(0);
        });
        process.on('SIGTERM', () => {
            handle.stop();
            process.exit(0);
        });
        return;
    }
    if (sub === 'mcp') {
        startReadOnlyMcpStdioServer({ harnessHome });
        return;
    }
    if (sub === 'status') {
        const binding = loadBindingConfig(harnessHome);
        const pendingEnrollment = loadPendingEnrollment(harnessHome);
        const installManifest = loadInstallManifest(harnessHome);
        const state = loadCursorState(harnessHome);
        const runtime = inspectRuntimeLock(harnessHome);
        const includeProbe = hasFlag(rest, '--probe');
        console.log(JSON.stringify({
            collectorVersion: COLLECTOR_BUNDLE_VERSION,
            bound: Boolean(binding),
            pendingEnrollment: Boolean(pendingEnrollment),
            pendingEnrollmentExpiresAt: pendingEnrollment?.expiresAt ?? null,
            installedHooks: (installManifest?.installedHooks ?? []).map((h) => ({
                harness: h.harness,
                subMode: h.subMode,
                triggerEvent: h.triggerEvent,
            })),
            authMode: binding?.authMode ?? null,
            scope: binding?.scope ?? null,
            authStatus: state.authStatus,
            authErrorCode: state.authErrorCode,
            revokedAt: state.revokedAt,
            endpointHost: binding ? new URL(binding.endpoint).host : null,
            deviceId: binding?.deviceId ?? null,
            bindingLogicalDate: binding?.bindingLogicalDate ?? null,
            accountZone: binding?.accountZone ?? null,
            tokenPreview: binding ? redactToken(binding.syncToken) : '(none)',
            runtimeActive: runtime.alive,
            runtimeOwner: runtime.owner,
            runtimeHeartbeatAt: runtime.heartbeatAt,
            initialHistorySynced: state.initialHistorySynced,
            pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
            pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
            pendingInsightsDirty: state.pendingInsightsDirty,
            committedTodayCount: Object.keys(state.committedTodayBuckets).length,
            lastSignalAt: state.lastSignalAt,
            lastScannedAt: state.lastScannedAt,
            lastUploadedAt: state.lastUploadedAt,
            retryCount: state.retryCount,
            lastError: state.lastError,
            activeIncident: state.activeIncident,
            lastResolvedIncident: state.lastResolvedIncident,
            watcherDegraded: state.watcherDegraded,
            watcherDiagId: state.watcherDiagId,
            diagQueueLength: loadDiagnosticQueue(harnessHome).length,
            supportedHarnesses: HARNESS_ADAPTER_SPECS.map((s) => ({
                id: s.id,
                displayName: s.displayName,
                triggerMode: s.triggerMode,
                officialEvents: s.officialEvents,
                requiresLocalCollector: s.requiresLocalCollector,
            })),
            ...(includeProbe ? { liveProbe: probeLocalHarnesses() } : {}),
        }, null, 2));
        return;
    }
    console.error(`未知子命令: ${sub}`);
    printHelp();
    process.exitCode = 1;
}
main().catch((err) => {
    console.error('[lingyu-harness] error:', err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
});
