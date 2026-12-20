#!/usr/bin/env python3
"""
灵屿 · 奇观与地皮共性质量自动化巡检脚本（lingyu-landmark-qa Skill 配套工具）
每次新增或修改任意地皮/奇观后必须运行，自动拦截常见共性问题：
1. 顶盖/多层建筑纵向透明断层（悬空缝隙）
2. 非灯塔奇观滥用刺眼扫射光束 (isBeacon: true)
3. S3 → S4 进化差异过小（三四阶未拉开）
4. 群落/村落/花海型奇观画幅过窄（中心扎堆）
5. 4 阶 PNG 完整性与路径规范
6. 动效 (animFx) 覆盖提醒
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from PIL import Image

PUB_ROOT = Path("/Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/public")
REG_PATH = PUB_ROOT / "assets/landmarks/registry.json"

ALLOWED_BEACON_IDS = {"coral-lighthouse", "dune-lighthouse"}
TRANSLUCENT_OK_IDS = {
    "botanical-glass-dome",
    "hydrothermal-black-smoker",
    "nordic-snowglobe-village",
    "crescent-moon-cradle",
    "giant-dandelion-meadow",
}
FLOATING_OK_IDS = {
    "sky-balloon-port",
    "desert-hotspring",
    "crescent-star-anchor",
    "starlight-astrolabe",
    "crystal-jellyfish-bell",
    "dreamcatcher-star-loom",
}
SPRAWL_KEYWORDS = ("村", "镇", "谷", "林", "花海", "群", "阵", "菇", "网")

# 7. 跨地貌隔离违例词表（严禁沙漠出岩浆/冰雪、岩浆出冰雪、冰海出岩浆/仙人掌等）
CROSS_BIOME_FORBIDDEN: dict[str, tuple[str, ...]] = {
    "sand": ("岩浆", "熔岩", "冰川", "雪原", "企鹅"),
    "water": ("风车", "城堡", "教堂"),
    "lava": ("冰川", "雪原", "企鹅", "教堂"),
    "ice": ("岩浆", "熔岩", "仙人掌", "沙漠"),
    "swamp": ("冰川", "雪原", "企鹅"),
}

# 8. 全池意象去重登记表：防止同一意象在全 8 地貌过度重复（超过 max_count 自动告警）
MOTIF_REGISTRY: list[tuple[str, tuple[str, ...], int]] = [
    ("玻璃温室/花房", ("玻璃温室", "玻璃花房"), 3),
    ("风车", ("风车",), 3),
    ("灯塔", ("灯塔",), 3),
    ("鲸", ("鲸",), 3),
    ("章鱼", ("章鱼",), 2),
    ("南瓜", ("南瓜",), 2),
    ("热气球", ("热气球",), 2),
]


def check_vertical_gap(im: Image.Image) -> list[int]:
    """检查主体垂直方向是否存在整行全透明断层（典型顶盖/主体开缝 bug）"""
    w, h = im.size
    px = im.load()
    row_nonempty = []
    for y in range(h):
        cnt = sum(1 for x in range(w) if px[x, y][3] > 16)
        row_nonempty.append(cnt > 0)
    ys = [y for y, ok in enumerate(row_nonempty) if ok]
    if len(ys) < 10:
        return []
    top_y, bot_y = ys[0], ys[-1]
    gaps = [y for y in range(top_y + 4, bot_y - 4) if not row_nonempty[y]]
    return gaps


def stage_diff_ratio(p3: Path, p4: Path) -> float:
    im3 = Image.open(p3).convert("RGBA")
    im4 = Image.open(p4).convert("RGBA")
    if im3.size != im4.size:
        return 1.0
    b3 = im3.tobytes()
    b4 = im4.tobytes()
    total_fg = 0
    diff_fg = 0
    for i in range(0, len(b3), 4):
        a3, a4 = b3[i + 3], b4[i + 3]
        if a3 > 16 or a4 > 16:
            total_fg += 1
            if b3[i : i + 4] != b4[i : i + 4]:
                diff_fg += 1
    return diff_fg / max(1, total_fg)


def check_crisp_alpha_and_chroma(im: Image.Image) -> tuple[int, int]:
    """
    检查 AI 导入/像素化质量红线：
    1. 半透明糊边像素数（16 < alpha < 220）：真正 Crisp Pixel Art 不应残留抗锯齿灰边/半透明毛边；
    2. 色键残留像素数（极端纯绿幕 #00FF66 或纯品红幕 #FF00FF 漏网像素）。
    """
    raw = im.tobytes()
    semi_cnt = 0
    chroma_cnt = 0
    for i in range(0, len(raw), 4):
        r, g, b, a = raw[i], raw[i + 1], raw[i + 2], raw[i + 3]
        if 16 < a < 220:
            semi_cnt += 1
        if a >= 140:
            if (g >= 210 and g - max(r, b) >= 110) or (r >= 210 and b >= 210 and min(r, b) - g >= 110):
                chroma_cnt += 1
    return semi_cnt, chroma_cnt


def main() -> int:
    if not REG_PATH.exists():
        print(f"[FAIL] 找不到注册表: {REG_PATH}")
        return 1

    reg = json.loads(REG_PATH.read_text(encoding="utf-8"))
    landmarks = reg.get("landmarks", [])
    errors: list[str] = []
    warnings: list[str] = []
    infos: list[str] = []
    seen_ids: set[str] = set()
    seen_aliases: dict[str, str] = {}
    motif_hits: dict[str, list[str]] = {label: [] for label, _, _ in MOTIF_REGISTRY}

    for lm in landmarks:
        lid = lm["id"]
        name = lm["name"]
        medium = lm["medium"]
        stages = lm.get("stages", [])

        if lid in seen_ids:
            errors.append(f"[{medium}/{lid}] 重复的奇观 ID")
        seen_ids.add(lid)
        for alias in lm.get("aliases", []):
            if alias in seen_aliases:
                errors.append(f"[{medium}/{lid}] 别名 {alias!r} 与 {seen_aliases[alias]} 冲突")
            seen_aliases[alias] = lid

        # 7. 跨地貌隔离检查
        for bad_kw in CROSS_BIOME_FORBIDDEN.get(medium, ()):
            if bad_kw in name:
                errors.append(f"[{medium}/{lid} {name}] 违反跨地貌隔离规则：地貌 {medium} 出现禁用关键词 {bad_kw!r}")

        # 8. 全池意象登记统计
        for label, keywords, _ in MOTIF_REGISTRY:
            if any(kw in name for kw in keywords):
                motif_hits[label].append(f"{medium}/{lid}({name})")

        # 0. category 合法性检查（防止沙盒 UI 分组漏展示！）
        if lm.get("category") not in {"wonder", "nature", "sanctuary"}:
            errors.append(f"[{medium}/{lid}] 非法 category={lm.get('category')!r}，必须为 wonder/nature/sanctuary 之一")

        # 1. 4 阶完整性检查
        if len(stages) != 4:
            errors.append(f"[{medium}/{lid}] 阶段数应为 4，实际 {len(stages)}")
            continue

        # 1b. 散件 (scatterProps) 贴图完整性检查
        for prop in lm.get("scatterProps", []):
            pp = PUB_ROOT / prop["src"].lstrip("/")
            if not pp.exists():
                errors.append(f"[{medium}/{lid}] 缺少散件贴图: {prop['src']}")

        paths = []
        for st in stages:
            p = PUB_ROOT / st["src"].lstrip("/")
            if not p.exists():
                errors.append(f"[{medium}/{lid}] 缺少阶段图: {st['src']}")
            paths.append(p)
            for fsrc in st.get("frames", []):
                fp = PUB_ROOT / fsrc.lstrip("/")
                if not fp.exists():
                    errors.append(f"[{medium}/{lid} S{st['stage']}] 缺少原生多帧贴图: {fsrc}")

            # 2. 禁止非灯塔滥用 isBeacon 扫射光束
            for g in st.get("glows", []):
                if g.get("isBeacon") and lid not in ALLOWED_BEACON_IDS:
                    warnings.append(f"[{medium}/{lid} S{st['stage']}] 非灯塔开启了 isBeacon 扫射光束，请确认是否会造成刺眼扫射")

        if any(not p.exists() for p in paths):
            continue

        # 3. S4 纵向连续断层（>=2 行整行透明，典型顶盖开缝）检测
        im4 = Image.open(paths[3]).convert("RGBA")
        gaps = check_vertical_gap(im4)
        if len(gaps) >= 2 and lid not in FLOATING_OK_IDS:
            warnings.append(f"[{medium}/{lid} {name}] S4 检测到 {len(gaps)} 行纵向透明断层 (y={gaps[:5]})，请核查顶盖/多层建筑是否开缝")

        # 3b. S4 像素锐度与色键残留检查（拦截 AI 抠图残留绿幕/品红幕或抗锯齿半透明糊边）
        semi_cnt, chroma_cnt = check_crisp_alpha_and_chroma(im4)
        if chroma_cnt > 0:
            errors.append(f"[{medium}/{lid} {name}] S4 检测到 {chroma_cnt} 个色键背景残留像素（绿幕/品红幕未清净）")
        if semi_cnt > 50 and lid not in TRANSLUCENT_OK_IDS:
            warnings.append(f"[{medium}/{lid} {name}] S4 检测到 {semi_cnt} 个半透明糊边像素，请确认是否为抗锯齿毛边残留")

        # 4. S3 -> S4 差异度检测
        diff = stage_diff_ratio(paths[2], paths[3])
        if diff < 0.04:
            warnings.append(f"[{medium}/{lid} {name}] S3→S4 像素差异仅 {diff*100:.1f}%，三四阶区分度可能不足")

        # 5. 群落/村落/花海型奇观画幅检测
        if any(kw in name for kw in SPRAWL_KEYWORDS) and lm.get("logicalWidth", 0) < 132:
            warnings.append(f"[{medium}/{lid} {name}] 属于群落/广域型奇观，但逻辑宽度仅 {lm.get('logicalWidth')}px，易中心扎堆")

        # 6. 动效覆盖强制检查（全 136 套奇观 S4 必须拥有闲暇 60fps 动态特效！）
        s4 = stages[3]
        if not s4.get("animFx"):
            warnings.append(f"[{medium}/{lid} {name}] S4 尚未配置 animFx 专属动效")

    # 别名与主 ID 冲突检查
    for alias, owner in seen_aliases.items():
        if alias in seen_ids:
            errors.append(f"别名 {alias!r} (属于 {owner}) 与已有主 ID 冲突")

    # 意象去重上限检查
    for label, _, max_count in MOTIF_REGISTRY:
        hits = motif_hits[label]
        if len(hits) > max_count:
            warnings.append(f"[意象去重]「{label}」全局已出现 {len(hits)} 次（上限 {max_count}）：{', '.join(hits)}")
        elif len(hits) == max_count:
            infos.append(f"[意象已满]「{label}」已达上限 {len(hits)}/{max_count}，后续补地皮请勿再新增同类意象")

    print(f"=== 灵屿奇观共性质量巡检完成（共检查 {len(landmarks)} 套奇观）===")
    print(f"  Errors  : {len(errors)}")
    print(f"  Warnings: {len(warnings)}")
    for e in errors:
        print("  [ERROR]", e)
    for w in warnings:
        print("  [WARN] ", w)
    for info in infos:
        print("  [INFO] ", info)

    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
