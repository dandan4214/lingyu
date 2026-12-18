"""
灵屿 · 第四批精选扩充（Part A：7 套高精雕奇观）
- 滨海 (coast × 2):
  1. 巨型海螺壳音乐厅（conch-shell-concert-hall）
  2. 海边复古邮局与漂流瓶塔（coastal-drift-bottle-post）
- 陆地 (land × 1):
  3. 托斯卡纳葡萄酒庄园（tuscan-vineyard-winery）
- 岩浆 (lava × 2):
  4. 火元素红莲火山温泉池（fire-lotus-lava-springs）
  5. 焦土红叶烈焰枫树林（ember-crimson-maple-grove）
- 毒沼 (swamp × 2):
  6. 幽灵南瓜灯稻草人迷雾田（ghost-pumpkin-scarecrow-bog）
  7. 巨型发光睡莲水上亭台（giant-glow-lotus-pavilion）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import (
    PAL,
    draw_3d_tapered_tube,
    draw_canopy,
    draw_dome,
    draw_gable_roof,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_pool,
    draw_sparkle,
    draw_thick_seg,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])
IVORY_TOP = (PAL["ivory_h"], PAL["ivory_m"])
IVORY_L = (PAL["ivory_m"], PAL["stone_l"])
IVORY_R = (PAL["stone_l"], PAL["stone_m"])
LEAF5 = (PAL["pine_d"], PAL["pine_l"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_h"])


def _ellipse(img: Image.Image, cx: float, cy: float, rx: float, ry: float, fn) -> None:
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


def _draw_palm(img: Image.Image, bx: int, by: int, h: int, lean: int = 1) -> None:
    for dz in range(h):
        ox = int(round(math.sin(dz / max(1, h) * 1.6) * 4 * lean))
        put(img, bx + ox, by - dz, PAL["wood_l"] if dz % 3 == 0 else PAL["wood_m"])
        put(img, bx + ox + 1, by - dz, PAL["wood_d"])
    tx = bx + int(round(math.sin(1.6) * 4 * lean))
    ty = by - h
    for dx_e, dy_e in ((-11, 3), (-8, -5), (0, -7), (9, -4), (11, 4)):
        for s in range(1, 10):
            u = s / 9.0
            px = tx + int(round(dx_e * u))
            py = ty + int(round(dy_e * u + u * u * 3.5))
            put(img, px, py, PAL["leaf_h"] if u < 0.6 else PAL["leaf_l"])
            put(img, px, py + 1, PAL["pine_l"])


def _draw_music_note(img: Image.Image, nx: int, ny: int, col: RGBA) -> None:
    put(img, nx, ny, col)
    put(img, nx + 1, ny, col)
    for dz in range(1, 6):
        put(img, nx + 1, ny - dz, col)
    put(img, nx + 2, ny - 5, col)
    put(img, nx + 3, ny - 4, col)


# =============================================================================
# 1. COAST: 巨型海螺壳音乐厅
# =============================================================================
def craft_conch_shell_concert_hall(pub: Path) -> dict:
    """滨海：巨型海螺壳音乐厅：沙滩彩螺 → 半埋巨螺 → 螺旋拱门舞台 → 巨型海螺壳露天音乐厅"""
    W, H = 184, 146
    CX, CY = 92, 98

    SH_XD = (142, 74, 86, 255)
    SH_D = (188, 102, 112, 255)
    SH_M = (228, 146, 142, 255)
    SH_L = (248, 194, 178, 255)
    SH_H = (255, 236, 224, 255)
    IN_D = (118, 56, 78, 255)
    IN_M = (206, 116, 132, 255)
    IN_L = (252, 186, 184, 255)

    def draw_conch_hall(img: Image.Image, cx: int, by: int, scale: float, open_stage: bool = True) -> None:
        # 真正 3D 立体螺旋海螺音乐厅：带深色立体螺沟阴影、3D 渐缩螺旋脊柱、外翻珍珠母贝厚唇、声学内肋与华丽舞台细节！
        # 1. 右后方 5 圈立体 3D 螺塔（每圈之间加清晰深绯褐螺沟阴影线，彻底告别平圆圈！）
        whorls = [
            (28, -3, 5.5, 4.5),
            (22, -6, 8.5, 7.0),
            (14, -10, 12.5, 10.5),
            (4, -14, 17.5, 15.0),
            (-7, -17, 23.0, 20.0),
        ]
        for wi, (wx, wy, wrx, wry) in enumerate(whorls):
            sx = cx + int(round(wx * scale))
            sy = by + int(round(wy * scale))
            rx = max(3, int(round(wrx * scale)))
            ry = max(3, int(round(wry * scale)))
            for dy in range(-ry, ry + 1):
                for dx in range(-rx, rx + 1):
                    nx = dx / rx
                    ny = dy / ry
                    d2 = nx * nx + ny * ny
                    if d2 <= 1.0:
                        nz = math.sqrt(max(0.0, 1.0 - d2))
                        # 3D 球面法线光照 + 螺旋缝深阴影！
                        lit = -nx * 0.45 - ny * 0.65 + nz * 0.45
                        groove = (nx > 0.62 and wi < len(whorls) - 1)
                        rib = (abs(math.sin((nx * 5.0 + ny * 3.0))) < 0.14)
                        if groove:
                            c = SH_XD
                        elif lit > 0.68:
                            c = SH_H
                        elif lit > 0.32:
                            c = SH_L if not rib else SH_H
                        elif lit > -0.05:
                            c = SH_M if not rib else SH_L
                        elif lit > -0.42:
                            c = SH_D
                        else:
                            c = SH_XD
                        put(img, sx + dx, sy + dy, c)
            # 立体海螺肩棘（每圈顶部突起一排粉白小棘突！）
            for sp in (-1, 0, 1):
                put(img, sx + sp * int(round(3 * scale)), sy - ry - (1 if sp == 0 else 0), SH_H)
                put(img, sx + sp * int(round(3 * scale)), sy - ry + 1, SH_D)

        # 2. 朝向左前方宏伟张开的 3D 珍珠母贝声学穹口 + 阶梯内肋 + 管风琴 + 指挥台！
        if open_stage:
            mx = cx - int(round(13 * scale))
            my = by - int(round(15 * scale))
            orx = max(7, int(round(16 * scale)))
            ory = max(6, int(round(16 * scale)))
            for dy in range(-ory, ory + 1):
                for dx in range(-orx, orx + 1):
                    nx = dx / orx
                    ny = dy / ory
                    d2 = nx * nx + ny * ny
                    if d2 <= 1.0:
                        if d2 > 0.80:
                            # 3D 卷边厚螺唇（外缘高光、内折暗影）
                            c = SH_H if (ny < 0.1 and d2 < 0.92) else (SH_L if d2 < 0.95 else SH_XD)
                        elif d2 > 0.52:
                            # 穹顶放射状声学肋条
                            ang = math.atan2(ny, nx)
                            rib = math.sin(ang * 10.0) > 0.35
                            c = IN_L if (rib or ny < -0.2) else IN_M
                        else:
                            # 深邃温暖的音乐厅内舞台背景
                            c = IN_M if ny < -0.15 else (IN_D if d2 > 0.18 else (72, 32, 54, 255))
                        put(img, mx + dx, my + dy, c)
            # 厅内金色大管风琴排管 + 红色天鹅绒幕布边 + 暖光聚光灯 + 小谱架！
            for ox in (-6, -4, -2, 0, 2, 4, 6):
                gh = max(4, int(round((11 - abs(ox) * 0.9) * scale)))
                for dz in range(gh):
                    put(img, mx + int(round(ox * scale)), my + int(round(6 * scale)) - dz, PAL["snow"] if dz == gh - 1 else (PAL["gold_h"] if ox % 4 == 0 else PAL["gold_m"]))
            # 穹顶顶部三盏暖金舞台吊灯
            for lx in (-5, 0, 5):
                put(img, mx + int(round(lx * scale)), my - int(round(8 * scale)), PAL["snow"])
                put(img, mx + int(round(lx * scale)), my - int(round(7 * scale)), PAL["gold_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s1, CX, CY + 6, 22, 9, (132, 114, 82, 255))
    draw_conch_hall(s1, CX, CY + 4, 0.52, open_stage=False)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s2, CX, CY + 8, 32, 13, (132, 114, 82, 255))
    draw_iso_box(s2, CX - 10, CY + 6, 16, 8, 4, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 11)
    draw_conch_hall(s2, CX + 4, CY + 4, 0.78, open_stage=True)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s3, CX, CY + 10, 44, 17, (132, 114, 82, 255))
    draw_iso_box(s3, CX - 12, CY + 10, 26, 12, 5, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 12)
    draw_conch_hall(s3, CX + 6, CY + 4, 1.05, open_stage=True)
    _draw_palm(s3, CX + 42, CY + 6, 20, 1)
    _draw_music_note(s3, CX - 26, CY - 18, PAL["gold_h"])

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s4, CX, CY + 12, 56, 22, (132, 114, 82, 255))
    # 半圆形海滨木质观演露台与观众席长椅
    draw_iso_box(s4, CX - 12, CY + 14, 34, 16, 6, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 13)
    for bx, by in ((-32, 18), (-20, 22), (-8, 25)):
        draw_line(s4, CX + bx, CY + by, CX + bx + 9, CY + by - 4, PAL["ivory_h"])
        draw_line(s4, CX + bx, CY + by + 1, CX + bx + 9, CY + by - 3, PAL["wood_d"])
    draw_conch_hall(s4, CX + 10, CY + 4, 1.32, open_stage=True)
    # 两侧摇曳椰树 + 暖光舞台立灯 + 飘浮金音符
    _draw_palm(s4, CX + 50, CY + 6, 24, 1)
    _draw_palm(s4, CX - 48, CY + 4, 19, -1)
    for lx, ly in ((-38, 12), (4, 22)):
        for dz in range(9):
            put(s4, CX + lx, CY + ly - dz, PAL["wood_d"])
        put(s4, CX + lx, CY + ly - 9, PAL["gold_h"])
        put(s4, CX + lx, CY + ly - 10, PAL["snow"])
    _draw_music_note(s4, CX - 28, CY - 26, PAL["gold_h"])
    _draw_music_note(s4, CX - 12, CY - 38, PAL["sakura_h"])
    _draw_music_note(s4, CX + 4, CY - 34, PAL["tech_h"])

    base = "/assets/landmarks/coast/conch-shell-concert-hall"
    return save_landmark(
        pub / "coast/conch-shell-concert-hall",
        [s1, s2, s3, s4],
        {
            "id": "conch-shell-concert-hall",
            "name": "巨型海螺壳音乐厅",
            "subtitle": "沙滩彩螺 → 半埋巨螺 → 螺旋舞台 → 巨型海螺壳露天音乐厅",
            "theme": "coast",
            "medium": "coast",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "沙滩彩螺", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "半埋巨螺", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {
                    "stage": 3,
                    "label": "螺旋舞台",
                    "minRichness": 0.58,
                    "src": f"{base}/stage_3.png",
                    "glows": [{"dx": -6, "dy": -12, "color": "#ffe28a"}],
                    "animFx": [{"type": "musical_notes", "dx": 0, "dy": -26, "rx": 36, "height": 34, "count": 7, "color": "#ffe890"}],
                },
                {
                    "stage": 4,
                    "label": "海螺音乐厅",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -6, "dy": -16, "color": "#ffdf88"}, {"dx": -38, "dy": 2, "color": "#fff0a0"}, {"dx": 4, "dy": 12, "color": "#fff0a0"}],
                    "animFx": [
                        {"type": "musical_notes", "dx": 0, "dy": -26, "rx": 36, "height": 34, "count": 7, "color": "#ffe890"},
                        {"type": "fireflies", "dx": -8, "dy": -24, "rx": 44, "ry": 22, "count": 12, "color": "#ffe89a"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 2. COAST: 巨型漂流瓶秘境湾（去掉邮局与塔！改为 45° 斜插海浪中的巨型发光漂流瓶 + 满湾起伏的各色小漂流瓶！）
# =============================================================================
def craft_coastal_drift_bottle_post(pub: Path) -> dict:
    """滨海：巨型漂流瓶秘境湾：沙滩小瓶 → 三瓶随波 → 斜插大瓶 → 巨型斜插海面发光漂流瓶群湾"""
    W, H = 184, 148
    CX, CY = 92, 98

    GL_D = (68, 152, 178, 255)
    GL_M = (124, 212, 232, 255)
    GL_L = (196, 246, 252, 255)
    GL_H = (248, 254, 255, 255)

    def draw_tilted_bottle(img: Image.Image, bx: int, by: int, scale: float, angle_deg: float = -34.0, glow_c: RGBA = PAL["gold_h"], scroll: bool = True) -> None:
        """
        真正 3D 斜插在海浪波涛中的透明玻璃漂流瓶：
        - 底部半浸入白色浪花水环中、45°/34° 斜向右上浮起
        - 内部清晰可见卷起的羊皮纸信卷、红丝带与发光星砂
        - 顶部细瓶颈与粗木塞封口 + 玻璃曲面高光反光条！
        """
        rad = math.radians(angle_deg)
        ca, sa = math.cos(rad), math.sin(rad)
        length = int(round(40 * scale))
        radius = max(3, int(round(11 * scale)))
        # 瓶底海浪白沫环
        _ellipse(img, bx - int(round(4 * scale)), by + int(round(2 * scale)), int(round(16 * scale)), max(3, int(round(6 * scale))),
                 lambda x, y, nx, ny: GL_H if (nx * nx + ny * ny) > 0.62 else PAL["water_h"])
        # 在瓶身局部坐标 (u: 0=浸水瓶底 .. 1=木塞顶, v: -1..1 横截径) 精确渲染立体斜瓶！
        for u_i in range(length + 1):
            u = u_i / max(1, length)
            if u < 0.66:
                r_now = radius * (0.94 + 0.06 * math.sin(u / 0.66 * math.pi))
            elif u < 0.78:
                t_sh = (u - 0.66) / 0.12
                r_now = radius * (1.0 - t_sh * 0.56)
            elif u < 0.90:
                r_now = radius * 0.44
            else:
                r_now = radius * 0.38  # 软木塞
            ir = max(1, int(math.ceil(r_now)))
            for v_i in range(-ir, ir + 1):
                vn = v_i / max(1.0, r_now)
                # 局部坐标转屏幕坐标（沿斜向右上延伸）
                lx = u_i * 0.95
                ly = v_i
                px = bx + int(round(lx * ca - ly * sa))
                py = by + int(round(lx * sa + ly * ca))
                if u >= 0.90:
                    # 软木塞
                    c = PAL["wood_h"] if vn < -0.1 else (PAL["wood_m"] if vn < 0.45 else PAL["wood_d"])
                elif abs(vn) > 0.78 or (0.85 < u < 0.90):
                    # 玻璃厚壁边与瓶颈口圈
                    c = GL_H if vn < -0.3 else (GL_L if vn < 0.4 else GL_D)
                elif scroll and (0.14 < u < 0.58) and abs(vn) < 0.45:
                    # 瓶内清晰可见的卷起羊皮纸信卷 + 中间红丝带！
                    if 0.34 < u < 0.40:
                        c = PAL["cloth_h"]
                    else:
                        c = PAL["ivory_h"] if vn < 0.1 else PAL["ivory_m"]
                elif u < 0.28 and abs(vn) < 0.75:
                    # 瓶底发光星砂
                    c = PAL["snow"] if (px + py) % 3 == 0 else glow_c
                elif -0.58 < vn < -0.32 and u < 0.82:
                    # 3D 透明玻璃柱面镜面高光带！
                    c = GL_H
                else:
                    c = GL_L if vn < 0.1 else GL_M
                put(img, px, py, c)
        # 瓶底拍起的白色小浪花点
        for dx_f in range(-int(round(12 * scale)), int(round(12 * scale)), 3):
            put(img, bx + dx_f, by + int(round(3 * scale)), PAL["snow"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_tilted_bottle(s1, CX - 6, CY + 4, 0.56, angle_deg=-32, glow_c=PAL["gold_h"], scroll=True)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_tilted_bottle(s2, CX - 8, CY + 2, 0.85, angle_deg=-35, glow_c=PAL["gold_h"], scroll=True)
    draw_tilted_bottle(s2, CX - 30, CY + 12, 0.40, angle_deg=-150, glow_c=PAL["tech_h"], scroll=False)
    draw_tilted_bottle(s2, CX + 22, CY + 14, 0.36, angle_deg=-25, glow_c=PAL["sakura_h"], scroll=False)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_tilted_bottle(s3, CX - 10, CY + 2, 1.15, angle_deg=-36, glow_c=PAL["gold_h"], scroll=True)
    for bx, by, sc, ang, gc in [
        (-38, 12, 0.44, -148, PAL["tech_h"]),
        (-16, 22, 0.38, -28, PAL["sakura_h"]),
        (28, 14, 0.42, -152, PAL["gold_h"]),
        (40, 2, 0.35, -30, PAL["neon_g"]),
    ]:
        draw_tilted_bottle(s3, CX + bx, CY + by, sc, angle_deg=ang, glow_c=gc, scroll=False)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 绝对主角：斜插在海面浪花中起伏的巨型透明玻璃漂流瓶（内藏红丝带羊皮纸信卷与璀璨星砂！）
    draw_tilted_bottle(s4, CX - 14, CY + 2, 1.46, angle_deg=-38, glow_c=PAL["gold_h"], scroll=True)
    # 周围随波起伏的 7 只大小不一、各色发光小漂流瓶！
    for bx, by, sc, ang, gc in [
        (-46, 8, 0.46, -146, PAL["tech_h"]),
        (-34, 22, 0.42, -26, PAL["sakura_h"]),
        (-6, 26, 0.38, -155, PAL["gold_h"]),
        (22, 22, 0.44, -30, PAL["tech_h"]),
        (44, 12, 0.40, -148, PAL["sakura_h"]),
        (-42, -10, 0.34, -22, PAL["neon_g"]),
        (36, -8, 0.36, -152, PAL["gold_h"]),
    ]:
        draw_tilted_bottle(s4, CX + bx, CY + by, sc, angle_deg=ang, glow_c=gc, scroll=False)
    draw_sparkle(s4, CX + 12, CY - 28, PAL["snow"], PAL["gold_h"])

    base = "/assets/landmarks/coast/coastal-drift-bottle-post"
    return save_landmark(
        pub / "coast/coastal-drift-bottle-post",
        [s1, s2, s3, s4],
        {
            "id": "coastal-drift-bottle-post",
            "name": "巨型漂流瓶秘境湾",
            "subtitle": "沙滩小瓶 → 三瓶随波 → 斜插大瓶 → 巨型斜插海面发光漂流瓶群湾",
            "theme": "coast",
            "medium": "coast",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "沙滩小瓶", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "三瓶随波", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 0, "dy": -4, "color": "#ffe89a"}]},
                {"stage": 3, "label": "斜插大瓶", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 4, "dy": -10, "color": "#fff0a0"}]},
                {
                    "stage": 4,
                    "label": "巨型漂流瓶湾",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 6, "dy": -14, "color": "#fff4b8"}, {"dx": -42, "dy": 8, "color": "#9cf4ff"}, {"dx": 22, "dy": 20, "color": "#ff9ad5"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -12, "rx": 52, "ry": 24, "count": 14, "color": "#ccf8ff"}],
                },
            ],
        },
    )


# =============================================================================
# 3. LAND: 托斯卡纳葡萄酒庄园
# =============================================================================
def craft_tuscan_vineyard_winery(pub: Path) -> dict:
    """陆地：托斯卡纳葡萄酒庄园：葡萄藤架 → 石砌酒窖 → 橡木桶院 → 托斯卡纳丝柏葡萄酒庄园"""
    W, H = 186, 148
    CX, CY = 93, 100

    TUS_TOP = ((238, 214, 168, 255), (218, 190, 142, 255))
    TUS_L = ((226, 196, 148, 255), (198, 168, 122, 255))
    TUS_R = ((188, 156, 112, 255), (156, 126, 88, 255))
    TERRA_L = (206, 98, 66, 255)
    TERRA_R = (162, 68, 46, 255)
    GRAPE_P = (118, 52, 138, 255)
    GRAPE_H = (168, 92, 196, 255)

    def draw_cypress(img: Image.Image, cx: int, by: int, h: int) -> None:
        # 托斯卡纳灵魂：高挑细长深绿火焰形丝柏树！
        for dz in range(3):
            put(img, cx, by - dz, PAL["wood_d"])
        for dz in range(2, h):
            t = (dz - 2) / max(1, h - 3)
            hw = max(0, int(round(3.4 * math.sin(t * math.pi * 0.88 + 0.15) * (1.0 - t * 0.35))))
            for dx in range(-hw, hw + 1):
                c = PAL["leaf_m"] if dx < 0 else (PAL["pine_l"] if dx == 0 else PAL["pine_d"])
                put(img, cx + dx, by - dz, c)

    def draw_vine_row(img: Image.Image, x0: int, y0: int, length: int, slope_dir: int = 1) -> None:
        """大幅舒展的立体葡萄藤棚架（高立木柱 + 顶横梁 + 饱满葱郁葡萄藤叶 + 成串垂挂紫红大葡萄！）"""
        for i in range(length):
            px = x0 + i
            py = y0 + (i // 2) * slope_dir
            if i % 8 == 0 or i == length - 1:
                for dz in range(11):
                    put(img, px, py - dz, PAL["wood_m"] if dz > 2 else PAL["wood_d"])
                    put(img, px + 1, py - dz, PAL["wood_d"])
            # 顶部架木横梁
            put(img, px, py - 10, PAL["wood_h"])
            # 茂密高挑的翠绿葡萄藤冠层
            for dz in range(5, 13):
                if dz == 12 and (i % 2 == 0):
                    continue
                c = PAL["leaf_h"] if (dz >= 10 or (i + dz) % 3 == 0) else (PAL["leaf_l"] if dz >= 7 else PAL["pine_l"])
                put(img, px, py - dz, c)
            # 清晰饱满的大串紫红葡萄（成簇垂挂在棚架下，一眼认出漫山葡萄园！）
            if i % 5 == 2 and i < length - 2:
                for dy_g, gw in ((0, 2), (1, 2), (2, 1), (3, 1)):
                    for gx in range(-gw, gw + 1):
                        c_g = PAL["shroom_p"] if (gx == -1 and dy_g == 0) else (GRAPE_H if (gx <= 0 and dy_g < 2) else GRAPE_P)
                        put(img, px + gx, py - 5 + dy_g, c_g)

    def draw_wine_barrel(img: Image.Image, bx: int, by: int) -> None:
        _ellipse(img, bx, by - 3, 4, 3, lambda x, y, nx, ny: PAL["obs_m"] if abs(nx) > 0.65 else (PAL["wood_h"] if ny < 0 else PAL["wood_m"]))

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_vine_row(s1, CX - 34, CY - 4, 34)
    draw_vine_row(s1, CX - 24, CY + 8, 34)
    draw_wine_barrel(s1, CX + 20, CY + 8)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s2, CX, CY + 6, 42, 17, (64, 98, 48, 255))
    draw_iso_box(s2, CX + 14, CY - 8, 12, 6, 11, TUS_TOP, TUS_L, TUS_R, PAL["wood_d"], 31)
    draw_gable_roof(s2, CX + 14, CY - 19, 15, 7, 7, TERRA_L, TERRA_R, PAL["ivory_h"])
    draw_cypress(s2, CX + 34, CY - 8, 22)
    draw_vine_row(s2, CX - 44, CY - 6, 36)
    draw_vine_row(s2, CX - 36, CY + 6, 38)
    draw_vine_row(s2, CX + 12, CY + 10, 28, slope_dir=-1)
    draw_wine_barrel(s2, CX + 14, CY + 8)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s3, CX, CY + 8, 54, 21, (64, 98, 48, 255))
    draw_cypress(s3, CX + 34, CY - 14, 26)
    draw_cypress(s3, CX - 10, CY - 20, 24)
    draw_iso_box(s3, CX + 10, CY - 10, 15, 7, 13, TUS_TOP, TUS_L, TUS_R, PAL["wood_d"], 32)
    draw_gable_roof(s3, CX + 10, CY - 23, 18, 9, 8, TERRA_L, TERRA_R, PAL["ivory_h"])
    # 左坡 + 前坡 + 右坡舒展葡萄藤排架
    draw_vine_row(s3, CX - 56, CY - 8, 42)
    draw_vine_row(s3, CX - 48, CY + 4, 44)
    draw_vine_row(s3, CX - 36, CY + 16, 40)
    draw_vine_row(s3, CX + 22, CY + 8, 34, slope_dir=-1)
    draw_vine_row(s3, CX + 26, CY + 20, 34, slope_dir=-1)
    draw_wine_barrel(s3, CX + 8, CY + 12)
    draw_wine_barrel(s3, CX + 17, CY + 10)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s4, CX, CY + 10, 68, 26, (64, 98, 48, 255))
    # 1. 后坡高挑托斯卡纳丝柏林 + 温暖托斯卡纳石砌酒庄与钟楼（坐镇中后方，四周被漫山遍野葡萄园簇拥！）
    for cx_c, cy_c, ch in ((-26, -24, 24), (-16, -26, 27), (32, -22, 28), (42, -16, 24), (54, -10, 22), (-52, -14, 21)):
        draw_cypress(s4, CX + cx_c, CY + cy_c, ch)
    draw_iso_box(s4, CX + 6, CY - 12, 16, 8, 14, TUS_TOP, TUS_L, TUS_R, PAL["wood_d"], 34)
    draw_gable_roof(s4, CX + 6, CY - 26, 19, 10, 8, TERRA_L, TERRA_R, PAL["ivory_h"])
    draw_iso_box(s4, CX + 18, CY - 24, 7, 4, 15, TUS_TOP, TUS_L, TUS_R, PAL["wood_d"], 35)
    draw_gable_roof(s4, CX + 18, CY - 39, 9, 5, 6, TERRA_L, TERRA_R, PAL["ivory_h"])
    # 酒庄石拱酒窖门与暖金窗
    for dz_d in range(7):
        for dx_d in (-2, -1, 0, 1, 2):
            if dz_d == 6 and abs(dx_d) == 2:
                continue
            put(s4, CX + 2 + dx_d, CY - 6 - dz_d, PAL["wood_d"] if dx_d % 2 == 0 else PAL["wood_m"])
    for wx, wy in ((-1, -17), (10, -17), (18, -32)):
        put(s4, CX + wx, CY + wy, PAL["gold_h"])
        put(s4, CX + wx, CY + wy - 1, PAL["snow"])

    # 2. 铺满整块 186px 宽幅地皮的漫山等距葡萄藤棚架（左坡 4 排 + 前坡 2 排 + 右坡 3 排，串串紫红葡萄沉甸甸垂挂！）
    # 左坡与左后坡 4 排长棚架
    draw_vine_row(s4, CX - 72, CY - 12, 42, slope_dir=1)
    draw_vine_row(s4, CX - 66, CY - 1, 46, slope_dir=1)
    draw_vine_row(s4, CX - 58, CY + 10, 48, slope_dir=1)
    draw_vine_row(s4, CX - 42, CY + 20, 44, slope_dir=1)
    # 右坡与右前坡 3 排等距镜像斜排棚架（填满右侧山坡！）
    draw_vine_row(s4, CX + 30, CY + 4, 42, slope_dir=-1)
    draw_vine_row(s4, CX + 26, CY + 16, 46, slope_dir=-1)
    draw_vine_row(s4, CX + 14, CY + 26, 44, slope_dir=-1)
    # 庭院中心露天橡木酒桶群
    for bx, by in ((2, 10), (11, 8), (20, 6), (6, 17), (15, 15)):
        draw_wine_barrel(s4, CX + bx, CY + by)

    base = "/assets/landmarks/land/tuscan-vineyard-winery"
    return save_landmark(
        pub / "land/tuscan-vineyard-winery",
        [s1, s2, s3, s4],
        {
            "id": "tuscan-vineyard-winery",
            "name": "托斯卡纳葡萄酒庄园",
            "subtitle": "葡萄藤架 → 石砌酒窖 → 橡木桶院 → 托斯卡纳丝柏葡萄酒庄园",
            "theme": "land",
            "medium": "land",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "葡萄藤架", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "石砌酒窖", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "橡木桶院", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 6, "dy": -8, "color": "#ffe28a"}]},
                {
                    "stage": 4,
                    "label": "托斯卡纳酒庄",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 20, "dy": -30, "color": "#fff0a0"}, {"dx": 2, "dy": -4, "color": "#ffe28a"}],
                    "animFx": [{"type": "fireflies", "dx": -12, "dy": -10, "rx": 48, "ry": 20, "count": 10, "color": "#ffe89a"}],
                },
            ],
        },
    )


# =============================================================================
# 4. LAVA: 佛怒红莲火莲原（去掉温泉池！做成遍地盛开的红莲 + 中心《斗破苍穹》佛怒火莲巨型多瓣立体红莲！）
# =============================================================================
def craft_fire_lotus_lava_springs(pub: Path) -> dict:
    """岩浆：佛怒红莲火莲原：火莲幼苞 → 红莲初绽 → 遍地红莲 → 佛怒火莲巨型红莲花海"""
    W, H = 186, 148
    CX, CY = 93, 98

    PET_RIM = (98, 14, 22, 255)   # 深暗红花瓣外轮廓，让每片红莲瓣界限清晰立体！
    PET_D = (176, 26, 32, 255)
    PET_M = (228, 62, 32, 255)
    PET_L = (254, 142, 42, 255)
    PET_H = (255, 226, 118, 255)

    def draw_sharp_petal(img: Image.Image, cx: int, cy: int, dx_tip: float, dy_tip: float, width: float, bright: bool = False) -> None:
        """《斗破苍穹》佛怒火莲风格的锐利上翘尖莲瓣：暗红外缘 + 绯红腹 + 炽金尖端！"""
        steps = max(10, int(math.hypot(dx_tip, dy_tip) * 2.0))
        ln = max(1.0, math.hypot(dx_tip, dy_tip))
        nx, ny = -dy_tip / ln, dx_tip / ln
        for i in range(steps + 1):
            u = i / steps
            px = cx + dx_tip * u
            py = cy + dy_tip * u - math.sin(u * math.pi) * (3.5 if dy_tip < 0 else 1.5)
            w = max(0.4, (math.sin(u * math.pi) ** 0.75) * width * (1.0 - u * 0.25))
            iw = int(math.ceil(w))
            for k in range(-iw, iw + 1):
                is_edge = (abs(k) >= iw - 0.5) or (i == 0)
                if is_edge:
                    c = PET_RIM if u < 0.72 else PET_D
                elif u > 0.76:
                    c = PAL["snow"] if (bright and u > 0.88) else PET_H
                elif u > 0.45:
                    c = PET_H if bright else PET_L
                elif abs(k) < w * 0.45:
                    c = PET_L if bright else PET_M
                else:
                    c = PET_D
                put(img, int(round(px + nx * k)), int(round(py + ny * k)), c)

    def draw_buddha_fire_lotus(img: Image.Image, cx: int, cy: int, scale: float, rings: int = 3) -> None:
        # 接地暗红影与黑曜石焦岩莲座（无水池！）
        draw_ground_shadow(img, cx, cy + int(round(4 * scale)), 26 * scale, 10 * scale, (36, 16, 18, 255))
        # 1. 最外层平展宽大绯红莲瓣（8 片）
        if rings >= 3:
            for deg in range(0, 360, 45):
                rad = math.radians(deg)
                draw_sharp_petal(img, cx, cy, math.cos(rad) * 30 * scale, math.sin(rad) * 13 * scale - 4 * scale, 6.2 * scale, bright=False)
        # 2. 中层 45° 斜翘烈橙火莲瓣（8 片交错）
        if rings >= 2:
            for deg in range(22, 382, 45):
                rad = math.radians(deg)
                draw_sharp_petal(img, cx, cy - int(round(3 * scale)), math.cos(rad) * 21 * scale, math.sin(rad) * 9 * scale - 14 * scale, 5.2 * scale, bright=False)
        # 3. 内层高拢环抱金焰莲瓣（6 片）
        for deg in range(0, 360, 60):
            rad = math.radians(deg)
            draw_sharp_petal(img, cx, cy - int(round(6 * scale)), math.cos(rad) * 12 * scale, math.sin(rad) * 5 * scale - 21 * scale, 4.2 * scale, bright=True)
        # 4. 旋转佛怒烈焰金白核心球！
        r_c = max(3, int(round(5.8 * scale)))
        _ellipse(img, cx, cy - int(round(16 * scale)), r_c, r_c,
                 lambda x, y, nx, ny: PAL["snow"] if (nx * nx + ny * ny) < 0.4 else (PET_H if (nx * nx + ny * ny) < 0.78 else PET_L))

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_buddha_fire_lotus(s1, CX, CY + 4, 0.48, rings=1)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_buddha_fire_lotus(s2, CX, CY + 2, 0.78, rings=2)
    draw_buddha_fire_lotus(s2, CX - 26, CY + 12, 0.36, rings=1)
    draw_buddha_fire_lotus(s2, CX + 28, CY + 10, 0.34, rings=1)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_buddha_fire_lotus(s3, CX - 34, CY + 2, 0.44, rings=2)
    draw_buddha_fire_lotus(s3, CX + 36, CY, 0.42, rings=2)
    draw_buddha_fire_lotus(s3, CX, CY + 2, 1.08, rings=3)
    draw_buddha_fire_lotus(s3, CX - 20, CY + 18, 0.38, rings=1)
    draw_buddha_fire_lotus(s3, CX + 24, CY + 18, 0.40, rings=1)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 遍地盛开的佛怒火莲花海（无温泉池！焦黑火山地表裂隙间绽放 1 朵巨型佛怒大红莲 + 6 朵大小红莲！）
    draw_line(s4, CX - 48, CY + 10, CX + 48, CY + 8, PAL["lava_l"])
    draw_line(s4, CX - 30, CY + 20, CX + 34, CY + 18, PAL["lava_m"])
    # 后排中小型红莲
    draw_buddha_fire_lotus(s4, CX - 42, CY - 2, 0.48, rings=2)
    draw_buddha_fire_lotus(s4, CX + 42, CY - 2, 0.48, rings=2)
    # 绝对主角：中心磅礴盛开的佛怒大红莲！
    draw_buddha_fire_lotus(s4, CX, CY + 2, 1.38, rings=3)
    # 前排错落盛开的红莲小花丛
    draw_buddha_fire_lotus(s4, CX - 36, CY + 18, 0.46, rings=2)
    draw_buddha_fire_lotus(s4, CX + 38, CY + 16, 0.44, rings=2)
    draw_buddha_fire_lotus(s4, CX - 14, CY + 24, 0.36, rings=1)
    draw_buddha_fire_lotus(s4, CX + 18, CY + 24, 0.38, rings=1)
    draw_sparkle(s4, CX, CY - 34, PAL["snow"], PET_H)

    base = "/assets/landmarks/lava/fire-lotus-lava-springs"
    return save_landmark(
        pub / "lava/fire-lotus-lava-springs",
        [s1, s2, s3, s4],
        {
            "id": "fire-lotus-lava-springs",
            "name": "佛怒红莲火山花原",
            "subtitle": "火莲幼苞 → 红莲初绽 → 遍地红莲 → 佛怒火莲巨型红莲花海",
            "theme": "lava",
            "medium": "lava",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "火莲幼苞", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 0, "dy": -4, "color": "#ffaa38"}]},
                {"stage": 2, "label": "红莲初绽", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 0, "dy": -10, "color": "#ffbb42"}]},
                {"stage": 3, "label": "遍地红莲", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 0, "dy": -16, "color": "#ffdf78"}]},
                {
                    "stage": 4,
                    "label": "佛怒红莲海",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -20, "color": "#fff2a8"}, {"dx": -36, "dy": 10, "color": "#ff8838"}, {"dx": 38, "dy": 10, "color": "#ff8838"}],
                    "animFx": [
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -14, "rx": 52, "ry": 22, "count": 10},
                        {"type": "fireflies", "dx": 0, "dy": -20, "rx": 54, "ry": 24, "count": 16, "color": "#ffd25a"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 5. LAVA: 焦土红叶烈焰枫树林
# =============================================================================
def craft_ember_crimson_maple_grove(pub: Path) -> dict:
    """岩浆：焦土红叶烈焰枫树林：灰烬红苗 → 炽枝小枫 → 双生火枫 → 焦土烈焰红枫圣林"""
    W, H = 184, 152
    CX, CY = 92, 106

    FIRE_LEAF5 = (
        (124, 22, 22, 255),
        (184, 38, 24, 255),
        (232, 76, 26, 255),
        (254, 148, 38, 255),
        (255, 226, 108, 255),
    )
    CHAR_PAL = ((24, 18, 22, 255), (42, 32, 36, 255), (68, 52, 54, 255), (108, 76, 68, 255))

    def draw_fire_maple(img: Image.Image, bx: int, by: int, scale: float, seed: int) -> None:
        draw_ground_shadow(img, bx, by + 3, 18 * scale, 7 * scale, (26, 16, 20, 255))
        # 焦黑盘根与粗壮弯曲火纹树干
        for rx_o, ry_o in ((-12, 4), (12, 4), (-6, 7), (6, 7)):
            draw_thick_seg(img, bx, by - 2, bx + rx_o * scale, by + ry_o * scale, 2.4 * scale, 1.0 * scale, CHAR_PAL)
        h = int(round(34 * scale))
        draw_thick_seg(img, bx, by, bx - 4 * scale, by - h * 0.55, 4.2 * scale, 2.8 * scale, CHAR_PAL)
        draw_thick_seg(img, bx - 4 * scale, by - h * 0.55, bx + 2 * scale, by - h, 2.8 * scale, 1.8 * scale, CHAR_PAL)
        # 左右分叉树枝
        draw_thick_seg(img, bx - 3 * scale, by - h * 0.6, bx - 16 * scale, by - h * 0.88, 2.2 * scale, 1.0 * scale, CHAR_PAL)
        draw_thick_seg(img, bx, by - h * 0.72, bx + 15 * scale, by - h * 0.92, 2.0 * scale, 1.0 * scale, CHAR_PAL)
        # 树皮裂纹中的炽红熔岩脉
        for dz in range(4, int(h * 0.6), 4):
            put(img, bx - 2, by - dz, PAL["lava_l"])
        # 多团层次分明的燃烧红枫树冠（宽展扁圆云层状枫冠！）
        draw_canopy(img, bx - int(round(16 * scale)), by - int(round(h * 0.92)), int(round(16 * scale)), int(round(9 * scale)), FIRE_LEAF5, seed + 1)
        draw_canopy(img, bx + int(round(16 * scale)), by - int(round(h * 0.96)), int(round(15 * scale)), int(round(8 * scale)), FIRE_LEAF5, seed + 2)
        draw_canopy(img, bx, by - int(round(h * 1.15)), int(round(20 * scale)), int(round(11 * scale)), FIRE_LEAF5, seed + 3)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fire_maple(s1, CX, CY + 4, 0.45, 51)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fire_maple(s2, CX, CY + 4, 0.75, 52)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fire_maple(s3, CX - 18, CY + 6, 0.72, 53)
    draw_fire_maple(s3, CX + 12, CY + 2, 1.05, 54)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 地表细熔岩裂隙与满地飘落红枫叶
    draw_line(s4, CX - 42, CY + 12, CX + 44, CY + 10, PAL["lava_l"])
    draw_line(s4, CX - 24, CY + 18, CX + 22, CY + 22, PAL["lava_m"])
    for lx, ly in ((-40, 14), (-22, 20), (-6, 16), (16, 20), (36, 14), (24, 6), (-30, 4)):
        put(s4, CX + lx, CY + ly, FIRE_LEAF5[3])
        put(s4, CX + lx + 1, CY + ly, FIRE_LEAF5[2])
    # 三株高矮错落的烈焰红枫圣树群（主树偏后右，冠层火红璀璨！）
    draw_fire_maple(s4, CX - 32, CY + 8, 0.78, 55)
    draw_fire_maple(s4, CX + 34, CY + 6, 0.74, 56)
    draw_fire_maple(s4, CX + 4, CY + 2, 1.28, 57)

    base = "/assets/landmarks/lava/ember-crimson-maple-grove"
    return save_landmark(
        pub / "lava/ember-crimson-maple-grove",
        [s1, s2, s3, s4],
        {
            "id": "ember-crimson-maple-grove",
            "name": "焦土红叶烈焰枫树林",
            "subtitle": "灰烬红苗 → 炽枝小枫 → 双生火枫 → 焦土烈焰红枫圣林",
            "theme": "lava",
            "medium": "lava",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "灰烬红苗", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "炽枝小枫", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "双生火枫", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 12, "dy": -36, "color": "#ff9e38"}]},
                {
                    "stage": 4,
                    "label": "烈焰红枫林",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 4, "dy": -46, "color": "#ffbb42"}, {"dx": -32, "dy": -26, "color": "#ff8430"}, {"dx": 34, "dy": -26, "color": "#ff8430"}],
                    "animFx": [
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -24, "rx": 54, "ry": 26, "count": 12},
                        {"type": "fireflies", "dx": 0, "dy": -28, "rx": 54, "ry": 28, "count": 14, "color": "#ffaa38"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 6. SWAMP: 幽灵南瓜灯稻草人迷雾田
# =============================================================================
def craft_ghost_pumpkin_scarecrow_bog(pub: Path) -> dict:
    """毒沼：幽灵南瓜灯稻草人迷雾田：鬼火南瓜 → 枯草木架 → 提灯稻草人 → 幽灵南瓜灯稻草人迷雾田"""
    W, H = 182, 148
    CX, CY = 91, 100

    def draw_ghost_pumpkin(img: Image.Image, px: int, by: int, r: int, green_glow: bool = True) -> None:
        draw_ground_shadow(img, px, by + 1, r * 1.15, max(2, r * 0.45), (32, 46, 38, 255))
        # 立体竖棱南瓜体 + 幽绿或暖橙发光鬼脸！
        for lobe in (-0.55, 0.55, 0.0):
            lx = px + int(round(lobe * r))
            _ellipse(img, lx, by - r * 0.72, max(2, r * 0.65), max(2, r * 0.78),
                     lambda x, y, nx, ny: (238, 126, 34, 255) if (ny < -0.1 and nx < 0.2) else ((188, 82, 22, 255) if ny < 0.45 else (126, 48, 18, 255)))
        put(img, px, by - int(round(r * 1.6)), PAL["leaf_m"])
        put(img, px + 1, by - int(round(r * 1.7)), PAL["leaf_h"])
        glow = PAL["neon_g"] if green_glow else PAL["gold_h"]
        if r >= 5:
            put(img, px - 2, by - int(round(r * 0.85)), glow)
            put(img, px + 2, by - int(round(r * 0.85)), glow)
            for dx in (-2, -1, 0, 1, 2):
                put(img, px + dx, by - int(round(r * 0.45)), glow)

    def draw_scarecrow(img: Image.Image, sx: int, by: int, scale: float) -> None:
        """极具童话诡谲魅力的沼泽稻草人：木十字架 + 补丁紫褐斗篷 + 发光南瓜头 + 破旧宽檐尖帽 + 悬吊幽绿鬼火灯笼！"""
        draw_ground_shadow(img, sx, by + 2, 11 * scale, 4 * scale, (32, 46, 38, 255))
        h = int(round(36 * scale))
        # 竖立木杆与横臂
        for dz in range(h):
            put(img, sx, by - dz, PAL["wood_m"])
            put(img, sx + 1, by - dz, PAL["wood_d"])
        arm_y = by - int(round(24 * scale))
        arm_w = int(round(16 * scale))
        draw_line(img, sx - arm_w, arm_y, sx + arm_w, arm_y, PAL["wood_h"])
        draw_line(img, sx - arm_w, arm_y + 1, sx + arm_w, arm_y + 1, PAL["wood_d"])
        # 破旧紫褐补丁披风 + 露出金黄稻草束袖口
        for dz in range(int(round(14 * scale))):
            t = dz / max(1, 14 * scale)
            hw = int(round((8.5 - t * 2.5) * scale))
            for dx in range(-hw, hw + 1):
                c = PAL["shroom_d"] if (dx + dz) % 4 != 0 else PAL["wood_m"]
                put(img, sx + dx, arm_y + 2 + dz, c)
        for s in (-1, 1):
            for k in range(3):
                put(img, sx + s * (arm_w + k), arm_y + k, PAL["gold_l"])
        # 发光南瓜灯稻草人头 + 宽檐破尖帽！
        draw_ghost_pumpkin(img, sx, arm_y - int(round(2 * scale)), max(4, int(round(6.5 * scale))), green_glow=True)
        hat_y = arm_y - int(round(11 * scale))
        for dx in range(-int(round(10 * scale)), int(round(10 * scale)) + 1):
            put(img, sx + dx, hat_y, PAL["wood_d"])
        for dz in range(int(round(10 * scale))):
            t = dz / max(1, 10 * scale)
            hw = max(0, int(round((5.5 * (1.0 - t * 0.9)) * scale)))
            ox = int(round(t * t * 4 * scale))
            for dx in range(-hw, hw + 1):
                put(img, sx + ox + dx, hat_y - 1 - dz, PAL["wood_m"] if dx <= 0 else PAL["obs_d"])
        # 右臂悬吊的幽绿鬼火铁灯笼！
        lx = sx + arm_w - 2
        draw_line(img, lx, arm_y + 1, lx, arm_y + int(round(8 * scale)), PAL["obs_d"])
        _ellipse(img, lx, arm_y + int(round(10 * scale)), 3, 4, lambda x, y, nx, ny: PAL["snow"] if (nx * nx + ny * ny) < 0.35 else PAL["neon_g"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ghost_pumpkin(s1, CX - 6, CY + 4, 6, True)
    draw_ghost_pumpkin(s1, CX + 9, CY + 6, 4, False)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_scarecrow(s2, CX, CY + 4, 0.72)
    draw_ghost_pumpkin(s2, CX - 18, CY + 10, 6, True)
    draw_ghost_pumpkin(s2, CX + 18, CY + 10, 5, False)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for fx in range(-38, 40, 10):
        draw_line(s3, CX + fx, CY + 12, CX + fx, CY + 3, PAL["wood_d"])
    draw_line(s3, CX - 38, CY + 7, CX + 38, CY + 7, PAL["wood_m"])
    draw_scarecrow(s3, CX, CY + 4, 1.0)
    for px, py, pr, gr in ((-26, 14, 7, True), (-8, 18, 5, False), (22, 16, 7, True), (36, 12, 5, False)):
        draw_ghost_pumpkin(s3, CX + px, CY + py, pr, gr)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 歪斜破旧木栅栏围起整片鬼田 + 枯枝乌鸦
    for fx in range(-50, 52, 10):
        tilt = 1 if fx % 20 == 0 else -1
        draw_line(s4, CX + fx, CY + 6, CX + fx + tilt, CY - 4, PAL["wood_d"])
    draw_line(s4, CX - 50, CY, CX + 50, CY, PAL["wood_m"])
    # 中心威风凛凛的提灯幽灵南瓜稻草人主角！
    draw_scarecrow(s4, CX, CY + 2, 1.24)
    # 满地高低错落的幽绿与暖橙发光鬼脸南瓜灯阵！
    for px, py, pr, gr in [
        (-42, 12, 7, True), (-26, 18, 9, False), (-10, 22, 6, True),
        (14, 22, 7, False), (32, 18, 9, True), (46, 10, 6, False),
        (-34, -2, 5, True), (34, -2, 5, True),
    ]:
        draw_ghost_pumpkin(s4, CX + px, CY + py, pr, gr)

    base = "/assets/landmarks/swamp/ghost-pumpkin-scarecrow-bog"
    return save_landmark(
        pub / "swamp/ghost-pumpkin-scarecrow-bog",
        [s1, s2, s3, s4],
        {
            "id": "ghost-pumpkin-scarecrow-bog",
            "name": "幽灵南瓜灯稻草人迷雾田",
            "subtitle": "鬼火南瓜 → 枯草木架 → 提灯稻草人 → 幽灵南瓜灯稻草人迷雾田",
            "theme": "swamp",
            "medium": "swamp",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "鬼火南瓜", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": -6, "dy": 0, "color": "#84f2a8"}]},
                {"stage": 2, "label": "枯草木架", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 10, "dy": -8, "color": "#84f2a8"}]},
                {"stage": 3, "label": "提灯稻草人", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 14, "dy": -12, "color": "#84f2a8"}, {"dx": 0, "dy": -24, "color": "#84f2a8"}]},
                {
                    "stage": 4,
                    "label": "幽灵稻草人田",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 18, "dy": -16, "color": "#84f2a8"}, {"dx": 0, "dy": -34, "color": "#84f2a8"}, {"dx": -26, "dy": 12, "color": "#ffe270"}, {"dx": 32, "dy": 12, "color": "#84f2a8"}],
                    "animFx": [
                        {"type": "purple_spores", "dx": 0, "dy": -14, "rx": 50, "ry": 22, "count": 10},
                        {"type": "fireflies", "dx": 0, "dy": -12, "rx": 54, "ry": 24, "count": 16, "color": "#84f2a8"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 7. SWAMP: 巨型发光睡莲水上亭台
# =============================================================================
def craft_giant_glow_lotus_pavilion(pub: Path) -> dict:
    """毒沼：巨型发光睡莲水上亭台：荧光荷叶 → 夜光睡莲 → 王莲踏石 → 巨型发光王莲水上飞檐竹亭"""
    W, H = 184, 148
    CX, CY = 92, 100

    SWAMP_P4 = ((38, 66, 56, 255), (56, 100, 78, 255), (86, 148, 104, 255), (144, 232, 168, 255))

    def draw_giant_pad(img: Image.Image, cx: int, cy: int, rx: int, ry: int) -> None:
        # 边缘上卷、脉络发荧光绿的巨型王莲浮叶！
        for dy in range(-ry - 2, ry + 3):
            for dx in range(-rx - 2, rx + 3):
                nx = dx / max(1, rx)
                ny = dy / max(1, ry)
                d = math.hypot(nx, ny)
                if d <= 1.0:
                    ang = math.atan2(ny, nx)
                    vein = abs(math.sin(ang * 6.0)) < 0.08
                    if d > 0.88:
                        c = PAL["leaf_h"] if ny < 0 else PAL["neon_g"]  # 卷边发光叶缘
                    elif vein:
                        c = PAL["neon_g"]
                    else:
                        c = PAL["leaf_l"] if (dx + dy) % 3 != 0 else PAL["leaf_m"]
                    put(img, cx + dx, cy + dy, c)

    def draw_glow_lotus_flower(img: Image.Image, fx: int, fy: int, r: int) -> None:
        # 饱满立体多层粉白发光大睡莲花（清晰宽瓣+暗粉轮廓+发光金蕊，一眼认出大睡莲！）
        rim_c = (158, 62, 108, 255)
        mid_c = (232, 118, 168, 255)
        lit_c = (252, 186, 214, 255)
        hi_c = (255, 238, 246, 255)
        # 外层 8 片宽大平展花瓣 + 内层 6 片上翘花瓣
        for ring, n_pet, lift in ((0, 8, 0.32), (1, 6, 0.72)):
            pr = r * (1.0 if ring == 0 else 0.72)
            pw = max(1.6, r * (0.28 if ring == 0 else 0.24))
            for k in range(n_pet):
                ang = (k / n_pet) * math.pi * 2 + (0.35 if ring == 1 else 0.0)
                dx_t = math.cos(ang) * pr
                dy_t = math.sin(ang) * pr * 0.52 - pr * lift
                steps = max(8, int(math.hypot(dx_t, dy_t) * 1.8))
                ln = max(1.0, math.hypot(dx_t, dy_t))
                nx, ny = -dy_t / ln, dx_t / ln
                for i in range(steps + 1):
                    u = i / steps
                    px = fx + dx_t * u
                    py = fy + dy_t * u
                    w = max(0.4, math.sin(u * math.pi) * pw)
                    iw = int(math.ceil(w))
                    for m in range(-iw, iw + 1):
                        if abs(m) >= iw - 0.5:
                            c = rim_c if u < 0.75 else mid_c
                        elif u > 0.72:
                            c = hi_c
                        elif u > 0.38:
                            c = lit_c
                        else:
                            c = mid_c
                        put(img, int(round(px + nx * m)), int(round(py + ny * m)), c)
        # 发光金黄莲蓬花蕊
        _ellipse(img, fx, fy - max(2, int(round(r * 0.22))), max(2, r // 3), max(2, r // 4),
                 lambda x, y, nx, ny: PAL["snow"] if (nx * nx + ny * ny) < 0.35 else PAL["gold_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s1, CX, CY + 4, 24, 10, SWAMP_P4)
    draw_giant_pad(s1, CX, CY + 4, 16, 7)
    draw_glow_lotus_flower(s1, CX, CY + 2, 10)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s2, CX, CY + 6, 36, 15, SWAMP_P4)
    draw_giant_pad(s2, CX, CY + 5, 24, 10)
    draw_glow_lotus_flower(s2, CX - 16, CY + 6, 10)
    draw_glow_lotus_flower(s2, CX + 16, CY + 6, 10)
    draw_glow_lotus_flower(s2, CX, CY + 2, 14)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s3, CX, CY + 6, 46, 19, SWAMP_P4)
    draw_giant_pad(s3, CX + 8, CY + 2, 28, 12)
    draw_giant_pad(s3, CX - 26, CY + 14, 16, 7)
    # 偏后右的精致小竹亭 + 前左超大盛开睡莲花！
    for px in (-2, 18):
        for dz in range(13):
            put(s3, CX + px, CY - 1 - dz, PAL["wood_l"])
    draw_gable_roof(s3, CX + 8, CY - 14, 16, 8, 8, PAL["pine_l"], PAL["pine_d"], PAL["neon_g"], upturn=True)
    put(s3, CX + 8, CY - 8, PAL["gold_h"])
    draw_glow_lotus_flower(s3, CX - 24, CY + 12, 15)
    draw_glow_lotus_flower(s3, CX + 28, CY + 12, 11)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s4, CX, CY + 8, 56, 23, SWAMP_P4)
    # 铺满水面的发光脉络王莲叶
    draw_giant_pad(s4, CX + 10, CY, 30, 13)
    draw_giant_pad(s4, CX - 30, CY + 12, 20, 9)
    draw_giant_pad(s4, CX + 34, CY + 14, 17, 7)
    draw_giant_pad(s4, CX - 4, CY + 20, 16, 7)
    # 后右：精致小巧的中式飞檐水上竹亭（不抢睡莲风头！）
    draw_iso_box(s4, CX + 10, CY - 2, 14, 7, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 71)
    for px, py in ((-2, -4), (22, -4), (4, 0), (16, 0)):
        for dz in range(13):
            put(s4, CX + px, CY + py - dz, PAL["cloth_h"] if dz % 3 == 0 else PAL["wood_l"])
    draw_gable_roof(s4, CX + 10, CY - 16, 20, 10, 9, PAL["pine_l"], PAL["pine_d"], PAL["neon_g"], upturn=True)
    draw_gable_roof(s4, CX + 10, CY - 25, 12, 6, 7, PAL["pine_l"], PAL["pine_d"], PAL["gold_h"], upturn=True)
    put(s4, CX + 10, CY - 10, PAL["gold_h"])
    # 绝对主角：4 朵超大饱满、立体盛开的发光粉白大睡莲花（清晰花瓣+耀金花蕊！）
    draw_glow_lotus_flower(s4, CX - 30, CY + 10, 18)
    draw_glow_lotus_flower(s4, CX + 34, CY + 12, 15)
    draw_glow_lotus_flower(s4, CX - 4, CY + 19, 14)
    draw_glow_lotus_flower(s4, CX - 24, CY - 6, 11)

    base = "/assets/landmarks/swamp/giant-glow-lotus-pavilion"
    return save_landmark(
        pub / "swamp/giant-glow-lotus-pavilion",
        [s1, s2, s3, s4],
        {
            "id": "giant-glow-lotus-pavilion",
            "name": "巨型发光睡莲水上亭台",
            "subtitle": "荧光荷叶 → 夜光睡莲 → 王莲踏石 → 巨型发光王莲水上飞檐竹亭",
            "theme": "swamp",
            "medium": "swamp",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "荧光荷叶", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "夜光睡莲", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 0, "dy": 0, "color": "#f6c0ce"}]},
                {"stage": 3, "label": "王莲踏石", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 0, "dy": -6, "color": "#ffe28a"}]},
                {
                    "stage": 4,
                    "label": "王莲水上竹亭",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -8, "color": "#fff0a0"}, {"dx": -28, "dy": 6, "color": "#f6c0ce"}, {"dx": 28, "dy": 6, "color": "#f6c0ce"}],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 14, "rx": 48, "ry": 16, "count": 7, "color": "#96f2a8"},
                        {"type": "fireflies", "dx": 0, "dy": -16, "rx": 52, "ry": 24, "count": 14, "color": "#84f2a8"},
                    ],
                },
            ],
        },
    )


def build_pack_batch4_a(pub: Path) -> list[dict]:
    return [
        craft_conch_shell_concert_hall(pub),
        craft_coastal_drift_bottle_post(pub),
        craft_tuscan_vineyard_winery(pub),
        craft_fire_lotus_lava_springs(pub),
        craft_ember_crimson_maple_grove(pub),
        craft_ghost_pumpkin_scarecrow_bog(pub),
        craft_giant_glow_lotus_pavilion(pub),
    ]
