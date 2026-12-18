"""
Batch 2 终极打磨版（彻底拉开 3 阶与 4 阶差距 + 实时动态特效联动）：
- 沙海热气球港（sky-balloon-port）：彻底去除与沙地冲突的黄色横杠；② 1 只低悬气球 → ③ 双气球系留港 → ④ 4 只多色浮动热气球舰队（实时上下浮动+动态牵引绳）
- 星轨拱门圣坛（monument-triad）：③ 优雅水镜拱廊 → ④ 科技青蓝光纹+霓虹水镜+3D 实时旋转双环星轨与全息光柱
- 风蚀砂岩古城（sandstone-citadel）：③ 散落日间小城 → ④ 14 栋错落不夜商都 + 跨巷灯笼串 + 满城暖窗 + 屋顶袅袅炊烟（烟火气拉满）
- 巨型仙人掌花谷（cactus-bloom-valley）：画幅扩展至 120×128；③ 中型双臂仙人掌王 → ④ 顶破天际线的擎天六臂夜昙仙人掌巨王 + 萤火花粉海
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from PIL import Image


def build_batch2_landmarks(ctx: dict, pub: Path) -> list[dict]:
    put = ctx["put"]
    hash2 = ctx["hash2"]
    draw_sand_skirt = ctx["draw_sand_skirt"]
    draw_iso_masonry_tier = ctx["draw_iso_masonry_tier"]
    draw_celadon_dome = ctx["draw_celadon_dome"]
    draw_iso_pool = ctx["draw_iso_pool"]
    draw_brazier = ctx["draw_brazier"]
    draw_palm = ctx["draw_palm"]
    draw_star_sparkle = ctx["draw_star_sparkle"]
    draw_banner_flag = ctx["draw_banner_flag"]

    C_SHAD_D = ctx["C_SHAD_D"]
    C_SHAD = ctx["C_SHAD"]
    C_SAND_D = ctx["C_SAND_D"]
    C_SAND_M = ctx["C_SAND_M"]
    C_SAND_L = ctx["C_SAND_L"]
    C_SAND_H = ctx["C_SAND_H"]
    C_SAND_P = ctx["C_SAND_P"]
    C_ROCK_D = ctx["C_ROCK_D"]
    C_ROCK_M = ctx["C_ROCK_M"]
    C_ROCK_L = ctx["C_ROCK_L"]
    C_ROCK_H = ctx["C_ROCK_H"]
    C_GOLD_D = ctx["C_GOLD_D"]
    C_GOLD_M = ctx["C_GOLD_M"]
    C_GOLD_L = ctx["C_GOLD_L"]
    C_GOLD_H = ctx["C_GOLD_H"]
    C_LEAF_D = ctx["C_LEAF_D"]
    C_LEAF_M = ctx["C_LEAF_M"]
    C_LEAF_L = ctx["C_LEAF_L"]
    C_LEAF_H = ctx["C_LEAF_H"]
    C_LEAF_P = ctx["C_LEAF_P"]
    C_WATER_D = ctx["C_WATER_D"]
    C_WATER_M = ctx["C_WATER_M"]
    C_WATER_L = ctx["C_WATER_L"]
    C_WATER_H = ctx["C_WATER_H"]
    C_WATER_P = ctx["C_WATER_P"]
    C_IVORY_D = ctx["C_IVORY_D"]
    C_IVORY_M = ctx["C_IVORY_M"]
    C_IVORY_H = ctx["C_IVORY_H"]
    C_CLOTH_D = ctx["C_CLOTH_D"]
    C_CLOTH_M = ctx["C_CLOTH_M"]
    C_CLOTH_H = ctx["C_CLOTH_H"]
    C_BLOOM_M = ctx["C_BLOOM_M"]
    C_BLOOM_H = ctx["C_BLOOM_H"]
    C_BLOOM_P = ctx["C_BLOOM_P"]

    # 科技感亮青白高光（用于星轨拱门圣坛 Stage 4）
    C_TECH_H = (220, 254, 255, 255)
    C_TECH_M = (118, 236, 255, 255)

    def draw_soft_root_shadow(img: Image.Image, cx: int, cy: int, rx: int, ry: int) -> None:
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                if d <= 0.85 and hash2(dx, dy, cx + cy) > 0.58:
                    put(img, cx + dx, cy + dy, C_SAND_M if d < 0.5 else C_SAND_L)

    def draw_tent(img: Image.Image, cx: int, cy: int, rx: int = 6, h: int = 7, teal: bool = False) -> None:
        draw_soft_root_shadow(img, cx, cy + 1, rx + 1, max(2, rx // 2))
        for dy in range(h):
            t = dy / max(1, h - 1)
            span = max(1, int(round(rx * (1 - t * 0.85))))
            for dx in range(-span, span + 1):
                stripe = ((dx + span) // 2) % 2 == 0
                if teal:
                    c = (C_WATER_H if dx < 0 else C_WATER_M) if stripe else (C_IVORY_H if dx < 0 else C_IVORY_D)
                else:
                    c = (C_CLOTH_H if dx < 0 else C_CLOTH_M) if stripe else (C_IVORY_H if dx < 0 else C_IVORY_D)
                put(img, cx + dx, cy - dy, c)
        for dy in range(min(4, h - 2)):
            put(img, cx, cy - dy, C_SHAD_D)
            put(img, cx + 1, cy - dy, C_SHAD_D)
        put(img, cx, cy - h, C_GOLD_L)

    # ========================================================================
    # 4. 沙海热气球港（sky-balloon-port）：
    #    地面建筑由 PNG 绘制，空中的多只热气球由 animFx 实时上下浮动渲染（无黄色横杠冲突！）
    # ========================================================================
    def craft_sky_balloon_port(out_dir: Path) -> dict:
        W = H = 104
        CX, CY = 52, 78

        # ① 系留风袋：木系留桩 + 飘动风袋 + 编织吊篮
        s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_soft_root_shadow(s1, CX, CY, 13, 6)
        for dy in range(18):
            put(s1, CX - 5, CY - dy, C_ROCK_L)
            put(s1, CX - 4, CY - dy, C_ROCK_D)
        draw_banner_flag(s1, CX - 3, CY - 17, length=10, height=4, teal=False)
        for dy in range(5):
            for dx in range(-4, 5):
                put(s1, CX + 5 + dx, CY - dy, C_SAND_H if dx < 0 else C_SAND_D)
        draw_brazier(s1, CX - 11, CY + 2, lit=True)

        # ② 充气热气球：地面小营帐 + 锚桩 + 1 只实时低悬浮动的热气球（由 animFx 绘制）
        s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_soft_root_shadow(s2, CX, CY + 2, 18, 8)
        draw_tent(s2, CX - 16, CY + 1, rx=7, h=8, teal=True)
        draw_iso_masonry_tier(s2, CX + 4, CY + 2, 4, 2, 3, seed=90)
        draw_brazier(s2, CX + 17, CY + 2, lit=True)

        # ③ 升空飞艇港：左侧系留塔 + 2 顶营帐 + 2 只实时浮动热气球
        s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_masonry_tier(s3, CX - 16, CY, 8, 4, 18, seed=91)
        draw_iso_masonry_tier(s3, CX - 16, CY - 18, 10, 5, 2, seed=92, ivory=True)
        for dy in range(7):
            put(s3, CX - 16, CY - 20 - dy, C_ROCK_D)
        draw_banner_flag(s3, CX - 15, CY - 26, length=8, height=3, teal=True)
        draw_tent(s3, CX - 29, CY + 6, rx=6, h=7, teal=False)
        draw_tent(s3, CX + 17, CY + 7, rx=6, h=7, teal=True)
        draw_brazier(s3, CX - 2, CY + 8, lit=True)
        draw_brazier(s3, CX + 27, CY + 3, lit=True)

        # ④ 飞艇舰队：双系留塔母港 + 3 顶补给营帐 + 暖灯起降场 + 4 只多色实时浮动热气球舰队！
        s4 = s3.copy()
        draw_iso_masonry_tier(s4, CX + 20, CY - 2, 6, 3, 14, seed=96, ivory=True)
        draw_iso_masonry_tier(s4, CX + 20, CY - 16, 8, 4, 2, seed=97)
        draw_banner_flag(s4, CX + 21, CY - 22, length=7, height=3, teal=False)
        draw_tent(s4, CX + 2, CY + 12, rx=5, h=6, teal=False)
        draw_brazier(s4, CX - 22, CY + 11, lit=True)
        draw_brazier(s4, CX + 14, CY + 12, lit=True)

        out_dir.mkdir(parents=True, exist_ok=True)
        for idx, im in enumerate((s1, s2, s3, s4), start=1):
            im.save(out_dir / f"stage_{idx}.png")

        base_url = "/assets/landmarks/desert/sky-balloon-port"
        meta = {
            "id": "sky-balloon-port",
            "name": "沙海热气球港",
            "subtitle": "系留风袋 → 充气热气球 → 双球飞艇港 → 四球天空舰队",
            "theme": "desert",
            "medium": "sand",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.24,
            "groundShadow": "soft",
            "sourceTag": "unified-4stage-animated",
            "stages": [
                {"stage": 1, "label": "系留风袋", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {
                    "stage": 2,
                    "label": "充气热气球",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "animFx": [
                        {
                            "type": "floating_balloon",
                            "dx": 5,
                            "dy": -29,
                            "rx": 13,
                            "ry": 14,
                            "palette": "crimson",
                            "phase": 0.2,
                            "amp": 2.2,
                            "tetherTo": {"dx": 4, "dy": -1},
                            "gondola": False,
                        }
                    ],
                },
                {
                    "stage": 3,
                    "label": "双球飞艇港",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [
                        {"dx": -2, "dy": 4, "color": "#efc247"},
                        {"dx": 27, "dy": -1, "color": "#efc247"},
                    ],
                    "animFx": [
                        {
                            "type": "floating_balloon",
                            "dx": 8,
                            "dy": -46,
                            "rx": 15,
                            "ry": 17,
                            "palette": "crimson",
                            "phase": 0.0,
                            "amp": 2.8,
                            "tetherTo": {"dx": -10, "dy": -18},
                            "gondola": True,
                        },
                        {
                            "type": "floating_balloon",
                            "dx": -26,
                            "dy": -39,
                            "rx": 9,
                            "ry": 10,
                            "palette": "teal",
                            "phase": 2.1,
                            "amp": 2.2,
                            "tetherTo": {"dx": -22, "dy": -16},
                            "gondola": False,
                        },
                    ],
                },
                {
                    "stage": 4,
                    "label": "天空舰队",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": -2, "dy": 4, "color": "#efc247"},
                        {"dx": 14, "dy": 8, "color": "#efc247"},
                        {"dx": -22, "dy": 7, "color": "#efc247"},
                    ],
                    "animFx": [
                        {
                            "type": "floating_balloon",
                            "dx": 4,
                            "dy": -52,
                            "rx": 16,
                            "ry": 18,
                            "palette": "crimson",
                            "phase": 0.0,
                            "amp": 3.0,
                            "tetherTo": {"dx": -10, "dy": -18},
                            "gondola": True,
                        },
                        {
                            "type": "floating_balloon",
                            "dx": -28,
                            "dy": -42,
                            "rx": 10,
                            "ry": 11,
                            "palette": "teal",
                            "phase": 1.7,
                            "amp": 2.5,
                            "tetherTo": {"dx": -20, "dy": -17},
                            "gondola": False,
                        },
                        {
                            "type": "floating_balloon",
                            "dx": 31,
                            "dy": -39,
                            "rx": 10,
                            "ry": 11,
                            "palette": "amber",
                            "phase": 3.5,
                            "amp": 2.6,
                            "tetherTo": {"dx": 22, "dy": -15},
                            "gondola": False,
                        },
                        {
                            "type": "floating_balloon",
                            "dx": -12,
                            "dy": -69,
                            "rx": 7,
                            "ry": 8,
                            "palette": "indigo",
                            "phase": 4.9,
                            "amp": 2.0,
                            "gondola": False,
                        },
                        {
                            "type": "drifting_clouds",
                            "dx": 0,
                            "dy": -52,
                            "span": 48,
                            "count": 4,
                        },
                    ],
                },
            ],
        }
        (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        return meta

    # ========================================================================
    # 5. 星轨拱门圣坛（monument-triad）：
    #    ③ 优雅水镜拱廊 → ④ 科幻亮青光纹 + 脉冲水镜 + 3D 实时旋转双环星轨（armillary_orbit）
    # ========================================================================
    def draw_pointed_arch(
        img: Image.Image,
        cx: int,
        by: int,
        half_w: int = 10,
        h: int = 18,
        thick: int = 3,
        ivory: bool = True,
        tech_glow: bool = False,
    ) -> None:
        c_front_l = C_IVORY_H if ivory else C_SAND_P
        c_front_r = C_IVORY_M if ivory else C_SAND_H
        c_side = C_IVORY_D if ivory else C_SAND_M
        c_inner = C_SAND_D if ivory else C_SHAD

        inner_w = max(2, half_w - thick)
        arch_start_y = int(h * 0.52)
        for dy in range(h + 1):
            y = by - dy
            if dy < arch_start_y:
                for dx in range(-half_w, -inner_w):
                    c = c_front_l if dx < -half_w + 2 else c_front_r
                    if tech_glow and dx == -inner_w - 1 and dy % 2 == 0:
                        c = C_TECH_M
                    put(img, cx + dx, y, c)
                for dx in range(inner_w + 1, half_w + 1):
                    c = c_inner if dx == inner_w + 1 else c_side
                    if tech_glow and dx == inner_w + 1 and dy % 2 == 0:
                        c = C_TECH_M
                    put(img, cx + dx, y, c)
            else:
                t = (dy - arch_start_y) / max(1, h - arch_start_y)
                outer_x = int(round(half_w * (1 - t * 0.85)))
                inner_x = int(round(inner_w * math.sqrt(max(0.0, 1 - t * 1.15))))
                for dx in range(-outer_x, outer_x + 1):
                    if abs(dx) <= inner_x and t < 0.82:
                        continue
                    c = c_front_l if dx < 0 else (c_front_r if dx < outer_x - 1 else c_side)
                    if tech_glow and abs(abs(dx) - inner_x) <= 1 and t < 0.85:
                        c = C_TECH_H if dy % 2 == 0 else C_TECH_M
                    elif dy >= h - 1:
                        c = C_TECH_H if tech_glow else (C_GOLD_H if dx <= 0 else C_GOLD_M)
                    put(img, cx + dx, y, c)
        put(img, cx, by - h - 1, C_TECH_H if tech_glow else C_GOLD_H)

    def craft_monument_arch_sanctuary(out_dir: Path) -> dict:
        W = H = 104
        CX, CY = 52, 76

        # ① 孤立沙拱门
        s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_soft_root_shadow(s1, CX, CY, 14, 6)
        draw_iso_masonry_tier(s1, CX, CY, 11, 5, 2, seed=201, ivory=True)
        draw_pointed_arch(s1, CX, CY - 2, half_w=9, h=18, thick=3, ivory=True)

        # ② 水镜双拱廊
        s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_soft_root_shadow(s2, CX, CY + 2, 23, 11)
        draw_iso_pool(s2, CX, CY, rx=16, ry=8, crescent=False)
        draw_pointed_arch(s2, CX - 13, CY - 3, half_w=8, h=19, thick=3, ivory=True)
        draw_pointed_arch(s2, CX + 13, CY - 3, half_w=8, h=19, thick=3, ivory=True)
        draw_iso_masonry_tier(s2, CX, CY + 8, 7, 3, 2, seed=202, ivory=True)

        # ③ 错位星仪廊（纯粹古典象牙白+金饰拱廊，尚未启动科幻星轨）
        s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_pool(s3, CX, CY + 1, rx=22, ry=11, crescent=False)
        draw_iso_masonry_tier(s3, CX, CY - 13, 14, 7, 4, seed=203, ivory=True)
        draw_pointed_arch(s3, CX, CY - 17, half_w=12, h=26, thick=3, ivory=True, tech_glow=False)
        draw_pointed_arch(s3, CX - 19, CY - 3, half_w=9, h=20, thick=3, ivory=True, tech_glow=False)
        draw_pointed_arch(s3, CX + 19, CY - 3, half_w=9, h=20, thick=3, ivory=True, tech_glow=False)
        draw_iso_masonry_tier(s3, CX, CY + 11, 9, 4, 2, seed=204, ivory=True)
        draw_brazier(s3, CX - 10, CY + 10, lit=True)
        draw_brazier(s3, CX + 10, CY + 10, lit=True)

        # ④ 科技星轨圣殿（全拱门亮起科幻青蓝能量光纹 + 霓虹水镜 + 左右能源光柱 + 3D 实时旋转双环星轨！）
        s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_pool(s4, CX, CY + 1, rx=24, ry=12, crescent=False)
        # 霓虹科技水镜内圈高光环
        for deg in range(0, 360, 12):
            rad = math.radians(deg)
            put(s4, CX + int(round(math.cos(rad) * 14)), CY + 1 + int(round(math.sin(rad) * 7)), C_TECH_M)
            put(s4, CX + int(round(math.cos(rad) * 7)), CY + 1 + int(round(math.sin(rad) * 3.5)), C_TECH_H)
        draw_iso_masonry_tier(s4, CX, CY - 13, 15, 7, 5, seed=203, ivory=True)
        draw_pointed_arch(s4, CX, CY - 18, half_w=13, h=29, thick=3, ivory=True, tech_glow=True)
        draw_pointed_arch(s4, CX - 20, CY - 3, half_w=10, h=22, thick=3, ivory=True, tech_glow=True)
        draw_pointed_arch(s4, CX + 20, CY - 3, half_w=10, h=22, thick=3, ivory=True, tech_glow=True)
        # 外侧左右科幻高光晶塔
        for sx in (CX - 30, CX + 30):
            draw_iso_masonry_tier(s4, sx, CY + 5, 3, 2, 10, seed=sx, ivory=True)
            put(s4, sx, CY - 6, C_TECH_H)
            put(s4, sx, CY - 7, C_TECH_M)
            put(s4, sx, CY - 8, C_TECH_H)
        draw_iso_masonry_tier(s4, CX, CY + 12, 10, 5, 2, seed=204, ivory=True)
        draw_brazier(s4, CX - 11, CY + 11, lit=True)
        draw_brazier(s4, CX + 11, CY + 11, lit=True)

        out_dir.mkdir(parents=True, exist_ok=True)
        for idx, im in enumerate((s1, s2, s3, s4), start=1):
            im.save(out_dir / f"stage_{idx}.png")

        base_url = "/assets/landmarks/desert/monument-triad"
        meta = {
            "id": "monument-triad",
            "name": "星轨拱门圣坛",
            "subtitle": "孤立沙拱门 → 水镜双拱廊 → 错位星仪廊 → 实时旋转星轨圣殿",
            "theme": "desert",
            "medium": "sand",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.24,
            "groundShadow": "soft",
            "sourceTag": "unified-4stage-animated",
            "stages": [
                {"stage": 1, "label": "孤立沙拱门", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "水镜双拱廊", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {
                    "stage": 3,
                    "label": "错位星仪廊",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [
                        {"dx": -10, "dy": 6, "color": "#efc247"},
                        {"dx": 10, "dy": 6, "color": "#efc247"},
                    ],
                },
                {
                    "stage": 4,
                    "label": "星轨圣殿",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": 0, "dy": -48, "color": "#dcfdff"},
                        {"dx": -30, "dy": -7, "color": "#76ecff"},
                        {"dx": 30, "dy": -7, "color": "#76ecff"},
                        {"dx": 0, "dy": 1, "color": "#76ecff"},
                    ],
                    "animFx": [
                        {"type": "armillary_orbit", "dx": 0, "dy": -26, "rx": 14, "ry": 7},
                        {"type": "fireflies", "dx": 0, "dy": -22, "rx": 24, "ry": 14, "count": 6, "color": "#9ef4ff"},
                    ],
                },
            ],
        }
        (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        return meta

    # ========================================================================
    # 6. 风蚀砂岩古城（sandstone-citadel）：
    #    彻底拉开 ③ 阶与 ④ 阶差距 + 给 ④ 阶拉满烟火气（14 栋错落街巷+满城暖灯+跨巷彩灯+屋顶袅袅炊烟）
    # ========================================================================
    def draw_warm_win(img: Image.Image, x: int, y: int, lit: bool = True) -> None:
        put(img, x, y, C_GOLD_H if lit else C_SHAD_D)
        put(img, x, y + 1, C_GOLD_M if lit else C_SHAD_D)

    def draw_desert_house(
        img: Image.Image,
        cx: int,
        cy: int,
        rx: int,
        h: int,
        seed: int,
        ivory: bool = False,
        dome: bool = False,
        awning: bool = False,
        lit: bool = True,
    ) -> None:
        ry = max(2, rx // 2)
        draw_sand_skirt(img, cx, cy, rx, ry, seed)
        draw_iso_masonry_tier(img, cx, cy, rx, ry, h, seed=seed, ivory=ivory)
        if h >= 8:
            draw_warm_win(img, cx - max(2, rx // 2), cy - h // 2, lit=lit)
            if rx >= 6:
                draw_warm_win(img, cx + max(2, rx // 2), cy - h // 2 - 1, lit=lit)
        if h >= 6:
            for dy in range(min(4, h - 2)):
                put(img, cx + 1, cy + ry - 1 - dy, C_GOLD_M if (lit and dy == 2) else C_SHAD_D)
                put(img, cx + 2, cy + ry - 1 - dy, C_SHAD_D)
        if dome:
            draw_celadon_dome(img, cx, cy - h - ry // 2 - 1, rx=max(4, int(rx * 0.68)), ry=max(3, int(rx * 0.5)), gold_finial=True)
        if awning:
            for dx in range(-rx + 1, rx):
                put(img, cx + dx, cy - h + 2, C_CLOTH_H if (dx // 2) % 2 == 0 else C_IVORY_H)

    def craft_scattered_citadel(out_dir: Path) -> dict:
        W = H = 112
        CX, CY = 56, 82

        # ① 孤立哨塔：单座哨塔 + 1 间矮土棚
        s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_desert_house(s1, CX - 4, CY - 2, rx=7, h=14, seed=301, lit=False)
        draw_banner_flag(s1, CX - 3, CY - 20, length=7, height=3, teal=False)
        draw_desert_house(s1, CX + 9, CY + 3, rx=5, h=6, seed=302, ivory=True, lit=False)

        # ② 散落沙村：4 栋高低错落小屋 + 1 帐篷 + 1 棕榈
        s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_desert_house(s2, CX - 6, CY - 8, rx=8, h=16, seed=301, lit=True)
        draw_desert_house(s2, CX + 11, CY - 5, rx=6, h=10, seed=303, ivory=True, awning=True, lit=True)
        draw_desert_house(s2, CX - 18, CY + 2, rx=6, h=8, seed=304, ivory=True, lit=True)
        draw_desert_house(s2, CX + 4, CY + 6, rx=5, h=6, seed=302, lit=True)
        draw_tent(s2, CX + 18, CY + 5, rx=5, h=6, teal=False)
        draw_palm(s2, CX - 24, CY - 4, lean=-1, height=13)

        # ③ 错落古城（中等规模 7 栋民居 + 1 座青瓷穹顶塔，清爽日常感，给 ④ 阶留足跃迁空间！）
        s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_desert_house(s3, CX - 15, CY - 13, rx=6, h=11, seed=305, ivory=True, lit=True)
        draw_desert_house(s3, CX - 2, CY - 11, rx=9, h=22, seed=301, dome=True, lit=True)
        draw_desert_house(s3, CX + 14, CY - 9, rx=6, h=11, seed=306, lit=True)
        draw_desert_house(s3, CX - 24, CY - 1, rx=6, h=8, seed=307, lit=True)
        draw_desert_house(s3, CX - 11, CY + 2, rx=7, h=10, seed=304, ivory=True, awning=True, lit=True)
        draw_desert_house(s3, CX + 13, CY + 1, rx=7, h=11, seed=303, ivory=True, lit=True)
        draw_desert_house(s3, CX + 3, CY + 10, rx=5, h=7, seed=302, awning=True, lit=True)
        draw_tent(s3, CX + 20, CY + 10, rx=5, h=6, teal=True)
        draw_palm(s3, CX - 29, CY - 7, lean=-1, height=15)
        draw_brazier(s3, CX - 3, CY + 9, lit=True)

        # ④ 不夜烟火商都（大幅扩建为 14 栋错落满城 + 双青瓷穹顶 + 拔高主望楼 + 3 帐篷 + 3 棕榈 + 跨巷暖灯串 + 实时炊烟！）
        s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 远排：高耸主穹顶望楼 + 远郊散落土楼
        draw_desert_house(s4, CX - 24, CY - 18, rx=6, h=11, seed=312, lit=True)
        draw_desert_house(s4, CX + 22, CY - 17, rx=6, h=12, seed=313, ivory=True, lit=True)
        draw_desert_house(s4, CX - 13, CY - 16, rx=7, h=14, seed=305, ivory=True, lit=True)
        draw_desert_house(s4, CX - 1, CY - 15, rx=10, h=30, seed=301, dome=True, lit=True)
        draw_desert_house(s4, CX + 15, CY - 14, rx=7, h=15, seed=306, lit=True)
        # 中排：零零散散高低街巷 + 双穹顶商馆 + 彩旗
        draw_desert_house(s4, CX - 34, CY - 4, rx=6, h=9, seed=314, ivory=True, lit=True)
        draw_desert_house(s4, CX - 23, CY - 2, rx=7, h=11, seed=307, lit=True)
        draw_desert_house(s4, CX - 11, CY + 1, rx=7, h=12, seed=304, ivory=True, awning=True, lit=True)
        draw_desert_house(s4, CX + 13, CY - 1, rx=8, h=14, seed=303, ivory=True, dome=True, lit=True)
        draw_desert_house(s4, CX + 29, CY - 1, rx=6, h=11, seed=308, lit=True)
        draw_desert_house(s4, CX + 38, CY + 5, rx=5, h=7, seed=315, ivory=True, lit=True)
        # 近排：热闹夜市摊位 + 小泥屋 + 3 顶彩帐 + 3 棵棕榈 + 街口篝火
        draw_desert_house(s4, CX - 29, CY + 9, rx=5, h=7, seed=309, lit=True)
        draw_desert_house(s4, CX - 16, CY + 13, rx=6, h=7, seed=310, ivory=True, awning=True, lit=True)
        draw_desert_house(s4, CX + 4, CY + 11, rx=6, h=8, seed=302, awning=True, lit=True)
        draw_desert_house(s4, CX + 25, CY + 12, rx=5, h=7, seed=311, lit=True)
        draw_tent(s4, CX - 4, CY + 17, rx=5, h=6, teal=False)
        draw_tent(s4, CX + 16, CY + 14, rx=5, h=6, teal=True)
        draw_tent(s4, CX - 37, CY + 6, rx=5, h=6, teal=False)
        draw_palm(s4, CX - 38, CY - 9, lean=-1, height=16)
        draw_palm(s4, CX + 34, CY - 11, lean=1, height=15)
        draw_palm(s4, CX + 10, CY + 18, lean=1, height=12)
        draw_banner_flag(s4, CX - 22, CY - 15, length=8, height=3, teal=False)
        draw_banner_flag(s4, CX + 14, CY - 29, length=8, height=3, teal=True)
        draw_brazier(s4, CX - 5, CY + 9, lit=True)
        draw_brazier(s4, CX + 12, CY + 10, lit=True)
        draw_brazier(s4, CX - 22, CY + 12, lit=True)
        # 跨巷暖金灯笼串（极具市井烟火气！）
        for lx, ly in (
            (-20, CY + 4), (-14, CY + 6), (-7, CY + 5), (0, CY + 6), (7, CY + 4), (14, CY + 6), (22, CY + 5),
            (-16, CY - 6), (-8, CY - 5), (6, CY - 6), (18, CY - 5),
        ):
            put(s4, CX + lx, ly, C_GOLD_H)
            put(s4, CX + lx, ly + 1, C_GOLD_M)
        draw_star_sparkle(s4, CX - 1, CY - 59, C_GOLD_H)

        out_dir.mkdir(parents=True, exist_ok=True)
        for idx, im in enumerate((s1, s2, s3, s4), start=1):
            im.save(out_dir / f"stage_{idx}.png")

        base_url = "/assets/landmarks/desert/sandstone-citadel"
        meta = {
            "id": "sandstone-citadel",
            "name": "风蚀砂岩古城",
            "subtitle": "孤立哨塔 → 散落沙村 → 错落古城 → 不夜烟火商都",
            "theme": "desert",
            "medium": "sand",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.27,
            "groundShadow": "soft",
            "sourceTag": "unified-4stage-animated",
            "stages": [
                {"stage": 1, "label": "孤立哨塔", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {
                    "stage": 2,
                    "label": "散落沙村",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "glows": [{"dx": -6, "dy": -16, "color": "#efc247"}],
                    "animFx": [{"type": "chimney_smoke", "dx": -18, "dy": -8, "seed": 2}],
                },
                {
                    "stage": 3,
                    "label": "错落古城",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [
                        {"dx": -3, "dy": 5, "color": "#efc247"},
                        {"dx": -2, "dy": -22, "color": "#fff0a0"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": -11, "dy": -12, "seed": 3},
                        {"type": "chimney_smoke", "dx": 14, "dy": -21, "seed": 7},
                    ],
                },
                {
                    "stage": 4,
                    "label": "烟火商都",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": -1, "dy": -59, "color": "#fff0a0"},
                        {"dx": -5, "dy": 5, "color": "#fff0a0"},
                        {"dx": 12, "dy": 6, "color": "#efc247"},
                        {"dx": -22, "dy": 8, "color": "#efc247"},
                        {"dx": 13, "dy": -18, "color": "#fff0a0"},
                        {"dx": -11, "dy": -8, "color": "#fff0a0"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": -23, "dy": -15, "seed": 1},
                        {"type": "chimney_smoke", "dx": 15, "dy": -30, "seed": 5},
                        {"type": "chimney_smoke", "dx": -16, "dy": 4, "seed": 9},
                        {"type": "fireflies", "dx": 0, "dy": -6, "rx": 30, "ry": 14, "count": 7, "color": "#ffdf80"},
                    ],
                },
            ],
        }
        (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        return meta

    # ========================================================================
    # 7. 巨型仙人掌花谷（cactus-bloom-valley）：
    #    彻底无底座 + 画幅升至 120×128，④ 阶擎天巨王直接顶破地块天际线！
    # ========================================================================
    def draw_agave_rosette(img: Image.Image, cx: int, cy: int, r: int = 7) -> None:
        draw_soft_root_shadow(img, cx, cy + 1, r, max(2, r // 2))
        blades = [(-r, -1), (-r + 2, -4), (-2, -r + 1), (2, -r + 1), (r - 2, -4), (r, -1), (-r + 2, 2), (r - 2, 2)]
        for bx, by in blades:
            steps = max(abs(bx), abs(by))
            for s in range(steps + 1):
                u = s / max(1, steps)
                px = cx + int(round(bx * u))
                py = cy + int(round(by * u))
                c = C_WATER_M if u > 0.75 else (C_LEAF_H if by < 0 else C_LEAF_M)
                put(img, px, py, c)

    def draw_prickly_pear(img: Image.Image, cx: int, cy: int, bloom: bool = False) -> None:
        draw_soft_root_shadow(img, cx, cy + 1, 5, 2)
        pads = [(0, -3, 3, 3), (-4, -7, 3, 2), (4, -6, 3, 2), (0, -9, 2, 2)]
        for px0, py0, rx, ry in pads:
            for dy in range(-ry, ry + 1):
                for dx in range(-rx, rx + 1):
                    if (dx * dx) / max(1, rx * rx) + (dy * dy) / max(1, ry * ry) <= 1.0:
                        c = C_LEAF_H if dx < 0 else (C_LEAF_L if dy <= 0 else C_LEAF_D)
                        put(img, cx + px0 + dx, cy + py0 + dy, c)
        if bloom:
            put(img, cx - 4, cy - 10, C_GOLD_H)
            put(img, cx + 4, cy - 9, C_BLOOM_H)
            put(img, cx, cy - 12, C_BLOOM_P)

    def draw_barrel_cactus(img: Image.Image, cx: int, cy: int, r: int = 4, bloom: bool = False) -> None:
        draw_soft_root_shadow(img, cx, cy + 1, r + 1, max(2, r // 2))
        for dy in range(-r, 2):
            for dx in range(-r, r + 1):
                if math.hypot(dx / max(1, r), (dy + r // 2) / max(1, r)) <= 1.0:
                    c = C_LEAF_P if (dx == 0 and dy % 2 == 0) else (C_LEAF_H if dx < 0 else C_LEAF_M)
                    put(img, cx + dx, cy + dy, c)
        if bloom:
            put(img, cx, cy - r - 1, C_GOLD_H)
            put(img, cx - 1, cy - r, C_GOLD_L)
            put(img, cx + 1, cy - r, C_GOLD_L)

    def draw_cactus_king(img: Image.Image, cx: int, cy: int, stage: int) -> None:
        """
        彻底拉开 ③ 阶与 ④ 阶体量与造型差距的独创「仙人掌王」：
        - Stage 2: 矮壮双臂花苞（h=20）
        - Stage 3: 中高四臂盛放（h=34）
        - Stage 4: 擎天六臂夜昙巨王（h=60！直接冲破地块天际线，配巨型发光莲花冠与垂挂灯果！）
        """
        h = 20 if stage == 2 else (34 if stage == 3 else 60)
        base_w = 4 if stage == 2 else (6 if stage == 3 else 8)
        draw_soft_root_shadow(img, cx, cy + 1, base_w + 4, max(3, base_w // 2 + 1))

        # 1. 粗壮纵棱葫芦形主干
        for dy in range(h):
            t = dy / max(1, h - 1)
            bulb = 1.0 + 0.18 * math.sin(t * math.pi) - (0.36 if t > 0.88 else 0.0)
            hw = max(2, int(round(base_w * bulb)))
            for dx in range(-hw, hw + 1):
                rib = abs(dx) % 2 == 0
                if dx < -1:
                    c = C_LEAF_P if (rib and dy % 3 == 0) else C_LEAF_H
                elif dx <= 1:
                    c = C_LEAF_H if rib else C_LEAF_L
                elif dx < hw:
                    c = C_LEAF_M if rib else C_LEAF_D
                else:
                    c = C_LEAF_D
                put(img, cx + dx, cy - dy, c)

        # 2. 烛台弯曲巨臂（②双臂 → ③四臂 → ④擎天六臂！）
        if stage == 2:
            arm_specs = [(-1, 0.45, 10, 9), (1, 0.56, 9, 8)]
        elif stage == 3:
            arm_specs = [(-1, 0.38, 13, 12), (1, 0.48, 12, 11), (-1, 0.68, 9, 7), (1, 0.74, 8, 6)]
        else:
            arm_specs = [
                (-1, 0.28, 20, 18),
                (1, 0.34, 19, 17),
                (-1, 0.54, 15, 14),
                (1, 0.60, 14, 13),
                (-1, 0.76, 10, 9),
                (1, 0.80, 10, 8),
            ]
        arm_half_w = 2 if stage == 4 else 1
        for side, h_frac, reach, rise in arm_specs:
            ay0 = cy - int(h * h_frac)
            for step in range(reach + rise):
                if step < reach:
                    px = cx + side * (base_w - 1 + step)
                    py = ay0 + int(round(math.sin((step / reach) * math.pi) * 2.5))
                else:
                    up = step - reach
                    px = cx + side * (base_w - 1 + reach)
                    py = ay0 - up
                for off in range(-arm_half_w, arm_half_w + 1):
                    c = C_LEAF_H if off <= 0 else C_LEAF_M
                    if step < reach:
                        put(img, px, py + off, c)
                    else:
                        put(img, px + off, py, c)
            tip_x = cx + side * (base_w - 1 + reach)
            tip_y = ay0 - rise
            if stage == 2:
                put(img, tip_x, tip_y - 1, C_BLOOM_M)
                put(img, tip_x, tip_y - 2, C_BLOOM_H)
            else:
                rad_f = 3 if stage == 4 else 2
                for dx in range(-rad_f, rad_f + 1):
                    put(img, tip_x + dx, tip_y - 1, C_BLOOM_M if abs(dx) == rad_f else C_BLOOM_H)
                    if abs(dx) < rad_f:
                        put(img, tip_x + dx, tip_y - 2, C_BLOOM_P if dx == 0 else C_BLOOM_H)
                put(img, tip_x, tip_y - 3, C_GOLD_H)
                # 臂弯垂挂发光仙人掌果灯
                bell_x = cx + side * (base_w + reach // 2)
                put(img, bell_x, ay0 + arm_half_w + 2, C_LEAF_M)
                put(img, bell_x, ay0 + arm_half_w + 3, C_GOLD_H if stage == 4 else C_CLOTH_H)
                if stage == 4:
                    put(img, bell_x, ay0 + arm_half_w + 4, C_GOLD_L)

        # 3. 顶端巨型莲花王冠花（④ 阶升级为双层发光夜昙大花冠！）
        ty = cy - h
        if stage == 2:
            for dx, dy, col in [(-1, -1, C_BLOOM_M), (1, -1, C_BLOOM_M), (0, -2, C_BLOOM_H), (0, -3, C_GOLD_H)]:
                put(img, cx + dx, ty + dy, col)
        elif stage == 3:
            for dx in range(-6, 7):
                put(img, cx + dx, ty - 1 + abs(dx) // 3, C_BLOOM_M if abs(dx) >= 4 else C_BLOOM_H)
                if abs(dx) <= 4:
                    put(img, cx + dx, ty - 2, C_BLOOM_H if abs(dx) >= 2 else C_BLOOM_P)
                if abs(dx) <= 2:
                    put(img, cx + dx, ty - 3, C_BLOOM_P if dx != 0 else C_GOLD_H)
            put(img, cx, ty - 4, C_GOLD_H)
        else:
            # 擎天大夜昙莲花王冠（宽达 21px！）
            for dx in range(-10, 11):
                drop = abs(dx) // 3
                put(img, cx + dx, ty - 1 + drop, C_BLOOM_M if abs(dx) >= 7 else C_BLOOM_H)
                if abs(dx) <= 8:
                    put(img, cx + dx, ty - 2 + abs(dx) // 4, C_BLOOM_H if abs(dx) >= 5 else C_BLOOM_P)
                if abs(dx) <= 5:
                    put(img, cx + dx, ty - 4, C_BLOOM_P if abs(dx) >= 2 else C_GOLD_H)
                if abs(dx) <= 2:
                    put(img, cx + dx, ty - 5, C_GOLD_H)
            put(img, cx, ty - 6, C_GOLD_H)
            put(img, cx, ty - 7, C_BLOOM_P)

    def craft_cactus_king_valley(out_dir: Path) -> dict:
        # 大尺度广域野性仙人掌花谷（172×136，不对称自然散落遍布沙地！）
        W, H = 172, 136
        CX, CY = 86, 106

        # ① 沙地幼球（无底座随意分布）
        s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_barrel_cactus(s1, CX - 4, CY, r=5, bloom=False)
        draw_agave_rosette(s1, CX - 22, CY + 5, r=5)
        draw_barrel_cactus(s1, CX + 17, CY - 3, r=3, bloom=False)

        # ② 抽臂花苞（不对称野性分布）
        s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_agave_rosette(s2, CX - 34, CY - 4, r=6)
        draw_prickly_pear(s2, CX + 28, CY + 2, bloom=False)
        draw_cactus_king(s2, CX - 3, CY, stage=2)
        draw_barrel_cactus(s2, CX - 18, CY + 11, r=4, bloom=False)
        draw_barrel_cactus(s2, CX + 15, CY - 10, r=3, bloom=False)

        # ③ 仙人掌王（大范围野性群落，高低错落、非对称自由生长）
        s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_agave_rosette(s3, CX - 46, CY - 5, r=7)
        draw_agave_rosette(s3, CX + 40, CY - 11, r=7)
        draw_prickly_pear(s3, CX - 31, CY + 10, bloom=True)
        draw_prickly_pear(s3, CX + 33, CY + 7, bloom=True)
        draw_cactus_king(s3, CX - 4, CY + 1, stage=3)
        draw_cactus_king(s3, CX + 27, CY - 6, stage=2)
        draw_barrel_cactus(s3, CX - 19, CY + 15, r=4, bloom=True)
        draw_barrel_cactus(s3, CX + 14, CY + 13, r=4, bloom=True)

        # ④ 广域擎天仙人掌王谷（彻底打破左右对称！不规则错落散落整片沙谷）
        s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_agave_rosette(s4, CX - 62, CY - 10, r=8)
        draw_agave_rosette(s4, CX + 48, CY - 16, r=7)
        draw_agave_rosette(s4, CX - 26, CY - 20, r=6)
        draw_agave_rosette(s4, CX + 64, CY + 2, r=8)
        # 副仙人掌错落高矮与非对称站位（一前一后，绝不对称！）
        draw_cactus_king(s4, CX - 46, CY + 2, stage=2)
        draw_cactus_king(s4, CX + 34, CY - 12, stage=2)
        draw_prickly_pear(s4, CX - 56, CY + 14, bloom=True)
        draw_prickly_pear(s4, CX + 54, CY + 12, bloom=True)
        draw_prickly_pear(s4, CX - 18, CY + 19, bloom=True)
        draw_prickly_pear(s4, CX + 28, CY + 15, bloom=True)
        draw_cactus_king(s4, CX - 6, CY + 4, stage=4)
        draw_barrel_cactus(s4, CX - 32, CY + 14, r=4, bloom=True)
        draw_barrel_cactus(s4, CX + 14, CY + 21, r=5, bloom=True)
        draw_barrel_cactus(s4, CX - 2, CY + 23, r=3, bloom=True)
        draw_barrel_cactus(s4, CX + 42, CY + 6, r=3, bloom=True)
        draw_barrel_cactus(s4, CX - 16, CY - 12, r=4, bloom=True)

        out_dir.mkdir(parents=True, exist_ok=True)
        for idx, im in enumerate((s1, s2, s3, s4), start=1):
            im.save(out_dir / f"stage_{idx}.png")

        base_url = "/assets/landmarks/desert/cactus-bloom-valley"
        meta = {
            "id": "cactus-bloom-valley",
            "name": "巨型仙人掌花谷",
            "subtitle": "沙地幼球 → 抽臂花苞 → 野性仙人掌群 → 广域擎天夜昙谷",
            "theme": "desert",
            "medium": "sand",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.38,
            "groundShadow": "none",
            "sourceTag": "unified-4stage-animated",
            "stages": [
                {"stage": 1, "label": "沙地幼球", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "抽臂花苞", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {
                    "stage": 3,
                    "label": "仙人掌群",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [{"dx": -4, "dy": -38, "color": "#fce0e4"}],
                },
                {
                    "stage": 4,
                    "label": "擎天夜昙谷",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": -6, "dy": -64, "color": "#fff0a0"},
                        {"dx": -28, "dy": -36, "color": "#ffeef0"},
                        {"dx": 24, "dy": -38, "color": "#efc247"},
                    ],
                },
            ],
        }
        (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        return meta

    return [
        craft_sky_balloon_port(pub / "desert/sky-balloon-port"),
        craft_monument_arch_sanctuary(pub / "desert/monument-triad"),
        craft_scattered_citadel(pub / "desert/sandstone-citadel"),
        craft_cactus_king_valley(pub / "desert/cactus-bloom-valley"),
    ]
