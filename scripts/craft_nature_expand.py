"""
灵屿 · 自然三大地貌（land 陆地 / coast 滨海 / water 纯水域）高精多部件 36 套独创奇观与作物（每地貌补齐至 16 套满编）
严格调研并融入《星布谷地》（露卡圣果树、桃花百合花房、苏式锦鲤园）、《饥荒》（巨型南瓜王瓜田、海难菠萝提基吧、牛海带大森林、帽贝海龟泻湖）、
《星露谷》（向日葵风车、薰衣草蜂巢庄园）等真实作物 4 阶段生物生长弧线（破土幼苗 → 抽枝含苞 → 盛放挂果 → 巨型作物王+生态伴生）！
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

WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])
IVORY_TOP = (PAL["ivory_h"], PAL["ivory_m"])
IVORY_L = (PAL["ivory_m"], PAL["ivory_d"])
IVORY_R = (PAL["ivory_d"], PAL["stone_m"])
STONE_TOP = (PAL["stone_h"], PAL["stone_l"])
STONE_L = (PAL["stone_l"], PAL["stone_m"])
STONE_R = (PAL["stone_m"], PAL["stone_d"])
RED_TOP = (PAL["cloth_h"], PAL["cloth_m"])
RED_L = (PAL["cloth_m"], PAL["cloth_d"])
RED_R = (PAL["cloth_d"], PAL["obs_l"])
LEAF5 = (PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_h"], PAL["leaf_p"])
SAKURA5 = (PAL["sakura_d"], PAL["sakura_m"], PAL["sakura_h"], PAL["sakura_p"], PAL["snow"])
AUTUMN5 = (PAL["lava_d"], PAL["cloth_m"], PAL["lava_l"], PAL["gold_l"], PAL["gold_h"])
WATER4 = (PAL["water_d"], PAL["water_m"], PAL["water_l"], PAL["water_h"])
GOLD4 = (PAL["gold_d"], PAL["gold_m"], PAL["gold_l"], PAL["gold_h"])
CORAL4 = (PAL["cloth_d"], PAL["cloth_m"], PAL["cloth_h"], PAL["sakura_h"])


def draw_palm(img: Image.Image, cx: int, by: int, lean: int = 1, h: int = 15) -> None:
    tx, ty = cx, by
    for i in range(h):
        t = i / max(1, h)
        tx = cx + int(round(lean * t * t * 6))
        ty = by - i
        put(img, tx, ty, PAL["wood_m"] if i % 2 == 0 else PAL["wood_d"])
        put(img, tx - 1, ty, PAL["wood_l"])
    for fx, fy in [(-8, -2), (-6, 2), (-4, -5), (0, -6), (4, -5), (8, -2), (6, 2), (-3, 4), (3, 4)]:
        steps = max(abs(fx), abs(fy))
        for s in range(1, steps + 1):
            u = s / steps
            put(img, tx + int(round(fx * u)), ty + int(round(fy * u + u * u * 1.9)), PAL["leaf_h"] if fy < 0 else PAL["leaf_l"])


def draw_sunflower(img: Image.Image, sx: int, sy: int, stem_h: int = 12, head_r: int = 4) -> None:
    # 清晰高辨识度大脸向日葵（翠绿直茎+对生绿叶+放射状金黄花瓣+深褐花盘！）
    for dy in range(stem_h):
        put(img, sx, sy - dy, PAL["leaf_m"])
        if dy == stem_h // 2:
            put(img, sx - 2, sy - dy, PAL["leaf_h"])
            put(img, sx - 1, sy - dy, PAL["leaf_l"])
            put(img, sx + 1, sy - dy - 1, PAL["leaf_l"])
            put(img, sx + 2, sy - dy - 1, PAL["leaf_h"])
    cy = sy - stem_h
    for deg in range(0, 360, 30):
        rad = math.radians(deg)
        for r in range(max(1, head_r - 1), head_r + 2):
            put(img, sx + int(round(math.cos(rad) * r)), cy + int(round(math.sin(rad) * r)), PAL["gold_h"] if r > head_r - 1 else PAL["gold_l"])
    core_r = max(1, head_r - 2)
    for dy in range(-core_r, core_r + 1):
        for dx in range(-core_r, core_r + 1):
            if dx * dx + dy * dy <= core_r * core_r + 1:
                put(img, sx + dx, cy + dy, PAL["wood_d"] if (dx + dy) % 2 == 0 else PAL["wood_m"])


def draw_pumpkin(img: Image.Image, px: int, py: int, rx: int = 5, ry: int = 4) -> None:
    # 饱满带竖棱的立体橙金南瓜 + 弯曲绿瓜蒂！
    for dy in range(-ry, ry // 2 + 1):
        for dx in range(-rx, rx + 1):
            d = math.hypot(dx / max(1, rx), dy / max(1, ry))
            if d <= 1.0:
                rib = (abs(dx) % max(2, rx // 2) == 0)
                c = PAL["lava_d"] if rib else (PAL["gold_h"] if dx < -rx // 3 else (PAL["lava_l"] if dx < rx // 3 else PAL["lava_m"]))
                put(img, px + dx, py + dy, c)
    # 弯曲翠绿瓜蒂
    put(img, px, py - ry - 1, PAL["leaf_d"])
    put(img, px, py - ry - 2, PAL["leaf_m"])
    put(img, px + 1, py - ry - 2, PAL["leaf_h"])


def draw_windmill_blades(img: Image.Image, cx: int, cy: int, arm: int = 13, angle_deg: float = 45.0) -> None:
    """原生像素风车 4 翼（支持任意旋转角度，无静态残影！）"""
    for k in range(4):
        rad = math.radians(angle_deg + k * 90.0)
        ca, sa = math.cos(rad), math.sin(rad)
        nx, ny = -sa, ca
        # 粗木主梁 + 帆布翼格
        for s in range(2, arm + 1):
            px = cx + ca * s
            py = cy + sa * s
            put(img, int(round(px)), int(round(py)), PAL["wood_d"])
            if s >= 4:
                sail_w = 4 if arm >= 18 else 3
                for w_i in range(1, sail_w + 1):
                    c = PAL["ivory_h"] if (s % 4 != 0 and w_i < sail_w) else PAL["ivory_m"]
                    put(img, int(round(px + nx * w_i)), int(round(py + ny * w_i)), c)
    put(img, cx, cy, PAL["gold_h"])


def draw_pineapple(img: Image.Image, px: int, py: int, r: int = 4) -> None:
    # 热带金黄菱格菠萝 + 锯齿绿冠叶
    for dy in range(-r, r // 2 + 1):
        for dx in range(-r + 1, r):
            if math.hypot(dx / max(1, r - 0.5), dy / max(1, r)) <= 1.0:
                c = PAL["gold_m"] if (dx + dy) % 2 == 0 else PAL["gold_h"]
                put(img, px + dx, py + dy, c)
    for lx, ly in ((-3, -2), (-1, -4), (0, -5), (1, -4), (3, -2)):
        draw_line(img, px, py - r, px + lx, py - r + ly, PAL["leaf_h"] if ly < -2 else PAL["leaf_m"])


def make_meta(
    lid: str,
    name: str,
    subtitle: str,
    medium: str,
    category: str,
    W: int,
    H: int,
    CX: int,
    CY: int,
    fp: float,
    shadow: str,
    stage_labels: list[str],
    s4_glows: list[dict] | None = None,
    s4_fx: list[dict] | None = None,
    s4_frames: list[str] | None = None,
    s4_fps: int | None = None,
) -> dict:
    base_url = f"/assets/landmarks/{medium}/{lid}"
    mins = [0.0, 0.28, 0.58, 0.82]
    stages = []
    for idx in range(4):
        st: dict = {"stage": idx + 1, "label": stage_labels[idx], "minRichness": mins[idx], "src": f"{base_url}/stage_{idx + 1}.png"}
        if idx == 3 and s4_glows:
            st["glows"] = s4_glows
        if idx == 3 and s4_fx:
            st["animFx"] = s4_fx
        if idx == 3 and s4_frames:
            st["frames"] = s4_frames
            st["fps"] = s4_fps or 4
        stages.append(st)
    return {
        "id": lid,
        "name": name,
        "subtitle": subtitle,
        "theme": medium,
        "medium": medium,
        "category": category,
        "logicalWidth": W,
        "logicalHeight": H,
        "anchorX": CX,
        "anchorY": CY,
        "footprintRadius": fp,
        "groundShadow": shadow,
        "stages": stages,
    }


# ============================================================================
# 🌿 陆地（land）新增 12 套（真实作物 4 阶生长 + 《星布谷地》/《饥荒》/《星露谷》）
# ============================================================================
def build_land_extra(pub: Path) -> list[dict]:
    out: list[dict] = []

    # 05. 巨型向日葵风车谷仓（v2 重做：向日葵散落菱形铺满整个山谷，大小错落、不整齐呆板，风车与谷仓掩映在金黄花海里！）
    W, H, CX, CY = 180, 144, 90, 108
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s1, CX, CY + 2, 22, 9, PAL["wood_m"], PAL["wood_d"])
    for ox, oy in ((-14, 2), (-4, -3), (8, 1), (-7, 6), (12, 5), (2, 8)):
        for dy in range(5):
            put(s1, CX + ox, CY + oy - dy, PAL["leaf_h"] if dy >= 3 else PAL["leaf_m"])
        put(s1, CX + ox - 1, CY + oy - 4, PAL["leaf_p"])
        put(s1, CX + ox + 1, CY + oy - 4, PAL["leaf_h"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for ox, oy, sh in ((-32, 3, 10), (-18, -8, 12), (-6, 5, 13), (12, -6, 11), (26, 2, 12), (4, 14, 10), (-20, 11, 11)):
        draw_sunflower(s2, CX + ox, CY + oy, stem_h=sh, head_r=3)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 后排菱形散落向日葵花海
    back_flowers = [(-50, 2, 11, 3), (-34, -10, 13, 4), (-16, -18, 12, 3), (18, -16, 13, 4), (38, -8, 12, 3), (54, 1, 11, 3), (-42, -3, 12, 3), (28, -2, 14, 4)]
    for ox, oy, sh, hr in back_flowers:
        draw_sunflower(s3, CX + ox, CY + oy, stem_h=sh, head_r=hr)
    # 掩映花海的乡村白墙风车
    draw_iso_box(s3, CX - 4, CY - 2, 11, 5, 22, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 201)
    draw_dome(s3, CX - 4, CY - 24, 10, 7, (PAL["cloth_d"], PAL["cloth_m"], PAL["cloth_h"], PAL["ivory_h"]))
    draw_windmill_blades(s3, CX - 4, CY - 19, 15)
    # 前排散落菱形向日葵
    for ox, oy, sh, hr in ((-36, 11, 12, 4), (-18, 18, 11, 3), (8, 16, 13, 4), (32, 12, 12, 4), (-4, 24, 10, 3)):
        draw_sunflower(s3, CX + ox, CY + oy, stem_h=sh, head_r=hr)

    back_s4 = [
        (-62, 4, 10, 3), (-48, -6, 12, 4), (-34, -15, 13, 4), (-14, -22, 11, 3), (12, -20, 13, 4),
        (34, -14, 12, 3), (52, -4, 11, 3), (64, 5, 10, 3), (-54, 12, 12, 3), (-24, -8, 15, 4),
        (20, -9, 13, 4), (44, 4, 12, 4),
    ]
    front_s4 = [
        (-48, 17, 11, 3), (-26, 22, 12, 4), (-10, 15, 13, 4), (4, 24, 11, 4),
        (18, 20, 12, 3), (38, 16, 11, 3), (54, 12, 10, 3), (-16, 28, 10, 3), (10, 29, 10, 3),
    ]
    def _build_sunflower_s4(blade_angle: float) -> Image.Image:
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for ox, oy, sh, hr in back_s4:
            draw_sunflower(im, CX + ox, CY + oy, stem_h=sh, head_r=hr)
        draw_iso_box(im, CX - 6, CY - 2, 15, 7, 32, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 201)
        draw_dome(im, CX - 6, CY - 33, 13, 9, (PAL["cloth_d"], PAL["cloth_m"], PAL["cloth_h"], PAL["ivory_h"]), rim=PAL["wood_d"])
        draw_windmill_blades(im, CX - 6, CY - 26, 22, angle_deg=blade_angle)
        draw_iso_box(im, CX + 28, CY + 5, 11, 5, 12, RED_TOP, RED_L, RED_R, PAL["wood_d"], 202)
        draw_gable_roof(im, CX + 28, CY - 6, 13, 6, 8, PAL["wood_h"], PAL["wood_d"], PAL["ivory_h"])
        put(im, CX + 28, CY - 1, PAL["gold_h"])
        draw_sunflower(im, CX - 32, CY + 8, stem_h=27, head_r=7)
        for ox, oy, sh, hr in front_s4:
            draw_sunflower(im, CX + ox, CY + oy, stem_h=sh, head_r=hr)
        return im

    s4_frames_imgs = [_build_sunflower_s4(45.0 + i * 22.5) for i in range(4)]
    s4 = s4_frames_imgs[0]
    swf_base = "/assets/landmarks/land/sunflower-windmill-farm"
    out.append(save_landmark(
        pub / "land/sunflower-windmill-farm",
        [s1, s2, s3, s4],
        make_meta(
            "sunflower-windmill-farm", "向日葵风车谷仓", "破土葵芽 → 散落葵丛 → 满谷葵海风车 → 向日葵王风车谷仓",
            "land", "nature", W, H, CX, CY, 0.4, "none",
            ["破土葵芽", "散落葵丛", "葵海风车", "向日葵谷仓"],
            [{"dx": 24, "dy": -1, "color": "#fff0a0"}], [{"type": "chimney_smoke", "dx": 28, "dy": -13, "seed": 2}],
            s4_frames=[f"{swf_base}/stage_4_f{i}.png" for i in range(4)],
            s4_fps=4,
        ),
        extra_frames={f"stage_4_f{i}.png": s4_frames_imgs[i] for i in range(4)},
    ))

    # 06. 精细巨树屋（v3 大幅向外扩张：180×158 舒展庞大树冠 + 双层环树露台 + 绳索吊桥 + 丰富细节！）
    W, H, CX, CY = 180, 158, 90, 122
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for dy in range(12):
        for dx in (-1, 0, 1):
            put(s1, CX + dx, CY - dy, PAL["wood_l"] if dx <= 0 else PAL["wood_d"])
    draw_canopy(s1, CX, CY - 14, 10, 6, LEAF5, 31)
    put(s1, CX, CY - 15, PAL["gold_h"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for dy in range(22):
        hw = 4 if dy < 6 else 2
        for dx in range(-hw, hw + 1):
            put(s2, CX + dx, CY - dy, PAL["wood_l"] if dx <= 0 else PAL["wood_d"])
    draw_canopy(s2, CX, CY - 26, 20, 11, LEAF5, 32)
    draw_iso_box(s2, CX + 10, CY - 18, 7, 4, 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 211)
    for dy in range(18):
        put(s2, CX + 9, CY - dy, PAL["wood_d"])
        put(s2, CX + 12, CY - dy, PAL["wood_d"])
        if dy % 3 == 0:
            put(s2, CX + 10, CY - dy, PAL["wood_h"])
            put(s2, CX + 11, CY - dy, PAL["wood_h"])

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 盘根错节的粗壮榕树干与外展巨枝
    for dy in range(38):
        hw = 7 if dy < 5 else (5 if dy < 14 else 4)
        for dx in range(-hw, hw + 1):
            c = PAL["wood_h"] if dx < -2 else (PAL["wood_m"] if dx <= 1 else PAL["wood_d"])
            if (dy + dx) % 5 == 0 and abs(dx) < hw:
                c = PAL["wood_d"]
            put(s3, CX + dx, CY - dy, c)
    # 粗大横伸主枝托起树屋
    draw_line(s3, CX + 2, CY - 24, CX + 22, CY - 30, PAL["wood_d"])
    draw_line(s3, CX + 2, CY - 23, CX + 22, CY - 29, PAL["wood_m"])
    draw_line(s3, CX - 2, CY - 26, CX - 24, CY - 32, PAL["wood_d"])
    draw_line(s3, CX - 2, CY - 25, CX - 24, CY - 31, PAL["wood_m"])
    # 丰满层次感巨树冠 + 垂丝气根（大尺度向外舒展！）
    draw_canopy(s3, CX, CY - 48, 42, 19, LEAF5, 33)
    draw_canopy(s3, CX - 32, CY - 36, 22, 12, LEAF5, 34)
    draw_canopy(s3, CX + 30, CY - 38, 22, 12, LEAF5, 35)
    draw_willow(s3, CX - 18, CY - 30, 26, 12, 18, PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_h"], 33)
    # 环树宽阔木露台与精致树屋主屋（双坡瓦顶+圆拱暖窗+屋檐吊灯+木护栏）
    draw_iso_box(s3, CX + 14, CY - 26, 14, 7, 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 212)
    draw_iso_box(s3, CX + 14, CY - 28, 11, 6, 11, IVORY_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 213)
    draw_gable_roof(s3, CX + 14, CY - 39, 14, 7, 8, PAL["cloth_h"], PAL["cloth_d"], PAL["gold_h"], upturn=True)
    # 暖黄大玻璃窗与门
    for wy in range(3):
        put(s3, CX + 12, CY - 31 - wy, PAL["gold_h"] if wy < 2 else PAL["snow"])
        put(s3, CX + 13, CY - 31 - wy, PAL["gold_h"])
    put(s3, CX + 18, CY - 32, PAL["gold_h"])
    # 木质攀爬梯
    for dy in range(26):
        put(s3, CX + 14, CY - 1 - dy, PAL["wood_d"])
        put(s3, CX + 18, CY - 1 - dy, PAL["wood_d"])
        if dy % 3 == 0:
            for rx in (15, 16, 17):
                put(s3, CX + rx, CY - 1 - dy, PAL["wood_h"])

    s4 = s3.copy()
    # 4 阶：左侧副树屋瞭望亭 + 弧形木绳索吊桥连通主屋 + 满树发光暖灯笼与花环！
    draw_iso_box(s4, CX - 24, CY - 28, 9, 5, 8, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 214)
    draw_gable_roof(s4, CX - 24, CY - 36, 11, 6, 6, PAL["pine_l"], PAL["pine_d"], PAL["gold_h"])
    put(s4, CX - 24, CY - 31, PAL["gold_h"])
    # 弧形绳索木吊桥（连接左右两座树屋！）
    for bx in range(-15, 4):
        u = (bx + 15) / 19.0
        sag = int(round(math.sin(u * math.pi) * 4))
        put(s4, CX + bx, CY - 26 + sag, PAL["wood_h"])
        put(s4, CX + bx, CY - 25 + sag, PAL["wood_d"])
        put(s4, CX + bx, CY - 29 + sag, PAL["ivory_d"])  # 护栏绳索
        if bx % 4 == 0:
            put(s4, CX + bx, CY - 28 + sag, PAL["wood_m"])
            put(s4, CX + bx, CY - 27 + sag, PAL["wood_m"])
    # 树冠点缀樱花枝与串灯暖光
    draw_canopy(s4, CX - 18, CY - 46, 14, 8, SAKURA5, 36)
    for lx, ly in ((-28, -24), (-8, -22), (26, -26), (4, -48), (-12, -52)):
        put(s4, CX + lx, CY + ly, PAL["gold_h"])
        put(s4, CX + lx, CY + ly + 1, PAL["snow"])
    # 树根花圃与小木秋千
    draw_line(s4, CX - 18, CY - 22, CX - 18, CY - 6, PAL["ivory_d"])
    draw_line(s4, CX - 14, CY - 22, CX - 14, CY - 6, PAL["ivory_d"])
    draw_line(s4, CX - 19, CY - 6, CX - 13, CY - 6, PAL["wood_h"])
    out.append(save_landmark(pub / "land/giant-banyan-treehouse", [s1, s2, s3, s4], make_meta(
        "giant-banyan-treehouse", "森境双屋巨树屋", "古榕幼树 → 木台树梯 → 暖灯主树屋 → 吊桥双屋森境巨树",
        "land", "wonder", W, H, CX, CY, 0.36, "soft",
        ["古榕幼树", "木台树梯", "暖灯主屋", "吊桥双树屋"],
        [{"dx": 13, "dy": -32, "color": "#fff0a0"}, {"dx": -24, "dy": -31, "color": "#fff0a0"}],
        [{"type": "chimney_smoke", "dx": 18, "dy": -46, "seed": 4}],
    )))

    # 07. 江南乌篷船双孔石拱桥（多部件水乡画卷）
    W, H, CX, CY = 152, 118, 76, 90
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX, CY + 4, 22 + st * 9, 9 + st * 3, WATER4, PAL["stone_l"], PAL["stone_d"])
        span = 16 + st * 7
        for s in range(-span, span + 1):
            u = s / max(1, span)
            by = CY - int(round(s * 0.32)) - int(round((1 - u * u) * (7 + st * 3)))
            for dy in range(6):
                put(im, CX + s, by + dy, PAL["ivory_h"] if dy <= 1 else (PAL["stone_l"] if dy < 4 else PAL["stone_d"]))
            if st >= 3 and s % 6 == 0:
                for dy in range(4):
                    put(im, CX + s, by - dy, PAL["ivory_h"])
        if st >= 2:
            draw_iso_box(im, CX + 14, CY + 11, 7, 3, 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 221)
            draw_dome(im, CX + 14, CY + 8, 5, 3, (PAL["obs_d"], PAL["obs_m"], PAL["stone_m"], PAL["stone_l"]))
            put(im, CX + 20, CY + 9, PAL["gold_h"])
        if st >= 3:
            draw_iso_box(im, CX - 28, CY + 8, 9, 5, 11, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 222)
            draw_gable_roof(im, CX - 28, CY - 3, 12, 6, 7, PAL["obs_l"], PAL["obs_d"], PAL["ivory_h"], upturn=True)
            put(im, CX - 28, CY + 3, PAL["gold_h"])
        if st == 4:
            for dy in range(16):
                put(im, CX + 32, CY + 2 - dy, PAL["wood_d"])
            draw_canopy(im, CX + 32, CY - 16, 13, 7, LEAF5, 223)
            draw_willow(im, CX + 32, CY - 10, 12, 6, 14, PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_h"], 223)
        imgs.append(im)
    out.append(save_landmark(pub / "land/ancient-stone-bridge-canal", imgs, make_meta(
        "ancient-stone-bridge-canal", "江南乌篷石拱桥", "溪上石板 → 乌篷石桥 → 枕河白墙屋 → 烟雨垂柳江南水乡",
        "land", "wonder", W, H, CX, CY, 0.34, "none",
        ["溪上石板", "乌篷石桥", "枕河白墙", "烟雨江南"],
        [{"dx": -28, "dy": 3, "color": "#fff0a0"}], [{"type": "swimming_fish", "dx": 0, "dy": 6, "rx": 28, "ry": 9, "count": 5, "color": "#ff8844"}],
    )))

    # 08. 多边形通透植物园玻璃花房（v5 彻底重做：更大更高的宏伟八角玻璃温室，内部棕榈/热带树冠与花床 100% 严格裁切包裹于玻璃穹顶内部，明亮玻璃肋骨与反光面覆盖于树冠前方！）
    W, H, CX, CY = 168, 146, 84, 114
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        rx = [18, 25, 33, 43][st - 1]
        ry = max(8, int(round(rx * 0.44)))
        base_h = [4, 5, 6, 7][st - 1]
        wall_h = [15, 21, 28, 35][st - 1]
        roof_h = [11, 15, 20, 25][st - 1]
        # 八边形前后顶点（严格 2:1 等距比例）
        front_pts = [(-rx, 0), (-rx // 2, ry), (rx // 2, ry), (rx, 0)]
        back_pts = [(-rx, 0), (-rx // 2, -ry), (rx // 2, -ry), (rx, 0)]
        floor_y = CY - base_h
        eave_y = floor_y - wall_h
        top_y = eave_y - roof_h

        def _poly_y(x_rel: float, pts: list[tuple[int, int]]) -> float:
            for idx_p in range(len(pts) - 1):
                x1, y1 = pts[idx_p]
                x2, y2 = pts[idx_p + 1]
                if x1 <= x_rel <= x2:
                    u = (x_rel - x1) / max(1, x2 - x1)
                    return y1 + (y2 - y1) * u
            return 0.0

        def _inside_glass(px: int, py: int) -> bool:
            xr = px - CX
            if abs(xr) > rx - 2:
                return False
            # 底部必须高于石砌基座内沿（严禁任何树叶或树干探出玻璃框外或向下漏出！）
            y_bot = floor_y + _poly_y(xr, front_pts) - 2
            if py > y_bot:
                return False
            # 顶部必须在拱形多边形玻璃穹顶轮廓以内
            if py >= eave_y + _poly_y(xr, back_pts):
                return True
            # 穹顶区（从 eave_y 到 top_y，微拱曲线收拢）
            if py < top_y + 2:
                return False
            t_roof = (eave_y - py) / max(1.0, float(roof_h))
            max_xr = rx * math.cos(min(1.0, max(0.0, t_roof)) * math.pi * 0.48) - 2.0
            return abs(xr) <= max(1.0, max_xr)

        # 1. 干净利落的阶梯式石砌八角基座（带柔和暖白石阶与灰石底座，零悬浮感）
        for step in (0, 1):
            srx = rx + (3 if step == 0 else 0)
            sry = ry + (2 if step == 0 else 0)
            sh = 3 if step == 0 else base_h
            spts = [(-srx, 0), (-srx // 2, sry), (srx // 2, sry), (srx, 0)]
            for dy_s in range(sh):
                for i in range(len(spts) - 1):
                    x1, y1 = spts[i]
                    x2, y2 = spts[i + 1]
                    col = PAL["ivory_h"] if i == 0 else (PAL["ivory_m"] if i == 1 else PAL["stone_m"])
                    if dy_s == 0:
                        col = PAL["stone_d"]
                    draw_line(im, CX + x1, CY + y1 - dy_s, CX + x2, CY + y2 - dy_s, col)
        # 室内深棕泥土与石板温室地板
        for py in range(floor_y - ry, floor_y + ry + 1):
            for px in range(CX - rx + 2, CX + rx - 1):
                xr = px - CX
                if floor_y + _poly_y(xr, back_pts) <= py <= floor_y + _poly_y(xr, front_pts):
                    c = PAL["wood_m"] if (px + py) % 3 != 0 else PAL["wood_d"]
                    if abs(xr) <= 4:
                        c = PAL["stone_l"] if (px + py) % 2 == 0 else PAL["stone_m"]
                    put(im, px, py, c)

        # 2. 后侧玻璃骨架（画在室内植物后方，营造前后纵深透视！）
        for i in range(len(back_pts) - 1):
            x1, y1 = back_pts[i]
            x2, y2 = back_pts[i + 1]
            draw_line(im, CX + x1, eave_y + y1, CX + x2, eave_y + y2, PAL["water_h"])
        for x1, y1 in back_pts[1:-1]:
            draw_line(im, CX + x1, floor_y + y1, CX + x1, eave_y + y1, PAL["water_l"])
            draw_line(im, CX + x1, eave_y + y1, CX, top_y, PAL["water_h"])

        # 3. 浓郁茂盛的室内热带植物群落（画在独立图层并 100% 严格裁切至玻璃穹顶内部空间！）
        interior = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 底层丰满热带灌木与蕨类丛
        draw_canopy(interior, CX, floor_y - wall_h // 3, max(9, int(rx * 0.68)), max(6, wall_h // 3 + 2), LEAF5, 381 + st)
        if st >= 2:
            draw_canopy(interior, CX - rx // 2 + 5, floor_y - 5, max(7, rx // 3 + 2), max(5, wall_h // 4 + 2), LEAF5, 385 + st)
            draw_canopy(interior, CX + rx // 2 - 5, floor_y - 5, max(7, rx // 3 + 2), max(5, wall_h // 4 + 2), LEAF5, 389 + st)
        # 中央挺拔热带大棕榈（高度严格控制在温室穹顶内部）
        palm_h = min(wall_h + roof_h // 2 - 5, 11 + st * 8)
        draw_palm(interior, CX, floor_y - 2, -1, palm_h)
        if st >= 3:
            draw_palm(interior, CX - rx // 3, floor_y, -1, max(10, palm_h - 8))
            draw_palm(interior, CX + rx // 3, floor_y, 1, max(10, palm_h - 9))
            draw_canopy(interior, CX, eave_y - 3, max(10, int(rx * 0.48)), max(6, roof_h // 3 + 1), LEAF5, 393 + st)
        if st == 4:
            # 四阶皇家温室：盛开的热带樱粉兰花树冠 + 多彩室内花圃！
            draw_canopy(interior, CX - 12, floor_y - wall_h // 2 - 2, 12, 7, SAKURA5, 397)
            draw_canopy(interior, CX + 13, floor_y - wall_h // 2, 11, 6, LEAF5, 398)
        # 室内红陶花盆与温室彩花（严格在地板范围内）
        flower_spots = [
            (-26, 2, PAL["sakura_h"]), (-17, 5, PAL["gold_h"]), (-8, 8, PAL["cloth_h"]),
            (0, 9, PAL["sakura_p"]), (9, 8, PAL["gold_h"]), (18, 5, PAL["shroom_h"]),
            (26, 2, PAL["sakura_h"]), (-12, -3, PAL["gold_h"]), (12, -2, PAL["sakura_h"]),
        ]
        for fx, fy, fc in flower_spots:
            if abs(fx) < rx - 5:
                fy_clamped = min(fy, int(ry * 0.65))
                put(interior, CX + fx, floor_y + fy_clamped, PAL["wood_m"])
                put(interior, CX + fx, floor_y + fy_clamped - 1, PAL["leaf_h"])
                put(interior, CX + fx, floor_y + fy_clamped - 2, fc)
                put(interior, CX + fx + 1, floor_y + fy_clamped - 1, PAL["leaf_l"])

        # 严格裁切：仅保留 100% 位于玻璃温室内部的植物像素！
        ipx = interior.load()
        for py in range(top_y, floor_y + ry + 2):
            for px in range(CX - rx, CX + rx + 1):
                if 0 <= px < W and 0 <= py < H:
                    c_in = ipx[px, py]
                    if c_in[3] > 0 and _inside_glass(px, py):
                        put(im, px, py, c_in)

        # 4. 通透玻璃幕墙微光蒙版（覆盖在树冠前方，清晰呈现“树在玻璃罩内”的通透感！）
        glass_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for py in range(top_y + 1, floor_y + ry + 1):
            for px in range(CX - rx + 1, CX + rx):
                if _inside_glass(px, py):
                    # 斜向通透玻璃高光反光带
                    diag = (px - CX) + (py - top_y)
                    if diag % 14 in (0, 1):
                        put(glass_layer, px, py, (242, 252, 255, 118))
                    elif py < eave_y:
                        put(glass_layer, px, py, (206, 242, 255, 48))
                    else:
                        put(glass_layer, px, py, (192, 236, 252, 36))
        im.alpha_composite(glass_layer)

        # 5. 明亮洁白的前景八角玻璃钢骨立柱、横梁与拱形穹顶肋骨（清晰覆盖在植物前方！）
        for i in range(len(front_pts) - 1):
            x1, y1 = front_pts[i]
            x2, y2 = front_pts[i + 1]
            steps = max(1, abs(x2 - x1))
            for s in range(steps + 1):
                u = s / steps
                px = CX + int(round(x1 + (x2 - x1) * u))
                by_e = floor_y + int(round(y1 + (y2 - y1) * u))
                is_corner = (s == 0 or s == steps or (st >= 3 and s == steps // 2))
                for dy in range(wall_h + 1):
                    if is_corner or dy == 0 or dy == wall_h or (st >= 3 and dy == wall_h // 2):
                        c_rib = PAL["snow"] if (i < 2 and (is_corner or dy == wall_h)) else PAL["ivory_h"]
                        put(im, px, by_e - dy, c_rib)
        # 拱形多边形玻璃穹顶主肋骨（微弧上收至顶冠，完美包覆树顶！）
        for x1, y1 in front_pts:
            sx0, sy0 = CX + x1, eave_y + y1
            steps_r = max(12, roof_h * 2)
            for s in range(steps_r + 1):
                t = s / steps_r
                cur_x = CX + int(round(x1 * math.cos(t * math.pi * 0.48)))
                cur_y = int(round(sy0 * (1.0 - t) + top_y * t - math.sin(t * math.pi) * 2.5))
                put(im, cur_x, cur_y, PAL["snow"])
                if abs(x1) == rx // 2:
                    put(im, cur_x + (1 if x1 < 0 else -1), cur_y, PAL["water_p"])
        # 穹顶横向玻璃环带
        for t in (0.36, 0.70):
            ring_scale = math.cos(t * math.pi * 0.48)
            for i in range(len(front_pts) - 1):
                x1, y1 = front_pts[i]
                x2, y2 = front_pts[i + 1]
                ax = CX + int(round(x1 * ring_scale))
                ay = int(round((eave_y + y1) * (1.0 - t) + top_y * t - math.sin(t * math.pi) * 2.5))
                bx = CX + int(round(x2 * ring_scale))
                by_p = int(round((eave_y + y2) * (1.0 - t) + top_y * t - math.sin(t * math.pi) * 2.5))
                draw_line(im, ax, ay, bx, by_p, PAL["water_p"])

        # 6. 四阶专属升级：皇家玻璃拱门玄关 + 顶层玻璃采光小灯亭与金饰尖顶！
        if st == 4:
            # 顶层八角采光小灯亭（紧扣主穹顶顶部，零断层）
            cup_y = top_y + 2
            draw_iso_box(im, CX, cup_y, 8, 4, 8, (PAL["snow"], PAL["water_p"]), (PAL["water_p"], PAL["water_h"]), (PAL["water_h"], PAL["water_l"]), PAL["snow"], 399)
            draw_dome(im, CX, cup_y - 7, 8, 6, (PAL["water_l"], PAL["water_h"], PAL["water_p"], PAL["snow"]), rim=PAL["gold_h"], finial=PAL["gold_h"])
            # 正前方玻璃拱门门廊 + 阶梯石阶 + 两侧暖光门灯
            gx, gy = CX, floor_y + ry + 3
            draw_iso_box(im, gx, gy + 3, 10, 5, 3, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 401)
            for dx_g in range(-7, 8):
                for dz_g in range(13):
                    if dz_g > 9 and abs(dx_g) > 5:
                        continue
                    is_frame = (abs(dx_g) >= 6 or dz_g == 0 or dz_g == 12 or dx_g == 0)
                    c_g = PAL["snow"] if is_frame else (PAL["gold_h"] if (dz_g in (5, 6) and abs(dx_g) <= 3) else PAL["water_p"])
                    put(im, gx + dx_g, gy - dz_g, c_g)
            draw_dome(im, gx, gy - 12, 8, 5, (PAL["water_l"], PAL["water_h"], PAL["water_p"], PAL["snow"]), rim=PAL["snow"])
            for lx in (-12, 12):
                draw_line(im, gx + lx, gy + 1, gx + lx, gy - 6, PAL["stone_d"])
                put(im, gx + lx, gy - 7, PAL["gold_h"])
                put(im, gx + lx, gy - 8, PAL["snow"])
        else:
            put(im, CX, top_y - 1, PAL["gold_h"])
            put(im, CX, top_y - 2, PAL["snow"])
        imgs.append(im)
    out.append(save_landmark(pub / "land/botanical-glass-dome", imgs, make_meta(
        "botanical-glass-dome", "多边形植物园玻璃花房", "六角花罩 → 多边形花房 → 棕榈植物园 → 皇家八角玻璃植物园",
        "land", "wonder", W, H, CX, CY, 0.38, "none",
        ["六角花罩", "多边花房", "棕榈花房", "八角植物园"],
        [{"dx": 0, "dy": -22, "color": "#fff0a0"}, {"dx": -12, "dy": 6, "color": "#ffe89a"}, {"dx": 12, "dy": 6, "color": "#ffe89a"}],
        [{"type": "fireflies", "dx": 0, "dy": -24, "rx": 34, "ry": 16, "count": 8, "color": "#fff4b0"}],
    )))

    # 09. 红枫露天温泉旅馆
    W, H, CX, CY = 144, 122, 72, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX + 10, CY + 5, 12 + st * 4, 6 + st * 2, WATER4, PAL["stone_l"], PAL["stone_d"])
        if st >= 2:
            for dy in range(16):
                put(im, CX - 24, CY - dy, PAL["wood_d"])
                put(im, CX - 23, CY - dy, PAL["wood_m"])
            draw_canopy(im, CX - 24, CY - 18, 13 + st * 2, 8 + st, AUTUMN5, 51)
        if st >= 3:
            draw_iso_box(im, CX - 10, CY - 4, 12, 6, 12, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 231)
            draw_gable_roof(im, CX - 10, CY - 16, 15, 8, 8, PAL["obs_l"], PAL["obs_d"], PAL["gold_h"], upturn=True)
            put(im, CX - 12, CY - 9, PAL["gold_h"])
            put(im, CX - 7, CY - 9, PAL["gold_h"])
        if st == 4:
            draw_iso_box(im, CX + 24, CY - 11, 9, 5, 10, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 232)
            draw_gable_roof(im, CX + 24, CY - 21, 12, 6, 6, PAL["obs_l"], PAL["obs_d"], PAL["gold_h"], upturn=True)
            draw_brazier(im, CX + 20, CY + 13, lit=True)
        imgs.append(im)
    out.append(save_landmark(pub / "land/maple-hot-spring-inn", imgs, make_meta(
        "maple-hot-spring-inn", "红枫露天温泉馆", "山石热泉 → 红枫野汤 → 木造汤屋 → 红枫秘境温泉旅馆",
        "land", "sanctuary", W, H, CX, CY, 0.32, "soft",
        ["山石热泉", "红枫野汤", "木造汤屋", "红枫温泉馆"],
        [{"dx": -10, "dy": -9, "color": "#fff0a0"}], [{"type": "chimney_smoke", "dx": 10, "dy": 1, "seed": 3}, {"type": "chimney_smoke", "dx": 18, "dy": 3, "seed": 8}],
    )))

    # 10. 普罗旺斯薰衣草与蜂箱庄园（真实紫花穗作物 4 阶！）
    W, H, CX, CY = 152, 118, 76, 90
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 成垄整齐绽放的紫色薰衣草花田
        rows = st + 2
        for r in range(rows):
            for dx in range(-18 - st * 7, 19 + st * 7, 3):
                px = CX + dx
                py = CY + 10 - r * 5 + int(round(dx * 0.25))
                for dy in range(2 + st):
                    put(im, px, py - dy, PAL["leaf_m"] if dy < 2 else (PAL["shroom_h"] if dy == st + 1 else PAL["shroom_m"]))
        for k in range(st):
            bx = CX - 24 + k * 11
            draw_iso_box(im, bx, CY + 8 - (k % 2) * 3, 4, 2, 6, GOLD4[2:4], WOOD_L, WOOD_R, PAL["wood_d"], 240 + k)
            put(im, bx, CY + 5 - (k % 2) * 3, PAL["gold_h"])
        if st >= 3:
            draw_iso_box(im, CX + 22, CY - 5, 10, 5, 11, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 245)
            draw_gable_roof(im, CX + 22, CY - 16, 13, 7, 8, PAL["shroom_m"], PAL["shroom_d"], PAL["shroom_p"])
            put(im, CX + 22, CY - 10, PAL["gold_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "land/lavender-beekeeper-apiary", imgs, make_meta(
        "lavender-beekeeper-apiary", "薰衣草蜂箱农庄", "紫苗花垄 → 盛开紫浪 → 蜂箱蜜屋 → 普罗旺斯薰衣草庄园",
        "land", "nature", W, H, CX, CY, 0.34, "none",
        ["紫苗花垄", "盛开紫浪", "蜂箱蜜屋", "薰衣草庄园"],
        [{"dx": 22, "dy": -10, "color": "#fff0a0"}], [{"type": "chimney_smoke", "dx": 26, "dy": -24, "seed": 5}],
    )))

    # 11. 宏伟远古巨石阵（v3 打破重复！多朝向错落三石门 + 倾斜断柱 + 倒伏苔石 + 零散外围界碑，自然沧桑！）
    W, H, CX, CY = 184, 144, 92, 108
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        def draw_trilithon(px: int, py: int, dx_span: int, dy_span: int, pillar_h: int, seed: int) -> None:
            draw_iso_box(im, px - dx_span, py - dy_span, 6, 4, pillar_h, (PAL["leaf_m"], PAL["stone_h"]), STONE_L, STONE_R, PAL["stone_d"], seed)
            draw_iso_box(im, px + dx_span, py + dy_span, 6, 4, pillar_h, (PAL["leaf_m"], PAL["stone_h"]), STONE_L, STONE_R, PAL["stone_d"], seed + 1)
            # 沿两柱朝向斜架厚重横梁巨石
            for s in range(-dx_span - 5, dx_span + 6):
                u = s / max(1, dx_span)
                ly = py + int(round(u * dy_span)) - pillar_h + 1
                for dy in range(6):
                    c = PAL["leaf_m"] if dy == 5 else (PAL["stone_h"] if dy >= 3 else (PAL["stone_m"] if dy > 0 else PAL["stone_d"]))
                    put(im, px + s, ly - dy, c)
        def draw_fallen_stone(px: int, py: int, length: int) -> None:
            for s in range(-length, length + 1):
                for dy in range(5):
                    put(im, px + s, py + int(round(s * 0.3)) - dy, PAL["leaf_m"] if dy == 4 else (PAL["stone_h"] if dy >= 2 else PAL["stone_d"]))
        if st == 1:
            draw_iso_box(im, CX - 12, CY + 2, 6, 4, 20, (PAL["leaf_m"], PAL["stone_h"]), STONE_L, STONE_R, PAL["stone_d"], 250)
            draw_fallen_stone(CX + 14, CY + 6, 9)
        elif st == 2:
            draw_trilithon(CX - 4, CY - 8, 11, 4, 25, 252)
            draw_iso_box(im, CX + 28, CY + 6, 5, 3, 19, (PAL["leaf_m"], PAL["stone_h"]), STONE_L, STONE_R, PAL["stone_d"], 255)
            draw_fallen_stone(CX - 26, CY + 10, 10)
        elif st == 3:
            draw_trilithon(CX - 2, CY - 18, 12, 3, 32, 252)
            draw_trilithon(CX - 38, CY + 2, 9, -5, 23, 256)
            draw_iso_box(im, CX + 34, CY - 4, 6, 4, 26, (PAL["leaf_m"], PAL["stone_h"]), STONE_L, STONE_R, PAL["stone_d"], 260)
            draw_fallen_stone(CX + 26, CY + 15, 11)
        else:
            # 4 阶：高矮与朝向各异的巨石门、半埋斜石、倾倒巨石与外围散落界碑
            draw_trilithon(CX - 4, CY - 22, 13, 3, 35, 252)
            draw_trilithon(CX - 44, CY - 2, 9, -5, 26, 256)
            draw_trilithon(CX + 42, CY - 6, 10, 6, 28, 260)
            draw_iso_box(im, CX - 56, CY + 14, 5, 3, 16, (PAL["leaf_m"], PAL["stone_h"]), STONE_L, STONE_R, PAL["stone_d"], 263)
            draw_iso_box(im, CX + 22, CY + 18, 6, 4, 21, (PAL["leaf_m"], PAL["stone_h"]), STONE_L, STONE_R, PAL["stone_d"], 265)
            draw_fallen_stone(CX - 24, CY + 18, 12)
            draw_fallen_stone(CX + 50, CY + 12, 8)
            draw_iso_box(im, CX, CY + 4, 10, 5, 4, (PAL["stone_h"], PAL["stone_l"]), STONE_L, STONE_R, PAL["stone_d"], 266)
            draw_brazier(im, CX, CY - 1, lit=True)
        imgs.append(im)
    out.append(save_landmark(pub / "land/megalith-stonehenge-ring", imgs, make_meta(
        "megalith-stonehenge-ring", "远古宏伟巨石阵", "巨石断碑 → 残缺石门 → 错落巨石阵 → 史前沧桑巨石圣阵",
        "land", "wonder", W, H, CX, CY, 0.42, "soft",
        ["巨石断碑", "残缺石门", "错落石阵", "史前巨石阵"],
        [{"dx": 0, "dy": -5, "color": "#efc247"}], [{"type": "chimney_smoke", "dx": 0, "dy": -6, "seed": 3}],
    )))

    # 12. 欧式红砖钟楼喷泉广场（v2 补齐自然草坡绿篱广场裙边 + 原生 4 帧指针走动）
    W, H, CX, CY = 154, 140, 77, 108
    def _build_clocktower(st: int, hand_step: int = 0) -> Image.Image:
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 自然草坡缓丘与石砌广场地基过渡，消除单塔孤立硬插草地感！
        draw_biome_foundation_skirt(im, "land", CX, CY + 7, rx=22 + st * 9, ry=10 + st * 4, thickness=4, seed=260 + st, lava_fissures=False)
        if st >= 2:
            draw_iso_box(im, CX, CY + 5, 18 + st * 6, 9 + st * 3, 3, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 268)
        if st == 1:
            draw_pool(im, CX, CY, 13, 6, WATER4, PAL["stone_h"], PAL["stone_d"])
        else:
            th = 18 + st * 10
            draw_iso_box(im, CX, CY, 11 + st, 6, th, RED_TOP, RED_L, RED_R, PAL["wood_d"], 261)
            draw_gable_roof(im, CX, CY - th + 2, 14 + st, 7, 11, PAL["pine_l"], PAL["pine_d"], PAL["gold_h"])
            cy_clk = CY - th + 12
            for dy in range(-4, 5):
                for dx in range(-4, 5):
                    d2 = dx * dx + dy * dy
                    if 12 <= d2 <= 18:
                        put(im, CX + dx, cy_clk + dy, PAL["gold_h"])
                    elif d2 < 12:
                        put(im, CX + dx, cy_clk + dy, PAL["ivory_h"])
            # 静态短时针（3点方向）+ 4 帧循环长分针（12→3→6→9点）
            put(im, CX, cy_clk, PAL["obs_d"])
            put(im, CX + 1, cy_clk, PAL["obs_d"])
            put(im, CX + 2, cy_clk, PAL["obs_d"])
            minute_dirs = [(0, -1), (1, 0), (0, 1), (-1, 0)]
            mdx, mdy = minute_dirs[hand_step % 4]
            for k in range(1, 4):
                put(im, CX + mdx * k, cy_clk + mdy * k, PAL["obs_d"])
            if st >= 3:
                draw_pool(im, CX + 22, CY + 8, 11, 5, WATER4, PAL["stone_h"], PAL["stone_d"])
            if st == 4:
                draw_iso_box(im, CX - 22, CY + 5, 8, 4, 13, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 262)
                draw_gable_roof(im, CX - 22, CY - 6, 10, 5, 6, PAL["cloth_h"], PAL["cloth_d"], PAL["ivory_h"])
                draw_canopy(im, CX - 34, CY + 4, 7, 5, (PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_h"], PAL["leaf_p"]), seed=269)
                draw_canopy(im, CX + 34, CY + 4, 6, 5, (PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_h"], PAL["leaf_p"]), seed=270)
                draw_banner(im, CX + 10, CY - th - 5 + (1 if hand_step % 2 == 1 else 0), 9, 4)
        add_biome_bottom_underglow(im, "land", strength=0.30)
        return im

    imgs = [_build_clocktower(st, 0) for st in range(1, 5)]
    clk_s4_frames = [_build_clocktower(4, i) for i in range(4)]
    clk_base = "/assets/landmarks/land/clocktower-town-square"
    out.append(save_landmark(
        pub / "land/clocktower-town-square",
        imgs,
        make_meta(
            "clocktower-town-square", "红砖钟楼喷泉广场", "石砌喷泉 → 砖塔小钟 → 广场大钟楼 → 欧式钟楼小镇广场",
            "land", "wonder", W, H, CX, CY, 0.34, "none",
            ["石砌喷泉", "砖塔小钟", "广场钟楼", "钟楼小镇"],
            [{"dx": 0, "dy": -44, "color": "#fff0a0"}], [{"type": "waterfall_spray", "dx": 22, "dy": 2, "height": 6, "width": 2}],
            s4_frames=[f"{clk_base}/stage_4_f{i}.png" for i in range(4)],
            s4_fps=2,
        ),
        extra_frames={f"stage_4_f{i}.png": clk_s4_frames[i] for i in range(4)},
    ))

    # 13. 《饥荒》巨型南瓜王丰收瓜田（真实瓜藤作物 4 阶：绿苗 → 爬藤黄花 → 满地大南瓜 → 超巨型冠军南瓜王+红谷仓！）
    W, H, CX, CY = 156, 124, 78, 96
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s1, CX, CY + 2, 18, 7, PAL["wood_m"], PAL["wood_d"])
    for dx in range(-12, 13, 4):
        put(s1, CX + dx, CY, PAL["leaf_m"])
        put(s1, CX + dx + 1, CY - 1, PAL["leaf_h"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for k in range(5):
        px = CX - 20 + k * 10
        py = CY + 4 - (k % 2) * 5
        draw_line(s2, px - 5, py + 2, px + 5, py - 1, PAL["leaf_m"])
        put(s2, px, py - 1, PAL["gold_h"])
        draw_pumpkin(s2, px + 2, py + 1, rx=4, ry=3)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for px, py, r in ((-34, 4, 5), (-20, -4, 6), (-8, 8, 6), (14, 7, 5), (28, -2, 6), (36, 6, 5), (0, -8, 5)):
        draw_pumpkin(s3, CX + px, CY + py, rx=r, ry=r - 1)
    draw_pumpkin(s3, CX + 2, CY + 2, rx=10, ry=8)

    s4 = s3.copy()
    # 中央拔地而起的超巨型《饥荒》冠军南瓜王（宽 30px！）+ 后侧红木谷仓与干草垛！
    draw_iso_box(s4, CX + 26, CY - 12, 10, 5, 12, RED_TOP, RED_L, RED_R, PAL["wood_d"], 271)
    draw_gable_roof(s4, CX + 26, CY - 24, 13, 7, 8, PAL["wood_m"], PAL["wood_d"], PAL["snow"])
    draw_pumpkin(s4, CX - 6, CY + 1, rx=15, ry=12)
    draw_brazier(s4, CX - 28, CY + 12, lit=True)
    out.append(save_landmark(pub / "land/pumpkin-harvest-barn", [s1, s2, s3, s4], make_meta(
        "pumpkin-harvest-barn", "巨型南瓜王瓜田", "破土瓜蔓 → 爬藤黄花 → 满地大南瓜 → 冠军南瓜王丰收庄园",
        "land", "nature", W, H, CX, CY, 0.36, "none",
        ["破土瓜蔓", "爬藤黄花", "满地南瓜", "冠军南瓜王"],
        [{"dx": -28, "dy": 8, "color": "#efc247"}], [{"type": "chimney_smoke", "dx": 30, "dy": -30, "seed": 6}],
    )))

    # 14. 苏式白墙黛瓦锦鲤园林
    W, H, CX, CY = 148, 122, 74, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX + 4, CY + 5, 16 + st * 5, 8 + st * 2, WATER4, PAL["stone_h"], PAL["stone_d"])
        if st >= 2:
            draw_iso_box(im, CX - 20, CY, 12, 3, 13, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 281)
            draw_dome(im, CX - 20, CY - 2, 5, 6, (PAL["obs_d"], PAL["pine_d"], PAL["leaf_d"], PAL["leaf_m"]))
        if st >= 3:
            draw_iso_box(im, CX + 20, CY - 9, 10, 5, 12, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 282)
            draw_gable_roof(im, CX + 20, CY - 21, 13, 7, 8, PAL["obs_l"], PAL["obs_d"], PAL["ivory_h"], upturn=True)
            put(im, CX + 20, CY - 14, PAL["gold_h"])
        if st == 4:
            draw_canopy(im, CX - 28, CY - 18, 13, 8, SAKURA5, 283)
            draw_willow(im, CX - 28, CY - 11, 11, 6, 10, PAL["sakura_m"], PAL["sakura_h"], PAL["sakura_p"], 284)
        imgs.append(im)
    out.append(save_landmark(pub / "land/koi-lotus-courtyard", imgs, make_meta(
        "koi-lotus-courtyard", "苏式锦鲤园林", "太湖锦鲤池 → 白墙月洞门 → 黛瓦水榭 → 姑苏锦鲤名园",
        "land", "wonder", W, H, CX, CY, 0.34, "soft",
        ["锦鲤石池", "白墙月门", "黛瓦水榭", "姑苏名园"],
        [{"dx": 20, "dy": -14, "color": "#fff0a0"}], [{"type": "swimming_fish", "dx": 4, "dy": 5, "rx": 24, "ry": 8, "count": 7, "color": "#ff6a38"}],
    )))

    # 15. 森林观星木高台
    W, H, CX, CY = 136, 128, 68, 100
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        th = 14 + st * 9
        draw_iso_box(im, CX, CY, 12 + st * 2, 6 + st, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 291)
        for sx in (-9, 9):
            for dy in range(th):
                put(im, CX + sx, CY - 3 - dy, PAL["wood_m"])
        draw_iso_box(im, CX, CY - th, 11 + st * 2, 5 + st, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 292)
        if st >= 3:
            draw_line(im, CX - 4, CY - th - 4, CX + 11, CY - th - 13, PAL["gold_h"])
            draw_line(im, CX - 4, CY - th - 3, CX + 11, CY - th - 12, PAL["gold_m"])
        if st == 4:
            for side in (-1, 1):
                for dy in range(14):
                    put(im, CX + side * 28, CY + 2 - dy, PAL["wood_d"])
                draw_canopy(im, CX + side * 28, CY - 14, 13, 8, LEAF5, 293 + side)
        imgs.append(im)
    out.append(save_landmark(pub / "land/forest-observatory-deck", imgs, make_meta(
        "forest-observatory-deck", "森林观星木高台", "林间木台 → 双层木塔 → 望远观景台 → 松林云端观星台",
        "land", "sanctuary", W, H, CX, CY, 0.3, "soft",
        ["林间木台", "双层木塔", "观景高台", "云端观星台"],
        [{"dx": 0, "dy": -52, "color": "#fff0a0"}], [{"type": "drifting_clouds", "dx": 0, "dy": -56, "span": 42, "count": 2}],
    )))

    # 16. 山坡柴烧龙窑陶艺坊
    W, H, CX, CY = 144, 118, 72, 90
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for k in range(st + 1):
            kx = CX - 22 + k * 12
            ky = CY + 6 - k * 5
            draw_dome(im, kx, ky, 9, 8, (PAL["rock_d"], PAL["rock_m"], PAL["rock_l"], PAL["sand_h"]), rim=PAL["wood_d"])
            put(im, kx, ky - 1, PAL["lava_h"])
            put(im, kx - 1, ky - 1, PAL["gold_h"])
        if st >= 3:
            for px, col in ((-30, PAL["water_h"]), (-23, PAL["cloth_h"]), (-16, PAL["gold_h"]), (-9, PAL["water_l"])):
                draw_dome(im, CX + px, CY + 13, 3, 4, (PAL["wood_d"], col, col, PAL["snow"]))
        imgs.append(im)
    out.append(save_landmark(pub / "land/artisan-pottery-kiln", imgs, make_meta(
        "artisan-pottery-kiln", "柴烧青瓷龙窑坊", "土坯小窑 → 双连砖窑 → 阶梯龙窑 → 千年青瓷柴烧龙窑",
        "land", "sanctuary", W, H, CX, CY, 0.32, "soft",
        ["土坯小窑", "双连砖窑", "阶梯龙窑", "青瓷龙窑"],
        [{"dx": 14, "dy": -10, "color": "#f6862c"}], [{"type": "chimney_smoke", "dx": 18, "dy": -18, "seed": 9}],
    )))
    return out


# ============================================================================
# 🏖️ 滨海（coast）新增 12 套（《饥荒：海难》热带菠萝/海龟潮池/巨鲸骨架/爱琴海蓝顶）
# ============================================================================
def build_coast_extra(pub: Path) -> list[dict]:
    out: list[dict] = []

    # 05. 爱琴海蓝顶白墙崖居
    W, H, CX, CY = 148, 124, 74, 96
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        houses = [(0, 0, 10, 11)]
        if st >= 2:
            houses.append((-17, -5, 9, 13))
        if st >= 3:
            houses.extend([(18, 4, 9, 10), (-4, -15, 11, 15)])
        if st == 4:
            houses.extend([(-29, 7, 8, 9), (28, -6, 9, 12)])
        for hx, hy, rx, hh in houses:
            draw_iso_box(im, CX + hx, CY + hy, rx, max(4, rx // 2), hh, (PAL["snow"], PAL["ivory_h"]), IVORY_L, IVORY_R, PAL["stone_m"], 301 + hx)
            draw_dome(im, CX + hx, CY + hy - hh, rx - 1, max(5, rx // 2 + 2), WATER4, rim=PAL["snow"])
            put(im, CX + hx, CY + hy - hh // 2, PAL["water_d"])
        imgs.append(im)
    out.append(save_landmark(pub / "coast/santorini-blue-domes", imgs, make_meta(
        "santorini-blue-domes", "爱琴海蓝顶白屋", "白墙小屋 → 双蓝顶屋 → 阶梯蓝顶崖居 → 圣托里尼白崖圣城",
        "coast", "wonder", W, H, CX, CY, 0.34, "soft",
        ["白墙小屋", "双蓝顶屋", "蓝顶崖居", "蓝顶白崖城"],
        [{"dx": -4, "dy": -20, "color": "#fff0a0"}], None,
    )))

    # 06. 热带菠萝种植园与冲浪提基吧（真实热带菠萝 4 阶作物 + 提基海滩吧！）
    W, H, CX, CY = 144, 120, 72, 92
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for k in range(st * 2):
            px = CX - 30 + (k * 11) % 60
            py = CY + 8 - (k % 2) * 5
            draw_pineapple(im, px, py, r=3 + (k % 2))
        if st >= 2:
            draw_iso_box(im, CX + 4, CY + 1, 11 + st, 6, 10, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 311)
            draw_gable_roof(im, CX + 4, CY - 9, 14 + st, 7, 8, PAL["gold_l"], PAL["wood_m"], PAL["gold_h"])
            for k in range(3):
                sx = CX - 18 + k * 4
                bc = [PAL["cloth_h"], PAL["water_h"], PAL["gold_h"]][k]
                for dy in range(13):
                    put(im, sx, CY + 4 - dy, bc)
        if st >= 3:
            draw_palm(im, CX - 28, CY + 1, -1, 17)
            draw_palm(im, CX + 30, CY - 1, 1, 18)
        if st == 4:
            draw_pineapple(im, CX - 10, CY + 10, r=6)
            draw_brazier(im, CX + 18, CY + 12, lit=True)
        imgs.append(im)
    out.append(save_landmark(pub / "coast/tiki-surf-shack", imgs, make_meta(
        "tiki-surf-shack", "热带菠萝冲浪吧", "菠萝幼丛 → 冲浪茅棚 → 椰林提基吧 → 巨型菠萝海滩派对",
        "coast", "sanctuary", W, H, CX, CY, 0.32, "soft",
        ["菠萝幼丛", "冲浪茅棚", "椰林提基吧", "菠萝海滩吧"],
        [{"dx": 18, "dy": 8, "color": "#efc247"}], [{"type": "chimney_smoke", "dx": 18, "dy": 6, "seed": 2}],
    )))

    # 07. 滨海阶梯粉白晒盐场
    W, H, CX, CY = 148, 118, 74, 90
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        pans = [(0, 2), (-22, 8), (22, -4), (-2, -10)][:st]
        for idx, (px, py) in enumerate(pans):
            top_c = (PAL["snow"], PAL["sakura_p"]) if idx % 2 == 0 else (PAL["water_p"], PAL["water_h"])
            draw_iso_box(im, CX + px, CY + py, 13, 6, 3, top_c, STONE_L, STONE_R, PAL["stone_d"], 320 + idx)
        if st >= 3:
            draw_iso_box(im, CX + 26, CY - 10, 6, 3, 15, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 325)
            draw_windmill_blades(im, CX + 26, CY - 22, 10)
        if st == 4:
            # 堆成雪白金字塔的结晶盐堆
            draw_dome(im, CX - 24, CY + 12, 8, 7, (PAL["ivory_d"], PAL["ivory_h"], PAL["snow"], PAL["snow"]))
        imgs.append(im)
    out.append(save_landmark(pub / "coast/tidal-salt-pans", imgs, make_meta(
        "tidal-salt-pans", "滨海粉白晒盐场", "单格盐田 → 粉白双池 → 风车晒盐场 → 雪白盐山大盐田",
        "coast", "sanctuary", W, H, CX, CY, 0.34, "none",
        ["单格盐田", "粉白双池", "风车盐场", "雪白大盐田"],
        None, None,
    )))

    # 08. 海蚀象鼻天然石拱（v3 补齐海岸礁石裙边与拍岸双层白浪泡沫，彻底告别灰柱硬插海面！）
    W, H, CX, CY = 166, 138, 83, 102
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        span = 18 + st * 7
        ah = 18 + st * 7
        # 1. 左右两脚先铺设自然过渡裙边：左脚(下左)入海为海礁+拍岸白浪，右脚(上右)在岸为草苔海岸岩礁！
        lx_sea = CX - span + 2
        ly_sea = CY + int(round(span * 0.42)) + 2
        rx_land = CX + span - 5
        ry_land = CY - int(round(span * 0.42)) + 3
        draw_biome_foundation_skirt(im, "water", lx_sea, ly_sea + 1, rx=13 + st * 2, ry=6 + st, thickness=3, seed=330 + st, lava_fissures=False)
        draw_biome_foundation_skirt(im, "land", rx_land, ry_land + 2, rx=12 + st * 2, ry=6 + st, thickness=3, seed=340 + st, lava_fissures=False)
        for d in range(10 + st, -1, -1):
            for s in range(-span, span + 1):
                u = s / max(1, span)
                # 不规则棱角菱形海蚀柱体轮廓：左端岸崖厚实多棱、右端象鼻斜伸入海、顶部崎岖带草苔
                facet = math.sin(u * 6.5 + d * 0.35) * 3.5 + math.cos(u * 13.0) * 1.8
                th = max(5, int(round(ah - (u * u) * (6 if u < 0 else 13) + facet - u * 4)))
                for y_off in range(th + 1):
                    if st >= 2 and y_off < ah * 0.68:
                        # 不规则歪斜海蚀穿洞（象鼻伸入海面）
                        hs = (s - 3) / max(1, span * 0.48)
                        hy = (y_off - math.sin(s * 0.25) * 2.0) / max(1, ah * 0.62)
                        if hs * hs + hy * hy < 1.0:
                            continue
                    rock_n = ((s * 7 + y_off * 13 + d * 5) % 11)
                    if st >= 3 and y_off >= th - 2 and s < span * 0.35:
                        c = PAL["leaf_h"] if rock_n < 5 else PAL["leaf_m"]
                    elif d == 0:
                        c = PAL["stone_h"] if (s < 0 and rock_n < 6) else (PAL["stone_m"] if rock_n < 8 else PAL["stone_d"])
                    else:
                        c = PAL["stone_m"] if d < 4 else PAL["stone_d"]
                    put(im, CX + s - d, CY - int(round(s * 0.42)) - d // 2 - y_off, c)
        # 2. 入海左柱脚激起双层细腻白色拍岸浪花环 + 海礁底缘反光耦合
        for ring_r, ring_ry, step_deg in ((13 + st, 5 + st // 2, 14), (17 + st, 7 + st // 2, 24)):
            for deg in range(0, 360, step_deg):
                rad = math.radians(deg)
                fx = lx_sea + int(round(math.cos(rad) * ring_r))
                fy = ly_sea + 2 + int(round(math.sin(rad) * ring_ry))
                put(im, fx, fy, PAL["snow"] if deg % (step_deg * 2) == 0 else PAL["water_p"])
        add_biome_bottom_underglow(im, "water", strength=0.28)
        if st == 4:
            draw_palm(im, CX - 14, CY - ah + 6, -1, 15)
        imgs.append(im)
    out.append(save_landmark(pub / "coast/sea-stack-natural-arch", imgs, make_meta(
        "sea-stack-natural-arch", "海蚀象鼻天然石拱", "海岸菱岩 → 穿洞海崖 → 绿苔象鼻拱 → 海崖不规则象鼻巨拱",
        "coast", "nature", W, H, CX, CY, 0.34, "none",
        ["海岸菱岩", "穿洞海崖", "绿苔象鼻拱", "海崖象鼻拱"],
        None, None,
    )))

    # 09. 渔港长板码头与海港市集（v3 重做：石砌护岸衔接区 + 地道渔港木栈房鱼市 + 探海木长板 + 清晰浮在水面上的双帆船！）
    W, H, CX, CY = 176, 138, 88, 98
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 1. 石砌防波堤护岸与货箱堆场过渡平台（专业衔接岸上鱼市与探海木长板，绝不生硬直连！）
        draw_iso_box(im, CX + 6, CY - 2, 16, 8, 5, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 340)
        # 拴船木桩与货箱
        for bx, by in ((2, -5), (14, -1), (-4, -2)):
            draw_iso_box(im, CX + bx, CY + by, 3, 2, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 345 + bx)
        # 2. 从石砌护岸向海面斜向探出的长木板栈桥
        pier_len = 22 + st * 11
        for s in range(0, pier_len + 1):
            px = CX - 4 - s
            py = CY + 2 + int(round(s * 0.45))
            for w in range(-5, 6):
                c = PAL["wood_h"] if (s % 4 == 0) else (PAL["wood_l"] if w < 0 else PAL["wood_m"])
                put(im, px + w, py + w // 2, c)
            if s > 4 and s % 10 == 0:
                for dy in range(1, 6):
                    put(im, px - 5, py - 2 + dy, PAL["wood_d"])
                    put(im, px + 5, py + 2 + dy, PAL["wood_d"])
                put(im, px - 5, py + 5, PAL["snow"])
                put(im, px + 5, py + 8, PAL["snow"])
        # 3. 稳稳浮在水面上（带清晰白色吃水线波纹！）的停泊渔船与白帆船
        if st >= 2:
            for bx, by, has_sail in [(-24 - st * 4, 10 + st * 2, True), (-10 - st * 3, 20 + st * 2, st >= 3)]:
                # 白色水面浮力浪花环（凸显船浮在水面上！）
                for dx in range(-12, 13, 2):
                    put(im, CX + bx + dx, CY + by + 2, PAL["snow"] if dx % 4 == 0 else PAL["water_h"])
                # 完整高出水面 5px 的船身
                for dy in range(5):
                    span = 11 - (4 - dy) // 2
                    for dx in range(-span, span + 1):
                        c = PAL["ivory_h"] if dy == 4 else (PAL["cloth_h"] if dy == 3 else (PAL["wood_l"] if dx < 0 else PAL["wood_d"]))
                        put(im, CX + bx + dx, CY + by + 1 - dy, c)
                if has_sail:
                    for dy in range(15):
                        put(im, CX + bx, CY + by - 4 - dy, PAL["wood_d"])
                        for sx in range(1, max(1, 9 - dy // 2)):
                            put(im, CX + bx + sx, CY + by - 6 - dy, PAL["snow"] if sx < 4 else PAL["cloth_h"])
        # 4. 岸上地道渔港木栈房与红白条纹海鲜鱼市棚（退后衔接石堤，层次分明！）
        if st >= 2:
            draw_iso_box(im, CX + 24, CY - 10, 10, 5, 9, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 342)
            draw_gable_roof(im, CX + 24, CY - 17, 13, 6, 7, PAL["cloth_h"], PAL["ivory_h"], PAL["gold_h"])
            put(im, CX + 24, CY - 13, PAL["gold_h"])
        if st >= 3:
            draw_iso_box(im, CX + 40, CY - 16, 9, 5, 9, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 343)
            draw_gable_roof(im, CX + 40, CY - 23, 11, 6, 6, PAL["water_m"], PAL["snow"], PAL["water_h"])
            put(im, CX + 40, CY - 19, PAL["gold_h"])
        if st == 4:
            draw_iso_box(im, CX + 12, CY - 22, 11, 5, 11, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 344)
            draw_gable_roof(im, CX + 12, CY - 31, 14, 7, 7, PAL["cloth_h"], PAL["cloth_d"], PAL["gold_h"])
            put(im, CX + 12, CY - 26, PAL["gold_h"])
            draw_brazier(im, CX + 2, CY - 8, lit=True)
        imgs.append(im)
    out.append(save_landmark(pub / "coast/harbor-wooden-crane-pier", imgs, make_meta(
        "harbor-wooden-crane-pier", "长板海港市集码头", "石堤木板 → 泊船栈桥 → 渔港鱼市 → 繁华长板泊船大市集",
        "coast", "wonder", W, H, CX, CY, 0.38, "soft",
        ["石堤木板", "泊船栈桥", "渔港鱼市", "长板大市集"],
        [{"dx": 12, "dy": -26, "color": "#fff0a0"}, {"dx": 40, "dy": -19, "color": "#fff0a0"}],
        [{"type": "chimney_smoke", "dx": 12, "dy": -34, "seed": 4}, {"type": "swimming_fish", "dx": -26, "dy": 18, "rx": 18, "ry": 8, "count": 4, "color": "#8ee8ff"}],
    )))

    # 10. 海龟产卵月牙浅滩保护区
    W, H, CX, CY = 144, 118, 72, 90
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_pool(im, CX, CY + 2, 18 + st * 6, 8 + st * 2, WATER4, PAL["sand_h"], PAL["sand_m"])
        for k in range(st + 1):
            tx = CX - 18 + k * 10
            ty = CY + 4 - (k % 2) * 5
            draw_dome(im, tx, ty, 5, 4, (PAL["pine_d"], PAL["pine_l"], PAL["leaf_m"], PAL["leaf_h"]))
            put(im, tx + 6, ty, PAL["leaf_h"])
        if st >= 3:
            draw_palm(im, CX - 28, CY - 4, -1, 16)
        if st == 4:
            draw_iso_box(im, CX + 26, CY - 6, 8, 4, 8, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 351)
            draw_gable_roof(im, CX + 26, CY - 14, 10, 5, 6, PAL["leaf_m"], PAL["pine_d"], PAL["leaf_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "coast/turtle-nesting-lagoon", imgs, make_meta(
        "turtle-nesting-lagoon", "海龟月牙浅滩", "浅滩蛋巢 → 归海海龟 → 椰影龟湾 → 海龟生态保护泻湖",
        "coast", "nature", W, H, CX, CY, 0.34, "none",
        ["浅滩蛋巢", "归海海龟", "椰影龟湾", "海龟保护湾"],
        None, [{"type": "swimming_fish", "dx": 0, "dy": 2, "rx": 28, "ry": 10, "count": 6, "color": "#7ce6b4"}],
    )))

    # 11. 椰林篝火吊床露营湾
    W, H, CX, CY = 144, 120, 72, 92
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_palm(im, CX - 20, CY + 2, -1, 17 + st)
        draw_palm(im, CX + 20, CY + 2, 1, 17 + st)
        if st >= 2:
            for dx in range(-17, 18):
                u = dx / 17.0
                hy = CY - 9 + int(round((1 - u * u) * 5))
                c = PAL["cloth_h"] if (dx // 3) % 2 == 0 else PAL["gold_h"]
                put(im, CX + dx, hy, c)
                put(im, CX + dx, hy + 1, c)
        if st >= 3:
            draw_brazier(im, CX, CY + 10, lit=True)
        if st == 4:
            draw_dome(im, CX - 30, CY + 10, 10, 8, (PAL["water_d"], PAL["water_m"], PAL["water_h"], PAL["ivory_h"]))
            draw_dome(im, CX + 30, CY + 9, 9, 7, (PAL["cloth_d"], PAL["cloth_m"], PAL["cloth_h"], PAL["gold_h"]))
        imgs.append(im)
    out.append(save_landmark(pub / "coast/coconut-hammock-camp", imgs, make_meta(
        "coconut-hammock-camp", "椰林吊床露营湾", "双株椰树 → 海风吊床 → 沙滩篝火 → 椰林星夜露营湾",
        "coast", "sanctuary", W, H, CX, CY, 0.32, "soft",
        ["双株椰树", "海风吊床", "沙滩篝火", "椰林露营湾"],
        [{"dx": 0, "dy": 6, "color": "#efc247"}], [{"type": "chimney_smoke", "dx": 0, "dy": 4, "seed": 1}],
    )))

    # 12. 潮汐水轮海滨石磨坊
    W, H, CX, CY = 136, 124, 68, 96
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX + 4, CY, 11 + st * 2, 6 + st, 9 + st * 4, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 361)
        if st >= 2:
            draw_gable_roof(im, CX + 4, CY - 9 - st * 4, 14 + st * 2, 7 + st, 8, PAL["water_m"], PAL["water_d"], PAL["water_h"])
            put(im, CX + 4, CY - 5 - st * 2, PAL["gold_h"])
            # 大潮汐木水轮（带辐条与水花）
            wx, wy, r = CX - 13 - st, CY - 3, 9 + st // 2
            for deg in range(0, 360, 12):
                rad = math.radians(deg)
                put(im, wx + int(round(math.cos(rad) * r * 0.7)), wy + int(round(math.sin(rad) * r)), PAL["wood_h"] if deg < 180 else PAL["wood_d"])
            for deg in (0, 60, 120, 180, 240, 300):
                rad = math.radians(deg)
                draw_line(im, wx, wy, wx + int(round(math.cos(rad) * r * 0.7)), wy + int(round(math.sin(rad) * r)), PAL["wood_l"])
        imgs.append(im)
    out.append(save_landmark(pub / "coast/coastal-tide-mill", imgs, make_meta(
        "coastal-tide-mill", "海滨潮汐石磨坊", "潮石地基 → 蓝顶磨坊 → 水轮潮汐坊 → 海岬潮汐大工坊",
        "coast", "wonder", W, H, CX, CY, 0.3, "soft",
        ["潮石地基", "蓝顶磨坊", "潮汐水轮", "海岬大工坊"],
        [{"dx": 4, "dy": -13, "color": "#fff0a0"}], [{"type": "waterfall_spray", "dx": -17, "dy": 4, "height": 6, "width": 3}],
    )))

    # 13. 搁浅巨鲸全骨架海湾（带厚重肋骨 + 巨鲸头骨 + 海藻挂垂）
    W, H, CX, CY = 160, 120, 80, 92
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for k in range(st + 2):
            rx = CX - 34 + k * 14
            ry = CY + 6 - k * 3
            for deg in range(15, 166, 4):
                rad = math.radians(deg)
                x = rx + int(round(math.cos(rad) * (13 + k)))
                y = ry - int(round(math.sin(rad) * (15 + k * 2)))
                put(im, x, y, PAL["snow"] if deg < 90 else PAL["ivory_d"])
                put(im, x, y + 1, PAL["ivory_m"])
                put(im, x + 1, y, PAL["ivory_h"])
        if st >= 3:
            # 巨鲸流线白骨头骨
            draw_dome(im, CX + 28, CY - 1, 13, 8, (PAL["ivory_d"], PAL["ivory_m"], PAL["ivory_h"], PAL["snow"]))
            put(im, CX + 32, CY - 3, PAL["obs_d"])
        if st == 4:
            draw_brazier(im, CX - 4, CY + 10, lit=True)
            draw_palm(im, CX - 44, CY + 4, -1, 14)
        imgs.append(im)
    out.append(save_landmark(pub / "coast/whale-rib-beach-arch", imgs, make_meta(
        "whale-rib-beach-arch", "巨鲸白骨海滩湾", "沙埋鲸骨 → 粗壮鲸肋 → 巨鲸全骸 → 沧海鲸落圣骨湾",
        "coast", "nature", W, H, CX, CY, 0.36, "none",
        ["沙埋鲸骨", "粗壮鲸肋", "巨鲸全骸", "沧海鲸落湾"],
        [{"dx": -4, "dy": 6, "color": "#efc247"}], None,
    )))

    # 14. 白崖海景缆车站
    W, H, CX, CY = 144, 128, 72, 100
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX - 18, CY + 5, 9, 5, 7 + st * 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 371)
        draw_iso_box(im, CX + 18, CY - 11, 10, 5, 13 + st * 4, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 372)
        if st >= 2:
            draw_line(im, CX - 15, CY - 4 - st * 2, CX + 18, CY - 24 - st * 4, PAL["obs_l"])
            draw_iso_box(im, CX, CY - 11 - st * 3, 6, 3, 7, RED_TOP, RED_L, RED_R, PAL["wood_d"], 373)
            put(im, CX - 2, CY - 14 - st * 3, PAL["gold_h"])
            put(im, CX + 2, CY - 14 - st * 3, PAL["gold_h"])
        if st == 4:
            draw_gable_roof(im, CX + 18, CY - 27 - st * 4, 12, 6, 6, PAL["cloth_h"], PAL["cloth_d"], PAL["ivory_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "coast/cliffside-cable-lift", imgs, make_meta(
        "cliffside-cable-lift", "白崖海景缆车站", "崖边木台 → 单轨缆车 → 悬崖车站 → 白崖云海观光缆车",
        "coast", "wonder", W, H, CX, CY, 0.32, "soft",
        ["崖边木台", "单轨缆车", "悬崖车站", "观光缆车站"],
        [{"dx": 0, "dy": -26, "color": "#fff0a0"}], None,
    )))

    # 15. 采珠人浮台贝笼鱼塘
    W, H, CX, CY = 148, 118, 74, 90
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for k in range(st):
            rx = CX - 20 + (k % 2) * 32
            ry = CY + 5 - (k // 2) * 15
            draw_iso_box(im, rx, ry, 12, 6, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 380 + k)
            draw_pool(im, rx, ry - 3, 8, 4, WATER4)
        if st >= 3:
            draw_dome(im, CX + 18, CY - 11, 7, 6, (PAL["sakura_m"], PAL["sakura_h"], PAL["ivory_h"], PAL["snow"]), rim=PAL["gold_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "coast/pearl-diver-raft", imgs, make_meta(
        "pearl-diver-raft", "采珠人贝笼浮台", "木排贝笼 → 双排浮塘 → 珍珠贝亭 → 碧海采珠大浮场",
        "coast", "sanctuary", W, H, CX, CY, 0.34, "none",
        ["木排贝笼", "双排浮塘", "珍珠贝亭", "碧海采珠场"],
        [{"dx": 18, "dy": -13, "color": "#dcfdff"}], [{"type": "swimming_fish", "dx": 0, "dy": 0, "rx": 30, "ry": 12, "count": 6, "color": "#ffd872"}],
    )))

    # 16. 海岛提基图腾火把群
    W, H, CX, CY = 136, 128, 68, 100
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        th = 16 + st * 9
        draw_iso_box(im, CX, CY, 7 + st // 2, 4, th, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 391)
        for ty in range(8, th - 3, 10):
            put(im, CX - 2, CY - ty, PAL["gold_h"])
            put(im, CX + 2, CY - ty, PAL["gold_h"])
            for dx in range(-4, 5):
                put(im, CX + dx, CY - ty + 3, PAL["cloth_h"])
        if st >= 3:
            draw_brazier(im, CX - 18, CY + 5, lit=True)
            draw_brazier(im, CX + 18, CY + 5, lit=True)
        if st == 4:
            draw_palm(im, CX - 28, CY - 2, -1, 16)
            draw_palm(im, CX + 28, CY - 2, 1, 16)
        imgs.append(im)
    out.append(save_landmark(pub / "coast/tropical-volcano-tiki-totem", imgs, make_meta(
        "tropical-volcano-tiki-totem", "海岛提基图腾柱", "木雕小柱 → 彩纹图腾 → 火把祭坛 → 椰林部族大盛典",
        "coast", "wonder", W, H, CX, CY, 0.3, "soft",
        ["木雕小柱", "彩纹图腾", "火把祭坛", "部族大盛典"],
        [{"dx": -18, "dy": 1, "color": "#efc247"}, {"dx": 18, "dy": 1, "color": "#efc247"}], None,
    )))
    return out


# ============================================================================
# 🌊 纯水域（water）新增 12 套（《饥荒》牛海带林/巨龟桃林岛/立体热液锥塔/多层大蓝洞）
# ============================================================================
def build_water_extra(pub: Path) -> list[dict]:
    out: list[dict] = []

    # 05. 深海巨藻森林（v4 破除中心扎堆重做：184×144 宽幅水域，左偏后一簇茂密高挑主藻丛 + 周围全海域边缘错落散落数十株高矮不一的独立摇曳巨藻！）
    W, H, CX, CY = 184, 144, 92, 92
    # 手工编排非对称布局：(offset_x, base_dy, above_h, root_d, lean, freq, phase, thick)
    # 先放偏左后的主巨藻簇（4 株），再向整块水域四周边缘非对称散落独立高矮巨藻！
    KELP_SPEC = [
        # 偏左后主巨藻簇（off-center lush cluster）
        (-24, -8, 52, 24, -0.06, 0.14, 0.4, 2),
        (-16, -4, 42, 22, 0.07, 0.16, 1.8, 2),
        (-32, -2, 36, 20, -0.11, 0.18, 3.1, 2),
        (-20, 2, 28, 18, 0.05, 0.20, 4.4, 1),
        # 远右与右前分散独立巨藻
        (36, -10, 38, 20, 0.12, 0.16, 1.1, 2),
        (54, 2, 26, 16, 0.15, 0.21, 2.6, 1),
        (20, 14, 18, 14, 0.08, 0.23, 5.0, 1),
        (-52, 6, 24, 16, -0.15, 0.20, 0.9, 1),
        # 扩充外圈非对称独立株（S3）
        (46, -14, 46, 22, 0.09, 0.15, 3.7, 2),
        (-62, -2, 32, 18, -0.16, 0.18, 2.2, 1),
        (-42, 16, 20, 14, -0.12, 0.24, 4.8, 1),
        (64, -4, 22, 14, 0.17, 0.22, 1.5, 1),
        (6, -18, 30, 18, -0.05, 0.19, 3.3, 1),
        (38, 16, 24, 14, 0.13, 0.21, 5.6, 1),
        # S4 终极满海域错落散落巨藻（高矮悬殊、边缘舒展、留出通透水道！）
        (-28, -14, 62, 26, -0.04, 0.12, 1.3, 2),
        (-12, -12, 56, 24, 0.06, 0.13, 2.9, 2),
        (-70, 8, 26, 15, -0.18, 0.19, 4.1, 1),
        (-56, -12, 40, 18, -0.13, 0.16, 0.5, 2),
        (68, 8, 34, 16, 0.16, 0.17, 2.4, 2),
        (54, 16, 16, 12, 0.14, 0.25, 3.9, 1),
        (-14, 20, 22, 12, -0.08, 0.22, 1.9, 1),
        (10, 22, 14, 11, 0.09, 0.26, 4.7, 1),
        (26, -18, 44, 20, 0.07, 0.15, 0.8, 2),
        (-46, -16, 28, 16, -0.10, 0.20, 5.2, 1),
    ]
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 非对称海底小礁石（分别托住主藻簇与远处零星藻株，彻底告别中心一大坨！）
        draw_dome(im, CX - 24, CY + 22, 14 + st * 4, 5 + st // 2, (PAL["obs_d"], PAL["stone_d"], PAL["pine_d"], PAL["pine_l"]))
        if st >= 2:
            draw_dome(im, CX + 38, CY + 18, 9 + st * 2, 4, (PAL["obs_d"], PAL["stone_d"], PAL["pine_d"], PAL["pine_l"]))
        if st >= 4:
            draw_dome(im, CX - 56, CY + 20, 10, 4, (PAL["obs_d"], PAL["stone_d"], PAL["pine_d"], PAL["pine_l"]))
            draw_dome(im, CX + 62, CY + 22, 9, 4, (PAL["obs_d"], PAL["stone_d"], PAL["pine_d"], PAL["pine_l"]))
        cnt = [4, 8, 14, len(KELP_SPEC)][st - 1]
        scale_h = [0.48, 0.68, 0.84, 1.0][st - 1]
        subset = sorted(KELP_SPEC[:cnt], key=lambda item: item[1])
        for idx, (ox0, by0, ah_base, rd, lean, freq, phase, thick) in enumerate(subset):
            kx = CX + ox0
            ky = CY + by0
            above_h = max(8, int(round(ah_base * scale_h)))
            root_d = int(round(rd * (0.65 + 0.35 * scale_h)))
            for dy in range(-root_d, above_h):
                py = ky - dy
                sway = math.sin(dy * freq + phase) * (2.6 + (dy / max(1, above_h)) * 3.0) + max(0, dy) * lean
                px = kx + int(round(sway))
                w = thick if dy < above_h * 0.62 else 1
                for dx in range(-w, w + 1):
                    if dy < 0:
                        c = PAL["pine_l"] if dx <= 0 else PAL["pine_d"]
                    else:
                        c = PAL["leaf_h"] if dx < 0 else (PAL["leaf_l"] if dx == 0 else PAL["pine_d"])
                    put(im, px + dx, py, c)
                # 舒展摇曳的宽大侧叶片
                if dy > 4 and dy < above_h - 3 and (dy + idx * 3) % 7 == 0:
                    side = 1 if ((dy // 7 + idx) % 2 == 0) else -1
                    leaf_len = 4 + (idx % 3) + (1 if dy < above_h * 0.55 else 0)
                    for lx in range(1, leaf_len + 1):
                        ly = py - int(round(math.sin(lx / leaf_len * 2.2) * 1.5)) + (lx // 3)
                        put(im, px + side * lx, ly, PAL["leaf_h"] if lx < leaf_len - 1 else PAL["neon_g"])
                        if lx < leaf_len - 1:
                            put(im, px + side * lx, ly + 1, PAL["pine_l"])
            # 破水白沫波纹
            surf_x = kx + int(round(math.sin(phase) * 2.6))
            for wx in (-3, -2, 2, 3):
                put(im, surf_x + wx, ky, PAL["snow"] if abs(wx) == 2 else PAL["water_h"])
            # 顶部自然飘垂的藻梢与金绿浮囊果
            top_x = kx + int(round(math.sin(above_h * freq + phase) * 5.4 + above_h * lean))
            top_y = ky - above_h
            put(im, top_x, top_y, PAL["leaf_h"])
            if st >= 2 and (idx % 2 == 0 or above_h > 30):
                put(im, top_x + 1, top_y, PAL["gold_h"])
                put(im, top_x, top_y - 1, PAL["neon_g"])
        imgs.append(im)
    out.append(save_landmark(pub / "water/kelp-forest-sanctuary", imgs, make_meta(
        "kelp-forest-sanctuary", "深海巨藻森林", "海底藻根 → 破水巨藻 → 散落藻丛 → 扎根深海的广域巨藻林",
        "water", "nature", W, H, CX, CY, 0.42, "none",
        ["海底藻根", "破水巨藻", "散落藻丛", "深海巨藻林"],
        None, [{"type": "swimming_fish", "dx": 0, "dy": 8, "rx": 58, "ry": 16, "count": 10, "color": "#ffd25a"}],
    )))

    # 06. 深海幽灵沉船（v3 彻底重做：优雅弧形古典三桅幽灵帆船！彻底去掉尾箱子，画出清晰弯曲船首、弧形木壳、三道鼓风破帆与幽绿船尾灯！）
    W, H, CX, CY = 168, 140, 84, 104
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        hl = 20 + st * 8
        # 优雅流线弯曲古典帆船船体（左尖翘船首 → 弧形中腹 → 微微上扬的优雅船尾曲线，绝非方箱子！）
        for dx in range(-hl, hl + 1):
            u = dx / max(1, hl)
            keel_y = CY + 2 - int(round((u * u) * 7)) - int(round(u * 4))
            deck_h = int(round((11 + st * 2) * (1 - 0.35 * abs(u)) + (5 if u > 0.45 else 0)))
            for dy in range(deck_h):
                if dy == deck_h - 1:
                    c = PAL["neon_g"] if dx % 6 == 0 else PAL["ivory_d"]
                elif dy >= deck_h - 3:
                    c = PAL["wood_l"] if dx < 0 else PAL["wood_m"]
                else:
                    c = PAL["wood_d"] if (dy % 3 != 0) else PAL["obs_l"]
                put(im, CX + dx, keel_y - dy, c)
            # 船舷发光小圆炮窗/幽灵舷窗
            if dx % 8 == 0 and abs(dx) < hl - 6:
                put(im, CX + dx, keel_y - deck_h // 2, PAL["neon_g"])
        # 船首向前斜伸的尖锐船首斜桅 + 船尾暖绿提灯
        draw_line(im, CX - hl, CY - 7, CX - hl - 16, CY - 16, PAL["wood_l"])
        put(im, CX + hl - 1, CY - 14 - st, PAL["neon_g"])
        put(im, CX + hl - 1, CY - 15 - st, PAL["snow"])
        if st >= 2:
            # 高耸优雅的弧形双/三桅杆 + 鼓风破洞幽灵帆
            masts = [(-10, 26 + st * 5, 13), (8, 22 + st * 4, 11)]
            if st == 4:
                masts.append((22, 18 + st * 3, 9))
            for mx, mh, sw in masts:
                for dy in range(mh):
                    put(im, CX + mx, CY - 10 - dy, PAL["wood_d"])
                if st >= 3:
                    for dy in range(6, mh - 3):
                        t = (dy - 6) / max(1, mh - 9)
                        bulge = int(round(math.sin(t * math.pi) * 4))
                        for sx in range(-sw // 2, sw // 2 + 1):
                            if (sx * 3 + dy) % 9 == 0:
                                continue  # 破烂幽灵帆孔洞
                            c = PAL["snow"] if sx < -1 else (PAL["tech_h"] if dy % 3 != 0 else PAL["neon_g"])
                            put(im, CX + mx + sx - bulge, CY - 10 - dy, c)
        # 船体周围白色海面吃水浪花
        for dx in range(-hl - 3, hl + 4, 3):
            u = dx / max(1, hl)
            put(im, CX + dx, CY + 3 - int(round((u * u) * 5)) - int(round(u * 3)), PAL["snow"] if dx % 6 == 0 else PAL["water_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "water/sunken-galleon-treasure", imgs, make_meta(
        "sunken-galleon-treasure", "深海幽灵帆船", "幽灵船首 → 双桅残舰 → 破帆幽灵船 → 沧海三桅幽灵巨帆船",
        "water", "wonder", W, H, CX, CY, 0.38, "none",
        ["幽灵船首", "双桅残舰", "破帆鬼船", "三桅幽灵船"],
        [{"dx": 28, "dy": -18, "color": "#84f2a8"}], [{"type": "swimming_fish", "dx": 0, "dy": 6, "rx": 42, "ry": 14, "count": 7, "color": "#8ee8ff"}],
    )))

    # 07. 巨型波浪砗磲珍珠礁
    W, H, CX, CY = 148, 118, 74, 90
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        rx = 14 + st * 6
        draw_dome(im, CX, CY + 2, rx, rx // 2 + 2, (PAL["stone_m"], PAL["ivory_d"], PAL["ivory_h"], PAL["snow"]), rim=PAL["shroom_h"])
        if st >= 2:
            pr = 3 + st
            for dy in range(-pr, pr + 1):
                for dx in range(-pr, pr + 1):
                    if dx * dx + dy * dy <= pr * pr:
                        put(im, CX + dx, CY - 4 + dy, PAL["snow"] if dx <= 0 and dy <= 0 else PAL["sakura_p"])
        if st == 4:
            for ox in (-30, 30):
                draw_dome(im, CX + ox, CY + 9, 10, 6, (PAL["sakura_m"], PAL["sakura_h"], PAL["ivory_h"], PAL["snow"]), rim=PAL["gold_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "water/giant-clam-pearl-atoll", imgs, make_meta(
        "giant-clam-pearl-atoll", "巨型砗磲珍珠礁", "幼贝礁石 → 微光蚌珠 → 巨型紫边砗磲 → 海底明珠大贝礁",
        "water", "nature", W, H, CX, CY, 0.34, "none",
        ["幼贝礁石", "微光蚌珠", "紫边砗磲", "明珠大贝礁"],
        [{"dx": 0, "dy": -4, "color": "#fff8dc", "isBeacon": True}], None,
    )))

    # 08. 水上漂浮花船灯笼市集
    W, H, CX, CY = 160, 122, 80, 94
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        boats = [(0, 0)]
        if st >= 2:
            boats.append((-26, 7))
        if st >= 3:
            boats.append((28, -4))
        if st == 4:
            boats.extend([(-14, -15), (18, 13)])
        for bx, by in boats:
            draw_iso_box(im, CX + bx, CY + by, 11, 5, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 420 + bx)
            draw_gable_roof(im, CX + bx, CY + by - 3, 13, 6, 7, PAL["cloth_h"], PAL["cloth_d"], PAL["gold_h"], upturn=True)
            put(im, CX + bx - 7, CY + by - 2, PAL["gold_h"])
            put(im, CX + bx + 7, CY + by - 2, PAL["gold_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "water/floating-lantern-market", imgs, make_meta(
        "floating-lantern-market", "水上花船灯笼市集", "孤舟灯火 → 双船水驿 → 花船灯市 → 不夜水上灯笼大集",
        "water", "sanctuary", W, H, CX, CY, 0.36, "none",
        ["孤舟灯火", "双船水驿", "花船灯市", "水上灯笼集"],
        [{"dx": 0, "dy": -4, "color": "#fff0a0"}, {"dx": -26, "dy": 3, "color": "#efc247"}], None,
    )))

    # 09. 深海海龙全骨珊瑚礁（带龙头骨+粗壮龙肋+彩色珊瑚附生！）
    W, H, CX, CY = 168, 124, 84, 96
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for k in range(st + 2):
            rx = CX - 38 + k * 14
            ry = CY + 5 - (k % 2) * 4
            for deg in range(12, 169, 4):
                rad = math.radians(deg)
                x = rx + int(round(math.cos(rad) * 12))
                y = ry - int(round(math.sin(rad) * (12 + k * 2)))
                put(im, x, y, PAL["snow"] if deg < 90 else PAL["water_p"])
                put(im, x, y + 1, PAL["ivory_m"])
            if st >= 3:
                draw_dome(im, rx, ry - 11 - k * 2, 4, 3, CORAL4)
        if st >= 3:
            draw_dome(im, CX + 34, CY + 2, 11, 8, (PAL["ivory_d"], PAL["ivory_m"], PAL["ivory_h"], PAL["snow"]))
            put(im, CX + 38, CY - 1, PAL["tech_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "water/sea-dragon-skeleton-reef", imgs, make_meta(
        "sea-dragon-skeleton-reef", "海龙全骨珊瑚礁", "海底龙骨 → 粗壮龙脊 → 龙头珊瑚礁 → 沧海海龙巨骨圣礁",
        "water", "nature", W, H, CX, CY, 0.38, "none",
        ["海底龙骨", "粗壮龙脊", "龙头珊瑚礁", "海龙巨骨礁"],
        [{"dx": 38, "dy": -1, "color": "#76ecff"}], [{"type": "swimming_fish", "dx": 0, "dy": -6, "rx": 50, "ry": 16, "count": 9, "color": "#ff9872"}],
    )))

    # 10. 深海热液锥形黑烟囱与红冠管虫群（彻底告别方柱！改为立体自然圆锥火山烟囱+发光红白管虫！）
    W, H, CX, CY = 140, 130, 70, 102
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        vents = [(0, 2, 16 + st * 9, 8 + st)]
        if st >= 2:
            vents.append((-18, 6, 13 + st * 5, 7))
        if st >= 3:
            vents.append((20, 4, 12 + st * 5, 7))
        for vx, vy, vh, vr in vents:
            for dy in range(vh):
                t = dy / max(1, vh - 1)
                hw = max(2, int(round(vr * (1 - t * 0.65))))
                for dx in range(-hw, hw + 1):
                    c = PAL["lava_h"] if (dy >= vh - 2 and abs(dx) <= 1) else (PAL["stone_l"] if dx < -hw // 3 else (PAL["obs_l"] if dx < hw // 3 else PAL["obs_d"]))
                    put(im, CX + vx + dx, CY + vy - dy, c)
        if st >= 3:
            # 烟囱脚底红冠白柄深海管虫群
            for tx in (-26, -10, 10, 28):
                for dy in range(6):
                    put(im, CX + tx, CY + 8 - dy, PAL["ivory_h"])
                put(im, CX + tx, CY + 2, PAL["cloth_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "water/hydrothermal-black-smoker", imgs, make_meta(
        "hydrothermal-black-smoker", "深海热液锥塔管虫", "海底热缝 → 硫磺矿锥 → 红冠管虫塔 → 深渊热液奇观群",
        "water", "nature", W, H, CX, CY, 0.32, "none",
        ["海底热缝", "硫磺矿锥", "红冠管虫", "热液烟囱群"],
        [{"dx": 0, "dy": -50, "color": "#f6862c"}], [{"type": "chimney_smoke", "dx": 0, "dy": -54, "seed": 2}, {"type": "chimney_smoke", "dx": -18, "dy": -36, "seed": 7}],
    )))

    # 11. 海洋生态网箱养殖浮台
    W, H, CX, CY = 156, 118, 78, 90
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        rings = [(0, 0), (-28, 5), (28, -4), (0, -16)][:st]
        for rx, ry in rings:
            for deg in range(0, 360, 5):
                rad = math.radians(deg)
                put(im, CX + rx + int(round(math.cos(rad) * 15)), CY + ry + int(round(math.sin(rad) * 7)), PAL["cloth_h"] if deg % 30 < 15 else PAL["snow"])
                put(im, CX + rx + int(round(math.cos(rad) * 14)), CY + ry + int(round(math.sin(rad) * 6)), PAL["wood_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "water/floating-aquaculture-rings", imgs, make_meta(
        "floating-aquaculture-rings", "深海生态养殖环", "单环鱼箱 → 双环渔场 → 三环牧场 → 蔚蓝海洋生态牧场",
        "water", "sanctuary", W, H, CX, CY, 0.36, "none",
        ["单环鱼箱", "双环渔场", "三环牧场", "海洋大牧场"],
        None, [{"type": "swimming_fish", "dx": 0, "dy": -2, "rx": 40, "ry": 15, "count": 10, "color": "#7ce8ff"}],
    )))

    # 12. 荧光海月水母群（v3 标志性重做：1 只巨型主角发光水母半沉海中、半破水面而出，洁白吃水浪花环绕发光伞盖、荧光触须沉入海底 + 5~6 只通透小发光水母随机散布全海域！）
    W, H, CX, CY = 176, 140, 88, 74
    JELLY_PALS = [
        (PAL["shroom_m"], PAL["shroom_h"], PAL["tech_m"], PAL["tech_h"], PAL["snow"]),
        (PAL["water_m"], PAL["tech_m"], PAL["tech_h"], PAL["snow"], PAL["snow"]),
        (PAL["sakura_d"], PAL["sakura_m"], PAL["sakura_h"], PAL["sakura_p"], PAL["snow"]),
    ]

    def draw_hero_jelly(im: Image.Image, jx: int, wy: int, rx: int, bell_h: int, tent_len: int) -> None:
        # 1. 水下拖曳的荧光丝带口腕与发光珠串触须（从水面 wy 向下深沉海中！）
        n_tent = max(7, rx // 2 + 2)
        for i in range(n_tent):
            u = (i / max(1, n_tent - 1)) * 2.0 - 1.0
            tx0 = jx + int(round(u * (rx - 3)))
            ln = int(round(tent_len * (0.62 + 0.38 * (1.0 - abs(u) * 0.65))))
            is_ribbon = (abs(u) < 0.45)
            for dy in range(1, ln + 1):
                sway = int(round(math.sin(dy * 0.24 + i * 1.3) * (1.6 + dy * 0.04)))
                px = tx0 + sway
                py = wy + dy
                if is_ribbon:
                    c = PAL["sakura_p"] if dy % 4 == 0 else (PAL["shroom_h"] if dy < ln * 0.65 else PAL["shroom_m"])
                    put(im, px, py, c)
                    put(im, px + 1, py, PAL["tech_h"] if dy % 5 == 0 else PAL["shroom_m"])
                else:
                    c = PAL["snow"] if dy % 6 == 0 else (PAL["tech_h"] if dy < ln * 0.6 else PAL["tech_m"])
                    put(im, px, py, c)

        # 2. 破水而出的清脆白浪吃水环（紧贴半潜伞盖与海面交界！）
        foam_rx = rx + 4
        foam_ry = max(4, int(round(rx * 0.34)))
        for deg in range(0, 360, 6):
            rad = math.radians(deg)
            fx = jx + int(round(math.cos(rad) * foam_rx))
            fy = wy + int(round(math.sin(rad) * foam_ry))
            put(im, fx, fy, PAL["snow"] if deg % 18 == 0 else PAL["water_p"])
            if deg % 12 == 0:
                fx2 = jx + int(round(math.cos(rad) * (foam_rx + 3)))
                fy2 = wy + int(round(math.sin(rad) * (foam_ry + 1.5)))
                put(im, fx2, fy2, PAL["water_h"])

        # 3. 半浮出海面的发光透明巨型伞盖（穹顶饱满通透，带内部发光马蹄腺体、放射荧光肋与扇贝裙边！）
        skirt = max(3, rx // 4)
        for dy in range(-bell_h, skirt + 1):
            for dx in range(-rx, rx + 1):
                if dy <= 0:
                    d = math.hypot(dx / max(1, rx), dy / max(1, bell_h))
                    if d > 1.0:
                        continue
                else:
                    # 水面处波浪状扇贝伞缘
                    scallop = math.sin(dx * 0.55) * 1.2
                    max_s = math.sqrt(max(0.0, 1.0 - (dx / max(1, rx)) ** 2)) * skirt + scallop
                    if dy > max_s:
                        continue
                    d = math.hypot(dx / max(1, rx), dy / max(1, skirt + 2))
                nx = dx / max(1, rx)
                ny = dy / max(1, bell_h)
                # 内部发光脉纹与荧光心核
                rib = abs(math.sin(nx * math.pi * 4.0)) < 0.14
                core = math.hypot(nx * 1.4, (ny + 0.38) * 1.5) < 0.48
                rim_edge = (d > 0.84) or (dy > skirt - 2)
                if core:
                    c = PAL["snow"] if (dx + dy) % 3 == 0 else PAL["sakura_p"]
                elif rim_edge:
                    c = PAL["shroom_h"] if nx < 0.25 else PAL["shroom_m"]
                elif rib:
                    c = PAL["snow"] if ny < -0.2 else PAL["tech_h"]
                else:
                    light = -nx * 0.45 - ny * 0.6
                    if light > 0.45:
                        c = PAL["snow"]
                    elif light > 0.12:
                        c = PAL["tech_h"]
                    elif light > -0.22:
                        c = PAL["tech_m"]
                    else:
                        c = PAL["shroom_h"]
                put(im, jx + dx, wy + dy, c)
        # 前缘吃水白浪点缀（覆盖在伞盖底缘前方，强化半沉半浮的真实入水感！）
        for deg in range(15, 166, 9):
            rad = math.radians(deg)
            fx = jx + int(round(math.cos(rad) * (rx + 2)))
            fy = wy + int(round(math.sin(rad) * foam_ry))
            put(im, fx, fy, PAL["snow"])
            put(im, fx, fy + 1, PAL["water_p"])

    def draw_small_jelly(im: Image.Image, jx: int, jy: int, rx: int, ry: int, tent_len: int, pal_idx: int = 0) -> None:
        pal = JELLY_PALS[pal_idx % len(JELLY_PALS)]
        # 水下细触须
        for i in range(-2, 3):
            tx = jx + int(round(i * rx * 0.34))
            ln = max(5, tent_len - abs(i) * 2)
            for dy in range(1, ln + 1):
                ox = int(round(math.sin(dy * 0.35 + i + jx) * 1.0))
                put(im, tx + ox, jy + dy, pal[3] if dy < ln // 2 else pal[1])
        # 通透小发光伞盖
        draw_dome(im, jx, jy, rx, ry, (pal[0], pal[1], pal[2], pal[4]))
        put(im, jx - max(1, rx // 3), jy - max(1, ry // 2), PAL["snow"])
        # 轻柔水面涟漪弧
        for wx in (-rx - 1, -rx, rx, rx + 1):
            put(im, jx + wx, jy + 1, PAL["water_p"] if abs(wx) == rx else PAL["water_h"])

    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 后排散布的小水母（非对称随机错落）
        if st >= 3:
            draw_small_jelly(im, CX - 46, CY - 14, 7, 5, 11, 1)
            draw_small_jelly(im, CX + 44, CY - 12, 8, 6, 12, 2)
        if st == 4:
            draw_small_jelly(im, CX + 18, CY - 22, 6, 4, 9, 0)
            draw_small_jelly(im, CX - 60, CY + 8, 7, 5, 11, 2)
        # 标志性主角巨型发光水母（半沉海下、半浮出海面！）
        h_rx = [12, 17, 22, 27][st - 1]
        h_bh = [11, 16, 22, 29][st - 1]
        h_tl = [16, 24, 33, 42][st - 1]
        draw_hero_jelly(im, CX - 4, CY + 2, h_rx, h_bh, h_tl)
        # 前排散布的通透小发光水母
        if st >= 2:
            draw_small_jelly(im, CX + 38, CY + 14, 7 + st // 2, 5, 10 + st, 1)
            draw_small_jelly(im, CX - 40, CY + 18, 6 + st // 2, 5, 10 + st, 0)
        if st == 4:
            draw_small_jelly(im, CX + 58, CY + 4, 8, 6, 13, 0)
            draw_small_jelly(im, CX - 22, CY + 28, 7, 5, 11, 1)
            draw_small_jelly(im, CX + 24, CY + 26, 6, 4, 10, 2)
        imgs.append(im)
    out.append(save_landmark(pub / "water/crystal-jellyfish-bell", imgs, make_meta(
        "crystal-jellyfish-bell", "深海荧光水母群", "破水幼母 → 双星海月 → 浮海巨母 → 半潜发光巨水母星海",
        "water", "nature", W, H, CX, CY, 0.40, "none",
        ["破水幼母", "双星海月", "浮海巨母", "巨水母星海"],
        [{"dx": -4, "dy": -12, "color": "#dcfdff"}, {"dx": 38, "dy": 12, "color": "#f2c8ff"}],
        [{"type": "swimming_fish", "dx": 0, "dy": 14, "rx": 54, "ry": 16, "count": 7, "color": "#d498f8"}],
    )))

    # 13. 复古黄铜深海潜球科考站
    W, H, CX, CY = 136, 126, 68, 98
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX, CY + 2, 15 + st * 3, 7 + st, 4, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 451)
        draw_dome(im, CX, CY - 2, 10 + st * 2, 11 + st * 2, GOLD4, rim=PAL["wood_d"], finial=PAL["tech_h"])
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                if dx * dx + dy * dy <= 9:
                    put(im, CX + dx, CY - 8 - st + dy, PAL["tech_h"] if dx <= 0 else PAL["water_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "water/ocean-research-bathysphere", imgs, make_meta(
        "ocean-research-bathysphere", "黄铜深海潜球站", "浮标潜舱 → 黄铜潜球 → 海洋科考台 → 鹦鹉螺深海科考站",
        "water", "wonder", W, H, CX, CY, 0.3, "none",
        ["浮标潜舱", "黄铜潜球", "海洋科考台", "深海科考站"],
        [{"dx": 0, "dy": -12, "color": "#76ecff"}], None,
    )))

    # 14. 伯利兹多层渐变大蓝洞（碧绿外礁环 → 浅蓝阶梯 → 深邃幽蓝海眼！）
    W, H, CX, CY = 164, 118, 82, 90
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        rx, ry = 18 + st * 10, 9 + st * 5
        draw_pool(im, CX, CY + 2, rx, ry, (PAL["water_h"], PAL["water_l"], PAL["neon_g"], PAL["water_p"]), PAL["sand_h"], PAL["water_m"])
        draw_pool(im, CX, CY + 2, int(rx * 0.72), int(ry * 0.72), (PAL["obs_d"], PAL["star_d"], PAL["water_d"], PAL["water_m"]), PAL["water_p"], PAL["water_d"])
        imgs.append(im)
    out.append(save_landmark(pub / "water/narwhal-ice-floe-arch", imgs, make_meta(
        "narwhal-ice-floe-arch", "伯利兹沧海大蓝洞", "浅礁暗涡 → 翡翠环礁 → 阶梯蓝洞 → 伯利兹沧海大蓝洞",
        "water", "nature", W, H, CX, CY, 0.38, "none",
        ["浅礁暗涡", "翡翠环礁", "阶梯蓝洞", "沧海大蓝洞"],
        [{"dx": 0, "dy": 2, "color": "#76ecff"}], [{"type": "swimming_fish", "dx": 0, "dy": 2, "rx": 46, "ry": 16, "count": 9, "color": "#9ef4ff"}],
    )))

    # 15. 沧海巨龟背负桃林仙岛（巨龟+桃花林+飞檐红亭+瀑布泻海！）
    W, H, CX, CY = 156, 126, 78, 98
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        rx = 16 + st * 6
        draw_dome(im, CX, CY + 2, rx, rx // 2 + 4, (PAL["pine_d"], PAL["pine_l"], PAL["leaf_m"], PAL["leaf_h"]), rim=PAL["wood_d"])
        draw_dome(im, CX + rx + 6, CY + 1, 7, 5, (PAL["pine_d"], PAL["leaf_m"], PAL["leaf_h"], PAL["leaf_p"]))
        put(im, CX + rx + 8, CY - 1, PAL["obs_d"])
        if st >= 2:
            draw_canopy(im, CX - 10, CY - rx // 2 - 4, 11, 6, SAKURA5, 460)
        if st >= 3:
            draw_iso_box(im, CX + 6, CY - rx // 2 - 1, 8, 4, 8, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 461)
            draw_gable_roof(im, CX + 6, CY - rx // 2 - 9, 11, 6, 6, PAL["cloth_h"], PAL["cloth_d"], PAL["gold_h"], upturn=True)
        if st == 4:
            for dy in range(14):
                put(im, CX - 2, CY - rx // 2 + 2 + dy, PAL["water_p"] if dy % 2 == 0 else PAL["water_h"])
        imgs.append(im)
    out.append(save_landmark(pub / "water/turtle-island-back", imgs, make_meta(
        "turtle-island-back", "沧海巨龟桃林仙岛", "浮海巨龟 → 桃林龟背 → 飞檐龟阁 → 蓬莱飞瀑巨龟仙岛",
        "water", "nature", W, H, CX, CY, 0.36, "none",
        ["浮海巨龟", "桃林龟背", "飞檐龟阁", "蓬莱巨龟岛"],
        [{"dx": 6, "dy": -24, "color": "#fff0a0"}], [{"type": "swimming_fish", "dx": 0, "dy": 8, "rx": 42, "ry": 13, "count": 7, "color": "#ffd25a"}],
    )))

    # 16. 海神三叉戟断崖石碑
    W, H, CX, CY = 132, 134, 66, 106
    imgs = []
    for st in range(1, 5):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX, CY, 13 + st * 2, 6 + st, 6 + st * 2, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 471)
        th = 18 + st * 11
        for dy in range(th):
            put(im, CX, CY - 6 - st * 2 - dy, PAL["gold_h"])
            put(im, CX - 1, CY - 6 - st * 2 - dy, PAL["gold_l"])
            put(im, CX + 1, CY - 6 - st * 2 - dy, PAL["gold_m"])
        if st >= 2:
            top_y = CY - 6 - st * 2 - th
            span = 7 + st * 2
            for dx in range(-span, span + 1):
                put(im, CX + dx, top_y + 6, PAL["gold_h"])
            for sx in (-span, 0, span):
                for dy in range(13):
                    put(im, CX + sx, top_y + 6 - dy, PAL["gold_h"] if dy < 11 else PAL["snow"])
        imgs.append(im)
    out.append(save_landmark(pub / "water/poseidon-trident-monument", imgs, make_meta(
        "poseidon-trident-monument", "海神三叉戟巨碑", "海石基座 → 黄金戟柄 → 波塞冬三叉戟 → 沧海神戟巨碑",
        "water", "wonder", W, H, CX, CY, 0.3, "none",
        ["海石基座", "黄金戟柄", "海神三叉戟", "沧海神戟碑"],
        [{"dx": 0, "dy": -70, "color": "#dcfdff", "isBeacon": True}], None,
    )))
    return out


def build_nature_expand(pub: Path) -> list[dict]:
    return build_land_extra(pub) + build_coast_extra(pub) + build_water_extra(pub)
