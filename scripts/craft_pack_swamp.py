"""
灵屿 · 毒沼（swamp）5 套旗舰新奇观：
1. 沼泽女巫枯树炼金屋（swamp-witch-cauldron-tree）
2. 远古巨蛙荷叶王座（giant-toad-lotus-throne）
3. 腐木荧光萤火虫圣树（glow-log-firefly-tunnel）
4. 沉沼石像鬼鳄鱼古坛（sunken-gator-totem-altar）
5. 炼金蒸汽毒液蒸馏厂（venom-alchemy-distillery）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from import_ai_landmark import add_biome_bottom_underglow, draw_biome_foundation_skirt, process_voxel_subject, seat_voxel_subject
from landmark_engine import (
    PAL,
    draw_3d_tapered_tube,
    draw_dome,
    draw_gable_roof,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_pool,
    draw_thick_seg,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

SWAMP_W4 = ((42, 68, 56, 255), (62, 102, 78, 255), (96, 154, 106, 255), (146, 232, 162, 255))
BARK_D = (52, 38, 34, 255)
BARK_M = (82, 62, 52, 255)
BARK_L = (114, 88, 72, 255)
WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])
STONE_TOP = (PAL["stone_h"], PAL["leaf_m"])
STONE_L = (PAL["stone_l"], PAL["stone_m"])
STONE_R = (PAL["stone_m"], PAL["pine_d"])


def _ellipse(img: Image.Image, cx: float, cy: float, rx: float, ry: float, fn) -> None:
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


def _mini_shroom(img: Image.Image, cx: int, by: int, r: int = 3) -> None:
    for dy in range(r + 1):
        put(img, cx, by - dy, PAL["ivory_m"])
    _ellipse(img, cx, by - r - 1, r + 1, max(2, r - 1), lambda x, y, nx, ny: PAL["shroom_h"] if ny < 0 else PAL["shroom_m"])


# =============================================================================
# 1. 沼泽女巫炼金营地（彻底去掉“戴帽子的房子”！主角是清晰可爱的沼泽女巫人物 + 搅拌沸腾大坩埚 + 正常复古木屋 + 扫帚黑猫！）
# =============================================================================
def craft_swamp_witch_cauldron_tree(pub: Path) -> dict:
    """毒沼 06：沼泽女巫炼金营地：女巫药锅 → 枯枝营地 → 女巫熬药 → 沼泽女巫炼金木屋营地"""
    W, H = 184, 148
    CX, CY = 92, 98

    def draw_cauldron(img: Image.Image, cx: int, by: int, rx: int, ry: int) -> None:
        _ellipse(img, cx, by - ry // 2, rx, ry, lambda x, y, nx, ny: PAL["obs_h"] if (nx < -0.2 and ny < 0) else (PAL["obs_m"] if nx < 0.3 else PAL["obs_d"]))
        _ellipse(img, cx, by - ry, rx - 1, max(2, ry // 2), lambda x, y, nx, ny: PAL["neon_g"] if (x + y) % 2 == 0 else PAL["leaf_h"])
        put(img, cx - 2, by - ry - 2, PAL["neon_g"])
        put(img, cx + 2, by - ry - 3, PAL["neon_g"])
        put(img, cx, by - ry - 4, (226, 255, 220, 255))

    def draw_witch_character(img: Image.Image, wx: int, by: int, scale: float = 1.0) -> None:
        """清晰一眼认出的沼泽女巫人物：紫黑长袍 + 宽檐尖顶女巫帽（金帽扣）+ 发光魔杖搅锅！"""
        draw_ground_shadow(img, wx, by + 2, 9 * scale, 4 * scale, (32, 46, 38, 255))
        # 1. 紫黑飘逸长袍下摆
        robe_h = int(round(16 * scale))
        for dz in range(robe_h):
            t = dz / max(1, robe_h - 1)
            hw = max(2, int(round((7.5 - t * 4.5) * scale)))
            for dx in range(-hw, hw + 1):
                c = PAL["shroom_m"] if dx < -hw // 3 else (PAL["shroom_d"] if dx <= hw // 3 else (36, 24, 52, 255))
                if dz == 1:
                    c = PAL["gold_m"]
                put(img, wx + dx, by - dz, c)
        # 2. 浅白圆脸 + 发光绿眼 + 紫灰发丝
        hy = by - robe_h - int(round(3 * scale))
        hr = max(2, int(round(3.5 * scale)))
        _ellipse(img, wx, hy, hr, hr, lambda x, y, nx, ny: (236, 218, 206, 255) if ny > -0.3 else (196, 178, 170, 255))
        put(img, wx + 1, hy, PAL["neon_g"])
        put(img, wx + 2, hy, PAL["obs_d"])
        # 3. 标志性宽檐尖顶女巫帽 + 金帽带扣！
        brim_y = hy - hr + 1
        brim_w = int(round(9.5 * scale))
        for dx in range(-brim_w, brim_w + 1):
            put(img, wx + dx, brim_y, PAL["shroom_d"] if abs(dx) < brim_w - 1 else (36, 24, 52, 255))
            put(img, wx + dx, brim_y + 1, (36, 24, 52, 255))
        hat_h = int(round(12 * scale))
        for dz in range(hat_h):
            t = dz / max(1, hat_h - 1)
            ox = int(round(-t * t * 5.0 * scale))
            hw = max(0, int(round((5.0 * (1.0 - t * 0.92)) * scale)))
            for dx in range(-hw, hw + 1):
                if dz <= 1:
                    c = PAL["gold_h"] if abs(dx) <= 1 else PAL["gold_m"]
                else:
                    c = PAL["shroom_l"] if dx < 0 else PAL["shroom_d"]
                put(img, wx + ox + dx, brim_y - 1 - dz, c)
        # 4. 手持长木魔法杖/搅锅勺伸向右前方大坩埚！
        sx0, sy0 = wx + int(round(4 * scale)), by - int(round(11 * scale))
        sx1, sy1 = wx + int(round(15 * scale)), by - int(round(5 * scale))
        draw_line(img, sx0, sy0, sx1, sy1, PAL["wood_h"])
        draw_line(img, sx0, sy0 + 1, sx1, sy1 + 1, PAL["wood_d"])
        put(img, sx0 - 1, sy0 - 1, PAL["neon_g"])

    def draw_gnarled_roots(img: Image.Image, cx: int, by: int, span: int) -> None:
        BOG_SHAD = (36, 48, 40, 255)
        draw_ground_shadow(img, cx, by + 6, span * 0.9, span * 0.36, BOG_SHAD)
        rpal = (PAL["obs_d"], BARK_D, BARK_M, BARK_L)
        for rx_o, ry_o in [(-span, 8), (-span // 2, 13), (span // 2, 12), (span, 6)]:
            draw_thick_seg(img, cx, by - 5, cx + rx_o * 0.55, by + ry_o * 0.45, 3.0, 2.2, rpal)
            draw_thick_seg(img, cx + rx_o * 0.55, by + ry_o * 0.45, cx + rx_o, by + ry_o, 2.2, 1.0, rpal)

    # S1：女巫咕嘟冒绿泡的小铁锅 + 柴火 + 小毒菇
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cauldron(s1, CX + 4, CY + 6, 7, 5)
    draw_witch_character(s1, CX - 12, CY + 8, scale=0.82)
    _mini_shroom(s1, CX + 18, CY + 8, 3)

    # S2：枯枝挂药瓶营地 + 沼泽女巫搅动中型大坩埚 + 魔法扫帚
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_thick_seg(s2, CX - 30, CY + 4, CX - 32, CY - 14, 3.0, 1.8, (PAL["obs_d"], BARK_D, BARK_M, BARK_L))
    draw_thick_seg(s2, CX - 32, CY - 14, CX - 20, CY - 24, 1.8, 0.9, (PAL["obs_d"], BARK_D, BARK_M, BARK_L))
    put(s2, CX - 22, CY - 21, PAL["neon_g"])
    draw_witch_character(s2, CX - 10, CY + 8, scale=1.0)
    draw_cauldron(s2, CX + 12, CY + 10, 9, 7)
    _mini_shroom(s2, CX + 28, CY + 10, 4)

    # S3：正常苔藓木屋 + 沼泽女巫守在沸腾大坩埚旁 + 荧光毒沼池 + 黑猫
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s3, CX + 18, CY + 12, 24, 10, SWAMP_W4)
    # 正常复古沼泽尖坡木屋（绝非戴帽子的怪房子！）
    draw_gnarled_roots(s3, CX - 20, CY, 20)
    draw_iso_box(s3, CX - 20, CY - 2, 13, 6, 12, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 5)
    draw_gable_roof(s3, CX - 20, CY - 14, 16, 8, 10, PAL["pine_l"], PAL["pine_d"], PAL["leaf_m"])
    put(s3, CX - 23, CY - 8, PAL["gold_h"])
    put(s3, CX - 16, CY - 8, PAL["gold_h"])
    draw_witch_character(s3, CX + 2, CY + 14, scale=1.08)
    draw_cauldron(s3, CX + 22, CY + 14, 11, 8)
    _mini_shroom(s3, CX - 38, CY + 10, 4)

    # S4：生动一眼认出的「沼泽女巫炼金营地」：大比例沼泽女巫人物搅动熊熊三脚架巨型坩埚 + 后方正常苔藓木屋与烟囱 + 扫帚、黑猫、枯枝药瓶与发光南瓜！
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s4, CX + 16, CY + 14, 34, 13, SWAMP_W4)
    # 两侧苍劲枯枝树（枝头挂着发光紫绿魔药瓶）
    draw_thick_seg(s4, CX - 50, CY + 6, CX - 52, CY - 16, 3.5, 2.2, (PAL["obs_d"], BARK_D, BARK_M, BARK_L))
    draw_thick_seg(s4, CX - 52, CY - 16, CX - 62, CY - 28, 2.0, 0.9, (PAL["obs_d"], BARK_D, BARK_M, BARK_L))
    draw_thick_seg(s4, CX - 52, CY - 14, CX - 40, CY - 26, 1.8, 0.9, (PAL["obs_d"], BARK_D, BARK_M, BARK_L))
    put(s4, CX - 58, CY - 24, PAL["neon_g"])
    draw_thick_seg(s4, CX + 48, CY + 4, CX + 46, CY - 18, 3.2, 2.0, (PAL["obs_d"], BARK_D, BARK_M, BARK_L))
    draw_thick_seg(s4, CX + 46, CY - 18, CX + 58, CY - 28, 1.8, 0.9, (PAL["obs_d"], BARK_D, BARK_M, BARK_L))
    draw_thick_seg(s4, CX + 46, CY - 16, CX + 34, CY - 28, 1.8, 0.9, (PAL["obs_d"], BARK_D, BARK_M, BARK_L))
    put(s4, CX + 54, CY - 24, PAL["shroom_h"])

    # 后左：正常复古沼泽苔藓木屋（双坡青苔屋顶+石烟囱+暖黄小窗+倚墙魔法扫帚，彻底告别戴帽房子！）
    draw_gnarled_roots(s4, CX - 22, CY - 2, 24)
    draw_iso_box(s4, CX - 22, CY - 4, 15, 7, 13, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 7)
    draw_gable_roof(s4, CX - 22, CY - 17, 18, 9, 12, PAL["pine_l"], PAL["pine_d"], PAL["leaf_h"])
    draw_iso_box(s4, CX - 8, CY - 14, 4, 2, 13, STONE_TOP, STONE_L, STONE_R, PAL["obs_d"], 9)
    for wx, wy in ((-27, -11), (-18, -11)):
        put(s4, CX + wx, CY + wy, PAL["gold_h"])
        put(s4, CX + wx + 1, CY + wy, PAL["gold_h"])
        put(s4, CX + wx, CY + wy - 1, PAL["snow"])
    # 屋旁魔法扫帚
    draw_line(s4, CX - 38, CY + 2, CX - 32, CY - 12, PAL["wood_l"])
    for dx in (-2, -1, 0, 1, 2):
        put(s4, CX - 38 + dx, CY + 3, PAL["gold_l"])
        put(s4, CX - 38 + dx, CY + 4, PAL["gold_m"])

    # 绝对主角：清晰站在大坩埚旁搅拌魔药的沼泽女巫人物！
    draw_witch_character(s4, CX + 2, CY + 14, scale=1.22)
    # 熊熊火堆三脚架 + 巨型沸腾荧光绿大坩埚
    draw_line(s4, CX + 14, CY + 18, CX + 26, CY - 4, BARK_D)
    draw_line(s4, CX + 38, CY + 18, CX + 26, CY - 4, BARK_D)
    draw_cauldron(s4, CX + 26, CY + 15, 12, 9)
    for fx in (-5, -1, 3, 6):
        put(s4, CX + 26 + fx, CY + 17, PAL["lava_h"] if fx % 2 == 1 else PAL["lava_l"])
        put(s4, CX + 26 + fx, CY + 18, PAL["lava_m"])

    # 前左可爱黑猫（黄眼+翘尾）+ 迷你发光南瓜 + 紫毒菇
    _ellipse(s4, CX - 22, CY + 16, 3, 4, lambda x, y, nx, ny: PAL["obs_d"])
    put(s4, CX - 23, CY + 13, PAL["gold_h"])
    put(s4, CX - 21, CY + 13, PAL["gold_h"])
    draw_line(s4, CX - 25, CY + 18, CX - 28, CY + 12, PAL["obs_d"])
    _ellipse(s4, CX - 34, CY + 16, 4, 3, lambda x, y, nx, ny: PAL["lava_l"] if ny < 0 else PAL["lava_d"])
    put(s4, CX - 34, CY + 16, PAL["gold_h"])
    for mx, my, mr in ((-44, 14, 4), (44, 14, 5), (36, 22, 3)):
        _mini_shroom(s4, CX + mx, CY + my, mr)

    # 原生 4 帧沸腾坩埚泡泡 + 跃动篝火 + 黑猫眨眼动画！
    witch_frames = []
    for f_idx in range(4):
        im = s4.copy()
        # 坩埚顶部沸腾荧光绿泡泡上升破裂
        bubbles = [
            (CX + 23, CY + 5 - f_idx),
            (CX + 28, CY + 4 - ((f_idx + 2) % 4)),
            (CX + 26, CY + 3 - ((f_idx + 1) % 3)),
        ]
        for bx, by in bubbles:
            put(im, bx, by, PAL["snow"] if f_idx % 2 == 0 else PAL["neon_g"])
            put(im, bx + 1, by, PAL["neon_g"])
        # 坩埚底部火苗明暗跃动
        for fx in (-5, -1, 3, 6):
            c_fl = PAL["gold_h"] if ((fx + f_idx) % 2 == 0) else PAL["lava_h"]
            put(im, CX + 26 + fx, CY + 17 - (1 if (fx + f_idx) % 3 == 0 else 0), c_fl)
        # 黑猫在第 3 帧俏皮眨眼
        if f_idx == 3:
            put(im, CX - 23, CY + 13, PAL["obs_d"])
            put(im, CX - 21, CY + 13, PAL["obs_d"])
        witch_frames.append(im)

    base = "/assets/landmarks/swamp/swamp-witch-cauldron-tree"
    return save_landmark(
        pub / "swamp/swamp-witch-cauldron-tree",
        [s1, s2, s3, s4],
        {
            "id": "swamp-witch-cauldron-tree",
            "name": "沼泽女巫炼金营地",
            "subtitle": "女巫药锅 → 枯枝营地 → 女巫熬药 → 沼泽女巫炼金木屋营地",
            "theme": "swamp",
            "medium": "swamp",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "女巫药锅", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 4, "dy": 1, "color": "#84f2a8"}]},
                {"stage": 2, "label": "枯枝营地", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 12, "dy": 3, "color": "#84f2a8"}]},
                {"stage": 3, "label": "女巫熬药", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -20, "dy": -8, "color": "#ffe28a"}, {"dx": 22, "dy": 6, "color": "#84f2a8"}],
                 "animFx": [{"type": "purple_spores", "dx": 22, "dy": 2, "rx": 18, "ry": 12, "count": 6}]},
                {
                    "stage": 4,
                    "label": "女巫炼金营地",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "frames": [f"{base}/stage_4_f{i}.png" for i in range(4)],
                    "fps": 4,
                    "glows": [{"dx": -22, "dy": -11, "color": "#ffe28a"}, {"dx": 26, "dy": 6, "color": "#84f2a8"}, {"dx": 2, "dy": -2, "color": "#d498f8"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": -8, "dy": -29, "seed": 91},
                        {"type": "purple_spores", "dx": 26, "dy": -2, "rx": 32, "ry": 18, "count": 10},
                        {"type": "fireflies", "dx": 0, "dy": -12, "rx": 48, "ry": 22, "count": 10, "color": "#84f2a8"},
                    ],
                },
            ],
        },
        extra_frames={f"stage_4_f{i}.png": witch_frames[i] for i in range(4)},
    )


# =============================================================================
# 2. 远古巨蛙荷叶王座
# =============================================================================
def craft_giant_toad_lotus_throne(pub: Path) -> dict:
    """毒沼 07：远古巨蛙荷叶王座：泥洼小莲 → 幼蛙蹲踞 → 巨莲石蛙 → 远古苔冠巨蛙王座"""
    W, H = 182, 138
    CX, CY = 91, 90

    TOAD_D = (52, 82, 48, 255)
    TOAD_M = (78, 122, 66, 255)
    TOAD_L = (116, 166, 92, 255)
    TOAD_BELLY = (212, 224, 158, 255)

    def draw_lilypad(img: Image.Image, cx: int, cy: int, rx: int, ry: int) -> None:
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                if (dx / rx) ** 2 + (dy / ry) ** 2 <= 1.0:
                    # 标志性荷叶缺口
                    if dx > 0 and abs(dy) < dx * 0.25:
                        continue
                    c = PAL["leaf_h"] if (dx < 0 and dy < 0) else (PAL["leaf_l"] if hash2(dx // 3, dy // 2, 47) > 0.35 else PAL["leaf_m"])
                    put(img, cx + dx, cy + dy, c)

    def draw_lotus_lantern(img: Image.Image, cx: int, cy: int) -> None:
        _ellipse(img, cx, cy, 4, 2, lambda x, y, nx, ny: PAL["sakura_h"] if ny < 0 else PAL["sakura_m"])
        put(img, cx, cy - 1, PAL["gold_h"])

    def draw_toad(img: Image.Image, cx: int, cy: int, scale: float, crown: bool = False) -> None:
        draw_ground_shadow(img, cx + 1, cy + int(round(6 * scale)), 15 * scale, 6 * scale, (36, 60, 42, 255))
        rx = max(5, int(round(14 * scale)))
        ry = max(4, int(round(10 * scale)))
        # 呆萌肥嘟嘟外撇弯曲蛙后腿 + 萌萌小蹼掌 + 矮胖撑地前小手！
        for s in (-1, 1):
            # 肥嘟嘟外撇大腿
            _ellipse(img, cx + s * int(round(13 * scale)), cy + int(round(3 * scale)), max(3, int(round(6.5 * scale))), max(2.5, int(round(4.5 * scale))),
                     lambda x, y, nx, ny: TOAD_L if ny < -0.2 else (TOAD_M if ny < 0.35 else TOAD_D))
            # 萌萌外八字小蹼脚掌（三根小脚趾！）
            fx = cx + s * int(round(17 * scale))
            fy = cy + int(round(7 * scale))
            for toe in (-2, 0, 2):
                draw_line(img, fx, fy, fx + s * int(round(4 * scale)) + toe, fy + int(round(2 * scale)), TOAD_L if toe == 0 else TOAD_M)
            # 前侧矮胖撑地小前手
            hx = cx + s * int(round(7 * scale))
            hy = cy + int(round(6 * scale))
            draw_thick_seg(img, hx, cy + int(round(2 * scale)), hx + s * int(round(2 * scale)), hy + int(round(2 * scale)), max(1.2, 2.2 * scale), max(1.0, 1.8 * scale), (TOAD_D, TOAD_M, TOAD_L, TOAD_BELLY))
            put(img, hx + s * int(round(3 * scale)), hy + int(round(2 * scale)), TOAD_L)
        # 饱满圆润蟾蜍躯体与亮喉囊
        _ellipse(img, cx, cy - int(round(2 * scale)), rx, ry,
                 lambda x, y, nx, ny: (
                     TOAD_BELLY if (ny > 0.28 and abs(nx) < 0.65)
                     else (TOAD_L if (ny < -0.2 or hash2(x // 2, y // 2, 12) > 0.82) else (TOAD_M if ny < 0.35 else TOAD_D))
                 ))
        # 宽大微笑嘴线与一对鼓起发光大眼
        draw_line(img, cx - rx // 2, cy + int(round(2 * scale)), cx + rx // 2, cy + int(round(2 * scale)), TOAD_D)
        for s in (-1, 1):
            ex = cx + s * int(round(6 * scale))
            ey = cy - int(round(10 * scale))
            _ellipse(img, ex, ey, max(2, int(round(3.5 * scale))), max(2, int(round(3.5 * scale))),
                     lambda x, y, nx, ny: PAL["gold_h"] if ny < 0.1 else PAL["gold_m"])
            put(img, ex, ey, PAL["obs_d"])
        # 苔藓石冠！
        if crown:
            cy_c = cy - int(round(14 * scale))
            for ox in (-5, -2, 0, 2, 5):
                ch = 5 if ox == 0 else (4 if abs(ox) == 2 else 3)
                for dz in range(ch):
                    put(img, cx + ox, cy_c - dz, PAL["gold_h"] if dz == ch - 1 else (PAL["stone_l"] if dz % 2 == 0 else PAL["leaf_h"]))

    # S1：泥洼小荷叶与幼荷
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "swamp", CX, CY + 8, 23, 11, 3, 470)
    draw_pool(s1, CX, CY + 4, 18, 8, SWAMP_W4)
    draw_lilypad(s1, CX, CY + 2, 12, 6)
    draw_lotus_lantern(s1, CX - 6, CY + 2)
    add_biome_bottom_underglow(s1, "swamp", strength=0.26)

    # S2：幼蛙蹲踞荷叶 + 双莲灯
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "swamp", CX, CY + 8, 36, 15, 3, 470)
    draw_pool(s2, CX, CY + 4, 30, 13, SWAMP_W4)
    draw_lilypad(s2, CX, CY + 2, 18, 9)
    draw_toad(s2, CX, CY - 2, 0.72, crown=False)
    draw_lotus_lantern(s2, CX - 22, CY + 8)
    draw_lotus_lantern(s2, CX + 22, CY + 6)
    add_biome_bottom_underglow(s2, "swamp", strength=0.28)

    # S3：巨莲上浮现低伏的覆苔蛙石像。
    voxel_dir = Path(__file__).resolve().parent / "assets" / "voxel_subjects"
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "swamp", CX, CY + 8, 51, 22, 4, 470)
    draw_pool(s3, CX, CY + 6, 44, 17, SWAMP_W4)
    draw_lilypad(s3, CX + 2, CY + 5, 32, 15)
    draw_lilypad(s3, CX - 34, CY + 10, 11, 5)
    draw_lilypad(s3, CX + 34, CY + 8, 11, 5)
    draw_ground_shadow(s3, CX + 2, CY + 7, 21, 6, PAL["leaf_m"])
    toad_palette = ["#586641", "#788957", "#9da66d"]
    sleeper = process_voxel_subject(
        voxel_dir / "giant-toad-lotus-throne_s3.png", "swamp", target_h=45, max_w=56,
        chroma="magenta", extra_palette_hex=toad_palette, pixel_step=1,
    )
    seat_voxel_subject(s3, sleeper, (CX + 2 - sleeper.width // 2, CY + 11 - sleeper.height))
    draw_lotus_lantern(s3, CX - 34, CY + 10)
    draw_lotus_lantern(s3, CX + 34, CY + 8)
    add_biome_bottom_underglow(s3, "swamp", strength=0.30)

    # S4：王莲承托戴冠巨蛙，莲灯环绕池边。
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s4, "swamp", CX, CY + 8, 63, 28, 4, 470)
    draw_pool(s4, CX, CY + 6, 55, 22, SWAMP_W4)
    draw_lilypad(s4, CX + 2, CY + 7, 38, 18)
    draw_lilypad(s4, CX - 44, CY + 12, 13, 6)
    draw_lilypad(s4, CX + 44, CY + 10, 13, 6)
    draw_ground_shadow(s4, CX + 2, CY + 7, 28, 8, PAL["leaf_m"])
    king = process_voxel_subject(
        voxel_dir / "giant-toad-lotus-throne_s4.png", "swamp", target_h=69, max_w=72,
        chroma="magenta", extra_palette_hex=toad_palette, pixel_step=1,
    )
    seat_voxel_subject(s4, king, (CX + 2 - king.width // 2, CY + 13 - king.height))
    draw_lilypad(s4, CX + 24, CY + 15, 10, 4)
    for lx, ly in ((-28, 20), (0, 24), (28, 20), (-44, 12), (44, 10)):
        draw_lotus_lantern(s4, CX + lx, CY + ly)
    add_biome_bottom_underglow(s4, "swamp", strength=0.32)

    base = "/assets/landmarks/swamp/giant-toad-lotus-throne"
    return save_landmark(
        pub / "swamp/giant-toad-lotus-throne",
        [s1, s2, s3, s4],
        {
            "id": "giant-toad-lotus-throne",
            "name": "远古巨蛙荷叶王座",
            "subtitle": "泥洼小莲 → 幼蛙蹲踞 → 巨莲石蛙 → 远古苔冠巨蛙王座",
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
                {"stage": 1, "label": "泥洼小莲", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "幼蛙蹲踞", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "巨莲石蛙", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "巨蛙荷叶王座",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 2, "dy": -32, "color": "#fff0a0"}, {"dx": -28, "dy": 19, "color": "#f6c0ce"}, {"dx": 28, "dy": 19, "color": "#f6c0ce"}],
                    "animFx": [
                        {"type": "flying_dragonfly", "dx": 0, "dy": -24, "rx": 40, "ry": 14},
                        {"type": "fireflies", "dx": 0, "dy": -6, "rx": 52, "ry": 20, "count": 12, "color": "#84f2a8"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 3. 腐木荧光萤火虫圣树
# =============================================================================
def craft_glow_log_firefly_tunnel(pub: Path) -> dict:
    """毒沼 08：腐木荧光萤火虫圣树：倒伏苔木 → 菌丝空洞 → 荧光树干拱桥 → 萤火虫腐木圣树隧道"""
    W, H = 184, 138
    CX, CY = 92, 90

    def draw_hollow_log(img: Image.Image, cx: int, cy: int, half_len: int, r: int, glow: bool = True) -> None:
        # 接地泥沼暗影 + 连续 3D 倾斜腐木巨干隧道
        draw_ground_shadow(img, cx + 2, cy + r // 2 + 4, half_len * 0.95, r * 0.85, (34, 46, 38, 255))
        draw_3d_tapered_tube(
            img,
            [
                (cx + half_len * 0.92, cy - half_len * 0.36, r * 0.88),
                (cx, cy, float(r)),
                (cx - half_len * 0.92, cy + half_len * 0.36, r * 1.05),
            ],
            (PAL["obs_d"], BARK_D, BARK_M, BARK_L, PAL["leaf_h"]),
            ring_freq=5.0,
        )
        if glow:
            for i in range(-half_len + 6, half_len - 4, 8):
                put(img, cx + int(round(i * 0.92)), cy - int(round(i * 0.36)) - r, PAL["tech_m"])
        ox = cx - int(round(half_len * 0.92))
        oy = cy + int(round(half_len * 0.36))
        _ellipse(img, ox, oy, int(r * 0.72), r, lambda x, y, nx, ny: PAL["neon_g"] if (nx * nx + ny * ny) < 0.38 else (PAL["tech_m"] if (nx * nx + ny * ny) < 0.65 else BARK_D))

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_hollow_log(s1, CX, CY + 2, 16, 6, glow=False)
    _mini_shroom(s1, CX + 12, CY + 2, 3)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_hollow_log(s2, CX, CY + 2, 24, 9, glow=True)
    _mini_shroom(s2, CX - 18, CY + 12, 4)
    _mini_shroom(s2, CX + 20, CY - 4, 4)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s3, CX, CY + 8, 38, 14, SWAMP_W4)
    draw_hollow_log(s3, CX, CY, 36, 12, glow=True)
    for mx, my, mr in ((-26, -6, 5), (4, -14, 5), (28, -18, 4), (-34, 14, 4)):
        _mini_shroom(s3, CX + mx, CY + my, mr)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s4, CX, CY + 8, 52, 19, SWAMP_W4)
    draw_hollow_log(s4, CX + 2, CY - 2, 48, 16, glow=True)
    # 苍劲优雅的分叉枯枝（参考枯枝像素素材：主枝→次枝→末梢细枝，带自然弯折与发光青绿萤火藤蔓！）
    bpal = (PAL["obs_d"], BARK_D, BARK_M, BARK_L)
    branches = [
        ((-18, -14), (-32, -30), (-44, -36)),
        ((-18, -14), (-22, -32), (-14, -44)),
        ((14, -22), (24, -40), (40, -46)),
        ((14, -22), (6, -38), (-4, -46)),
        ((36, -24), (50, -36), (58, -32)),
    ]
    for (x0, y0), (x1, y1), (x2, y2) in branches:
        draw_thick_seg(s4, CX + x0, CY + y0, CX + x1, CY + y1, 2.6, 1.5, bpal)
        draw_thick_seg(s4, CX + x1, CY + y1, CX + x2, CY + y2, 1.5, 0.7, bpal)
        # 枯枝垂落的发光萤火虫丝
        for dy in range(8):
            put(s4, CX + x1, CY + y1 + 2 + dy, PAL["neon_g"] if dy % 2 == 0 else PAL["tech_m"])
    # 树背长出的发光蓝绿/幻紫菌伞群与洞口流萤
    for mx, my, mr in ((-32, -8, 6), (-8, -18, 7), (16, -24, 6), (38, -28, 5), (-48, 16, 5), (42, 12, 5)):
        _mini_shroom(s4, CX + mx, CY + my, mr)
    for vx in (-26, -10, 8, 24):
        for dy in range(10):
            put(s4, CX + vx, CY + 6 + dy, PAL["neon_g"] if dy % 2 == 0 else PAL["tech_m"])

    base = "/assets/landmarks/swamp/glow-log-firefly-tunnel"
    return save_landmark(
        pub / "swamp/glow-log-firefly-tunnel",
        [s1, s2, s3, s4],
        {
            "id": "glow-log-firefly-tunnel",
            "name": "腐木荧光萤火虫圣树",
            "subtitle": "倒伏苔木 → 菌丝空洞 → 荧光树干拱桥 → 萤火虫腐木圣树隧道",
            "theme": "swamp",
            "medium": "swamp",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "倒伏苔木", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "菌丝空洞", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": -22, "dy": 10, "color": "#84f2a8"}]},
                {"stage": 3, "label": "荧光树干桥", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -32, "dy": 12, "color": "#76ecff"}],
                 "animFx": [{"type": "fireflies", "dx": 0, "dy": -8, "rx": 40, "ry": 18, "count": 9, "color": "#84f2a8"}]},
                {
                    "stage": 4,
                    "label": "萤火腐木隧道",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -42, "dy": 14, "color": "#84f2a8"}, {"dx": -8, "dy": -20, "color": "#76ecff"}, {"dx": 16, "dy": -26, "color": "#d498f8"}],
                    "animFx": [
                        {"type": "purple_spores", "dx": 0, "dy": -12, "rx": 46, "ry": 20, "count": 10},
                        {"type": "fireflies", "dx": 0, "dy": -10, "rx": 56, "ry": 24, "count": 16, "color": "#84f2a8"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 4. 毒沼巨鳄湿地（改为生动的「鳄鱼沼泽」！告别石像古坛，画出真实潜伏与晒背的活体巨鳄生态！）
# =============================================================================
def craft_sunken_gator_totem_altar(pub: Path) -> dict:
    """毒沼 09：毒沼巨鳄湿地：潜鳄露目 → 泥岸幼鳄 → 巨鳄潜伏 → 巨鳄盘踞大沼泽"""
    W, H = 184, 142
    CX, CY = 92, 92

    G_XD = (30, 54, 34, 255)
    G_D = (48, 84, 48, 255)
    G_M = (74, 122, 66, 255)
    G_L = (112, 162, 86, 255)
    G_H = (164, 204, 118, 255)
    G5 = (G_XD, G_D, G_M, G_L, G_H)

    def draw_cattail_reed(img: Image.Image, rx: int, ry: int, h: int) -> None:
        for dz in range(h):
            put(img, rx, ry - dz, PAL["leaf_m"] if dz < h - 4 else PAL["wood_d"])
            if dz >= h - 4 and dz < h - 1:
                put(img, rx + 1, ry - dz, PAL["wood_m"])
        draw_line(img, rx, ry - 2, rx - 3, ry - h // 2, PAL["leaf_h"])
        draw_line(img, rx, ry - 2, rx + 3, ry - h // 2 + 1, PAL["leaf_l"])

    def draw_live_alligator(img: Image.Image, cx: int, cy: int, scale: float, facing: int = -1, submerged: bool = False) -> None:
        """
        生动逼真的活体绿鳞大鳄鱼：
        - 修长扁平长吻 + 隆起鼻孔 + 眉骨金黄眼 + 清晰锯齿背鳞 + 粗壮摇摆长尾 + 爬行四肢！
        """
        if not submerged:
            draw_ground_shadow(img, cx, cy + int(round(5 * scale)), 26 * scale, 8 * scale, (32, 52, 38, 255))
        # 1. 粗壮弯曲鳄鱼长尾（向右后摆动）
        draw_3d_tapered_tube(
            img,
            [
                (cx - facing * 12 * scale, cy + 1 * scale, 5.2 * scale),
                (cx - facing * 24 * scale, cy + 4 * scale, 3.6 * scale),
                (cx - facing * 34 * scale, cy + 1 * scale, 1.8 * scale),
            ],
            G5,
            ring_freq=4.5,
        )
        # 2. 宽厚鳞甲躯干 + 爬行四肢（浅滩晒背鳄鱼）
        draw_3d_tapered_tube(
            img,
            [
                (cx - facing * 13 * scale, cy + 1 * scale, 5.4 * scale),
                (cx, cy, 6.8 * scale),
                (cx + facing * 11 * scale, cy, 5.6 * scale),
            ],
            G5,
            ring_freq=4.0,
        )
        if not submerged:
            for lx, ly in ((-9, 4), (7, 4), (-8, -4), (8, -4)):
                draw_thick_seg(
                    img,
                    cx + facing * lx * scale, cy + ly * scale * 0.5,
                    cx + facing * (lx + 2) * scale, cy + (ly + (3 if ly > 0 else -1)) * scale,
                    2.2 * scale, 1.4 * scale, (G_XD, G_D, G_M, G_L),
                )
        # 3. 标志性扁平长吻鳄鱼头 + 眉骨金黄眼 + 露出几颗白尖牙！
        draw_3d_tapered_tube(
            img,
            [
                (cx + facing * 11 * scale, cy, 5.2 * scale),
                (cx + facing * 22 * scale, cy + 1 * scale, 3.4 * scale),
                (cx + facing * 30 * scale, cy + 2 * scale, 2.2 * scale),
            ],
            G5,
        )
        # 隆起鼻孔与眉骨金黄眼
        put(img, int(round(cx + facing * 29 * scale)), int(round(cy)), G_H)
        ex = int(round(cx + facing * 15 * scale))
        ey = int(round(cy - 4.5 * scale))
        put(img, ex, ey, G_H)
        put(img, ex + facing, ey, PAL["gold_h"])
        put(img, ex + facing, ey + 1, PAL["obs_d"])
        # 嘴边露出的白尖牙点缀
        for ti in (20, 24, 27):
            put(img, int(round(cx + facing * ti * scale)), int(round(cy + 3.5 * scale)), PAL["snow"])
        # 背部锯齿鳄鳞脊
        for si in range(-18, 12, 4):
            put(img, int(round(cx + facing * si * scale)), int(round(cy - 5.2 * scale)), G_H if si % 8 == 0 else G_L)
        # 半潜状态加水面波纹
        if submerged:
            for dx in range(-28, 30, 3):
                put(img, cx + int(round(dx * scale)), cy + int(round(3 * scale)), PAL["water_h"] if dx % 6 == 0 else PAL["leaf_h"])

    # S1：碧绿沼泽池中半潜露眼的鳄鱼 + 芦苇
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "swamp", CX, CY + 8, 32, 14, 3, 490)
    draw_pool(s1, CX, CY + 4, 26, 11, SWAMP_W4)
    draw_live_alligator(s1, CX, CY + 4, 0.72, facing=-1, submerged=True)
    draw_cattail_reed(s1, CX - 22, CY + 2, 13)
    add_biome_bottom_underglow(s1, "swamp", strength=0.26)

    # S2：泥岸枯木 + 一条爬上岸晒太阳的绿鳞鳄鱼 + 香蒲芦苇
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "swamp", CX, CY + 8, 43, 18, 3, 490)
    draw_pool(s2, CX + 4, CY + 6, 36, 15, SWAMP_W4)
    _ellipse(s2, CX - 10, CY + 4, 20, 9, lambda x, y, nx, ny: BARK_M if ny < 0 else BARK_D)
    draw_live_alligator(s2, CX - 6, CY + 1, 0.92, facing=-1, submerged=False)
    for rx, ry, rh in ((-34, 4, 16), (-28, 8, 13), (34, 2, 15)):
        draw_cattail_reed(s2, CX + rx, CY + ry, rh)
    add_biome_bottom_underglow(s2, "swamp", strength=0.28)

    # S3：半潜巨鳄只露眼、长吻和锯齿背脊。
    voxel_dir = Path(__file__).resolve().parent / "assets" / "voxel_subjects"
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "swamp", CX, CY + 8, 55, 23, 4, 490)
    draw_pool(s3, CX, CY + 6, 47, 19, SWAMP_W4)
    for dx, dy, height in ((-41, 2, 17), (40, 2, 17)):
        draw_cattail_reed(s3, CX + dx, CY + dy, height)
    armor_palette = ["#53625a", "#708075", "#8fa192", "#a9b09b"]
    gator = process_voxel_subject(
        voxel_dir / "sunken-gator-totem-altar_s3.png", "swamp", target_h=32, max_w=78,
        chroma="magenta", extra_palette_hex=armor_palette, pixel_step=1,
    )
    seat_voxel_subject(s3, gator, (CX - gator.width // 2, CY + 11 - gator.height), wet_edge=True)
    for dx in range(-32, 34, 4):
        dy = 10 + round(6 * (1 - abs(dx) / 34))
        put(s3, CX + dx, CY + dy, PAL["leaf_h"])
    draw_cattail_reed(s3, CX + 35, CY + 13, 13)
    add_biome_bottom_underglow(s3, "swamp", strength=0.31)

    # S4：巨鳄卧伏在浅泽，香蒲与前景浮萍遮住泥岸。
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s4, "swamp", CX, CY + 9, 67, 28, 4, 490)
    draw_pool(s4, CX, CY + 8, 48, 19, SWAMP_W4)
    _ellipse(
        s4, CX + 2, CY + 6, 40, 12,
        lambda x, y, nx, ny: PAL["leaf_m"] if hash2(x // 3, y // 2, 49) > 0.58 else BARK_M,
    )
    draw_ground_shadow(s4, CX, CY + 7, 40, 9, PAL["pine_d"])
    for rx, ry, rh in ((-50, 1, 19), (43, -5, 21), (51, -2, 16)):
        draw_cattail_reed(s4, CX + rx, CY + ry, rh)
    gator = process_voxel_subject(
        voxel_dir / "sunken-gator-totem-altar_s4.png", "swamp", target_h=57, max_w=103,
        chroma="magenta", extra_palette_hex=armor_palette, pixel_step=1,
    )
    seat_voxel_subject(s4, gator, (CX - gator.width // 2, CY + 15 - gator.height), wet_edge=True)
    for rx, ry, rh in ((-47, 13, 14), (41, 18, 13), (48, 15, 15)):
        draw_cattail_reed(s4, CX + rx, CY + ry, rh)
    for lx, ly in ((-30, 13), (-13, 16), (-6, 23), (24, 16)):
        _ellipse(s4, CX + lx, CY + ly, 5, 2, lambda x, y, nx, ny: PAL["leaf_h"] if ny < 0 else PAL["leaf_m"])
    add_biome_bottom_underglow(s4, "swamp", strength=0.32)

    base = "/assets/landmarks/swamp/sunken-gator-totem-altar"
    return save_landmark(
        pub / "swamp/sunken-gator-totem-altar",
        [s1, s2, s3, s4],
        {
            "id": "sunken-gator-totem-altar",
            "name": "毒沼巨鳄湿地",
            "subtitle": "潜鳄露目 → 泥岸幼鳄 → 巨鳄潜伏 → 巨鳄盘踞大沼泽",
            "theme": "swamp",
            "medium": "swamp",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "潜鳄露目", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "泥岸幼鳄", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "巨鳄潜伏", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "animFx": [{"type": "fireflies", "dx": 0, "dy": -6, "rx": 38, "ry": 14, "count": 7, "color": "#84f2a8"}]},
                {
                    "stage": 4,
                    "label": "巨鳄大沼泽",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -26, "dy": -10, "color": "#ffe270"}],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 12, "rx": 48, "ry": 16, "count": 6, "color": "#96e896"},
                        {"type": "fireflies", "dx": 0, "dy": -6, "rx": 54, "ry": 20, "count": 12, "color": "#c6ff9c"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 5. 炼金蒸汽毒液蒸馏厂
# =============================================================================
def craft_venom_alchemy_distillery(pub: Path) -> dict:
    """毒沼 10：炼金蒸汽毒液蒸馏厂：玻璃药瓶 → 铜管蒸馏架 → 双球提炼塔 → 毒沼蒸汽炼金蒸馏厂"""
    W, H = 180, 144
    CX, CY = 90, 92

    COPPER_D = (128, 72, 42, 255)
    COPPER_M = (182, 108, 62, 255)
    COPPER_H = (232, 162, 98, 255)

    def draw_glass_vat(img: Image.Image, cx: int, by: int, r: int, liquid_col: RGBA) -> None:
        # 木底座 + 立体球面受光玻璃巨球内盛发光毒液（告别 2D 扁圆贴片感！）
        draw_iso_box(img, cx, by, r, max(3, r // 2), 4, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], cx)
        cy_b = by - 4 - r
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                d = math.hypot(dx, dy)
                if d <= r + 0.2:
                    nx, ny = dx / max(1.0, r), dy / max(1.0, r)
                    # 球面 3D 方向受光
                    light = -nx * 0.55 - ny * 0.55
                    if d > r - 1.2:
                        c = PAL["ice_h"] if light > 0.1 else PAL["ice_d"]
                    elif dy > -r // 5:
                        # 液面弧形高光 + 球体右下暗部体积
                        if abs(dy + r // 5) <= 1 and d < r - 1.5:
                            c = PAL["snow"] if dx < 0 else liquid_col
                        elif light < -0.25:
                            c = (max(0, liquid_col[0] - 48), max(0, liquid_col[1] - 48), max(0, liquid_col[2] - 40), 255)
                        else:
                            c = liquid_col if (dx + dy) % 4 != 0 else PAL["snow"]
                    else:
                        c = PAL["snow"] if (nx < -0.25 and ny < -0.25 and d < r * 0.72) else (PAL["ice_h"] if light > 0.2 else PAL["ice_m"])
                    put(img, cx + dx, cy_b + dy, c)
        # 等距铜环底座箍与顶帽
        for dx in range(-r // 2 - 1, r // 2 + 2):
            put(img, cx + dx, cy_b - r - 1, COPPER_H if dx <= 0 else COPPER_D)
            put(img, cx + dx, cy_b - r, COPPER_M if dx <= 0 else COPPER_D)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "swamp", CX, CY + 6, rx=20, ry=9, thickness=3, seed=501, lava_fissures=False)
    draw_glass_vat(s1, CX, CY + 2, 8, PAL["neon_g"])
    add_biome_bottom_underglow(s1, "swamp", strength=0.32)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "swamp", CX, CY + 8, rx=30, ry=14, thickness=4, seed=502, lava_fissures=False)
    draw_glass_vat(s2, CX - 12, CY + 4, 9, PAL["neon_g"])
    draw_glass_vat(s2, CX + 14, CY + 2, 8, PAL["shroom_h"])
    draw_line(s2, CX - 12, CY - 15, CX + 14, CY - 15, COPPER_H)
    draw_line(s2, CX - 12, CY - 14, CX + 14, CY - 14, COPPER_D)
    add_biome_bottom_underglow(s2, "swamp", strength=0.32)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "swamp", CX, CY + 12, rx=42, ry=19, thickness=4, seed=503, lava_fissures=False)
    draw_iso_box(s3, CX, CY + 8, 30, 13, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 51)
    draw_glass_vat(s3, CX - 18, CY + 5, 11, PAL["neon_g"])
    draw_glass_vat(s3, CX + 18, CY + 4, 10, PAL["shroom_h"])
    draw_iso_box(s3, CX, CY + 2, 8, 4, 24, (COPPER_H, COPPER_M), (COPPER_M, COPPER_D), (COPPER_D, PAL["obs_m"]), PAL["obs_m"], 52)
    draw_line(s3, CX - 18, CY - 22, CX, CY - 22, COPPER_H)
    draw_line(s3, CX, CY - 20, CX + 18, CY - 20, COPPER_H)
    add_biome_bottom_underglow(s3, "swamp", strength=0.34)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 毒沼自然苔丘底座裙边包裹木质蒸馏台，彻底告别方木板硬压沼泽感！
    draw_biome_foundation_skirt(s4, "swamp", CX, CY + 14, rx=55, ry=24, thickness=5, seed=504, lava_fissures=False)
    draw_iso_box(s4, CX, CY + 10, 42, 18, 4, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 53)
    # 中央铜制主蒸馏高塔 + 穹顶
    draw_iso_box(s4, CX + 2, CY + 4, 11, 6, 30, (COPPER_H, COPPER_M), (COPPER_M, COPPER_D), (COPPER_D, PAL["obs_m"]), PAL["obs_m"], 54)
    draw_dome(s4, CX + 2, CY - 24, 11, 8, (COPPER_D, COPPER_M, COPPER_H, PAL["gold_h"]), rim=PAL["gold_l"], finial=PAL["neon_g"])
    # 三座发光绿/紫玻璃巨球蒸馏罐 + 弯曲铜管串联
    draw_glass_vat(s4, CX - 28, CY + 6, 13, PAL["neon_g"])
    draw_glass_vat(s4, CX + 32, CY + 6, 12, PAL["shroom_h"])
    draw_glass_vat(s4, CX - 6, CY + 18, 9, PAL["tech_m"])
    draw_line(s4, CX - 28, CY - 25, CX - 6, CY - 25, COPPER_H)
    draw_line(s4, CX + 12, CY - 22, CX + 32, CY - 22, COPPER_H)
    draw_line(s4, CX - 28, CY - 24, CX - 6, CY - 24, COPPER_D)
    add_biome_bottom_underglow(s4, "swamp", strength=0.35)

    base = "/assets/landmarks/swamp/venom-alchemy-distillery"
    return save_landmark(
        pub / "swamp/venom-alchemy-distillery",
        [s1, s2, s3, s4],
        {
            "id": "venom-alchemy-distillery",
            "name": "炼金蒸汽毒液蒸馏厂",
            "subtitle": "玻璃药瓶 → 铜管蒸馏架 → 双球提炼塔 → 毒沼蒸汽炼金蒸馏厂",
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
                {"stage": 1, "label": "玻璃药瓶", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 0, "dy": -8, "color": "#84f2a8"}]},
                {"stage": 2, "label": "铜管蒸馏架", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": -12, "dy": -8, "color": "#84f2a8"}, {"dx": 14, "dy": -8, "color": "#d498f8"}]},
                {"stage": 3, "label": "双球提炼塔", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "glows": [{"dx": -18, "dy": -10, "color": "#84f2a8"}, {"dx": 18, "dy": -10, "color": "#d498f8"}],
                 "animFx": [{"type": "chimney_smoke", "dx": 0, "dy": -26, "seed": 55}]},
                {
                    "stage": 4,
                    "label": "蒸汽蒸馏厂",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -28, "dy": -10, "color": "#84f2a8"}, {"dx": 32, "dy": -10, "color": "#d498f8"}, {"dx": -6, "dy": 6, "color": "#76ecff"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 2, "dy": -38, "seed": 56},
                        {"type": "purple_spores", "dx": 0, "dy": -10, "rx": 46, "ry": 18, "count": 10},
                        {"type": "fireflies", "dx": 0, "dy": -12, "rx": 48, "ry": 20, "count": 9, "color": "#84f2a8"},
                    ],
                },
            ],
        },
    )


def build_pack_swamp(pub: Path) -> list[dict]:
    return [
        craft_swamp_witch_cauldron_tree(pub),
        craft_giant_toad_lotus_throne(pub),
        craft_glow_log_firefly_tunnel(pub),
        craft_sunken_gator_totem_altar(pub),
        craft_venom_alchemy_distillery(pub),
    ]
