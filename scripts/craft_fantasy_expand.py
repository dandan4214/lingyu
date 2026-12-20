"""
灵屿 · 奇幻四大秘境（lava 岩浆 / swamp 毒沼 / ice 冰海 / starlight 液态星光）扩充至每地貌 16 套满编（48 套精雕奇观与作物 × 4 阶 = 192 张 PNG）
深度融合《饥荒：海难/联机/月岛》《星布谷地》与真实奇观调研：
- 岩浆：火山咖啡豆种植园、火焰火龙果巨藤巢、黄石大棱镜硫磺彩池、炎龙巨骨火山口、阶梯玄武岩熔岩瀑、铁水大水轮兵工厂等
- 毒沼：沼泽芦苇荡与气根落羽杉、鱼人王鱼骨木屋村、食人花王捕虫笼、沸腾紫泥菌菇洼、巨蛙石雕喷泉圣池、蒸馏魔药工坊等
- 冰海：《星布谷地》沐雪季三色冰凌花王、凝固百尺蓝冰瀑断崖、帝企鹅浮冰大家族、挪威龙首木雕雪教堂、红白极地破冰母舰等
- 液态星光：《饥荒》月岛荧光花星云大莲、《星布谷地》星海小舟与星空街市、月岛石果丛与紫晶陨石洞、阿卡西悬书星塔等
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from import_ai_landmark import add_biome_bottom_underglow, draw_biome_foundation_skirt
from landmark_engine import (
    PAL,
    draw_banner,
    draw_brazier,
    draw_canopy,
    draw_crystal,
    draw_dome,
    draw_gable_roof,
    draw_iso_box,
    draw_line,
    draw_pool,
    draw_soft_root,
    draw_sparkle,
    draw_willow,
    put,
    save_landmark,
)
from craft_nature_expand import make_meta

VOLC_TOP = (PAL["stone_h"], PAL["stone_l"])
VOLC_L = (PAL["stone_l"], PAL["stone_m"])
VOLC_R = (PAL["stone_m"], PAL["obs_l"])
WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])
STONE_TOP = (PAL["stone_h"], PAL["stone_l"])
STONE_L = (PAL["stone_l"], PAL["stone_m"])
STONE_R = (PAL["stone_m"], PAL["stone_d"])
IVORY_L = (PAL["ivory_m"], PAL["ivory_d"])
IVORY_R = (PAL["ivory_d"], PAL["stone_m"])
ICE_TOP = (PAL["snow"], PAL["ice_h"])
ICE_L = (PAL["ice_h"], PAL["ice_l"])
ICE_R = (PAL["ice_m"], PAL["ice_d"])
STAR_TOP = (PAL["star_p"], PAL["star_h"])
STAR_L = (PAL["star_h"], PAL["star_l"])
STAR_R = (PAL["star_m"], PAL["star_d"])
LAVA4 = (PAL["lava_d"], PAL["lava_m"], PAL["lava_l"], PAL["lava_h"])
SHROOM4 = (PAL["shroom_d"], PAL["shroom_m"], PAL["shroom_l"], PAL["shroom_h"])
ICE4 = (PAL["ice_d"], PAL["ice_m"], PAL["ice_l"], PAL["snow"])
STAR4 = (PAL["star_d"], PAL["star_m"], PAL["star_l"], PAL["star_p"])
GOLD4 = (PAL["gold_d"], PAL["gold_m"], PAL["gold_l"], PAL["gold_h"])
WATER4 = (PAL["water_d"], PAL["water_m"], PAL["water_l"], PAL["water_h"])


# ============================================================================
# 精雕复用绘图器（作物、生物、建筑细节）
# ============================================================================
def draw_snow_pine(img: Image.Image, px: int, by: int, h: int) -> None:
    for dy in range(4):
        put(img, px, by - dy, PAL["wood_d"])
        put(img, px + 1, by - dy, PAL["wood_m"])
    tiers = max(2, h // 5)
    for t in range(tiers):
        ty = by - 3 - t * 4
        span = max(2, (tiers - t) * 2 + 1)
        for dy in range(4):
            w = max(0, span - dy)
            for dx in range(-w, w + 1):
                put(img, px + dx, ty - dy, PAL["snow"] if dy >= 2 else (PAL["pine_l"] if dx <= 0 else PAL["pine_d"]))


def draw_coffee_bush(img: Image.Image, cx: int, by: int, st: int, seed: int = 1) -> None:
    """《饥荒：海难》火山咖啡豆 4 阶生长：焦土嫩芽 → 深绿花丛 → 炽红咖啡果 → 爆浆火红咖啡树"""
    # 焦土灰堆土墩
    for dx in range(-4 - st, 5 + st):
        put(img, cx + dx, by + 1, PAL["obs_d"] if abs(dx) > 2 + st else PAL["stone_m"])
    if st == 1:
        for dy in range(5):
            put(img, cx, by - dy, PAL["wood_m"])
        put(img, cx - 2, by - 4, PAL["lava_l"])
        put(img, cx + 2, by - 5, PAL["lava_h"])
        put(img, cx, by - 6, PAL["gold_h"])
        return
    # 灰炭树干 + 火山灰绿/深焦叶冠
    th = 4 + st * 2
    for dy in range(th):
        put(img, cx, by - dy, PAL["obs_l"])
        put(img, cx + 1, by - dy, PAL["wood_d"])
    rx = 5 + st * 2
    ry = 4 + st
    draw_canopy(img, cx, by - th - 2, rx, ry, (PAL["obs_d"], PAL["obs_l"], PAL["pine_d"], PAL["leaf_d"], PAL["stone_h"]), seed)
    # 2 阶开白花，3-4 阶结炽红发光咖啡豆
    pts = [(-rx + 3, -1), (0, -ry + 2), (rx - 3, 0), (-2, 2), (3, -2), (-rx + 4, -3), (rx - 4, -2)]
    count = 3 if st == 2 else (5 if st == 3 else 7)
    for ox, oy in pts[:count]:
        px, py = cx + ox, by - th - 2 + oy
        if st == 2:
            put(img, px, py, PAL["snow"])
            put(img, px + 1, py, PAL["gold_h"])
        else:
            put(img, px, py, PAL["cloth_h"])
            put(img, px + 1, py, PAL["lava_h"])
            put(img, px, py - 1, PAL["lava_l"])


def draw_dragonfruit_plant(img: Image.Image, cx: int, by: int, scale: int, fruiting: bool) -> None:
    """《饥荒》火焰火龙果巨藤：扭曲三角仙人掌藤 + 鳞片炽红金芯火龙果"""
    for side in (-1, 0, 1):
        h = scale * 4 + (3 if side == 0 else 0)
        for dy in range(h):
            ox = side * (2 + dy // 3) + int(round(math.sin(dy * 0.35 + side) * 1.5))
            put(img, cx + ox, by - dy, PAL["pine_d"] if dy % 3 == 0 else PAL["leaf_m"])
            put(img, cx + ox + 1, by - dy, PAL["leaf_h"] if dy % 4 == 0 else PAL["pine_l"])
    if fruiting:
        # 顶生巨型火焰火龙果（红鳞+金绿火焰尖）
        fy = by - scale * 4 - 2
        draw_dome(img, cx, fy + 2, 4 + scale, 5 + scale, (PAL["cloth_d"], PAL["cloth_m"], PAL["cloth_h"], PAL["lava_h"]))
        for sx in (-3 - scale, 0, 3 + scale):
            put(img, cx + sx, fy - 3 - scale, PAL["neon_g"] if sx == 0 else PAL["gold_h"])
            put(img, cx + sx, fy - 4 - scale, PAL["lava_h"])


def draw_reed_clump(img: Image.Image, cx: int, by: int, count: int, tall: int, cattails: bool) -> None:
    """《饥荒》沼泽芦苇荡：修长摇曳水草 + 棕色香蒲棒"""
    for k in range(count):
        rx = cx + (k - count // 2) * 3
        rh = tall + ((k * 5) % 6) - 2
        lean = -1 if k % 2 == 0 else 1
        for dy in range(rh):
            ox = int(round(lean * (dy * dy) / max(1, rh * 5.0)))
            put(img, rx + ox, by - dy, PAL["pine_l"] if dy < rh // 2 else PAL["leaf_h"])
        if cattails and k % 2 == 0:
            tip_x = rx + int(round(lean * (rh / 5.0)))
            for cy in range(3):
                put(img, tip_x, by - rh + 2 - cy, PAL["wood_d"] if cy == 0 else PAL["wood_m"])
                put(img, tip_x + 1, by - rh + 2 - cy, PAL["wood_l"])


def draw_merm_hut(img: Image.Image, cx: int, by: int, scale: int, king: bool = False) -> None:
    """《饥荒》鱼人木屋 / 鱼人王宫：歪斜湿木屋 + 鱼尾屋脊 + 鱼骨门楣 + 幽绿灯笼"""
    w = 9 + scale * 2
    h = 9 + scale * 2
    draw_iso_box(img, cx, by, w, max(4, w // 2), h, WOOD_TOP, WOOD_L, WOOD_R, PAL["obs_d"], 610 + scale)
    # 腐绿苔藓尖顶 + 鱼尾状翘脊
    roof_c1 = PAL["cloth_h"] if king else PAL["pine_l"]
    roof_c2 = PAL["cloth_d"] if king else PAL["pine_d"]
    ridge_c = PAL["gold_h"] if king else PAL["neon_g"]
    draw_gable_roof(img, cx, by - h, w + 3, max(5, w // 2 + 1), 8 + scale * 2, roof_c1, roof_c2, ridge_c, upturn=True)
    # 屋顶鱼尾鳍
    for dy in range(4):
        put(img, cx - 2 - dy, by - h - 8 - scale * 2 - dy, PAL["water_h"] if not king else PAL["gold_h"])
        put(img, cx + 2 + dy, by - h - 8 - scale * 2 - dy, PAL["water_m"] if not king else PAL["gold_m"])
    # 圆拱黑门洞 + 白色鱼骨头饰
    for dy in range(5):
        for dx in range(-2, 3):
            put(img, cx + dx, by - dy, PAL["obs_d"])
    for dx in (-3, -1, 0, 1, 3):
        put(img, cx + dx, by - 6, PAL["ivory_h"])
    put(img, cx, by - 7, PAL["snow"])
    # 门口悬吊幽绿灯笼
    put(img, cx + w - 2, by - 5, PAL["wood_d"])
    put(img, cx + w - 2, by - 4, PAL["neon_g"] if not king else PAL["gold_h"])


def draw_swamp_mushroom(img: Image.Image, cx: int, by: int, r: int, h: int, glow: bool = True) -> None:
    for dy in range(h):
        put(img, cx, by - dy, PAL["ivory_h"])
        put(img, cx + 1, by - dy, PAL["ivory_d"])
    draw_dome(img, cx, by - h + 1, r, max(3, r - 1), SHROOM4 if glow else (PAL["cloth_d"], PAL["cloth_m"], PAL["cloth_h"], PAL["snow"]))
    if glow:
        put(img, cx - r // 2, by - h - 1, PAL["neon_g"])
        put(img, cx + r // 2, by - h, PAL["snow"])


def draw_ice_flower(img: Image.Image, cx: int, by: int, r: int, petal_pal: tuple, stem_h: int = 8) -> None:
    """《星布谷地》沐雪季三色冰凌花：晶莹雪茎 + 6瓣对称冰凌晶花 + 发光花蕊"""
    for dy in range(stem_h):
        put(img, cx, by - dy, PAL["ice_m"])
        put(img, cx + 1, by - dy, PAL["ice_h"])
    # 底部冰叶
    draw_line(img, cx, by - 2, cx - r // 2, by - 5, PAL["ice_l"])
    draw_line(img, cx, by - 2, cx + r // 2, by - 5, PAL["ice_h"])
    fy = by - stem_h - 1
    for deg in range(0, 360, 60):
        rad = math.radians(deg)
        for d in range(1, r + 1):
            px = cx + int(round(math.cos(rad) * d))
            py = fy + int(round(math.sin(rad) * d * 0.72))
            c = petal_pal[3] if d == r else (petal_pal[2] if d > r // 2 else petal_pal[1])
            put(img, px, py, c)
            if d < r - 1:
                put(img, px, py + 1, petal_pal[0])
    # 花蕊金白高光
    for dx, dy in ((0, 0), (-1, 0), (1, 0), (0, -1)):
        put(img, cx + dx, fy + dy, PAL["snow"] if dx == 0 else PAL["gold_h"])


def draw_penguin(img: Image.Image, px: int, by: int, baby: bool = False) -> None:
    """帝企鹅：黑背、白肚、金颈羽、橙喙"""
    h = 4 if baby else 7
    for dy in range(h):
        put(img, px - 1, by - dy, PAL["obs_d"] if not baby else PAL["stone_l"])
        put(img, px, by - dy, PAL["snow"] if dy < h - 2 else PAL["obs_d"])
        put(img, px + 1, by - dy, PAL["snow"] if dy < h - 3 else PAL["obs_d"])
    if not baby:
        put(img, px + 1, by - h + 2, PAL["gold_h"])
        put(img, px + 2, by - h + 2, PAL["lava_l"])  # 橙色嘴


def draw_lunar_flower(img: Image.Image, cx: int, by: int, st: int) -> None:
    """《饥荒》月岛荧光花：曲颈暗蓝茎 + 绽放冰蓝星光花苞"""
    h = 5 + st * 3
    for dy in range(h):
        ox = int(round(math.sin(dy * 0.25) * 2))
        put(img, cx + ox, by - dy, PAL["star_d"])
        put(img, cx + ox + 1, by - dy, PAL["star_m"])
    tip_x = cx + int(round(math.sin(h * 0.25) * 2))
    tip_y = by - h
    r = 2 + st * 2
    for deg in range(0, 360, 45):
        rad = math.radians(deg)
        for d in range(1, r + 1):
            put(img, tip_x + int(round(math.cos(rad) * d)), tip_y + int(round(math.sin(rad) * d * 0.75)),
                PAL["snow"] if d <= 2 else (PAL["tech_h"] if d < r else PAL["shroom_h"]))


def draw_spoked_wheel(img: Image.Image, cx: int, cy: int, r: int, rim_c, spoke_c) -> None:
    for deg in range(0, 360, 8):
        rad = math.radians(deg)
        x = cx + int(round(math.cos(rad) * r * 0.75))
        y = cy + int(round(math.sin(rad) * r))
        put(img, x, y, rim_c)
        put(img, x + 1, y, PAL["obs_d"])
    for deg in range(0, 360, 45):
        rad = math.radians(deg)
        draw_line(img, cx, cy, cx + int(round(math.cos(rad) * (r - 1) * 0.75)), cy + int(round(math.sin(rad) * (r - 1))), spoke_c)
    put(img, cx, cy, PAL["gold_h"])


# ============================================================================
# 🌋 岩浆（lava）新增 12 套（凑齐 16 套满编）
# ============================================================================
def build_lava_extra(pub: Path) -> list[dict]:
    out: list[dict] = []

    # 05. 阶梯玄武岩柱与熔岩瀑（告别单调直柱）
    W, H, CX, CY = 148, 128, 74, 100
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX, CY + 6, 18 + st * 7, 7 + st * 2, LAVA4, PAL["obs_l"], PAL["obs_d"])
        cols = [(-24, 6, 12), (-14, 2, 18), (0, -4, 26), (14, 2, 19), (25, 6, 13)]
        if st >= 3:
            cols.extend([(-8, -8, 22), (8, -8, 23)])
        for idx, (ox, oy, base_h) in enumerate(cols[: 2 + st * 2]):
            ch = int(base_h * (0.45 + st * 0.22))
            top_c = (PAL["lava_h"], PAL["lava_l"]) if idx == 2 and st >= 3 else VOLC_TOP
            draw_iso_box(im, CX + ox, CY + oy, 5, 3, ch, top_c, VOLC_L, VOLC_R, PAL["obs_d"], 501 + idx)
            # 3-4 阶从中间岩柱顶泻下炽热岩浆瀑布
            if st >= 2 and idx in (1, 2, 3):
                for dy in range(ch - 2):
                    put(im, CX + ox, CY + oy - dy, PAL["lava_h"] if (dy + idx) % 3 == 0 else PAL["lava_l"])
                    if st == 4 and idx == 2:
                        put(im, CX + ox + 1, CY + oy - dy, PAL["gold_h"] if dy % 4 == 0 else PAL["lava_m"])
        imgs.append(im)
    out.append(save_landmark(pub / "lava/basalt-column-organ", imgs, make_meta(
        "basalt-column-organ", "玄武岩柱熔岩瀑", "玄武岩芽 → 阶梯石柱 → 熔岩飞瀑 → 巨型玄武岩柱熔岩圣殿",
        "lava", "nature", W, H, CX, CY, 0.32, "none",
        ["玄武岩芽", "阶梯石柱", "熔岩飞瀑", "玄武熔岩殿"],
        [{"dx": 0, "dy": -46, "color": "#ffdc76"}], [{"type": "lava_bubbles", "dx": 0, "dy": 6, "rx": 24, "ry": 8, "count": 5}],
    )))

    # 06. 炎龙巨骨火山口（广域铺开，带龙头颅、犄角与脊骨）
    W, H, CX, CY = 164, 124, 82, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX, CY + 4, 20 + st * 9, 8 + st * 3, LAVA4, PAL["stone_m"], PAL["obs_d"])
        # 弯曲龙脊与双侧巨大肋骨弧
        ribs = st + 2
        for k in range(ribs):
            rx = CX - 34 + k * 14
            ry = CY + 5 - int(round(math.sin(k * 0.7) * 5))
            rh = 12 + st * 2 + (2 if k == 2 else 0)
            for deg in range(15, 166, 4):
                rad = math.radians(deg)
                x = rx + int(round(math.cos(rad) * 12))
                y = ry - int(round(math.sin(rad) * rh))
                put(img := im, x, y, PAL["snow"] if deg < 75 else PAL["ivory_h"])
                put(im, x, y + 1, PAL["ivory_d"])
        if st >= 2:
            # 右侧巨型炎龙头骨 + 弯曲龙角 + 发光熔岩眼
            sx, sy = CX + 28, CY + 2
            draw_dome(im, sx, sy, 11 + st, 9 + st, (PAL["stone_m"], PAL["ivory_d"], PAL["ivory_h"], PAL["snow"]))
            # 上颌吻部前伸
            draw_iso_box(im, sx + 10, sy + 2, 7, 3, 5, (PAL["snow"], PAL["ivory_h"]), IVORY_L, IVORY_R, PAL["stone_m"], 509)
            put(im, sx + 4, sy - 4, PAL["lava_h"])
            put(im, sx + 5, sy - 4, PAL["gold_h"])
            if st >= 3:
                for side in (-1, 1):
                    for i in range(12):
                        put(im, sx - 4 - i, sy - 7 - i // 2 + side * 2, PAL["ivory_h"] if i < 8 else PAL["lava_l"])
        imgs.append(im)
    out.append(save_landmark(pub / "lava/dragon-skeleton-caldera", imgs, make_meta(
        "dragon-skeleton-caldera", "炎龙巨骨火山口", "熔岩焦坑 → 龙肋破岩 → 龙头现世 → 熔岩炎龙圣骸池",
        "lava", "nature", W, H, CX, CY, 0.36, "none",
        ["熔岩焦坑", "龙肋破岩", "龙头现世", "炎龙圣骸池"],
        [{"dx": 32, "dy": -2, "color": "#ffdc76"}], [{"type": "lava_bubbles", "dx": 0, "dy": 4, "rx": 30, "ry": 10, "count": 7}],
    )))

    # 07. 蒸汽朋克地热黄铜电站（带黄铜拱顶、压力管道、排烟双塔与齿轮）
    W, H, CX, CY = 144, 126, 72, 98
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX, CY + 2, 16 + st * 3, 8 + st, 4, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 510)
        draw_iso_box(im, CX, CY - 2, 11 + st * 2, 6 + st, 10 + st * 3, GOLD4[2:4], GOLD4[1:3], GOLD4[0:2], PAL["wood_d"], 511)
        # 炽红锅炉观察窗
        for wx in (-4, 0, 4):
            put(im, CX + wx, CY - 6, PAL["lava_h"])
            put(im, CX + wx, CY - 7, PAL["gold_h"])
        if st >= 2:
            draw_dome(im, CX, CY - 12 - st * 3, 9 + st, 8 + st, GOLD4, rim=PAL["stone_h"], finial=PAL["lava_h"])
            # 铜质弯曲蒸汽管道连向侧烟囱
            for sx in (-19, 19)[: st - 1]:
                draw_iso_box(im, CX + sx, CY + 2, 4, 2, 18 + st * 4, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 512 + sx)
                draw_line(im, CX + (sx // 2), CY - 10, CX + sx, CY - 10, PAL["gold_h"])
        if st == 4:
            draw_spoked_wheel(im, CX + 14, CY - 8, 6, PAL["gold_h"], PAL["gold_m"])
        imgs.append(im)
    out.append(save_landmark(pub / "lava/geothermal-steam-plant", imgs, make_meta(
        "geothermal-steam-plant", "地热黄铜蒸汽站", "地热气阀 → 黄铜锅炉 → 双塔蒸汽站 → 火山齿轮地热枢纽",
        "lava", "wonder", W, H, CX, CY, 0.32, "soft",
        ["地热气阀", "黄铜锅炉", "蒸汽电塔", "齿轮地热站"],
        [{"dx": 0, "dy": -16, "color": "#ffdc76"}], [{"type": "chimney_smoke", "dx": -19, "dy": -26, "seed": 2}, {"type": "chimney_smoke", "dx": 19, "dy": -26, "seed": 5}],
    )))

    # 08. 黄石大棱镜硫磺彩池阶梯（真实色彩环带：深蓝心 → 翡翠环 → 金黄边 → 炽橙外圈）
    W, H, CX, CY = 156, 118, 78, 90
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        pools = [(0, 2, 16, 7), (-24, 8, 12, 5), (25, -3, 13, 6), (-4, -13, 12, 5)][:st]
        for idx, (px, py, rx, ry) in enumerate(pools):
            # 外圈炽橙矿化边缘
            draw_pool(im, CX + px, CY + py, rx + 3, ry + 2, (PAL["lava_d"], PAL["lava_m"], PAL["gold_m"], PAL["gold_h"]), PAL["stone_h"], PAL["obs_d"])
            # 内圈翡翠青蓝温泉心
            draw_pool(im, CX + px, CY + py, max(5, rx - 3), max(3, ry - 2), (PAL["water_d"], PAL["water_l"], PAL["neon_g"], PAL["tech_h"]))
        if st >= 3:
            # 池边喷汽硫磺锥
            draw_crystal(im, CX - 30, CY - 2, 11, 4, (PAL["gold_d"], PAL["gold_m"], PAL["gold_h"], PAL["snow"]))
            draw_crystal(im, CX + 31, CY + 6, 10, 3, (PAL["gold_d"], PAL["gold_m"], PAL["gold_h"], PAL["snow"]))
        imgs.append(im)
    out.append(save_landmark(pub / "lava/sulfur-geyser-terraces", imgs, make_meta(
        "sulfur-geyser-terraces", "大棱镜硫磺彩池", "硫磺暖洼 → 双色矿池 → 三阶彩池 → 黄石大棱镜沸腾彩泉",
        "lava", "nature", W, H, CX, CY, 0.36, "none",
        ["硫磺暖洼", "双色矿池", "三阶彩池", "大棱镜彩泉"],
        [{"dx": 0, "dy": 0, "color": "#ffdc76"}], [{"type": "lava_bubbles", "dx": 0, "dy": 2, "rx": 24, "ry": 10, "count": 8}, {"type": "chimney_smoke", "dx": 0, "dy": -4, "seed": 6}],
    )))

    # 09. 熔岩铁水大水轮兵工厂（带辐条铁水轮、人字锻造屋顶、炽红炉火与铁砧）
    W, H, CX, CY = 144, 124, 72, 96
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX - 14, CY + 6, 16 + st * 4, 6 + st, LAVA4, PAL["stone_m"], PAL["obs_d"])
        draw_iso_box(im, CX + 12, CY + 1, 11 + st * 2, 6 + st, 10 + st * 2, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 521)
        draw_gable_roof(im, CX + 12, CY - 9 - st * 2, 13 + st * 2, 7 + st, 7, PAL["stone_h"], PAL["obs_l"], PAL["lava_l"])
        # 锻造炉红光窗
        for dx in range(-2, 3):
            for dy in range(4):
                put(im, CX + 12 + dx, CY - 1 - dy, PAL["lava_h"] if dy < 2 else PAL["gold_h"])
        if st >= 2:
            draw_spoked_wheel(im, CX - 9, CY - 5, 8 + st * 2, PAL["lava_h"], PAL["stone_h"])
        if st >= 3:
            # 烟囱
            draw_iso_box(im, CX + 20, CY - 10, 3, 2, 14, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 522)
        imgs.append(im)
    out.append(save_landmark(pub / "lava/magma-waterwheel-foundry", imgs, make_meta(
        "magma-waterwheel-foundry", "熔岩铁水大轮坊", "熔岩水槽 → 铁轮锻坊 → 炽焰铸铁厂 → 火山巨轮兵工厂",
        "lava", "wonder", W, H, CX, CY, 0.32, "soft",
        ["熔岩水槽", "铁轮锻坊", "炽焰铸坊", "巨轮兵工厂"],
        [{"dx": 12, "dy": -3, "color": "#f6862c"}], [{"type": "chimney_smoke", "dx": 20, "dy": -26, "seed": 3}],
    )))

    # 10. 《饥荒》火焰火龙果巨藤与凤凰涅槃巢（真实4阶作物+神鸟蛋巢）
    W, H, CX, CY = 152, 126, 76, 98
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 1-2 阶为火龙果藤萌芽与挂果，3-4 阶进化为炽焰火龙果巨藤拱卫凤凰神卵巢
        draw_dragonfruit_plant(im, CX - 22, CY + 4, st, fruiting=(st >= 2))
        if st >= 2:
            draw_dragonfruit_plant(im, CX + 22, CY + 3, st, fruiting=(st >= 3))
        if st == 1:
            draw_dragonfruit_plant(im, CX, CY + 2, 2, fruiting=False)
        else:
            # 中央枯木灰烬火巢 + 巨型发光火龙果/凤凰巨卵
            draw_dome(im, CX, CY + 3, 13 + st * 3, 6 + st, (PAL["wood_d"], PAL["obs_l"], PAL["lava_d"], PAL["lava_l"]))
            draw_dome(im, CX, CY - 3 - st, 6 + st, 8 + st * 2, LAVA4, finial=PAL["snow"])
            if st == 4:
                # 凤凰双翼火羽张开
                for side in (-1, 1):
                    for i in range(18):
                        wx = CX + side * (8 + i)
                        wy = CY - 14 - int(round(math.sin(i * 0.2) * 8)) - i // 3
                        put(im, wx, wy, PAL["gold_h"] if i % 2 == 0 else PAL["lava_h"])
                        put(im, wx, wy + 1, PAL["lava_l"])
                        put(im, wx, wy + 2, PAL["cloth_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "lava/phoenix-ember-nest", imgs, make_meta(
        "phoenix-ember-nest", "火焰火龙果凤凰巢", "焦土火藤 → 火龙挂果 → 炽焰火巢 → 火焰火龙果凤凰圣巢",
        "lava", "nature", W, H, CX, CY, 0.34, "none",
        ["焦土火藤", "火龙挂果", "炽焰火巢", "火龙凤凰巢"],
        [{"dx": 0, "dy": -18, "color": "#ffdc76", "isBeacon": True}], None,
    )))

    # 11. 熔岩隧道焦岩巨廊（带底部岩浆流与纵深感粗厚拱肋）
    W, H, CX, CY = 148, 120, 74, 92
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 斜向熔岩河床穿过隧道
        for s in range(-28 - st * 4, 29 + st * 4):
            y = CY + 6 - int(round(s * 0.32))
            for dy in range(-3, 4):
                put(im, CX + s, y + dy, PAL["lava_h"] if abs(dy) <= 1 else PAL["lava_m"])
        arches = st + 1
        for k in range(arches):
            ax = CX - 24 + k * 14
            ay = CY + 8 - k * 5
            for deg in range(0, 181, 3):
                rad = math.radians(deg)
                for thick in range(3):
                    x = ax + int(round(math.cos(rad) * (14 + thick)))
                    y = ay - int(round(math.sin(rad) * (15 + thick)))
                    put(im, x, y, PAL["stone_h"] if thick == 2 else (PAL["lava_l"] if deg % 24 == 0 else PAL["obs_l"]))
        imgs.append(im)
    out.append(save_landmark(pub / "lava/lava-tube-rib-tunnel", imgs, make_meta(
        "lava-tube-rib-tunnel", "熔岩隧道焦岩廊", "焦岩单拱 → 熔岩地穴 → 三拱火道 → 深地火山熔岩巨廊",
        "lava", "wonder", W, H, CX, CY, 0.34, "none",
        ["焦岩单拱", "熔岩地穴", "三拱火道", "火山隧道廊"],
        [{"dx": 0, "dy": -4, "color": "#f6862c"}], None,
    )))

    # 12. 黑曜石城堡烽火要塞（带城垛、双侧角塔、岩浆护城河与猎猎赤旗）
    W, H, CX, CY = 144, 132, 72, 102
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX, CY + 2, 16 + st * 2, 8 + st, 11 + st * 2, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 531)
        # 城垛
        for mx in range(-12, 13, 6):
            draw_iso_box(im, CX + mx, CY - 9 - st * 2, 2, 1, 3, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 535)
        # 熔岩城门
        draw_dome(im, CX, CY + 2, 4, 6, LAVA4)
        if st >= 2:
            draw_iso_box(im, CX, CY - 11 - st * 2, 9 + st, 5, 14 + st * 3, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 532)
            draw_gable_roof(im, CX, CY - 25 - st * 5, 11 + st, 6, 8, PAL["obs_l"], PAL["obs_d"], PAL["lava_h"])
            put(im, CX, CY - 18 - st * 3, PAL["lava_h"])
        if st >= 3:
            for sx in (-20, 20):
                draw_iso_box(im, CX + sx, CY + 4, 5, 3, 18 + st * 2, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 533 + sx)
                draw_brazier(im, CX + sx, CY - 14 - st * 2, lit=True, flame_c=PAL["lava_h"])
        if st == 4:
            draw_banner(im, CX + 4, CY - 46, 10, 5, (PAL["lava_h"], PAL["cloth_h"], PAL["cloth_d"]))
        imgs.append(im)
    out.append(save_landmark(pub / "lava/obsidian-chess-citadel", imgs, make_meta(
        "obsidian-chess-citadel", "黑曜石烽火要塞", "焦岩掩体 → 熔岩箭塔 → 三塔要塞 → 火山铁壁黑曜堡垒",
        "lava", "wonder", W, H, CX, CY, 0.32, "soft",
        ["焦岩掩体", "熔岩箭塔", "三塔要塞", "黑曜石堡垒"],
        [{"dx": 0, "dy": -32, "color": "#f6862c"}], [{"type": "chimney_smoke", "dx": -20, "dy": -24, "seed": 4}],
    )))

    # 13. 火山琉璃吹制大师窑（带红砖拱窑、炽白炉心与晶莹彩色琉璃器陈列）
    W, H, CX, CY = 140, 122, 70, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_dome(im, CX, CY + 2, 13 + st * 3, 12 + st * 3, (PAL["obs_l"], PAL["stone_m"], PAL["stone_l"], PAL["stone_h"]), rim=PAL["lava_l"])
        # 顶部排气小烟囱
        draw_iso_box(im, CX, CY - 10 - st * 3, 4, 2, 7, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 539)
        draw_dome(im, CX, CY + 2, 5 + st, 6 + st, LAVA4)
        # 旁边陈列吹制好的七彩巨型琉璃花瓶与水晶球
        if st >= 2:
            draw_crystal(im, CX - 20, CY + 5, 11 + st * 2, 4, (PAL["water_m"], PAL["water_h"], PAL["tech_h"], PAL["snow"]))
        if st >= 3:
            draw_crystal(im, CX + 21, CY + 4, 12 + st * 2, 4, (PAL["shroom_m"], PAL["shroom_h"], PAL["sakura_h"], PAL["snow"]))
        if st == 4:
            draw_dome(im, CX - 28, CY + 8, 5, 5, (PAL["gold_m"], PAL["gold_h"], PAL["snow"], PAL["snow"]))
            draw_dome(im, CX + 28, CY + 7, 5, 5, (PAL["tech_m"], PAL["tech_h"], PAL["snow"], PAL["snow"]))
        imgs.append(im)
    out.append(save_landmark(pub / "lava/molten-glass-blower-dome", imgs, make_meta(
        "molten-glass-blower-dome", "火山琉璃炽热圆窑", "炽热火窑 → 蓝晶圆窑 → 彩晶琉璃坊 → 火山秘境琉璃大师窑",
        "lava", "sanctuary", W, H, CX, CY, 0.3, "soft",
        ["炽热火窑", "蓝晶圆窑", "彩晶琉璃坊", "琉璃大师窑"],
        [{"dx": 0, "dy": -2, "color": "#ffdc76"}], [{"type": "chimney_smoke", "dx": 0, "dy": -30, "seed": 8}],
    )))

    # 14. 《饥荒：海难》火山咖啡豆种植园（真正 4 阶作物演化 + 烘焙石屋！）
    W, H, CX, CY = 156, 124, 78, 96
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 4 阶递进：焦土嫩芽 → 火山咖啡花丛 → 炽红咖啡豆满枝 → 火山咖啡庄园 + 烘豆小窑
        bushes = [(-22, 6), (20, 6), (0, -2)]
        if st >= 3:
            bushes.extend([(-32, -2), (32, -1)])
        for idx, (bx, by) in enumerate(bushes[: st + 1]):
            draw_coffee_bush(im, CX + bx, CY + by, st, 540 + idx)
        if st == 4:
            # 庄园一角火山石烘焙咖啡小屋 + 飘香炊烟
            draw_iso_box(im, CX, CY - 14, 11, 5, 10, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 549)
            draw_gable_roof(im, CX, CY - 24, 13, 6, 7, PAL["cloth_h"], PAL["cloth_d"], PAL["gold_h"])
            put(im, CX, CY - 18, PAL["gold_h"])
            draw_brazier(im, CX - 13, CY - 10, lit=True, flame_c=PAL["lava_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "lava/charred-ironwood-grove", imgs, make_meta(
        "charred-ironwood-grove", "火山咖啡豆种植园", "焦土嫩芽 → 白花咖啡丛 → 炽红咖啡果 → 火山咖啡烘焙庄园",
        "lava", "nature", W, H, CX, CY, 0.36, "none",
        ["焦土嫩芽", "咖啡花丛", "炽红咖啡果", "咖啡烘焙园"],
        [{"dx": 0, "dy": -18, "color": "#ffdc76"}], [{"type": "chimney_smoke", "dx": 4, "dy": -32, "seed": 9}],
    )))

    # 15. 悬链熔金炼金巨鼎（粗壮双柱+铁链+底部火池+翻滚金液）
    W, H, CX, CY = 140, 128, 70, 100
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX, CY + 4, 16 + st * 4, 6 + st, LAVA4, PAL["obs_l"], PAL["obs_d"])
        for sx in (-22, 22):
            draw_iso_box(im, CX + sx, CY + 2, 5, 3, 20 + st * 7, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 550 + sx)
            draw_brazier(im, CX + sx, CY - 18 - st * 7, lit=(st >= 3), flame_c=PAL["lava_h"])
        if st >= 2:
            draw_line(im, CX - 20, CY - 14 - st * 6, CX - 9, CY - 12 - st * 2, PAL["gold_h"])
            draw_line(im, CX + 20, CY - 14 - st * 6, CX + 9, CY - 12 - st * 2, PAL["gold_h"])
            draw_dome(im, CX, CY - 6 - st * 2, 10 + st * 2, 8 + st, (PAL["obs_l"], PAL["stone_m"], PAL["gold_m"], PAL["lava_h"]), rim=PAL["gold_h"])
            # 鼎内沸腾金液
            draw_pool(im, CX, CY - 12 - st * 3, 7 + st, 3, GOLD4)
        imgs.append(im)
    out.append(save_landmark(pub / "lava/inferno-chain-cauldron", imgs, make_meta(
        "inferno-chain-cauldron", "悬链熔金炼金鼎", "双石吊柱 → 悬空铁锅 → 熔金大鼎 → 天火悬链炼金巨鼎",
        "lava", "wonder", W, H, CX, CY, 0.32, "none",
        ["双石吊柱", "悬空铁锅", "熔金大鼎", "天火炼金鼎"],
        [{"dx": 0, "dy": -20, "color": "#ffdc76"}], [{"type": "lava_bubbles", "dx": 0, "dy": -22, "rx": 9, "ry": 3, "count": 4}],
    )))

    # 16. 火山符文方尖碑阵（带岩浆底座、发光符文刻槽与守护火盆）
    W, H, CX, CY = 140, 134, 70, 104
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX, CY + 2, 14 + st * 3, 7 + st, 4, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 560)
        h = 20 + st * 12
        draw_crystal(im, CX, CY - 2, h, 5 + st, (PAL["obs_d"], PAL["obs_l"], PAL["stone_m"], PAL["lava_h"]))
        # 碑身发光岩浆符文刻痕
        for ry in range(8, h - 6, 6):
            put(im, CX, CY - 2 - ry, PAL["gold_h"])
            put(im, CX - 1, CY - 2 - ry, PAL["lava_h"])
            put(im, CX + 1, CY - 2 - ry, PAL["lava_l"])
        if st >= 3:
            draw_crystal(im, CX - 22, CY + 4, 18 + st * 4, 4, (PAL["obs_d"], PAL["stone_m"], PAL["stone_l"], PAL["lava_l"]))
            draw_crystal(im, CX + 22, CY + 4, 18 + st * 4, 4, (PAL["obs_d"], PAL["stone_m"], PAL["stone_l"], PAL["lava_l"]))
        if st == 4:
            draw_brazier(im, CX - 14, CY + 10, lit=True, flame_c=PAL["lava_h"])
            draw_brazier(im, CX + 14, CY + 10, lit=True, flame_c=PAL["lava_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "lava/pyroclastic-ash-monolith", imgs, make_meta(
        "pyroclastic-ash-monolith", "火山符文方尖碑", "焦岩碎碑 → 铭文方尖 → 三碑火阵 → 擎天熔岩符文方尖碑",
        "lava", "wonder", W, H, CX, CY, 0.3, "soft",
        ["焦岩碎碑", "铭文方尖", "三碑火阵", "熔岩方尖碑"],
        [{"dx": 0, "dy": -62, "color": "#ffdc76", "isBeacon": True}], None,
    )))
    return out


# ============================================================================
# 🍄 毒沼（swamp）新增 12 套（凑齐 16 套满编）
# ============================================================================
def build_swamp_extra(pub: Path) -> list[dict]:
    out: list[dict] = []

    # 05. 《饥荒》沼泽芦苇荡与气根落羽杉（真4阶芦苇+香蒲+气根杉木栈道）
    W, H, CX, CY = 156, 128, 78, 100
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX, CY + 4, 22 + st * 7, 9 + st * 2, (PAL["obs_d"], PAL["pine_d"], PAL["leaf_d"], PAL["water_m"]), PAL["wood_d"], PAL["obs_d"])
        # 木栈道
        draw_iso_box(im, CX, CY + 5, 18 + st * 5, 4, 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 601)
        # 4 阶摇曳芦苇与香蒲棒
        draw_reed_clump(im, CX - 24, CY + 4, 3 + st, 9 + st * 3, cattails=(st >= 2))
        draw_reed_clump(im, CX + 24, CY + 2, 3 + st, 9 + st * 3, cattails=(st >= 2))
        if st >= 2:
            # 气根落羽杉 + 垂挂沼泽苔丝
            trees = [(-14, -4, 20 + st * 5)]
            if st >= 3:
                trees.append((18, -5, 18 + st * 5))
            for tx, ty, th in trees:
                for dy in range(th):
                    hw = 3 if dy < 6 else 1
                    for dx in range(-hw, hw + 1):
                        put(im, CX + tx + dx, CY + ty - dy, PAL["wood_m"] if dx <= 0 else PAL["wood_d"])
                draw_canopy(im, CX + tx, CY + ty - th - 4, 12 + st * 2, 7 + st, (PAL["pine_d"], PAL["pine_l"], PAL["leaf_d"], PAL["leaf_m"], PAL["neon_g"]), 602 + tx)
                draw_willow(im, CX + tx, CY + ty - th, 10 + st * 2, 6 + st, 10, PAL["pine_l"], PAL["leaf_m"], PAL["neon_g"], 603 + tx)
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/cypress-knee-boardwalk", imgs, make_meta(
        "cypress-knee-boardwalk", "沼泽芦苇落羽杉林", "嫩绿芦苇 → 香蒲杉树 → 双杉芦苇荡 → 落羽杉香蒲秘境栈道",
        "swamp", "nature", W, H, CX, CY, 0.36, "none",
        ["嫩绿芦苇", "香蒲杉树", "双杉芦苇荡", "落羽杉栈道"],
        None, None,
    )))

    # 06. 巨型大嘴食人花王（v3 重做：带刺藤蔓向四周随机蔓延铺开，中央食人花王最大且正面对着镜头张开血盆大口，周边小食人花大小朝向位置全部随机错落！）
    W, H, CX, CY = 180, 140, 90, 106
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 向四周随机蜿蜒蔓延的沼泽带刺爬藤（铺满地面！）
        if st >= 2:
            for k, ang_d in enumerate((15, 68, 128, 172, 218, 285, 338)[: st + 3]):
                rad = math.radians(ang_d)
                vlen = 24 + st * 12 + (k % 3) * 8
                for i in range(vlen):
                    wob = math.sin(i * 0.35 + k) * 3.0
                    vx = CX + int(round(math.cos(rad) * i - math.sin(rad) * wob))
                    vy = CY + 4 + int(round(math.sin(rad) * i * 0.45 + math.cos(rad) * wob * 0.45))
                    put(im, vx, vy, PAL["pine_d"] if i % 3 == 0 else PAL["leaf_m"])
                    if i % 6 == 3:
                        put(im, vx, vy - 1, PAL["leaf_h"])
        def draw_chomper_head(px: int, py: int, stalk_h: int, r: int, facing: int = 1) -> None:
            for dy in range(stalk_h):
                ox = int(round(math.sin(dy * 0.22) * 3 * (facing if facing != 0 else 1)))
                for dx in (-1, 0, 1):
                    put(im, px + ox + dx, py - dy, PAL["leaf_h"] if dx < 0 else (PAL["leaf_m"] if dx == 0 else PAL["pine_d"]))
            hx = px + int(round(math.sin(stalk_h * 0.22) * 3 * (facing if facing != 0 else 1)))
            hy = py - stalk_h - r // 2
            for dy in range(-r, r + 1):
                for dx in range(-r, r + 1):
                    if dx * dx + dy * dy <= r * r:
                        if facing == 0:
                            # 正面朝向我们张开血盆大口！
                            in_mouth = (dx * dx) / max(1, (r * 0.65) ** 2) + (dy * dy) / max(1, (r * 0.55) ** 2) <= 1.0
                            if in_mouth:
                                c = PAL["obs_d"] if abs(dy) < r // 3 else PAL["cloth_d"]
                            else:
                                c = PAL["snow"] if ((dx * dx + dy * dy) % 13 == 0) else (PAL["cloth_h"] if dy < 0 else PAL["shroom_m"])
                        else:
                            is_mouth = (dx * facing > 0) and (abs(dy) < abs(dx) * 0.65)
                            if is_mouth:
                                c = PAL["obs_d"] if abs(dy) < r // 3 else PAL["cloth_d"]
                            else:
                                spot = ((dx * dx + dy * dy) % 13 == 0) and (dx * facing <= 0)
                                c = PAL["snow"] if spot else (PAL["cloth_h"] if dy < 0 else PAL["shroom_m"])
                        put(im, hx + dx, hy + dy, c)
            if facing == 0:
                # 正面上下排满尖白獠牙 + 荧光绿毒舌
                for tx in range(-r // 2, r // 2 + 1, 3):
                    put(im, hx + tx, hy - r // 2 + 1, PAL["snow"])
                    put(im, hx + tx, hy + r // 2 - 1, PAL["snow"])
                put(im, hx, hy + 2, PAL["neon_g"])
            else:
                for i in range(1, r):
                    tx = hx + facing * i
                    put(im, tx, hy - int(round(i * 0.6)), PAL["snow"])
                    put(im, tx, hy + int(round(i * 0.6)), PAL["snow"])
        if st == 1:
            draw_chomper_head(CX, CY + 2, stalk_h=11, r=5, facing=0)
        elif st == 2:
            draw_chomper_head(CX - 22, CY + 5, stalk_h=13, r=6, facing=-1)
            draw_chomper_head(CX + 8, CY + 1, stalk_h=18, r=8, facing=0)
        elif st == 3:
            draw_chomper_head(CX - 36, CY + 2, stalk_h=15, r=6, facing=-1)
            draw_chomper_head(CX + 28, CY - 5, stalk_h=14, r=7, facing=1)
            draw_chomper_head(CX - 4, CY + 1, stalk_h=25, r=11, facing=0)
            draw_chomper_head(CX + 18, CY + 14, stalk_h=11, r=5, facing=-1)
        else:
            # 4 阶：随机散落的大小食人花 + 正中央正面对着我们的超大食人花王！
            draw_chomper_head(CX - 50, CY - 4, stalk_h=14, r=6, facing=-1)
            draw_chomper_head(CX + 44, CY - 10, stalk_h=15, r=7, facing=1)
            draw_chomper_head(CX - 28, CY + 16, stalk_h=12, r=5, facing=1)
            draw_chomper_head(CX + 38, CY + 14, stalk_h=13, r=6, facing=-1)
            draw_chomper_head(CX + 12, CY + 20, stalk_h=10, r=5, facing=1)
            draw_chomper_head(CX - 2, CY + 2, stalk_h=30, r=14, facing=0)
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/carnivorous-pitcher-grove", imgs, make_meta(
        "carnivorous-pitcher-grove", "沼泽大嘴食人花", "食人幼苞 → 蔓延藤花 → 巨口花丛 → 正面巨口食人花王丛",
        "swamp", "nature", W, H, CX, CY, 0.42, "soft",
        ["食人幼苞", "蔓延藤花", "巨口花丛", "食人花王丛"],
        [{"dx": -2, "dy": -34, "color": "#84f2a8"}], None,
    )))

    # 07. 《饥荒》鱼人王鱼骨木屋村（彻底替换掉之前的灰色方盒子！）
    W, H, CX, CY = 156, 128, 78, 98
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX, CY + 6, 20 + st * 8, 8 + st * 2, (PAL["obs_d"], PAL["pine_d"], PAL["water_d"], PAL["neon_g"]), PAL["wood_d"], PAL["obs_d"])
        draw_reed_clump(im, CX - 30, CY + 6, 4, 12, cattails=True)
        if st == 1:
            draw_merm_hut(im, CX, CY + 2, 1, king=False)
        elif st == 2:
            draw_merm_hut(im, CX - 12, CY + 2, 1, king=False)
            draw_merm_hut(im, CX + 14, CY + 4, 1, king=False)
        elif st == 3:
            draw_merm_hut(im, CX - 20, CY + 4, 1, king=False)
            draw_merm_hut(im, CX + 20, CY + 4, 1, king=False)
            draw_merm_hut(im, CX, CY - 4, 2, king=False)
        else:
            # 4 阶：中央红顶金冠鱼人王宫 + 左右鱼人木屋 + 皇家红毯木台
            draw_merm_hut(im, CX - 24, CY + 5, 1, king=False)
            draw_merm_hut(im, CX + 24, CY + 5, 1, king=False)
            draw_iso_box(im, CX, CY + 6, 10, 5, 3, (PAL["cloth_h"], PAL["cloth_m"]), WOOD_L, WOOD_R, PAL["wood_d"], 619)
            draw_merm_hut(im, CX, CY - 3, 3, king=True)
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/sunken-swamp-belltower", imgs, make_meta(
        "sunken-swamp-belltower", "鱼人王鱼骨木屋村", "独栋鱼人屋 → 双屋鱼人洼 → 沼泽鱼人村 → 鱼人王红毯王宫",
        "swamp", "wonder", W, H, CX, CY, 0.36, "soft",
        ["独栋鱼人屋", "双屋鱼人洼", "沼泽鱼人村", "鱼人王王宫"],
        [{"dx": 0, "dy": -16, "color": "#84f2a8"}], None,
    )))

    # 08. 巨蛙石雕莲池喷泉（带莲花王冠、喷水弧线与大荷叶）
    W, H, CX, CY = 148, 122, 74, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX, CY + 4, 18 + st * 6, 8 + st * 2, (PAL["obs_d"], PAL["pine_d"], PAL["leaf_m"], PAL["neon_g"]), PAL["stone_m"], PAL["obs_d"])
        # 漂浮荷叶与粉莲花
        for lx, ly in [(-18, 6), (19, 5), (-12, -2), (14, -1)][:st]:
            draw_pool(im, CX + lx, CY + ly, 6, 3, (PAL["pine_d"], PAL["leaf_m"], PAL["leaf_h"], PAL["leaf_h"]))
            put(im, CX + lx, CY + ly - 1, PAL["sakura_h"])
        if st >= 2:
            # 宽体石蛙雕塑 + 凸起金蛙眼 + 荷叶皇冠
            draw_dome(im, CX, CY + 1, 10 + st * 2, 9 + st * 2, (PAL["stone_d"], PAL["stone_m"], PAL["leaf_m"], PAL["stone_h"]))
            for side in (-1, 1):
                draw_dome(im, CX + side * (5 + st), CY - 7 - st * 2, 3, 3, (PAL["stone_m"], PAL["leaf_m"], PAL["gold_m"], PAL["gold_h"]))
            if st >= 3:
                # 蛙嘴喷出晶莹水弧
                for i in range(10):
                    put(im, CX, CY - 2 + i // 2, PAL["tech_h"] if i % 2 == 0 else PAL["snow"])
            if st == 4:
                # 黄金莲花王冠
                for kx in (-4, 0, 4):
                    draw_crystal(im, CX + kx, CY - 14 - st * 2, 6, 2, GOLD4)
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/frog-king-lily-throne", imgs, make_meta(
        "frog-king-lily-throne", "巨蛙石雕莲池", "荷叶蛙池 → 石蛙幼像 → 喷泉巨蛙 → 金冠蛙王莲花圣池",
        "swamp", "wonder", W, H, CX, CY, 0.34, "none",
        ["荷叶蛙池", "石蛙幼像", "喷泉巨蛙", "金冠蛙王池"],
        [{"dx": -6, "dy": -14, "color": "#fff0a0"}, {"dx": 6, "dy": -14, "color": "#fff0a0"}], None,
    )))

    # 09. 玻璃蒸馏瓶沼泽魔药坊（圆底荧光烧瓶 + 铜管冷凝蛇管 + 木屋工坊）
    W, H, CX, CY = 144, 128, 72, 98
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 铜制三脚架与底座
        draw_iso_box(im, CX - 6, CY + 2, 10 + st * 2, 5 + st, 3, GOLD4[2:4], GOLD4[1:3], GOLD4[0:2], PAL["wood_d"], 620)
        # 巨型玻璃烧瓶（透明蓝白高光+沸腾荧光魔药）
        r = 9 + st * 2
        draw_dome(im, CX - 6, CY - 1, r, r, (PAL["shroom_d"], PAL["shroom_l"], PAL["neon_g"], PAL["snow"]), rim=PAL["gold_h"])
        for dy in range(7 + st * 3):
            for dx in (-3, -2, -1, 0, 1, 2, 3):
                put(im, CX - 6 + dx, CY - 1 - r - dy, PAL["snow"] if abs(dx) == 3 else PAL["neon_g"])
        # 弯曲铜质冷凝管连到右侧药坊
        if st >= 2:
            draw_line(im, CX - 3, CY - 6 - r - st * 2, CX + 14, CY - 12 - st, PAL["gold_h"])
            draw_line(im, CX + 14, CY - 12 - st, CX + 14, CY - 4, PAL["gold_m"])
            draw_iso_box(im, CX + 18, CY + 2, 8 + st, 4 + st // 2, 9 + st, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 621)
            draw_gable_roof(im, CX + 18, CY - 7 - st, 10 + st, 5 + st // 2, 7, PAL["shroom_m"], PAL["shroom_d"], PAL["neon_g"])
            put(im, CX + 18, CY - 3, PAL["gold_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/alchemist-distillery-tower", imgs, make_meta(
        "alchemist-distillery-tower", "玻璃蒸馏魔药坊", "绿液烧瓶 → 铜管药棚 → 炼金蒸馏坊 → 毒沼魔药工坊塔",
        "swamp", "sanctuary", W, H, CX, CY, 0.32, "soft",
        ["绿液烧瓶", "铜管药棚", "炼金蒸馏坊", "魔药工坊塔"],
        [{"dx": -6, "dy": -16, "color": "#84f2a8"}], [{"type": "chimney_smoke", "dx": -6, "dy": -40, "seed": 3}],
    )))

    # 10. 幽火古苔凯尔特石碑林（带圆环十字碑、铁艺拱门与幽蓝灵火）
    W, H, CX, CY = 152, 122, 76, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 中央高大凯尔特石十字碑 + 周边倾斜墓碑与荧光菌
        for k in range(st * 2 + 1):
            sx = CX - 34 + (k * 17) % 68
            sy = CY + 6 - (k % 3) * 7
            h = 11 + (k % 3) * 4 + (6 if k == 2 else 0)
            draw_iso_box(im, sx, sy, 3, 2, h, (PAL["leaf_m"], PAL["stone_h"]), STONE_L, STONE_R, PAL["stone_d"], 630 + k)
            if k % 2 == 0:
                # 横臂构成古老十字碑
                draw_line(im, sx - 4, sy - h + 4, sx + 4, sy - h + 4, PAL["stone_h"])
                put(im, sx, sy - h - 2, PAL["neon_g"] if k % 4 == 0 else PAL["tech_h"])
                put(im, sx, sy - h - 3, PAL["snow"])
        if st == 4:
            draw_swamp_mushroom(im, CX - 26, CY + 8, 5, 5, glow=True)
            draw_swamp_mushroom(im, CX + 27, CY + 7, 5, 5, glow=True)
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/will-o-wisp-graveyard", imgs, make_meta(
        "will-o-wisp-graveyard", "幽火古苔石碑林", "孤立十字碑 → 青苔三碑 → 幽火碑林 → 秘境苍苔灵火古林",
        "swamp", "nature", W, H, CX, CY, 0.34, "soft",
        ["孤立石碑", "青苔三碑", "幽火碑林", "苍苔灵火林"],
        [{"dx": 0, "dy": -20, "color": "#84f2a8"}], None,
    )))

    # 11. 沸腾紫泥菌菇喷泉洼（多阶紫泥潭 + 环绕发光紫菇 + 喷射毒泥柱，告别扁平椭圆！）
    W, H, CX, CY = 152, 120, 76, 92
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        pools = [(0, 2, 16 + st * 4, 7 + st), (-22, 7, 10, 4), (24, -2, 11, 5)][: max(1, st - 1)]
        for px, py, rx, ry in pools:
            draw_pool(im, CX + px, CY + py, rx, ry, (PAL["obs_d"], PAL["shroom_d"], PAL["shroom_m"], PAL["neon_g"]), PAL["pine_d"], PAL["obs_d"])
        # 咕嘟拱起的泥浆大泡
        for bx, by, br in [(-6, 1, 3), (7, 3, 4), (0, -2, 4 + st // 2)][:st]:
            draw_dome(im, CX + bx, CY + by, br, br, (PAL["shroom_m"], PAL["shroom_h"], PAL["neon_g"], PAL["snow"]))
        # 周围茂盛发光沼泽毒菇丛
        shrooms = [(-24, 2, 5, 5), (24, 4, 6, 6), (-14, -8, 5, 6), (16, -7, 6, 7)][:st]
        for sx, sy, sr, sh in shrooms:
            draw_swamp_mushroom(im, CX + sx, CY + sy, sr, sh, glow=True)
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/mud-geyser-bubble-flats", imgs, make_meta(
        "mud-geyser-bubble-flats", "沸腾紫泥菌菇洼", "紫泥小洼 → 冒泡毒潭 → 菌菇紫泥池 → 深沼咕嘟荧光泥海",
        "swamp", "nature", W, H, CX, CY, 0.36, "none",
        ["紫泥小洼", "冒泡毒潭", "菌菇泥池", "荧光紫泥海"],
        [{"dx": 0, "dy": 0, "color": "#84f2a8"}], [{"type": "chimney_smoke", "dx": 0, "dy": -4, "seed": 7}],
    )))

    # 12. 千年空心巨木灯笼隧洞（树皮质感+背上长满发光菌菇+暖黄门灯）
    W, H, CX, CY = 152, 122, 76, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        span = 16 + st * 6
        for s in range(-span, span + 1):
            for dy in range(13 + st * 2):
                c = PAL["leaf_m"] if dy >= 11 + st * 2 else (PAL["wood_l"] if (dy > 7 and (s + dy) % 3 != 0) else PAL["wood_d"])
                put(im, CX + s, CY - int(round(s * 0.28)) - dy, c)
        # 右端空心温暖洞口 + 悬吊暖灯
        hx = CX + span - 2
        hy = CY - int(round(span * 0.28)) - 1
        draw_dome(im, hx, hy, 6 + st, 7 + st, (PAL["obs_d"], PAL["obs_d"], PAL["wood_d"], PAL["gold_h"]))
        put(im, hx, hy - 3, PAL["gold_h"])
        put(im, hx, hy - 4, PAL["snow"])
        # 倒木顶部生长苔藓与发光荧光菇
        for k in range(st):
            mx = CX - span + 8 + k * 11
            my = CY - int(round((mx - CX) * 0.28)) - 12 - st * 2
            draw_swamp_mushroom(im, mx, my, 4 + (k % 2), 4, glow=True)
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/hollow-log-lantern-tunnel", imgs, make_meta(
        "hollow-log-lantern-tunnel", "巨木空心树洞廊", "青苔断木 → 树洞微光 → 菌菇巨木廊 → 千年空心古木隧洞",
        "swamp", "nature", W, H, CX, CY, 0.36, "soft",
        ["青苔断木", "树洞微光", "菌菇巨木", "千年古木洞"],
        [{"dx": 28, "dy": -10, "color": "#fff0a0"}], None,
    )))

    # 13. 幽暗蜘蛛洞穴与满地蛛网（v3 重做：贴合地皮的泥苔碎石洞 + 洞口探出巨型蜘蛛半个脑袋与 4 条毛刺弯曲蜘蛛爪制造压迫感 + 真正交织的弧形网格蜘蛛网！）
    W, H, CX, CY = 188, 136, 94, 96
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 1. 真正交织成网的同心弧形蜘蛛网（放射主丝 + 每两根主丝之间清晰连贯的弧形下垂横丝，绝非稀疏放射线！）
        web_rx = 24 + st * 18
        web_ry = 11 + st * 8
        spokes = 10
        for k in range(spokes):
            a1 = (k / spokes) * math.pi * 2
            a2 = ((k + 1) / spokes) * math.pi * 2
            draw_line(im, CX, CY + 4, CX + int(round(math.cos(a1) * web_rx)), CY + 4 + int(round(math.sin(a1) * web_ry)), PAL["ivory_h"])
            # 在相邻主丝之间织入多层向内微凹的横丝弧线！
            for ring in range(9, web_rx, 7):
                rf = ring / max(1, web_rx)
                x1, y1 = CX + math.cos(a1) * ring, CY + 4 + math.sin(a1) * (web_ry * rf)
                x2, y2 = CX + math.cos(a2) * ring, CY + 4 + math.sin(a2) * (web_ry * rf)
                xm = (x1 + x2) * 0.5 * 0.92 + CX * 0.08
                ym = (y1 + y2) * 0.5 * 0.92 + (CY + 4) * 0.08
                draw_line(im, int(round(x1)), int(round(y1)), int(round(xm)), int(round(ym)), PAL["ice_h"])
                draw_line(im, int(round(xm)), int(round(ym)), int(round(x2)), int(round(y2)), PAL["ice_h"])
        # 2. 贴合沼泽地皮的碎石泥土洞穴山丘（底部自然过渡到草苔，不生硬！）
        cave_r = 13 + st * 3
        draw_soft_root(im, CX, CY + 5, cave_r + 10, cave_r // 2 + 4, PAL["pine_d"], PAL["obs_l"])
        draw_dome(im, CX, CY + 2, cave_r + 3, cave_r, (PAL["obs_d"], PAL["stone_d"], PAL["pine_d"], PAL["stone_m"]))
        draw_dome(im, CX, CY + 4, cave_r - 3, cave_r - 4, (PAL["obs_d"], PAL["obs_d"], PAL["obs_d"], PAL["obs_l"]))
        # 3. 洞口探出毛茸茸巨蛛的半个头颅 + 闪烁红绿复眼 + 四条弯曲锐利蜘蛛大爪扒住洞口（超强压迫感！）
        draw_dome(im, CX, CY + 2, 6 + st, 5 + st, (PAL["obs_d"], PAL["obs_d"], PAL["obs_l"], PAL["shroom_d"]))
        for ex, ey in ((-3, -1), (3, -1), (-6, 0), (6, 0), (-2, -4), (2, -4))[: 2 + st * 2]:
            put(im, CX + ex, CY + ey, PAL["cloth_h"] if abs(ex) <= 3 else PAL["neon_g"])
            if abs(ex) <= 3:
                put(im, CX + ex, CY + ey - 1, PAL["lava_h"])
        # 探出洞口扒地的弯曲蜘蛛利爪
        if st >= 2:
            for side in (-1, 1):
                # 上爪高抬弯曲再猛扎进洞口边缘
                draw_line(im, CX + side * 6, CY - 1, CX + side * (14 + st * 2), CY - 7 - st, PAL["obs_d"])
                draw_line(im, CX + side * (14 + st * 2), CY - 7 - st, CX + side * (19 + st * 3), CY + 5, PAL["obs_l"])
                # 下爪前伸扒地
                draw_line(im, CX + side * 5, CY + 2, CX + side * (12 + st * 2), CY + 1, PAL["obs_d"])
                draw_line(im, CX + side * (12 + st * 2), CY + 1, CX + side * (16 + st * 3), CY + 9, PAL["obs_l"])
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/spider-silk-canopy-web", imgs, make_meta(
        "spider-silk-canopy-web", "幽瞳巨蛛洞穴网", "蛛丝小洞 → 探爪蛛巢 → 半地蛛网 → 巨蛛探头满地蛛网洞",
        "swamp", "nature", W, H, CX, CY, 0.44, "none",
        ["蛛丝小洞", "探爪蛛巢", "半地蛛网", "巨蛛满地网"],
        [{"dx": -3, "dy": -1, "color": "#ff4444"}, {"dx": 3, "dy": -1, "color": "#ff4444"}], None,
    )))

    # 14. 沼泽泥炭大水车磨坊（带辐条水轮、沼泽水槽与苔藓屋顶）
    W, H, CX, CY = 144, 122, 72, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX - 14, CY + 6, 14 + st * 3, 6 + st, (PAL["obs_d"], PAL["pine_d"], PAL["water_d"], PAL["neon_g"]))
        draw_iso_box(im, CX + 10, CY + 1, 11 + st * 2, 5 + st, 9 + st * 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 641)
        draw_gable_roof(im, CX + 10, CY - 8 - st * 2, 13 + st * 2, 6 + st, 7, PAL["pine_l"], PAL["pine_d"], PAL["leaf_h"])
        put(im, CX + 10, CY - 3, PAL["gold_h"])
        if st >= 2:
            draw_spoked_wheel(im, CX - 10, CY - 3, 7 + st * 2, PAL["wood_h"], PAL["wood_l"])
        if st >= 3:
            draw_reed_clump(im, CX + 26, CY + 4, 4, 11, cattails=True)
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/peat-bog-watermill", imgs, make_meta(
        "peat-bog-watermill", "沼泽泥炭水车坊", "泥炭木棚 → 苔藓水轮 → 沼泽磨坊 → 湿地泥炭大水车坊",
        "swamp", "sanctuary", W, H, CX, CY, 0.32, "soft",
        ["泥炭木棚", "苔藓水轮", "沼泽磨坊", "泥炭水车坊"],
        [{"dx": 10, "dy": -4, "color": "#fff0a0"}], [{"type": "chimney_smoke", "dx": 14, "dy": -24, "seed": 2}],
    )))

    # 15. 荧光蕨类翡翠幽光窟（不规则石窟山丘+发光水晶蕨叶+流淌碧泉）
    W, H, CX, CY = 148, 122, 74, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_dome(im, CX - 8, CY + 2, 14 + st * 4, 13 + st * 4, (PAL["stone_d"], PAL["pine_d"], PAL["stone_m"], PAL["leaf_m"]))
        draw_dome(im, CX + 12, CY + 4, 10 + st * 3, 9 + st * 2, (PAL["stone_d"], PAL["pine_d"], PAL["leaf_d"], PAL["leaf_m"]))
        draw_dome(im, CX - 4, CY + 2, 8 + st * 2, 9 + st * 2, (PAL["obs_d"], PAL["obs_d"], PAL["pine_d"], PAL["neon_g"]))
        # 洞口涌出的发光翡翠水潭 + 发光晶蕨
        draw_pool(im, CX - 4, CY + 7, 12 + st * 3, 5, (PAL["pine_d"], PAL["leaf_m"], PAL["neon_g"], PAL["snow"]))
        for k in range(st + 1):
            fx = CX - 20 + k * 12
            draw_crystal(im, fx, CY + 3, 7 + st * 2, 2, (PAL["pine_d"], PAL["leaf_h"], PAL["neon_g"], PAL["snow"]))
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/bioluminescent-fern-grotto", imgs, make_meta(
        "bioluminescent-fern-grotto", "荧光蕨类翡翠窟", "苔石洞口 → 幽绿石窟 → 荧光蕨洞 → 深沼翡翠微光圣窟",
        "swamp", "nature", W, H, CX, CY, 0.34, "soft",
        ["苔石洞口", "幽绿石窟", "荧光蕨洞", "翡翠微光窟"],
        [{"dx": -4, "dy": -4, "color": "#84f2a8"}], None,
    )))

    # 16. 采药人百草晾晒高脚阁（木桩+露台+成排彩色干草药串+发光药锅）
    W, H, CX, CY = 144, 124, 72, 96
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for sx in (-16, -6, 6, 16):
            for dy in range(8):
                put(im, CX + sx, CY + 3 - dy, PAL["wood_d"])
        draw_iso_box(im, CX, CY - 5, 13 + st * 2, 6 + st, 9 + st, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 651)
        draw_gable_roof(im, CX, CY - 14 - st, 16 + st * 2, 8 + st, 8, PAL["leaf_m"], PAL["pine_d"], PAL["gold_h"], upturn=True)
        # 檐下成排晾晒的红/紫/绿草药束
        for idx, hx in enumerate((-12, -6, 0, 6, 12)):
            c = [PAL["neon_g"], PAL["shroom_h"], PAL["sakura_h"], PAL["gold_h"], PAL["leaf_h"]][idx]
            for dy in range(4):
                put(im, CX + hx, CY - 12 - st + dy, c)
        if st >= 3:
            # 屋旁露天晾药木架 + 采药梯子
            draw_line(im, CX - 24, CY + 4, CX - 24, CY - 12, PAL["wood_m"])
            draw_line(im, CX - 18, CY + 4, CX - 18, CY - 12, PAL["wood_m"])
            draw_line(im, CX - 24, CY - 10, CX - 18, CY - 10, PAL["wood_h"])
            put(im, CX - 22, CY - 8, PAL["neon_g"])
            put(im, CX - 20, CY - 8, PAL["shroom_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "swamp/stilt-herbalist-drying-rack", imgs, make_meta(
        "stilt-herbalist-drying-rack", "采药人百草高脚阁", "木桩药架 → 草药凉棚 → 采药高脚屋 → 沼泽百草炼药阁",
        "swamp", "sanctuary", W, H, CX, CY, 0.32, "soft",
        ["木桩药架", "草药凉棚", "采药高脚屋", "百草炼药阁"],
        [{"dx": 0, "dy": -10, "color": "#fff0a0"}], [{"type": "chimney_smoke", "dx": 6, "dy": -26, "seed": 6}],
    )))
    return out


# ============================================================================
# ❄️ 冰海（ice）新增 12 套（凑齐 16 套满编）
# ============================================================================
def build_ice_extra(pub: Path) -> list[dict]:
    out: list[dict] = []

    # 05. 极地红白破冰母舰（高辨识度斜向船体、双层舰桥、红烟囱与雷达桅杆）
    W, H, CX, CY = 156, 128, 78, 98
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        hl = 16 + st * 7
        for dy in range(10 + st * 2):
            span = int(round(hl * (0.72 + 0.28 * (dy / 14.0))))
            for dx in range(-span, span + 1):
                c = PAL["cloth_h"] if dy < 6 else (PAL["obs_d"] if dy == 6 else PAL["snow"])
                put(im, CX + dx, CY - dy - int(round((dx / max(1, span)) * 4)), c)
        if st >= 2:
            draw_iso_box(im, CX - 5, CY - 11 - st, 10 + st, 5, 10 + st, (PAL["snow"], PAL["ivory_h"]), IVORY_L, IVORY_R, PAL["stone_m"], 701)
            for wx in (-9, -5, -1):
                put(im, CX + wx, CY - 16 - st, PAL["gold_h"])
        if st >= 3:
            draw_iso_box(im, CX + 9, CY - 12 - st, 4, 2, 14 + st, (PAL["cloth_h"], PAL["cloth_m"]), (PAL["cloth_m"], PAL["cloth_d"]), (PAL["cloth_d"], PAL["obs_l"]), PAL["obs_d"], 702)
            # 桅杆雷达 + 旗帜
            draw_line(im, CX - 5, CY - 21 - st * 2, CX - 5, CY - 34 - st * 2, PAL["stone_d"])
            draw_banner(im, CX - 4, CY - 34 - st * 2, 8, 4, (PAL["cloth_h"], PAL["cloth_m"], PAL["cloth_d"]))
        imgs.append(im)
    out.append(save_landmark(pub / "ice/frozen-ship-icebreaker", imgs, make_meta(
        "frozen-ship-icebreaker", "极地红白破冰船", "冰面船头 → 红白船舱 → 蒸汽破冰船 → 极地探险破冰母舰",
        "ice", "wonder", W, H, CX, CY, 0.36, "soft",
        ["冰面船头", "红白船舱", "蒸汽破冰船", "探险破冰舰"],
        [{"dx": -5, "dy": -18, "color": "#fff0a0"}], [{"type": "chimney_smoke", "dx": 9, "dy": -30, "seed": 2}],
    )))

    # 06. 雪原蒸汽暖温泉（叠石汤池 + 竹围栏 + 雪松 + 温暖石灯笼）
    W, H, CX, CY = 148, 120, 74, 92
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX, CY + 3, 18 + st * 6, 8 + st * 2, (PAL["water_m"], PAL["water_l"], PAL["water_h"], PAL["snow"]), PAL["stone_h"], PAL["stone_d"])
        # 池边积雪卵石
        for sx, sy in [(-20, 4), (20, 4), (-14, -5), (15, -4)][:st]:
            draw_dome(im, CX + sx, CY + sy, 5, 4, (PAL["stone_d"], PAL["stone_m"], PAL["stone_h"], PAL["snow"]))
        if st >= 2:
            draw_snow_pine(im, CX - 28, CY - 2, 14 + st * 2)
        if st >= 3:
            draw_snow_pine(im, CX + 28, CY, 14 + st * 2)
            # 日式温泉竹筒流水
            draw_line(im, CX + 14, CY - 7, CX + 7, CY - 1, PAL["wood_h"])
            draw_line(im, CX + 7, CY - 1, CX + 7, CY + 3, PAL["snow"])
        if st == 4:
            draw_brazier(im, CX - 18, CY + 11, lit=True)
            draw_brazier(im, CX + 18, CY + 11, lit=True)
        imgs.append(im)
    out.append(save_landmark(pub / "ice/hot-spring-snow-monkeys", imgs, make_meta(
        "hot-spring-snow-monkeys", "雪原蒸汽暖温泉", "冰原暖潭 → 石围热汤 → 竹筒雪汤 → 极地不冻蒸汽秘泉",
        "ice", "nature", W, H, CX, CY, 0.34, "none",
        ["冰原暖潭", "石围热汤", "竹筒雪汤", "蒸汽秘泉"],
        [{"dx": -18, "dy": 7, "color": "#efc247"}], [{"type": "chimney_smoke", "dx": 0, "dy": -2, "seed": 1}, {"type": "chimney_smoke", "dx": 8, "dy": 0, "seed": 5}],
    )))

    # 07. 冰封猛犸象巨牙化石崖（透冰可见琥珀棕猛犸头廓 + 弯曲象牙 + 雪松）
    W, H, CX, CY = 152, 124, 76, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_dome(im, CX, CY + 2, 17 + st * 5, 14 + st * 4, ICE4, rim=PAL["water_m"])
        if st >= 2:
            # 冰层内隐约可见远古棕毛猛犸巨颅
            draw_dome(im, CX, CY - 2, 9 + st, 9 + st, (PAL["wood_d"], PAL["wood_m"], PAL["ice_l"], PAL["ice_h"]))
        # 一对向上弯曲破冰而出的巨大象牙
        for side in (-1, 1):
            for i in range(12 + st * 5):
                u = i / max(1, 12 + st * 5)
                tx = CX + side * (7 + int(round(u * (16 + st * 4))))
                ty = CY - 2 - int(round(u * u * (16 + st * 3)))
                put(im, tx, ty, PAL["snow"])
                put(im, tx, ty + 1, PAL["ivory_h"])
                put(im, tx, ty + 2, PAL["ivory_d"])
        if st >= 3:
            draw_crystal(im, CX - 24, CY + 5, 13, 3, ICE4)
            draw_crystal(im, CX + 25, CY + 4, 11, 3, ICE4)
        imgs.append(im)
    out.append(save_landmark(pub / "ice/mammoth-glacier-tusk", imgs, make_meta(
        "mammoth-glacier-tusk", "冰封猛犸巨牙崖", "冰中象牙 → 半露猛犸 → 冰崖巨牙 → 远古冰封猛犸化石壁",
        "ice", "nature", W, H, CX, CY, 0.34, "soft",
        ["冰中象牙", "半露猛犸", "冰崖巨牙", "猛犸化石壁"],
        None, [{"type": "snowfall", "dx": 0, "dy": -12, "span": 48, "count": 10}],
    )))

    # 08. 橙白极地科考雷达穹顶站（橙白相间舱体+球形气象罩+碟形大雷达+旗杆）
    W, H, CX, CY = 144, 126, 72, 96
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX - 4, CY + 2, 13 + st * 2, 7 + st, 7 + st, (PAL["lava_l"], PAL["cloth_h"]), (PAL["cloth_h"], PAL["cloth_m"]), (PAL["cloth_m"], PAL["cloth_d"]), PAL["obs_d"], 711)
        draw_dome(im, CX - 4, CY - 5 - st, 10 + st * 2, 9 + st * 2, (PAL["ice_m"], PAL["ice_h"], PAL["snow"], PAL["snow"]), rim=PAL["cloth_h"])
        for wx in (-8, -4, 0):
            put(im, CX + wx, CY - 2, PAL["gold_h"])
        if st >= 2:
            draw_line(im, CX + 18, CY + 3, CX + 18, CY - 15 - st, PAL["stone_d"])
            draw_dome(im, CX + 18, CY - 16 - st, 7, 5, (PAL["stone_m"], PAL["ivory_h"], PAL["snow"], PAL["snow"]), rim=PAL["cloth_h"])
        if st == 4:
            draw_iso_box(im, CX - 24, CY + 5, 6, 3, 6, (PAL["snow"], PAL["ice_h"]), ICE_L, ICE_R, PAL["ice_d"], 712)
            draw_line(im, CX - 4, CY - 20 - st * 2, CX - 4, CY - 32 - st * 2, PAL["stone_d"])
            draw_banner(im, CX - 3, CY - 32 - st * 2, 8, 4, (PAL["lava_l"], PAL["cloth_h"], PAL["cloth_d"]))
        imgs.append(im)
    out.append(save_landmark(pub / "ice/polar-weather-dome", imgs, make_meta(
        "polar-weather-dome", "极地科考雷达站", "橙色气象舱 → 雷达穹顶 → 极地科考站 → 南极科研大基地",
        "ice", "wonder", W, H, CX, CY, 0.32, "soft",
        ["气象小舱", "雷达穹顶", "极地科考站", "南极科考基地"],
        [{"dx": -4, "dy": -6, "color": "#fff0a0"}], [{"type": "snowfall", "dx": 0, "dy": -16, "span": 46, "count": 10}],
    )))

    # 09. 帝企鹅浮冰大家族（错落阶梯冰山 + 10+ 只精致企鹅与幼崽 + 冰滑梯，告别方冰块！）
    W, H, CX, CY = 156, 122, 78, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 自然冰山台阶而非方盒子
        draw_dome(im, CX - 10, CY + 4, 20 + st * 4, 9 + st * 2, ICE4, rim=PAL["water_m"])
        if st >= 2:
            draw_dome(im, CX + 14, CY + 2, 14 + st * 3, 12 + st * 3, ICE4, rim=PAL["ice_d"])
        if st >= 3:
            draw_crystal(im, CX + 18, CY - 8, 16 + st * 2, 5, ICE4)
        # 精致帝企鹅成群
        spots = [(-16, 1, False), (-8, 2, True), (0, 1, False), (10, -2, False), (18, -1, True), (-22, 4, False), (5, 3, True), (-2, -4, False)]
        for px, py, baby in spots[: st * 2]:
            draw_penguin(im, CX + px, CY + py, baby=baby)
        imgs.append(im)
    out.append(save_landmark(pub / "ice/penguin-iceberg-rookery", imgs, make_meta(
        "penguin-iceberg-rookery", "帝企鹅浮冰栖息崖", "浮冰双企鹅 → 冰阶企鹅群 → 帝企鹅冰山 → 极地企鹅大家族",
        "ice", "nature", W, H, CX, CY, 0.36, "none",
        ["浮冰企鹅", "冰阶企鹅群", "帝企鹅山", "企鹅大家族"],
        None, [{"type": "snowfall", "dx": 0, "dy": -14, "span": 48, "count": 10}],
    )))

    # 10. 圣诞暖光北欧尖顶教堂（v3 补齐极地积雪坡裙与冷蓝底光融合，消除深棕直底硬压白雪！）
    W, H, CX, CY = 176, 146, 88, 114
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_biome_foundation_skirt(im, "ice", CX - 4, CY + 6, rx=22 + st * 4, ry=10 + st * 2, thickness=4, seed=730 + st, lava_fissures=False)
        draw_iso_box(im, CX - 4, CY + 2, 15 + st * 2, 7 + st, 12 + st, WOOD_TOP, WOOD_L, WOOD_R, PAL["obs_d"], 731)
        draw_gable_roof(im, CX - 4, CY - 8 - st, 18 + st * 2, 9 + st, 9 + st, PAL["snow"], PAL["ice_l"], PAL["cloth_h"], upturn=True)
        for wx in (-10, -4, 2):
            for wy in range(5):
                put(im, CX + wx, CY - 2 - wy, PAL["gold_h"] if wy < 4 else PAL["snow"])
                put(im, CX + wx + 1, CY - 2 - wy, PAL["gold_l"] if wy < 3 else PAL["gold_h"])
        put(im, CX - 4, CY - 8, PAL["leaf_h"])
        put(im, CX - 5, CY - 8, PAL["cloth_h"])
        put(im, CX - 3, CY - 8, PAL["cloth_h"])
        put(im, CX - 4, CY - 9, PAL["gold_h"])
        for lx in range(-18, 12, 4):
            put(im, CX + lx, CY - 7 - st, [PAL["cloth_h"], PAL["gold_h"], PAL["neon_g"]][(lx // 4) % 3])
        if st >= 2:
            # 二层严密下压嵌入一层屋脊 (CY - 11 - st)，彻底零缝隙！
            draw_iso_box(im, CX - 4, CY - 11 - st, 10 + st, 5, 11 + st, WOOD_TOP, WOOD_L, WOOD_R, PAL["obs_d"], 732)
            draw_gable_roof(im, CX - 4, CY - 20 - st * 2, 13 + st, 6, 9 + st, PAL["wood_d"], PAL["obs_d"], PAL["snow"], upturn=True)
            put(im, CX - 4, CY - 16 - st, PAL["gold_h"])
            put(im, CX - 4, CY - 17 - st, PAL["snow"])
        if st >= 3:
            draw_gable_roof(im, CX - 4, CY - 27 - st * 3, 7, 4, 12, PAL["wood_m"], PAL["obs_d"], PAL["gold_h"], upturn=True)
            for dy in range(5):
                put(im, CX - 4, CY - 39 - st * 3 - dy, PAL["gold_h"])
            put(im, CX - 6, CY - 42 - st * 3, PAL["gold_h"])
            put(im, CX - 2, CY - 42 - st * 3, PAL["gold_h"])
            # 广域随机散布圣诞树与雪松
            tx, ty = CX + 34, CY + 10
            draw_snow_pine(im, tx, ty, 22 if st == 4 else 17)
            put(im, tx, ty - (24 if st == 4 else 19), PAL["gold_h"])
            put(im, tx, ty - (25 if st == 4 else 20), PAL["snow"])
            for ox, oy, oc in ((-3, -6, PAL["cloth_h"]), (3, -7, PAL["gold_h"]), (-2, -12, PAL["tech_h"]), (2, -14, PAL["cloth_h"]), (0, -9, PAL["gold_h"])):
                put(im, tx + ox, ty + oy, oc)
        if st == 4:
            for px, py, ph in ((-48, -4, 18), (-34, 18, 15), (46, -10, 16), (-18, -22, 14)):
                draw_snow_pine(im, CX + px, CY + py, ph)
            draw_brazier(im, CX - 16, CY + 10, lit=True)
            draw_brazier(im, CX + 10, CY + 10, lit=True)
        add_biome_bottom_underglow(im, "ice", strength=0.35)
        imgs.append(im)
    out.append(save_landmark(pub / "ice/nordic-stave-chapel", imgs, make_meta(
        "nordic-stave-chapel", "圣诞暖光北欧教堂", "木礼拜堂 → 暖灯雪堂 → 圣诞松教堂 → 圣诞暖光北欧圣堂",
        "ice", "wonder", W, H, CX, CY, 0.4, "none",
        ["木礼拜堂", "暖灯雪堂", "圣诞松堂", "圣诞北欧堂"],
        [{"dx": -4, "dy": -4, "color": "#ffdc76"}, {"dx": 34, "dy": -14, "color": "#fff0a0"}, {"dx": -16, "dy": 6, "color": "#efc247"}],
        [{"type": "snowfall", "dx": 0, "dy": -26, "span": 58, "count": 14}],
    )))

    # 11. 哈尔滨冰雪大世界冰雕城堡广场（v3 重做：恢宏多塔尖晶莹冰雕城堡 + 内部品红/冰青/琥珀炫彩透光灯效 + 冰雕凯旋拱门与冰阶梯！）
    W, H, CX, CY = 180, 148, 90, 102
    GL_XD = (34, 82, 152, 255)
    GL_D = (56, 126, 206, 255)
    GL_M = (104, 186, 246, 255)
    GL_L = (182, 236, 255, 255)
    GL_HI = (246, 253, 255, 255)
    HB_TOP = (GL_HI, GL_L)
    HB_L = (GL_L, GL_M)
    HB_R = (GL_M, GL_D)
    LED_PINK = (255, 138, 224, 255)
    LED_CYAN = (122, 250, 255, 255)
    LED_GOLD = (255, 226, 118, 255)

    def draw_ice_spire(img: Image.Image, sx: int, by: int, w: int, h: int, led_col: tuple[int, int, int, int]) -> None:
        # 哈尔滨冰雪大世界标志性哥特冰塔尖（晶莹冰棱切面 + 塔身透出炫彩 LED 内光！）
        for dz in range(h):
            t = dz / max(1, h - 1)
            hw = max(0, int(round(w * (1.0 - t * 0.92))))
            for dx in range(-hw, hw + 1):
                if dx == 0 and dz > 2:
                    c = GL_HI
                elif t < 0.45 and abs(dx) <= max(1, hw // 2) and dz % 2 == 0:
                    c = led_col
                elif dx < 0:
                    c = GL_L
                else:
                    c = GL_D if dx >= hw - 1 else GL_M
                put(img, sx + dx, by - dz, c)
        put(img, sx, by - h, GL_HI)
        put(img, sx, by - h - 1, led_col)

    def draw_ice_arch_door(img: Image.Image, ax: int, by: int, rw: int, rh: int, led_col: tuple[int, int, int, int]) -> None:
        # 真正有 3D 纵深凹陷的立体冰雕拱窗洞（外冰棱框高光 -> 内凹深蓝冰壁厚度 -> 最深处炫彩柔光核！）
        for dy in range(rh):
            for dx in range(-rw, rw + 1):
                if dy > rh - rw and (dx * dx + (dy - (rh - rw)) ** 2 > rw * rw):
                    continue
                if abs(dx) == rw or dy == rh - 1:
                    c = GL_HI if dx <= 0 else GL_D  # 外框冰棱立体边
                elif dx == -rw + 1 or dy == rh - 2:
                    c = GL_XD                       # 左侧与顶部深凹阴影厚度！
                elif dy <= 1:
                    c = GL_L                        # 底部冰窗台反光
                else:
                    # 窗洞深处柔和透出的霓虹彩灯（边缘微暗、中心发光）
                    c = GL_HI if (abs(dx) <= 1 and dy == rh // 2) else led_col
                put(img, ax + dx, by - dy, c)

    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 底部极地碎冰雪坡裙边 + 炫彩发光冰砖广场基台（消除方底硬压冰原感！）
        prx, pry = 18 + st * 9, 8 + st * 4
        draw_biome_foundation_skirt(im, "ice", CX, CY + 10, rx=prx + 11, ry=pry + 5, thickness=4, seed=740 + st, lava_fissures=False)
        draw_iso_box(im, CX, CY + 6, prx, pry, 4, HB_TOP, HB_L, HB_R, GL_XD, 740 + st)
        if st == 1:
            # S1：冰雕凯旋拱门小牌楼
            draw_iso_box(im, CX, CY + 2, 12, 6, 14, HB_TOP, HB_L, HB_R, GL_XD, 741)
            draw_ice_arch_door(im, CX, CY + 4, 4, 9, LED_CYAN)
            draw_ice_spire(im, CX, CY - 12, 7, 14, LED_PINK)
        elif st == 2:
            # S2：双塔冰雕城堡大门 + 冰阶梯
            draw_iso_box(im, CX, CY + 2, 18, 9, 16, HB_TOP, HB_L, HB_R, GL_XD, 742)
            draw_ice_arch_door(im, CX, CY + 5, 5, 11, LED_GOLD)
            draw_ice_spire(im, CX - 14, CY - 14, 6, 16, LED_CYAN)
            draw_ice_spire(im, CX + 14, CY - 14, 6, 16, LED_PINK)
            draw_ice_spire(im, CX, CY - 14, 8, 20, LED_GOLD)
        elif st == 3:
            # S3：三层阶梯冰雕宫殿 + 炫彩透光拱窗 + 三尖塔
            draw_iso_box(im, CX, CY + 2, 26, 13, 18, HB_TOP, HB_L, HB_R, GL_XD, 743)
            draw_iso_box(im, CX, CY - 16, 16, 8, 14, HB_TOP, HB_L, HB_R, GL_XD, 744)
            draw_ice_arch_door(im, CX, CY + 6, 6, 12, LED_PINK)
            for wx, lc in ((-14, LED_CYAN), (14, LED_GOLD), (-7, LED_GOLD), (7, LED_CYAN)):
                draw_ice_arch_door(im, CX + wx, CY - 2 if abs(wx) > 10 else CY - 16, 2, 6, lc)
            draw_ice_spire(im, CX - 20, CY - 16, 7, 18, LED_CYAN)
            draw_ice_spire(im, CX + 20, CY - 16, 7, 18, LED_PINK)
            draw_ice_spire(im, CX, CY - 30, 10, 24, LED_GOLD)
        else:
            # S4：哈尔滨冰雪大世界巨型主冰雕城堡！（五塔尖晶莹冰宫 + 炫彩品红/冰青/琥珀内光拱廊 + 冰雕阶梯 + 霓虹冰灯柱！）
            # 左右对称展翼冰雕长廊与侧塔
            draw_iso_box(im, CX - 30, CY + 4, 12, 6, 22, HB_TOP, HB_L, HB_R, GL_XD, 745)
            draw_ice_arch_door(im, CX - 30, CY + 6, 3, 9, LED_CYAN)
            draw_ice_spire(im, CX - 30, CY - 18, 7, 20, LED_CYAN)

            draw_iso_box(im, CX + 30, CY + 4, 12, 6, 22, HB_TOP, HB_L, HB_R, GL_XD, 746)
            draw_ice_arch_door(im, CX + 30, CY + 6, 3, 9, LED_PINK)
            draw_ice_spire(im, CX + 30, CY - 18, 7, 20, LED_PINK)

            # 中央恢宏双层冰雕主堡 + 高耸主哥特冰尖塔！
            draw_iso_box(im, CX, CY + 2, 24, 12, 22, HB_TOP, HB_L, HB_R, GL_XD, 747)
            draw_ice_arch_door(im, CX, CY + 8, 7, 14, LED_GOLD)
            draw_ice_arch_door(im, CX - 14, CY + 4, 3, 8, LED_PINK)
            draw_ice_arch_door(im, CX + 14, CY + 4, 3, 8, LED_CYAN)

            draw_iso_box(im, CX, CY - 20, 15, 8, 16, HB_TOP, HB_L, HB_R, GL_XD, 748)
            draw_ice_arch_door(im, CX - 6, CY - 18, 2, 7, LED_CYAN)
            draw_ice_arch_door(im, CX + 6, CY - 18, 2, 7, LED_PINK)
            draw_ice_arch_door(im, CX, CY - 16, 3, 9, LED_GOLD)
            # 主塔尖与双副塔尖
            draw_ice_spire(im, CX - 13, CY - 34, 5, 16, LED_PINK)
            draw_ice_spire(im, CX + 13, CY - 34, 5, 16, LED_CYAN)
            draw_ice_spire(im, CX, CY - 36, 9, 26, LED_GOLD)

            # 城堡正前方晶莹冰阶梯与炫彩迎宾冰灯柱
            for si in range(4):
                draw_iso_box(im, CX, CY + 12 + si * 2, 10 + si * 2, 3, 2, HB_TOP, HB_L, HB_R, GL_XD, 750 + si)
            for lx, ly, lc in ((-44, 6, LED_PINK), (44, 6, LED_CYAN), (-24, 18, LED_GOLD), (24, 18, LED_PINK)):
                for dz in range(12):
                    put(im, CX + lx, CY + ly - dz, GL_HI if dz > 9 else GL_M)
                    put(im, CX + lx + 1, CY + ly - dz, GL_L if dz > 9 else GL_D)
                put(im, CX + lx, CY + ly - 12, lc)
                put(im, CX + lx + 1, CY + ly - 12, GL_HI)
        add_biome_bottom_underglow(im, "ice", strength=0.34)
        imgs.append(im)
    out.append(save_landmark(pub / "ice/ice-sculpture-carousel", imgs, make_meta(
        "ice-sculpture-carousel", "极地冰雪大世界冰雕宫", "冰雕拱门 → 双塔冰门 → 三塔冰宫 → 哈尔滨冰雪大世界冰雕城堡",
        "ice", "wonder", W, H, CX, CY, 0.36, "none",
        ["冰雕拱门", "双塔冰门", "三塔冰宫", "冰雪大世界城堡"],
        [{"dx": 0, "dy": -32, "color": "#ffe278"}, {"dx": -30, "dy": -14, "color": "#7afaff"}, {"dx": 30, "dy": -14, "color": "#ff8ae0"}],
        [{"type": "aurora_ribbon", "dx": 0, "dy": -62, "span": 62, "intensity": 1.3}, {"type": "snowfall", "dx": 0, "dy": -36, "span": 64, "count": 12}],
    )))

    # 12. 雪橇犬极地木驿站（木屋+暖窗+完整雪橇车+列队哈士奇犬队+雪松）
    W, H, CX, CY = 148, 120, 74, 92
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX - 12, CY + 1, 11 + st, 6, 9 + st, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 751)
        draw_gable_roof(im, CX - 12, CY - 8 - st, 13 + st, 7, 8, PAL["snow"], PAL["ice_l"], PAL["cloth_h"])
        for wx in (-15, -9):
            put(im, CX + wx, CY - 3, PAL["gold_h"])
        # 木雪橇 + 牵引绳 + 哈士奇犬队
        if st >= 2:
            draw_line(im, CX + 4, CY + 6, CX + 14, CY + 6, PAL["wood_d"])
            draw_iso_box(im, CX + 9, CY + 5, 5, 2, 3, (PAL["cloth_h"], PAL["cloth_m"]), WOOD_L, WOOD_R, PAL["wood_d"], 752)
        for k in range(st):
            dx = CX + 18 + k * 7
            dy = CY + 6 - k
            put(im, dx, dy, PAL["stone_d"])
            put(im, dx + 1, dy, PAL["snow"])
            put(im, dx + 2, dy - 1, PAL["stone_d"])  # 竖起狗耳
            put(im, dx - 1, dy - 1, PAL["snow"])     # 卷尾巴
        if st >= 3:
            draw_snow_pine(im, CX - 30, CY - 2, 16)
        imgs.append(im)
    out.append(save_landmark(pub / "ice/husky-sled-outpost", imgs, make_meta(
        "husky-sled-outpost", "雪橇犬极地木驿站", "雪原犬棚 → 雪橇木屋 → 哈士奇犬队 → 极地雪原邮差大驿站",
        "ice", "sanctuary", W, H, CX, CY, 0.34, "soft",
        ["雪原犬棚", "雪橇木屋", "哈士奇队", "极地邮差驿"],
        [{"dx": -12, "dy": -4, "color": "#fff0a0"}], [{"type": "chimney_smoke", "dx": -8, "dy": -20, "seed": 3}],
    )))

    # 13. 凝固百尺蓝冰瀑断崖（自然阶梯锯齿冰崖 + 垂挂冰柱 + 蓝白冰瀑 + 冰潭 + 雪松，彻底告别大方块！）
    W, H, CX, CY = 152, 134, 76, 104
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 底部蓝冰水潭
        draw_pool(im, CX, CY + 5, 20 + st * 5, 7 + st * 2, (PAL["water_d"], PAL["water_m"], PAL["tech_h"], PAL["snow"]), PAL["ice_h"], PAL["ice_d"])
        # 自然叠层锯齿冰岩断崖（左高右错落，不是矩形盒子！）
        ch = 18 + st * 10
        draw_dome(im, CX - 10, CY + 1, 16 + st * 3, ch, (PAL["stone_d"], PAL["stone_m"], PAL["ice_l"], PAL["snow"]))
        draw_dome(im, CX + 14, CY + 3, 12 + st * 2, int(ch * 0.72), (PAL["stone_d"], PAL["stone_m"], PAL["ice_m"], PAL["snow"]))
        # 崖面飞泻而下的多层凝固蓝冰瀑 + 垂挂晶莹冰凌柱
        bw = 5 + st * 2
        for dx in range(-bw, bw + 1):
            col_h = ch - 3 - abs(dx) // 2
            for dy in range(max(4, col_h)):
                c = PAL["snow"] if (dx + dy) % 5 == 0 else (PAL["tech_h"] if dx <= 0 else PAL["water_h"])
                put(im, CX - 2 + dx, CY + 2 - dy, c)
        if st >= 3:
            draw_snow_pine(im, CX - 28, CY + 4, 15)
            draw_snow_pine(im, CX + 27, CY + 5, 14)
        imgs.append(im)
    out.append(save_landmark(pub / "ice/frozen-waterfall-cliff", imgs, make_meta(
        "frozen-waterfall-cliff", "凝固百尺蓝冰瀑", "结冰溪崖 → 蓝冰小瀑 → 双崖巨瀑 → 凝固百尺极光大冰瀑",
        "ice", "nature", W, H, CX, CY, 0.34, "soft",
        ["结冰溪崖", "蓝冰小瀑", "双崖巨瀑", "百尺大冰瀑"],
        [{"dx": -2, "dy": -36, "color": "#dcfdff"}], [{"type": "snowfall", "dx": 0, "dy": -24, "span": 46, "count": 10}],
    )))

    # 14. 芬兰玻璃穹顶极光酒店（木栈道连接多座暖光玻璃球屋 + 雪松）
    W, H, CX, CY = 152, 120, 76, 92
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        domes = [(0, 2, 11 + st)]
        if st >= 2:
            domes.append((-24, 6, 9))
        if st >= 3:
            domes.append((24, 5, 9))
        if st == 4:
            domes.append((0, -13, 10))
            draw_snow_pine(im, CX - 36, CY + 2, 14)
            draw_snow_pine(im, CX + 36, CY + 2, 14)
        for dx, dy, r in domes:
            draw_dome(im, CX + dx, CY + dy, r, r - 1, (PAL["water_m"], PAL["water_h"], PAL["tech_h"], PAL["snow"]), rim=PAL["wood_m"])
            # 玻璃球内暖黄色灯光床铺
            for lx in range(-3, 4):
                put(im, CX + dx + lx, CY + dy - 2, PAL["gold_h"] if abs(lx) <= 1 else PAL["gold_l"])
                put(im, CX + dx + lx, CY + dy - 3, PAL["snow"] if lx == 0 else PAL["gold_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "ice/aurora-glass-igloo-hotel", imgs, make_meta(
        "aurora-glass-igloo-hotel", "极光玻璃穹顶酒店", "单间玻璃屋 → 双穹顶屋 → 三座观星屋 → 芬兰极光玻璃度假村",
        "ice", "sanctuary", W, H, CX, CY, 0.36, "soft",
        ["单间玻璃屋", "双穹顶屋", "三座观星屋", "极光度假村"],
        [{"dx": 0, "dy": -2, "color": "#fff0a0"}], [{"type": "aurora_ribbon", "dx": 0, "dy": -38, "span": 44}],
    )))

    # 15. 雪原木风车锯木坊（宽叶片帆布风车 + 堆叠雪顶原木堆 + 雪松）
    W, H, CX, CY = 144, 128, 72, 98
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX - 4, CY + 2, 11 + st, 6, 13 + st * 4, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 771)
        draw_gable_roof(im, CX - 4, CY - 11 - st * 4, 13 + st, 7, 8, PAL["snow"], PAL["ice_l"], PAL["snow"])
        put(im, CX - 4, CY - 4, PAL["gold_h"])
        if st >= 2:
            # 宽帆布风车大翼
            fy = CY - 13 - st * 4
            L = 11 + st * 2
            for d in (-1, 1):
                for t in range(-L, L + 1):
                    px, py = CX - 4 + t, fy + t * d
                    put(im, px, py, PAL["wood_h"])
                    put(im, px + 1, py, PAL["snow"])
                    put(im, px + 2, py, PAL["ice_h"])
        if st >= 3:
            # 旁边堆叠的雪顶原木垛
            for k in range(3):
                draw_iso_box(im, CX + 18, CY + 5 - k * 3, 7, 3, 3, (PAL["snow"], PAL["wood_h"]), WOOD_L, WOOD_R, PAL["wood_d"], 772 + k)
        imgs.append(im)
    out.append(save_landmark(pub / "ice/snow-windmill-sawmill", imgs, make_meta(
        "snow-windmill-sawmill", "雪原风车锯木坊", "原木木棚 → 雪顶风车 → 寒风锯木坊 → 极北雪原林场风车",
        "ice", "sanctuary", W, H, CX, CY, 0.32, "soft",
        ["原木木棚", "雪顶风车", "寒风锯木", "极北风车坊"],
        [{"dx": -4, "dy": -6, "color": "#fff0a0"}], [{"type": "snowfall", "dx": 0, "dy": -16, "span": 42, "count": 9}],
    )))

    # 16. 冰岛蓝冰水晶溶洞（透亮冰穹 + 发光冰笋 + 洞口蓝冰湖）
    W, H, CX, CY = 148, 122, 74, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_dome(im, CX, CY + 2, 17 + st * 5, 14 + st * 4, ICE4, rim=PAL["water_m"])
        draw_dome(im, CX, CY + 2, 10 + st * 2, 10 + st * 2, (PAL["star_d"], PAL["water_d"], PAL["water_m"], PAL["tech_h"]))
        draw_pool(im, CX, CY + 7, 14 + st * 3, 5, (PAL["water_m"], PAL["water_h"], PAL["tech_h"], PAL["snow"]))
        if st >= 2:
            draw_crystal(im, CX - 5, CY + 2, 10 + st, 3, (PAL["water_h"], PAL["tech_h"], PAL["snow"], PAL["snow"]))
            draw_crystal(im, CX + 6, CY + 2, 9 + st, 2, (PAL["water_h"], PAL["tech_h"], PAL["snow"], PAL["snow"]))
        if st == 4:
            draw_crystal(im, CX - 24, CY + 5, 12, 3, ICE4)
            draw_crystal(im, CX + 25, CY + 5, 12, 3, ICE4)
        imgs.append(im)
    out.append(save_landmark(pub / "ice/crystal-ice-cave-arch", imgs, make_meta(
        "crystal-ice-cave-arch", "蓝冰溶洞冰笋窟", "冰崖浅洞 → 幽蓝冰窟 → 发光冰笋洞 → 冰岛蓝冰水晶溶洞",
        "ice", "nature", W, H, CX, CY, 0.34, "soft",
        ["冰崖浅洞", "幽蓝冰窟", "发光冰笋", "蓝冰水晶洞"],
        [{"dx": 0, "dy": -6, "color": "#76ecff"}], None,
    )))
    return out


# ============================================================================
# ✨ 液态星光（starlight）新增 12 套（凑齐 16 套满编）
# ============================================================================
def build_starlight_extra(pub: Path) -> list[dict]:
    out: list[dict] = []

    # 05. 银河星弦扬琴竖琴光门（v3：去掉僵硬厚方底座，改为轻盈贴合液态星光水面的浅星光涟漪弧基座！）
    W, H, CX, CY = 156, 138, 78, 106
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        span = 14 + st * 6
        h_left = 26 + st * 11
        h_right = 10 + st * 4
        # 轻薄贴地星光圆弧涟漪基座（绝不再是突兀厚方砖！）
        draw_pool(im, CX, CY + 2, span + 6, 7, (PAL["star_d"], PAL["star_m"], PAL["star_l"], PAL["tech_h"]), PAL["tech_h"], PAL["star_d"])
        draw_iso_box(im, CX - span, CY + 1, 4, 2, h_left, (PAL["star_p"], PAL["gold_h"]), STAR_L, STAR_R, PAL["star_d"], 801)
        draw_crystal(im, CX - span, CY + 1 - h_left, 10, 3, (PAL["tech_h"], PAL["gold_h"], PAL["snow"], PAL["snow"]))
        draw_iso_box(im, CX + span, CY + 2, 4, 2, h_right, (PAL["star_p"], PAL["gold_h"]), STAR_L, STAR_R, PAL["star_d"], 802)
        draw_crystal(im, CX + span, CY + 2 - h_right, 7, 2, (PAL["shroom_h"], PAL["tech_h"], PAL["snow"], PAL["snow"]))
        for s in range(-span, span + 1):
            u = (s + span) / max(1, 2 * span)
            ny = CY - int(round(h_left * (1 - u) ** 1.35 + h_right * (u ** 0.85) + math.sin(u * math.pi * 2) * 4))
            put(im, CX + s, ny, PAL["snow"] if s % 4 == 0 else PAL["gold_h"])
            put(im, CX + s, ny + 1, PAL["star_p"])
            put(im, CX + s, ny + 2, PAL["star_m"])
            if s % 3 == 0 and abs(s) < span - 2:
                c = [PAL["tech_h"], PAL["snow"], PAL["shroom_h"], PAL["gold_h"]][(s // 3) % 4]
                draw_line(im, CX + s, CY + 1, CX + s, ny + 2, c)
                if st >= 3 and s % 6 == 0:
                    put(im, CX + s, (CY + ny) // 2, PAL["snow"])
        imgs.append(im)
    out.append(save_landmark(pub / "starlight/constellation-harp-arch", imgs, make_meta(
        "constellation-harp-arch", "星弦扬琴竖琴门", "星弦小琴 → 曲颈星琴 → 雕花扬琴 → 银河奏鸣星弦竖琴门",
        "starlight", "wonder", W, H, CX, CY, 0.34, "none",
        ["星弦小琴", "曲颈星琴", "雕花扬琴", "星弦竖琴门"],
        [{"dx": -14, "dy": -44, "color": "#dcfdff"}], [{"type": "aurora_ribbon", "dx": 0, "dy": -58, "span": 42, "intensity": 1.4}],
    )))

    # 06. 《饥荒》月岛荧光花与星云大莲（真正4阶月光作物演化！）
    W, H, CX, CY = 152, 124, 76, 96
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        if st == 1:
            draw_lunar_flower(im, CX, CY + 2, 1)
        elif st == 2:
            draw_lunar_flower(im, CX - 14, CY + 3, 2)
            draw_lunar_flower(im, CX + 14, CY + 2, 2)
        else:
            # 3-4 阶：月光荧光花簇拥盛开的星云大莲台！
            draw_lunar_flower(im, CX - 26, CY + 5, 2)
            draw_lunar_flower(im, CX + 26, CY + 5, 2)
            petals = 6 + st * 2
            rx = 12 + st * 4
            for k in range(petals):
                ang = (k / petals) * math.pi * 2
                px = CX + int(round(math.cos(ang) * rx))
                py = CY + int(round(math.sin(ang) * (rx * 0.45)))
                draw_crystal(im, px, py, 10 + st * 3, 4, (PAL["star_m"], PAL["shroom_h"], PAL["tech_h"], PAL["snow"]))
            draw_dome(im, CX, CY - 2, 8 + st, 7 + st, (PAL["gold_m"], PAL["gold_h"], PAL["snow"], PAL["snow"]))
        imgs.append(im)
    out.append(save_landmark(pub / "starlight/nebula-crystal-lotus", imgs, make_meta(
        "nebula-crystal-lotus", "月岛荧光花星云莲", "月光花芽 → 双生荧光花 → 紫晶星莲 → 荧光花海星云大莲台",
        "starlight", "nature", W, H, CX, CY, 0.34, "none",
        ["月光花芽", "双生荧光花", "紫晶星莲", "荧光星云莲"],
        [{"dx": 0, "dy": -10, "color": "#fff0a0", "isBeacon": True}], None,
    )))

    # 07. 深邃星光倒流沙漏塔（v2 重调色：彻底去掉突兀黄色！改用午夜蓝银星框 + 幽紫深蓝星尘流沙 + 莹白星点，与液态星光完美融合！）
    W, H, CX, CY = 140, 138, 70, 108
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        h = 22 + st * 10
        w = 11 + st * 2
        # 午夜蓝银星石上下雕花座盘
        draw_iso_box(im, CX, CY + 2, w + 4, 6, 4, STAR_TOP, STAR_L, STAR_R, PAL["obs_d"], 811)
        draw_iso_box(im, CX, CY - h, w + 4, 6, 4, STAR_TOP, STAR_L, STAR_R, PAL["obs_d"], 812)
        for sx in (-w - 1, w + 1):
            draw_line(im, CX + sx, CY - 2, CX + sx, CY - h, PAL["star_p"])
            draw_line(im, CX + sx + 1, CY - 2, CX + sx + 1, CY - h, PAL["star_m"])
        for dy in range(h):
            t = abs(dy - h / 2) / max(1, h / 2)
            hw = max(2, int(round(w * t)))
            for dx in range(-hw, hw + 1):
                if abs(dx) == hw:
                    c = PAL["snow"] if dx < 0 else PAL["tech_h"]
                elif dx == 0 and dy < h * 0.36:
                    c = PAL["tech_h"]
                elif dy < h * 0.36:
                    # 下半部汇聚的深邃紫蓝星尘沙堆（缀满微光星屑！）
                    c = PAL["tech_h"] if (dx * 5 + dy * 7) % 11 == 0 else (PAL["shroom_h"] if dy > h * 0.25 else PAL["star_m"])
                elif dy > h * 0.72:
                    c = PAL["shroom_m"] if (dx + dy) % 3 == 0 else PAL["star_d"]
                else:
                    c = PAL["star_d"] if (dx + dy) % 4 == 0 else PAL["obs_d"]
                put(im, CX + dx, CY - 2 - dy, c)
        imgs.append(im)
    out.append(save_landmark(pub / "starlight/astral-hourglass-tower", imgs, make_meta(
        "astral-hourglass-tower", "星尘聚沙巨沙漏", "星尘小漏 → 银框沙漏 → 宙光沙漏塔 → 逆转时空星尘巨漏",
        "starlight", "wonder", W, H, CX, CY, 0.32, "none",
        ["星尘小漏", "银框沙漏", "宙光沙漏", "时空巨沙漏"],
        [{"dx": 0, "dy": -32, "color": "#76ecff"}], [{"type": "hourglass_drips", "dx": 0, "dy": -36, "height": 22}],
    )))

    # 08. 黄金星盘日晷大理石广场（多层刻度星盘 + 三角镂空金晷针 + 四向星灯）
    W, H, CX, CY = 152, 122, 76, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        rx, ry = 18 + st * 8, 9 + st * 4
        draw_pool(im, CX, CY + 2, rx, ry, (PAL["star_d"], PAL["star_m"], PAL["star_l"], PAL["gold_h"]), PAL["gold_h"], PAL["star_d"])
        # 镂空三角日晷针
        gx, gy = CX + 14 + st * 4, CY - 16 - st * 5
        draw_line(im, CX - 4, CY + 2, gx, gy, PAL["gold_h"])
        draw_line(im, CX + 6, CY + 2, gx, gy, PAL["gold_m"])
        draw_line(im, CX, CY + 2, gx, gy, PAL["snow"])
        if st >= 3:
            for k in range(4):
                ang = (k / 4) * math.pi * 2 + 0.4
                draw_crystal(im, CX + int(round(math.cos(ang) * rx)), CY + 2 + int(round(math.sin(ang) * ry)), 8 + st, 2, GOLD4)
        imgs.append(im)
    out.append(save_landmark(pub / "starlight/celestial-sundial-plaza", imgs, make_meta(
        "celestial-sundial-plaza", "黄金星盘日晷广场", "星盘石刻 → 黄金晷针 → 四柱日晷 → 宇宙星历大理石广场",
        "starlight", "wonder", W, H, CX, CY, 0.36, "none",
        ["星盘石刻", "黄金晷针", "四柱日晷", "星历大广场"],
        [{"dx": 22, "dy": -26, "color": "#fff0a0"}], None,
    )))

    # 09. 银河星轨列车站（v4 哈利波特9¾站台风：收齐过长的空轨道，加回维多利亚红砖拱窗候车室 + 复古大挂钟 + 跨轨铁艺玻璃拱棚！）
    W, H, CX, CY = 184, 146, 92, 106
    BRICK_TOP = ((188, 104, 86, 255), (164, 84, 68, 255))
    BRICK_L = ((166, 84, 70, 255), (140, 66, 56, 255))
    BRICK_R = ((132, 60, 52, 255), (104, 46, 42, 255))
    SLATE_L = (PAL["star_l"], PAL["star_m"])
    SLATE_R = (PAL["star_m"], PAL["star_d"])
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 1. 收齐长度的 2:1 等距斜轴 (slope = -0.5) 精致星光双轨（告别空荡伸出去的尾巴！）
        span = 26 + st * 6
        plat_span = 16 + st * 5
        # 2. 先画后方维多利亚复古候车室（《哈利·波特》霍格莫德/9¾站台灵魂建筑！）
        if st >= 2:
            hx, hy = CX - 18, CY - 8
            hw = 14 + st * 2
            hd = 7 + st
            hh = 14 + st * 3
            draw_iso_box(im, hx, hy, hw, hd, hh, BRICK_TOP, BRICK_L, BRICK_R, PAL["obs_d"], 821)
            draw_gable_roof(im, hx, hy - hh, hw + 2, hd + 2, 10 + st, PAL["star_l"], PAL["star_d"], PAL["gold_h"])
            # 砖砌暖烟囱
            if st >= 3:
                draw_iso_box(im, hx - hw // 2, hy - hh - 4, 3, 2, 10, BRICK_TOP, BRICK_L, BRICK_R, PAL["obs_d"], 823)
            # 候车室右侧面对站台的暖黄拱形玻璃窗与候车大门
            for wi in range(2 if st == 2 else 3):
                wx = hx + 2 + wi * 5
                wy = hy + hd - 3 - wi * 2
                for dy in range(6):
                    for dx in range(3):
                        if dy == 5 and dx != 1:
                            continue
                        put(im, wx + dx, wy - dy, PAL["snow"] if dy == 3 else PAL["gold_h"])
            # 候车室正面发光复古站台大挂钟！
            if st >= 3:
                clk_x, clk_y = hx + 2, hy - hh - 3
                for dy in range(-3, 4):
                    for dx in range(-3, 4):
                        d2 = dx * dx + dy * dy
                        if d2 <= 9:
                            c = PAL["gold_h"] if d2 >= 5 else PAL["snow"]
                            put(im, clk_x + dx, clk_y + dy, c)
                put(im, clk_x, clk_y, PAL["obs_d"])
                put(im, clk_x + 1, clk_y, PAL["obs_d"])
                put(im, clk_x, clk_y - 1, PAL["obs_d"])

        # 3. 铺设等距石板站台面（与铁轨 100% 平行贴合）
        if st >= 2:
            for s in range(-plat_span, plat_span + 1):
                py_back = CY + 2 - int(round(s * 0.5))
                for k in range(8):
                    put(im, CX + s - 4 - k, py_back - k // 2, PAL["ivory_m"] if k == 0 else PAL["stone_l"])
                for dy in range(4):
                    put(im, CX + s - 4, py_back + dy, PAL["stone_d"])

        # 4. 铺设紧贴站台前方的 2:1 星光双轨与木枕
        for s in range(-span, span + 1):
            ty = CY + 10 - int(round(s * 0.5))
            if s % 6 == 0:
                draw_line(im, CX + s - 3, ty - 1, CX + s + 7, ty + 4, PAL["wood_d"])
                draw_line(im, CX + s - 2, ty - 1, CX + s + 7, ty + 3, PAL["wood_m"])
            put(im, CX + s, ty, PAL["snow"] if s % 4 == 0 else PAL["tech_h"])
            put(im, CX + s, ty + 1, PAL["star_l"])
            put(im, CX + s + 4, ty + 2, PAL["snow"] if s % 4 == 0 else PAL["tech_h"])
            put(im, CX + s + 4, ty + 3, PAL["star_l"])

        # 5. 跨架铁轨正上方的维多利亚铁艺玻璃拱顶雨棚（S3–S4）
        if st >= 3:
            canopy_span = plat_span - 2
            for s in range(-canopy_span + 2, canopy_span - 1, 10):
                base_y = CY + 10 - int(round(s * 0.5))
                for dy in range(18 + st * 2):
                    put(im, CX + s - 6, base_y - 4 - dy, PAL["obs_d"])
                    put(im, CX + s + 10, base_y + 4 - dy, PAL["star_m"])
                for a in range(-8, 10):
                    u = a / 9.0
                    ay = base_y - 20 - st * 2 + int(round(a * 0.48)) - int(round((1 - u * u) * 8))
                    put(im, CX + s + a + 1, ay, PAL["snow"])
                    put(im, CX + s + a + 1, ay + 1, PAL["tech_h"])
            # 拱顶金脊与玻璃透光带
            for s in range(-canopy_span + 2, canopy_span - 1):
                ridge_y = CY - 21 - st * 2 - int(round(s * 0.5))
                put(im, CX + s + 1, ridge_y, PAL["gold_h"] if s % 4 == 0 else PAL["snow"])
                if s % 2 == 0:
                    put(im, CX + s - 3, ridge_y + 3, PAL["water_p"])
                    put(im, CX + s + 5, ridge_y + 5, PAL["tech_h"])

        # 6. 站台两端复古暖光汽灯（《哈利·波特》站台氛围点睛！）
        if st >= 2:
            for lx in (-plat_span + 2, plat_span - 2):
                ly = CY + 1 - int(round(lx * 0.5))
                for dy in range(10):
                    put(im, CX + lx - 6, ly - dy, PAL["obs_d"])
                put(im, CX + lx - 6, ly - 10, PAL["gold_h"])
                put(im, CX + lx - 6, ly - 11, PAL["snow"])
                put(im, CX + lx - 5, ly - 10, PAL["gold_h"])
                put(im, CX + lx - 7, ly - 10, PAL["gold_h"])

        imgs.append(im)
    out.append(save_landmark(pub / "starlight/comet-rail-station", imgs, make_meta(
        "comet-rail-station", "银河星轨列车站", "星光双轨 → 复古候车站 → 钟楼拱棚站 → 魔法银河9¾列车站",
        "starlight", "sanctuary", W, H, CX, CY, 0.42, "none",
        ["星光双轨", "复古候车站", "钟楼拱棚站", "魔法银河车站"],
        [
            {"dx": -16, "dy": -16, "color": "#ffdf88"},
            {"dx": -22, "dy": -2, "color": "#fff0a0"},
            {"dx": 18, "dy": -20, "color": "#fff0a0"},
        ],
        [{"type": "aurora_ribbon", "dx": 0, "dy": -48, "span": 46, "intensity": 1.2}],
    )))

    # 10. 阿卡西悬书星海大图书馆（多层拱窗星塔+金穹顶+环绕翻开的发光金书！）
    W, H, CX, CY = 144, 134, 72, 104
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX, CY + 2, 14 + st * 2, 7 + st, 12 + st * 3, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], 831)
        # 暖黄拱形高窗
        for wx in (-6, 0, 6):
            for wy in range(4):
                put(im, CX + wx, CY - 3 - wy, PAL["gold_h"] if wy < 3 else PAL["snow"])
        if st >= 2:
            draw_iso_box(im, CX, CY - 10 - st * 3, 9 + st, 5, 10 + st * 2, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], 832)
            draw_dome(im, CX, CY - 20 - st * 5, 10 + st, 8 + st, (PAL["star_m"], PAL["star_l"], PAL["gold_m"], PAL["gold_h"]), finial=PAL["snow"])
        # 环绕悬浮翻开的金色魔法书（V字展开页）
        for k in range(st * 2):
            ang = (k / max(1, st * 2)) * math.pi * 2
            bx = CX + int(round(math.cos(ang) * (22 + st * 3)))
            by = CY - 22 - st * 3 + int(round(math.sin(ang) * 9))
            put(im, bx - 2, by, PAL["gold_h"])
            put(im, bx - 1, by + 1, PAL["snow"])
            put(im, bx, by + 1, PAL["gold_m"])
            put(im, bx + 1, by + 1, PAL["snow"])
            put(im, bx + 2, by, PAL["gold_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "starlight/floating-library-archive", imgs, make_meta(
        "floating-library-archive", "悬书星海图书馆", "星书石台 → 秘典书塔 → 悬书书库 → 阿卡西星海大图书馆",
        "starlight", "wonder", W, H, CX, CY, 0.32, "none",
        ["星书石台", "秘典书塔", "悬书书库", "星海图书馆"],
        [{"dx": 0, "dy": -38, "color": "#fff0a0"}], None,
    )))

    # 11. 七彩极光分光棱镜巨碑（金框水晶棱镜 + 射入白光分光出七彩光谱！）
    W, H, CX, CY = 144, 134, 72, 104
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX, CY + 2, 11 + st * 2, 6, 3, GOLD4[2:4], GOLD4[1:3], GOLD4[0:2], PAL["star_d"], 839)
        draw_crystal(im, CX, CY - 1, 20 + st * 12, 6 + st, (PAL["shroom_h"], PAL["tech_h"], PAL["gold_h"], PAL["snow"]))
        if st >= 2:
            draw_line(im, CX - 30, CY - 20, CX, CY - 34, PAL["snow"])
            draw_line(im, CX, CY - 34, CX + 32, CY - 18, PAL["cloth_h"])
            draw_line(im, CX, CY - 34, CX + 32, CY - 22, PAL["gold_h"])
            draw_line(im, CX, CY - 34, CX + 32, CY - 26, PAL["neon_g"])
            draw_line(im, CX, CY - 34, CX + 32, CY - 30, PAL["tech_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "starlight/aurora-prism-obelisk", imgs, make_meta(
        "aurora-prism-obelisk", "七彩极光棱镜碑", "星棱小晶 → 折射晶柱 → 七彩棱镜 → 银河分光极光巨碑",
        "starlight", "nature", W, H, CX, CY, 0.3, "none",
        ["星棱小晶", "折射晶柱", "七彩棱镜", "分光极光碑"],
        [{"dx": 0, "dy": -62, "color": "#dcfdff", "isBeacon": True}], [{"type": "aurora_ribbon", "dx": 0, "dy": -58, "span": 40}],
    )))

    # 12. 广寒玉兔望月星池亭（映月星池 + 飞檐重亭 + 大金满月 + 亭前白玉兔）
    W, H, CX, CY = 148, 128, 74, 98
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX, CY + 5, 18 + st * 5, 7 + st * 2, (PAL["star_d"], PAL["star_m"], PAL["tech_m"], PAL["gold_h"]))
        if st >= 3:
            # 亭后硕大圆润的金满月
            draw_dome(im, CX, CY - 28 - st * 2, 11 + st, 11 + st, (PAL["gold_m"], PAL["gold_l"], PAL["gold_h"], PAL["snow"]))
        draw_iso_box(im, CX, CY - 1, 9 + st, 5, 9 + st * 2, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], 841)
        draw_gable_roof(im, CX, CY - 10 - st * 2, 14 + st * 2, 7, 8, PAL["gold_h"], PAL["gold_m"], PAL["snow"], upturn=True)
        # 池边发光白玉兔
        put(im, CX + 16, CY + 4, PAL["snow"])
        put(im, CX + 17, CY + 4, PAL["snow"])
        put(im, CX + 16, CY + 2, PAL["snow"])  # 长兔耳
        put(im, CX + 17, CY + 2, PAL["sakura_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "starlight/moon-rabbit-lantern-pavilion", imgs, make_meta(
        "moon-rabbit-lantern-pavilion", "广寒玉兔望月亭", "映月星池 → 琉璃小亭 → 玉兔望月亭 → 广寒金月飞檐圣亭",
        "starlight", "sanctuary", W, H, CX, CY, 0.34, "none",
        ["映月星池", "琉璃小亭", "玉兔望月", "广寒望月亭"],
        [{"dx": 0, "dy": -36, "color": "#fff0a0", "isBeacon": True}], None,
    )))

    # 13. 《饥荒》月岛石果丛与紫晶陨石洞（月岛银蓝石果丛 + 裂开紫晶陨石巨洞！）
    W, H, CX, CY = 152, 124, 76, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_dome(im, CX, CY + 2, 15 + st * 5, 13 + st * 4, (PAL["obs_d"], PAL["star_d"], PAL["stone_m"], PAL["stone_l"]))
        draw_dome(im, CX, CY + 2, 9 + st * 3, 9 + st * 2, (PAL["shroom_d"], PAL["shroom_m"], PAL["shroom_h"], PAL["tech_h"]))
        if st >= 2:
            draw_crystal(im, CX - 5, CY + 1, 10 + st, 3, (PAL["shroom_m"], PAL["shroom_h"], PAL["tech_h"], PAL["snow"]))
            draw_crystal(im, CX + 6, CY + 1, 9 + st, 3, (PAL["shroom_m"], PAL["shroom_h"], PAL["tech_h"], PAL["snow"]))
        # 洞周生长《饥荒》月岛石果灌木丛（银蓝叶+发光圆石果）
        for bx, by in [(-24, 6), (25, 5), (-18, -5), (20, -4)][:st]:
            draw_canopy(im, CX + bx, CY + by - 3, 7, 5, (PAL["star_d"], PAL["water_m"], PAL["ice_l"], PAL["tech_h"], PAL["snow"]), 845 + bx)
            put(im, CX + bx - 2, CY + by - 4, PAL["snow"])
            put(im, CX + bx + 2, CY + by - 3, PAL["gold_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "starlight/meteor-crater-geode", imgs, make_meta(
        "meteor-crater-geode", "月岛石果紫晶陨洞", "天外陨石 → 裂壳石果 → 紫晶晶洞 → 月岛石果紫晶巨洞",
        "starlight", "nature", W, H, CX, CY, 0.34, "none",
        ["天外陨石", "裂壳石果", "紫晶晶洞", "石果紫晶洞"],
        [{"dx": 0, "dy": -4, "color": "#d498f8"}], None,
    )))

    # 14. 星光阶梯大水池涌泉（v3 补齐深蓝星晶岩礁裙边，彻底消除亮白圆盘硬盖深蓝星海的扁盘感！）
    W, H, CX, CY = 184, 142, 92, 100
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        pool_rx = 24 + st * 9
        pool_ry = 10 + st * 4
        # 先铺深蓝星晶有机岩礁裙边，再把发光星水大池嵌入岩台内部！
        draw_biome_foundation_skirt(im, "starlight", CX, CY + 9, rx=pool_rx + 12, ry=pool_ry + 5, thickness=4, seed=850 + st, lava_fissures=False)
        # 立体池壁围边
        for dy in range(5):
            draw_pool(im, CX, CY + 6 - dy, pool_rx + 2, pool_ry + 1, (PAL["star_d"], PAL["star_m"], PAL["star_l"], PAL["star_h"]))
        # 池内满满一池波光粼粼的液态星光水！
        draw_pool(im, CX, CY + 1, pool_rx - 2, pool_ry - 2, (PAL["star_m"], PAL["water_l"], PAL["tech_h"], PAL["snow"]), PAL["star_l"], PAL["star_d"])
        # 水池中央优雅阶梯涌泉塔 + 晶莹星水弧线自顶层层层倾泻入大池！
        for tier in range(st):
            rx = 18 - tier * 4
            draw_iso_box(im, CX, CY + 1 - tier * 8, rx, max(4, rx // 2), 5, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], 850 + tier)
            draw_pool(im, CX, CY - 4 - tier * 8, max(5, rx - 3), max(2, rx // 2 - 2), (PAL["water_l"], PAL["tech_m"], PAL["tech_h"], PAL["snow"]))
            if tier > 0:
                for side in (-1, 1):
                    for d in range(8):
                        put(im, CX + side * (rx + d // 3), CY - 3 - tier * 8 + d, PAL["snow"] if d % 2 == 0 else PAL["tech_h"])
        if st >= 2:
            draw_crystal(im, CX, CY - 4 - (st - 1) * 8, 13, 3, (PAL["tech_m"], PAL["tech_h"], PAL["snow"], PAL["snow"]))
        if st == 4:
            for ang in (30, 150, 210, 330):
                rad = math.radians(ang)
                px = CX + int(round(math.cos(rad) * pool_rx))
                py = CY + 2 + int(round(math.sin(rad) * pool_ry))
                draw_crystal(im, px, py, 9, 2, (PAL["star_h"], PAL["tech_h"], PAL["snow"], PAL["snow"]))
        add_biome_bottom_underglow(im, "starlight", strength=0.38)
        imgs.append(im)
    out.append(save_landmark(pub / "starlight/starlight-mirror-fountain", imgs, make_meta(
        "starlight-mirror-fountain", "星海巨池阶梯涌泉", "单层星池 → 双阶银池 → 三阶光池 → 超大星海满水涌泉池",
        "starlight", "wonder", W, H, CX, CY, 0.42, "none",
        ["单层星池", "双阶银池", "三阶光池", "星海大涌泉"],
        [{"dx": 0, "dy": -30, "color": "#dcfdff"}],
        [{"type": "fountain_cascade", "dx": 0, "dy": -26, "rx": 24, "height": 26}, {"type": "waterfall_spray", "dx": 0, "dy": -26, "height": 26, "width": 5}],
    )))

    # 15. 十二星宫浮空罗盘阵（双层金环+中央悬浮水晶球+12星柱）
    W, H, CX, CY = 156, 122, 78, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        rx, ry = 18 + st * 9, 9 + st * 4
        draw_pool(im, CX, CY + 2, rx, ry, (PAL["star_d"], PAL["star_m"], PAL["star_l"], PAL["tech_m"]), PAL["gold_h"], PAL["star_d"])
        for k in range(st * 3):
            ang = (k / max(1, st * 3)) * math.pi * 2
            draw_crystal(im, CX + int(round(math.cos(ang) * rx)), CY + 2 + int(round(math.sin(ang) * ry)), 8 + st * 2, 2, GOLD4)
        # 中央星图仪指针与悬浮星核
        draw_dome(im, CX, CY - 4 - st * 2, 5 + st, 5 + st, (PAL["tech_m"], PAL["tech_h"], PAL["gold_h"], PAL["snow"]))
        imgs.append(im)
    out.append(save_landmark(pub / "starlight/zodiac-stone-compass", imgs, make_meta(
        "zodiac-stone-compass", "十二星宫罗盘阵", "星宫石环 → 双环罗盘 → 黄金星柱 → 十二星宫巨型星盘阵",
        "starlight", "wonder", W, H, CX, CY, 0.36, "none",
        ["星宫石环", "双环罗盘", "黄金星柱", "十二星盘阵"],
        [{"dx": 0, "dy": -8, "color": "#fff0a0"}], None,
    )))

    # 16. 巨型星光摩天轮（v3：彻底去掉下方小房子与厚重方底座！轻盈 A 字银蓝支架直立星海，轮缘点缀点点星光 + 60fps 实时转动星舱动效！）
    W, H, CX, CY = 156, 152, 78, 118
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        r = 14 + st * 8
        hub_y = CY - 14 - st * 9
        # 轻盈优雅的 A 字形双侧斜撑银蓝支架直落星光水面（无多余方底座与小房子！）
        for side in (-1, 1):
            draw_line(im, CX + side * (12 + st * 3), CY + 2, CX, hub_y, PAL["star_h"])
            draw_line(im, CX + side * (13 + st * 3), CY + 2, CX + side, hub_y, PAL["star_d"])
        # 摩天轮发光内外双轮圈 + 轮缘垂挂点点微光星辰
        for deg in range(0, 360, 3):
            rad = math.radians(deg)
            px = CX + int(round(math.cos(rad) * r))
            py = hub_y + int(round(math.sin(rad) * r))
            put(im, px, py, PAL["snow"] if deg % 15 == 0 else PAL["tech_h"])
            put(im, CX + int(round(math.cos(rad) * (r - 2))), hub_y + int(round(math.sin(rad) * (r - 2))), PAL["star_h"])
            if st >= 3 and deg % 30 == 0:
                put(im, px, py + 2, PAL["gold_h"])
                put(im, px, py + 3, PAL["snow"])
        # 中心闪耀轮轴星核（辐条与彩舱由 60fps rotating_ferris_wheel 实时转动渲染！）
        draw_dome(im, CX, hub_y + 2, 4, 4, (PAL["star_m"], PAL["tech_h"], PAL["gold_h"], PAL["snow"]))
        imgs.append(im)
    out.append(save_landmark(pub / "starlight/dreamcatcher-star-loom", imgs, make_meta(
        "dreamcatcher-star-loom", "银河巨型星光摩天轮", "星轮支架 → 观星小轮 → 彩舱摩天轮 → 实时转动银河摩天轮",
        "starlight", "wonder", W, H, CX, CY, 0.34, "none",
        ["星轮支架", "观星小轮", "彩舱摩天轮", "银河摩天轮"],
        [{"dx": 0, "dy": -50, "color": "#76ecff"}],
        [
            {"type": "rotating_ferris_wheel", "dx": 0, "dy": -50, "r": 46, "spokes": 10},
            {"type": "aurora_ribbon", "dx": 0, "dy": -96, "span": 46, "intensity": 1.4},
        ],
    )))
    return out


def build_fantasy_expand(pub: Path) -> list[dict]:
    return build_lava_extra(pub) + build_swamp_extra(pub) + build_ice_extra(pub) + build_starlight_extra(pub)
