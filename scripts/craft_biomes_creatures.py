"""
灵屿 · 深海与火山生态 6 大旗舰生物/生态奇观（Water × 3 + Lava × 3）
严格遵循 lingyu-landmark-qa Skill 规范：
1. 深海巨贝珍珠宫（giant-pearl-clam-palace）
2. 深海巨型章鱼巢穴（abyssal-octopus-lair）
3. 深海巨型水晶鳐鱼群（crystal-manta-school）
4. 火焰巨蕨原始森林（flame-fern-primeval-forest）
5. 熔岩甲虫巢穴（magma-beetle-nest）
6. 火山巨型蜥蜴栖息地（volcanic-lizard-habitat）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import PAL, draw_line, draw_sparkle, hash2, put, save_landmark

RGBA = tuple[int, int, int, int]


def _fill_ellipse(
    img: Image.Image,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    col_fn,
) -> None:
    ix0 = int(math.floor(cx - rx - 1))
    ix1 = int(math.ceil(cx + rx + 1))
    iy0 = int(math.floor(cy - ry - 1))
    iy1 = int(math.ceil(cy + ry + 1))
    for y in range(iy0, iy1 + 1):
        for x in range(ix0, ix1 + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = col_fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


def _draw_sea_rock_pillar(
    img: Image.Image,
    cx: int,
    by: int,
    rx: int,
    h: int,
    seed: int = 1,
    moss: bool = True,
) -> None:
    """深海风化礁石柱（无黑边蓝灰礁岩 + 顶面海藻青苔）"""
    R_D = (44, 72, 94, 255)
    R_M = (66, 102, 128, 255)
    R_L = (94, 134, 160, 255)
    R_H = (128, 170, 194, 255)
    for dz in range(h):
        t = dz / max(1, h - 1)
        cur_rx = max(2, int(round(rx * (1.0 - t * 0.42))))
        cur_ry = max(1, cur_rx // 2)
        for dx in range(-cur_rx, cur_rx + 1):
            v_bot = int(round(cur_ry * (1.0 - abs(dx) / max(1, cur_rx))))
            py = by - dz + v_bot // 2
            n = hash2(dx, dz, seed)
            if dz == h - 1:
                c = PAL["leaf_h"] if (moss and n > 0.35) else R_H
            elif dx < -cur_rx // 3:
                c = R_H if n > 0.55 else R_L
            elif dx <= cur_rx // 3:
                c = R_L if n > 0.45 else R_M
            else:
                c = R_M if n > 0.55 else R_D
            put(img, cx + dx, py, c)


def _draw_kelp_strand(
    img: Image.Image,
    bx: int,
    by: int,
    h: int,
    seed: int = 1,
    teal: bool = False,
) -> None:
    c_d = (34, 118, 98, 255) if teal else (42, 118, 72, 255)
    c_m = (56, 164, 132, 255) if teal else (68, 166, 94, 255)
    c_h = (110, 214, 178, 255) if teal else (126, 212, 128, 255)
    for dy in range(h):
        sway = int(round(math.sin(dy * 0.48 + seed) * 1.6))
        c = c_h if dy > h * 0.65 else (c_m if dy > h * 0.25 else c_d)
        put(img, bx + sway, by - dy, c)
        if dy % 3 == 1 and dy < h - 2:
            side = 1 if (dy // 3 + seed) % 2 == 0 else -1
            put(img, bx + sway + side, by - dy, c_h if dy > h * 0.5 else c_m)


def _draw_coral_tuft(
    img: Image.Image,
    bx: int,
    by: int,
    size: int,
    pal3: tuple[RGBA, RGBA, RGBA],
    seed: int = 1,
) -> None:
    """分支海珊瑚丛"""
    branches = [(-size, -size), (0, -size - 2), (size, -size + 1)]
    if size >= 5:
        branches += [(-size // 2, -size - 2), (size // 2, -size - 1)]
    for dx, dy in branches:
        steps = max(3, int(math.hypot(dx, dy)))
        for s in range(steps + 1):
            u = s / steps
            px = bx + int(round(dx * u + math.sin(u * 4 + seed) * 0.7))
            py = by + int(round(dy * u))
            c = pal3[2] if u > 0.72 else (pal3[1] if u > 0.35 else pal3[0])
            put(img, px, py, c)
            if u < 0.7:
                put(img, px + 1, py, pal3[0] if u < 0.35 else pal3[1])


def _draw_mini_clam(img: Image.Image, cx: int, cy: int, scale: int = 1) -> None:
    """海底小型伴生贝壳"""
    rx = 4 + scale * 2
    ry = 2 + scale
    for dy in range(-ry, ry + 1):
        for dx in range(-rx, rx + 1):
            if (dx / rx) ** 2 + (dy / ry) ** 2 <= 1.0:
                rib = (dx % 2 == 0)
                c = (232, 218, 248, 255) if (dy < 0 and not rib) else ((176, 152, 214, 255) if not rib else (128, 106, 168, 255))
                put(img, cx + dx, cy + dy, c)
    put(img, cx, cy, (255, 244, 206, 255))


# =============================================================================
# 01. 深海巨贝珍珠宫（water）
# =============================================================================
def craft_giant_pearl_clam_palace(pub: Path) -> dict:
    """水域 07：深海巨贝珍珠宫：闭合珍珠贝 → 初绽珠核 → 双瓣珠阶 → 巨贝珍珠宫"""
    W, H = 184, 144
    CX, CY = 92, 92

    SH_XD = (84, 68, 118, 255)
    SH_D = (118, 98, 158, 255)
    SH_M = (158, 140, 198, 255)
    SH_L = (204, 192, 232, 255)
    SH_H = (242, 238, 252, 255)

    NACRE_D = (196, 156, 198, 255)
    NACRE_M = (232, 196, 216, 255)
    NACRE_L = (252, 226, 216, 255)
    NACRE_H = (255, 246, 232, 255)

    PEARL_D = (214, 186, 152, 255)
    PEARL_M = (244, 224, 190, 255)
    PEARL_L = (255, 246, 222, 255)
    PEARL_H = (255, 254, 248, 255)
    PEARL_CORE = (255, 255, 255, 255)
    PEARL_ROSE_L = (255, 212, 228, 255)
    PEARL_ROSE_D = (238, 172, 198, 255)
    PEARL_AQUA_L = (192, 248, 255, 255)
    PEARL_AQUA_D = (132, 224, 246, 255)
    PEARL_AURA_1 = (248, 252, 255, 255)
    PEARL_AURA_2 = (212, 246, 255, 255)
    PEARL_AURA_3 = (255, 224, 240, 255)

    CORAL_PINK = ((168, 66, 116, 255), (226, 108, 162, 255), (252, 178, 212, 255))
    CORAL_TEAL = ((44, 126, 132, 255), (76, 182, 184, 255), (146, 232, 228, 255))
    CORAL_PURP = ((96, 62, 148, 255), (146, 102, 206, 255), (204, 168, 246, 255))

    def draw_glint_cross(img: Image.Image, gx: int, gy: int, arm: int, c_core: RGBA, c_arm: RGBA) -> None:
        put(img, gx, gy, c_core)
        for k in range(1, arm + 1):
            c = c_core if k == 1 else c_arm
            put(img, gx - k, gy, c)
            put(img, gx + k, gy, c)
            put(img, gx, gy - k, c)
            put(img, gx, gy + k, c)

    def draw_pearl(img: Image.Image, px: int, py: int, r: int, stage: int = 2) -> None:
        """
        逐阶进化的珍珠绘制：
        - S1: 迷你莹润珍珠籽（带一点高光）
        - S2: 中等温润发光珍珠
        - S3: 饱满大珍珠 + 柔和粉青虹彩光晕 + 星芒高光
        - S4: 珊瑚宫殿至宝级超大炫目虹彩巨珠（纯白璀璨核 + 柔粉金/冰青虹彩边光 + 多重柔和粉青光晕 + 锐利十字星芒！）
        """
        # 柔和粉青/白金光晕环（S3 / S4 递增）
        if stage >= 3:
            aura_r = r + (5 if stage >= 4 else 3)
            for dy in range(-aura_r, aura_r + 1):
                for dx in range(-aura_r, aura_r + 1):
                    d = math.hypot(dx, dy)
                    if r < d <= aura_r:
                        if d <= r + 1.8:
                            if (dx + dy) % 2 == 0:
                                put(img, px + dx, py + dy, PEARL_AURA_1 if dy < 0 else (PEARL_AURA_2 if dx < 0 else PEARL_AURA_3))
                        elif stage >= 4 and d <= r + 3.6:
                            if (dx % 2 == 0 and dy % 2 == 0):
                                put(img, px + dx, py + dy, PEARL_AURA_2 if dx <= 0 else PEARL_AURA_3)
                        elif stage >= 4 and (dx % 3 == 0 and dy % 3 == 0):
                            put(img, px + dx, py + dy, PEARL_AURA_1)
        elif stage == 2:
            for dy in range(-r - 2, r + 3):
                for dx in range(-r - 2, r + 3):
                    d = math.hypot(dx, dy)
                    if r < d <= r + 1.5 and (dx + dy) % 2 == 0:
                        put(img, px + dx, py + dy, PEARL_AURA_2)

        # 珍珠本体（纯白炫目核 + 柔粉金与冰青虹彩反射边！）
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                d = math.hypot(dx, dy)
                if d <= r + 0.2:
                    nx = dx / max(1.0, r)
                    ny = dy / max(1.0, r)
                    hl = math.hypot(dx + r * 0.32, dy + r * 0.32) / max(1.0, r)
                    if stage == 1:
                        c = PEARL_CORE if hl < 0.45 else (PEARL_L if hl < 0.9 else PEARL_M)
                    elif stage == 2:
                        if hl < 0.34:
                            c = PEARL_CORE
                        elif hl < 0.72:
                            c = PEARL_L
                        elif hl < 1.05:
                            c = PEARL_AQUA_L if (nx < -0.25 and ny > 0.2) else PEARL_M
                        else:
                            c = PEARL_D
                    elif stage == 3:
                        if hl < 0.36:
                            c = PEARL_CORE
                        elif hl < 0.68:
                            c = PEARL_H
                        elif hl < 0.96:
                            c = PEARL_L
                        elif nx < -0.15 and ny > 0.15:
                            c = PEARL_AQUA_L
                        elif nx > 0.18 and ny > 0.10:
                            c = PEARL_ROSE_L
                        else:
                            c = PEARL_M
                    else:
                        # S4 珊瑚宫殿至宝级炫目虹彩巨珠！
                        if hl < 0.42:
                            c = PEARL_CORE
                        elif hl < 0.68:
                            c = PEARL_H
                        elif d > r * 0.78:
                            # 外圈虹彩边缘折射：左下冰青珠光 + 右下柔粉金光 + 顶缘纯白
                            if ny < -0.35:
                                c = PEARL_CORE if nx < 0.2 else PEARL_AQUA_L
                            elif nx < -0.10:
                                c = PEARL_AQUA_L if ny < 0.45 else PEARL_AQUA_D
                            else:
                                c = PEARL_ROSE_L if ny < 0.45 else PEARL_ROSE_D
                        elif nx < -0.15 and ny > 0.15:
                            c = PEARL_AQUA_L
                        elif nx > 0.15 and ny > 0.05:
                            c = PEARL_ROSE_L
                        elif hl < 1.02:
                            c = PEARL_L
                        else:
                            c = PEARL_ROSE_L
                    put(img, px + dx, py + dy, c)

        # 锐利星芒十字高光点
        if stage == 1:
            put(img, px - 1, py - 1, PEARL_CORE)
        elif stage == 2:
            put(img, px - max(1, r // 3), py - max(1, r // 3), PEARL_CORE)
        elif stage == 3:
            draw_glint_cross(img, px - r // 3, py - r // 3, 2, PEARL_CORE, PEARL_AQUA_L)
        else:
            # S4 多点璀璨十字星芒
            draw_glint_cross(img, px - r // 3, py - r // 3, 4, PEARL_CORE, PEARL_AQUA_L)
            draw_glint_cross(img, px + int(r * 0.55), py - int(r * 0.52), 2, PEARL_CORE, PEARL_ROSE_L)
            draw_sparkle(img, px - int(r * 0.62), py + int(r * 0.35), PEARL_CORE, PEARL_AQUA_L)

    def draw_fluted_lower_valve(img: Image.Image, cx: int, cy: int, rx: int, ry: int, depth: int) -> None:
        """非对称褶皱下贝壳瓣（外缘波浪状肋纹 + 粉金珍珠母内腔）"""
        # 底部礁石基座与外壳厚壁
        for dz in range(depth):
            shrink = 1.0 - (dz / max(1, depth)) * 0.14
            for dy in range(-ry, ry + 1):
                for dx in range(-rx, rx + 1):
                    ang = math.atan2(dy / max(1, ry), dx / max(1, rx))
                    scallop = 1.0 + 0.08 * math.sin(ang * 9.0 + 0.6)
                    d = math.hypot(dx / max(1, rx * shrink * scallop), dy / max(1, ry * shrink * scallop))
                    if d <= 1.0 and dy >= -ry // 3:
                        rib = math.sin(ang * 9.0 + 0.6) > 0.25
                        if dz < depth - 2:
                            c = SH_XD if (dx > rx * 0.25 or rib) else SH_D
                        else:
                            c = SH_M if rib else SH_L
                        put(img, cx + dx, cy + dy + (depth - dz), c)
        # 内腔珍珠母光泽
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                ang = math.atan2(dy / max(1, ry), dx / max(1, rx))
                scallop = 1.0 + 0.08 * math.sin(ang * 9.0 + 0.6)
                d = math.hypot(dx / max(1, rx * scallop), dy / max(1, ry * scallop))
                if d <= 1.0:
                    rib = math.sin(ang * 9.0 + 0.6)
                    if d > 0.84:
                        c = SH_H if (dx < 0 or rib > 0.2) else SH_L
                    elif d > 0.56:
                        c = NACRE_M if rib > 0.0 else NACRE_D
                    elif d > 0.28:
                        c = NACRE_L if rib > -0.2 else NACRE_M
                    else:
                        c = NACRE_H
                    put(img, cx + dx, cy + dy, c)

    def draw_fluted_upper_valve(
        img: Image.Image,
        hinge_x: int,
        hinge_y: int,
        rx: int,
        ry: int,
        tilt_x: int = 5,
    ) -> None:
        """向后上方斜向张开的巨型贝壳上瓣（波浪扇形肋纹穹顶，略偏右斜展打破机械对称）"""
        ucx = hinge_x + tilt_x
        ucy = hinge_y - int(ry * 0.72)
        for dy in range(-ry - 2, ry + 2):
            for dx in range(-rx - 2, rx + 3):
                # 扇形上瓣：顶部宽阔带波浪边缘，底部收拢至铰链
                ny = dy / max(1, ry)
                width_factor = 1.05 if ny < 0.2 else max(0.38, 1.05 - (ny - 0.2) * 0.75)
                nx = dx / max(1, rx * width_factor)
                ang = math.atan2(ny, nx)
                scallop = 1.0 + 0.09 * math.sin(ang * 10.0)
                d = math.hypot(nx / scallop, ny / scallop)
                if d > 1.0:
                    continue
                # 放射状扇形肋条（从铰链发散）
                fan_ang = math.atan2(dy - ry * 0.85, dx + tilt_x * 0.3)
                rib_val = math.sin(fan_ang * 14.0)
                # 外缘高光波浪唇边
                if d > 0.86 and ny < 0.35:
                    c = SH_H if (nx < 0.25 or rib_val > 0) else SH_L
                elif ny < -0.55 and d > 0.7:
                    c = SH_L if rib_val > 0 else SH_M
                elif rib_val > 0.35:
                    c = NACRE_L if d < 0.65 else SH_L
                elif rib_val > -0.2:
                    c = NACRE_M if d < 0.72 else SH_M
                else:
                    c = SH_D if d > 0.5 else NACRE_D
                put(img, ucx + dx, ucy + dy, c)
        # 顶壳背部厚缘（加强立体外壳质感）
        for dx in range(-rx + 2, rx - 1):
            t = dx / max(1, rx)
            top_y = ucy - int(round(math.sqrt(max(0.0, 1.0 - t * t)) * ry * 1.04))
            put(img, ucx + dx, top_y - 1, SH_H if dx < 4 else SH_L)
            put(img, ucx + dx, top_y - 2, SH_M if (dx % 4 == 0) else SH_L)

    def draw_pearl_staircase(img: Image.Image, sx: int, sy: int, steps_n: int) -> None:
        """从贝壳前缘斜向左下延伸的珍珠白阶梯"""
        for i in range(steps_n):
            bx = sx - i * 3
            by = sy + i * 2
            w = 5 + i // 2
            for dx in range(-w, w + 1):
                put(img, bx + dx, by, SH_H if abs(dx) < w else SH_L)
                put(img, bx + dx, by + 1, SH_M if dx >= 0 else SH_L)
                put(img, bx + dx, by + 2, SH_D)

    # --- S1 萌芽：微启珍珠贝 + 迷你莹润珍珠籽 + 零星海草 ---
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_kelp_strand(s1, CX - 18, CY + 2, 10, 1)
    _draw_kelp_strand(s1, CX + 17, CY - 2, 9, 2, teal=True)
    # 微启贝壳主体（偏后中）
    cx1, cy1 = CX + 2, CY - 4
    # 略微抬起的上盖，露出贝缝中的迷你珠籽
    _fill_ellipse(
        s1, cx1 + 1, cy1 - 4, 14, 7,
        lambda x, y, nx, ny: SH_H if (ny < -0.35 and (x % 3 != 0)) else (SH_L if nx < 0.2 else (SH_M if x % 3 != 0 else SH_D)),
    )
    draw_fluted_lower_valve(s1, cx1, cy1 + 2, 14, 7, 4)
    # 贝缝中微露的迷你莹润珍珠籽（r=3）
    draw_pearl(s1, cx1, cy1 + 1, 3, stage=1)
    _draw_coral_tuft(s1, CX - 14, CY + 8, 3, CORAL_PINK, 3)

    # --- S2 成长：贝壳微张露珠核 + 两侧小贝与珊瑚 + 后左礁柱 ---
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_sea_rock_pillar(s2, CX - 32, CY - 6, 8, 15, 21)
    _draw_kelp_strand(s2, CX - 24, CY - 4, 14, 4)
    _draw_kelp_strand(s2, CX + 28, CY - 2, 13, 5, teal=True)
    cx2, cy2 = CX + 4, CY - 6
    draw_fluted_upper_valve(s2, cx2, cy2 + 2, 17, 11, tilt_x=3)
    draw_fluted_lower_valve(s2, cx2, cy2 + 5, 19, 9, 5)
    draw_pearl(s2, cx2 - 1, cy2 + 2, 6, stage=2)
    _draw_mini_clam(s2, CX - 22, CY + 10, 1)
    _draw_mini_clam(s2, CX + 26, CY + 8, 1)
    _draw_coral_tuft(s2, CX - 30, CY + 6, 5, CORAL_PURP, 6)
    _draw_coral_tuft(s2, CX + 24, CY + 14, 5, CORAL_PINK, 7)

    # --- S3 成型：双瓣广开 + 饱满发光大珍珠（柔彩光晕） + 珍珠阶梯 + 海底花园 ---
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_sea_rock_pillar(s3, CX - 42, CY - 8, 10, 22, 31)
    _draw_sea_rock_pillar(s3, CX + 42, CY - 10, 8, 16, 32)
    _draw_kelp_strand(s3, CX - 30, CY - 8, 19, 8)
    _draw_kelp_strand(s3, CX + 34, CY - 6, 18, 9, teal=True)
    cx3, cy3 = CX + 5, CY - 8
    draw_fluted_upper_valve(s3, cx3, cy3 - 2, 24, 17, tilt_x=5)
    draw_fluted_lower_valve(s3, cx3, cy3 + 6, 26, 12, 6)
    draw_pearl(s3, cx3 - 1, cy3, 10, stage=3)
    draw_pearl_staircase(s3, cx3 - 14, cy3 + 12, 5)
    _draw_mini_clam(s3, CX - 34, CY + 12, 1)
    _draw_mini_clam(s3, CX + 34, CY + 10, 2)
    _draw_coral_tuft(s3, CX - 46, CY + 6, 6, CORAL_PURP, 11)
    _draw_coral_tuft(s3, CX + 44, CY + 6, 6, CORAL_TEAL, 12)
    _draw_coral_tuft(s3, CX + 14, CY + 22, 5, CORAL_PINK, 13)

    # --- S4 奇观：巨贝完全展开成天然宫殿穹顶 + 珊瑚宫殿至宝级炫目超大虹彩巨珠 + 珍珠阶梯 + 满园珊瑚海藻 ---
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 后方左右非对称深海礁石塔柱
    _draw_sea_rock_pillar(s4, CX - 50, CY - 6, 12, 30, 41)
    _draw_sea_rock_pillar(s4, CX - 36, CY - 16, 8, 20, 42)
    _draw_sea_rock_pillar(s4, CX + 50, CY - 8, 10, 22, 43)
    # 飘曳海草森林背景
    for kx, ky, kh, sd, tl in [
        (-42, -8, 22, 1, False), (-28, -18, 20, 2, True), (34, -14, 24, 3, False),
        (46, -4, 21, 4, True), (-58, 6, 15, 5, False), (56, 8, 16, 6, True),
    ]:
        _draw_kelp_strand(s4, CX + kx, CY + ky, kh, sd, teal=tl)
    # 偏后方展开的远古巨贝宫殿（上瓣宏伟穹顶 + 下瓣珍珠母平台）
    cx4, cy4 = CX + 6, CY - 10
    draw_fluted_upper_valve(s4, cx4, cy4 - 6, 33, 24, tilt_x=7)
    draw_fluted_lower_valve(s4, cx4, cy4 + 8, 35, 16, 8)
    # 珍珠底座平台与炫目超大虹彩巨珠核心（r=15）
    _fill_ellipse(s4, cx4 - 1, cy4 + 10, 17, 7, lambda x, y, nx, ny: NACRE_H if ny < 0 else NACRE_M)
    draw_pearl(s4, cx4 - 1, cy4 - 3, 15, stage=4)
    # 沿贝壳唇边向地块前左缘延伸的珍珠白阶梯
    draw_pearl_staircase(s4, cx4 - 18, cy4 + 14, 8)
    # 边缘错落铺开的海底珊瑚、小贝壳与海星花园
    _draw_mini_clam(s4, CX - 42, CY + 12, 2)
    _draw_mini_clam(s4, CX + 38, CY + 12, 2)
    _draw_mini_clam(s4, CX + 12, CY + 25, 1)
    _draw_coral_tuft(s4, CX - 56, CY + 10, 7, CORAL_PURP, 21)
    _draw_coral_tuft(s4, CX - 24, CY + 26, 6, CORAL_TEAL, 22)
    _draw_coral_tuft(s4, CX + 52, CY + 10, 7, CORAL_PINK, 23)
    _draw_coral_tuft(s4, CX + 28, CY + 24, 6, CORAL_PURP, 24)
    _draw_coral_tuft(s4, CX - 6, CY + 30, 5, CORAL_PINK, 25)

    # 珍珠原生 4 帧呼吸珠光闪烁叠加（忽明忽暗的虹彩轮廓与星芒高光！）
    pearl_frames = []
    for f_idx in range(4):
        im = s4.copy()
        px0, py0 = cx4 - 1, cy4 - 3
        if f_idx in (1, 2):
            rim_col = (255, 250, 232, 235) if f_idx == 2 else (216, 248, 255, 210)
            for deg in range(0, 360, 12 if f_idx == 2 else 18):
                rad = math.radians(deg + f_idx * 15)
                rxp = int(round(px0 + math.cos(rad) * 16.5))
                ryp = int(round(py0 + math.sin(rad) * 16.5))
                put(im, rxp, ryp, rim_col)
        # 四角星芒轮流闪烁
        stars = [
            (px0 - 11, py0 - 11),
            (px0 + 12, py0 - 9),
            (px0 - 13, py0 + 6),
            (px0 + 13, py0 + 8),
        ]
        sx, sy = stars[f_idx]
        put(im, sx, sy, (255, 255, 255, 255))
        for d in (-1, 1):
            put(im, sx + d, sy, (210, 248, 255, 240))
            put(im, sx, sy + d, (255, 224, 244, 240))
        if f_idx == 2:
            for d in (-2, 2):
                put(im, sx + d, sy, (255, 252, 235, 190))
                put(im, sx, sy + d, (255, 252, 235, 190))
        pearl_frames.append(im)

    base_url = "/assets/landmarks/water/giant-pearl-clam-palace"
    return save_landmark(
        pub / "water/giant-pearl-clam-palace",
        [s1, s2, s3, s4],
        {
            "id": "giant-pearl-clam-palace",
            "name": "深海巨贝珍珠宫",
            "subtitle": "微启珍珠贝 → 初绽珠核 → 双瓣珠阶 → 巨贝珍珠宫",
            "theme": "water",
            "medium": "water",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.34,
            "groundShadow": "none",
            "stages": [
                {
                    "stage": 1,
                    "label": "微启珍珠贝",
                    "minRichness": 0.0,
                    "src": f"{base_url}/stage_1.png",
                    "glows": [{"dx": 2, "dy": -3, "color": "#fff8dc"}],
                },
                {
                    "stage": 2,
                    "label": "初绽珠核",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "glows": [{"dx": 3, "dy": -4, "color": "#fff6d8"}],
                    "animFx": [{"type": "fireflies", "dx": 3, "dy": -12, "rx": 18, "ry": 12, "count": 5, "color": "#d8f8ff"}],
                },
                {
                    "stage": 3,
                    "label": "双瓣珠阶",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [
                        {"dx": 4, "dy": -8, "color": "#fffbe8"},
                        {"dx": 1, "dy": -11, "color": "#c6f4ff"},
                    ],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 14, "rx": 46, "ry": 14, "count": 6, "color": "#a8ecff"},
                        {"type": "fireflies", "dx": 4, "dy": -18, "rx": 28, "ry": 16, "count": 7, "color": "#e0faff"},
                    ],
                },
                {
                    "stage": 4,
                    "label": "巨贝珍珠宫",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "frames": [f"{base_url}/stage_4_f{i}.png" for i in range(4)],
                    "fps": 3,
                    "glows": [
                        {"dx": 5, "dy": -13, "color": "#ffffff"},
                        {"dx": 0, "dy": -17, "color": "#b4f6ff"},
                        {"dx": 10, "dy": -9, "color": "#ffd0e8"},
                        {"dx": -14, "dy": 6, "color": "#d8f8ff"},
                        {"dx": 28, "dy": 4, "color": "#f6c6e0"},
                    ],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 16, "rx": 56, "ry": 18, "count": 8, "color": "#ffd88a"},
                        {"type": "fireflies", "dx": 4, "dy": -22, "rx": 36, "ry": 22, "count": 14, "color": "#e8fbff"},
                    ],
                },
            ],
        },
        extra_frames={f"stage_4_f{i}.png": pearl_frames[i] for i in range(4)},
    )


# =============================================================================
# 02. 深海巨型章鱼巢穴（water）
# =============================================================================
def craft_abyssal_octopus_lair(pub: Path) -> dict:
    """水域 08：深海巨型章鱼巢穴（v2 精雕重做：倾斜梨形斑点章鱼头+深邃眉骨琥珀眼+贝塞尔卷曲螺旋触腕+双排清晰吸盘+盘踞礁岩洞窟！）"""
    W, H = 188, 148
    CX, CY = 94, 92

    OCT_XD = (82, 28, 86, 255)
    OCT_D = (122, 46, 118, 255)
    OCT_M = (168, 72, 156, 255)
    OCT_L = (212, 114, 192, 255)
    OCT_H = (244, 168, 226, 255)
    OCT_SPOT = (252, 206, 240, 255)
    SUCK_D = (176, 128, 168, 255)
    SUCK_M = (228, 194, 218, 255)
    SUCK_L = (252, 240, 248, 255)
    EYE_G = (255, 192, 52, 255)
    EYE_H = (255, 248, 186, 255)
    EYE_P = (34, 16, 42, 255)

    CAVE_XD = (18, 28, 44, 255)
    CAVE_D = (30, 46, 68, 255)
    CAVE_M = (52, 78, 104, 255)
    SHAD_T = (28, 72, 98, 255)

    def _cubic_bezier(p0, p1, p2, p3, n: int) -> list[tuple[float, float]]:
        out = []
        for i in range(n + 1):
            t = i / max(1, n)
            mt = 1.0 - t
            x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
            y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
            out.append((x, y))
        return out

    def draw_tentacle_bezier(
        img: Image.Image,
        p0: tuple[float, float],
        p1: tuple[float, float],
        p2: tuple[float, float],
        p3: tuple[float, float],
        r_start: float,
        r_end: float,
        curl_dir: int = 1,
        sucker_side: int = 1,
        shadow: bool = True,
    ) -> None:
        """流畅三次贝塞尔弯曲触腕 + 末端自然螺旋卷翘 + 底部水影 + 清晰成排奶白吸盘"""
        pts = _cubic_bezier(p0, p1, p2, p3, 34)
        # 末端自然螺旋卷翘（章鱼触腕最具灵魂的辨识特征！）
        if curl_dir != 0:
            tx, ty = pts[-1]
            dx0 = pts[-1][0] - pts[-2][0]
            dy0 = pts[-1][1] - pts[-2][1]
            ang0 = math.atan2(dy0, dx0)
            curl_r = max(3.2, r_end * 2.2)
            for k in range(1, 13):
                u = k / 12.0
                a = ang0 + curl_dir * u * math.pi * 1.15
                rad = curl_r * (1.0 - u * 0.55)
                tx += math.cos(a) * (rad * 0.36)
                ty += math.sin(a) * (rad * 0.36)
                pts.append((tx, ty))

        total = max(1, len(pts) - 1)
        # 1. 先铺触腕下方柔和贴底暗影
        if shadow:
            for idx, (x, y) in enumerate(pts):
                if idx % 2 != 0:
                    continue
                t = idx / total
                r = max(1.2, (r_start * (1.0 - t) + r_end * t) * 0.85)
                ir = int(math.ceil(r))
                sy = int(round(y + r * 0.7 + 2))
                for dx in range(-ir, ir + 1):
                    if (int(round(x)) + dx + sy) % 2 == 0:
                        put(img, int(round(x)) + dx, sy, SHAD_T)

        # 2. 绘制饱满立体圆管触腕（自左上受光，右下深紫紫红阴影）
        for idx, (x, y) in enumerate(pts):
            t = idx / total
            # 平滑非线性收细，基部粗壮、末端灵巧
            r = r_start * ((1.0 - t) ** 0.82) + r_end * (t ** 0.82)
            ir = max(1, int(math.ceil(r)))
            ix, iy = int(round(x)), int(round(y))
            for dy in range(-ir, ir + 1):
                for dx in range(-ir, ir + 1):
                    d = math.hypot(dx, dy)
                    if d <= r + 0.12:
                        light = (-dx * 0.65 - dy * 0.75) / max(1.0, r)
                        if light > 0.62:
                            c = OCT_H
                        elif light > 0.16:
                            c = OCT_L
                        elif light > -0.28:
                            c = OCT_M
                        elif light > -0.68:
                            c = OCT_D
                        else:
                            c = OCT_XD
                        put(img, ix + dx, iy + dy, c)

        # 3. 沿触腕腹侧/下缘绘制清晰成排奶白吸盘（带暗边环，一眼认出章鱼！）
        for idx in range(3, total - 3, 4):
            t = idx / total
            r = r_start * ((1.0 - t) ** 0.82) + r_end * (t ** 0.82)
            if r < 1.6:
                continue
            x, y = pts[idx]
            nx = pts[min(total, idx + 1)][0] - pts[max(0, idx - 1)][0]
            ny = pts[min(total, idx + 1)][1] - pts[max(0, idx - 1)][1]
            ln = max(0.01, math.hypot(nx, ny))
            # 法线偏下方
            px = -ny / ln * sucker_side
            py = abs(nx / ln) * 0.75 + 0.35
            sx = int(round(x + px * r * 0.55))
            sy = int(round(y + py * r * 0.65))
            put(img, sx, sy, SUCK_L)
            put(img, sx + 1, sy, SUCK_M)
            put(img, sx, sy + 1, SUCK_D)
            if r >= 3.6:
                put(img, sx - 1, sy + 1, SUCK_D)

    def draw_octopus_head(img: Image.Image, hx: int, hy: int, rx: int, ry: int) -> None:
        """有机梨形略后倾的巨型章鱼主头（非死板圆球！含眉骨隆起、发光斑纹与深邃水平瞳琥珀眼）"""
        # 1. 后倾饱满梨形头部外套膜（上宽略偏右后，下收连接颈部）
        for dy in range(-ry - 2, ry + 2):
            for dx in range(-rx - 2, rx + 3):
                ny = dy / max(1, ry)
                # 顶部向左后/右后微倾，呈有机梨形轮廓
                tilt_x = -ny * rx * 0.14
                w_mod = (1.08 + 0.08 * math.sin(ny * 2.5)) if ny < 0.1 else max(0.68, 1.08 - (ny - 0.1) * 0.42)
                nx = (dx - tilt_x) / max(1, rx * w_mod)
                if nx * nx + ny * ny <= 1.0:
                    light = (-nx * 0.52 - ny * 0.68)
                    # 顶部有机浅粉斑纹与微凸肌理
                    spot = hash2((dx + 20) // 4, (dy + 20) // 4, 91) > 0.82 and ny < 0.15 and light > -0.1
                    if spot:
                        c = OCT_SPOT
                    elif light > 0.56:
                        c = OCT_H
                    elif light > 0.14:
                        c = OCT_L
                    elif light > -0.26:
                        c = OCT_M
                    elif light > -0.62:
                        c = OCT_D
                    else:
                        c = OCT_XD
                    put(img, hx + dx, hy + dy, c)

        # 2. 隆起立体眉骨 + 深邃威严双琥珀眼（水平章鱼横瞳！非贴纸竖瞳）
        eye_r = max(3, int(round(rx * 0.21)))
        eyes = [
            (hx - int(round(rx * 0.44)), hy + int(round(ry * 0.34))),
            (hx + int(round(rx * 0.18)), hy + int(round(ry * 0.38))),
        ]
        for ex, ey in eyes:
            # 上方凸起眉脊
            for dx in range(-eye_r - 2, eye_r + 3):
                put(img, ex + dx, ey - eye_r - 2, OCT_H if dx < 0 else OCT_L)
                put(img, ex + dx, ey - eye_r - 1, OCT_M)
            # 深色眼窝与琥珀眼球
            for dy in range(-eye_r - 1, eye_r + 2):
                for dx in range(-eye_r - 1, eye_r + 2):
                    d = math.hypot(dx, dy)
                    if eye_r < d <= eye_r + 1.0:
                        put(img, ex + dx, ey + dy, OCT_XD)
                    elif d <= eye_r:
                        # 真实章鱼标志性水平横条瞳孔！
                        if abs(dy) <= 0 and abs(dx) <= max(1, eye_r - 1):
                            put(img, ex + dx, ey + dy, EYE_P)
                        elif dx == -eye_r // 2 and dy == -eye_r // 2:
                            put(img, ex + dx, ey + dy, (255, 255, 255, 255))
                        elif dy < 0:
                            put(img, ex + dx, ey + dy, EYE_H)
                        else:
                            put(img, ex + dx, ey + dy, EYE_G)

    def draw_reef_arch(img: Image.Image, cx: int, by: int, rx: int, h: int, seed: int = 55) -> None:
        """自然崎岖的深海礁岩拱洞（拒绝生硬圆柱，轮廓锯齿有机且洞口幽深）"""
        for dz in range(h):
            t = dz / max(1, h - 1)
            # 阶梯不规则缩窄
            w_now = int(round(rx * (1.0 - t * 0.42 + 0.08 * math.sin(t * 7.0 + seed))))
            for dx in range(-w_now, w_now + 1):
                # 内部掏出幽暗礁洞拱口
                in_cave = (dz < h * 0.62) and ((dx / max(1, rx * 0.56)) ** 2 + ((dz - h * 0.1) / max(1, h * 0.56)) ** 2 <= 1.0)
                if in_cave:
                    c = CAVE_XD if dz < h * 0.42 else CAVE_D
                else:
                    n = hash2(dx // 2 + seed, dz // 2, seed)
                    if dz > h - 4 and n > 0.45:
                        c = (64, 146, 128, 255)  # 岩顶海苔微光
                    elif dx < -w_now * 0.25:
                        c = (108, 134, 158, 255) if n > 0.5 else (82, 108, 132, 255)
                    elif dx < w_now * 0.35:
                        c = (68, 92, 118, 255) if n > 0.45 else (54, 76, 102, 255)
                    else:
                        c = (40, 58, 82, 255) if n > 0.4 else CAVE_D
                put(img, cx + dx, by - dz, c)

    # --- S1 萌芽：礁岩暗洞中窥视的琥珀巨眼 + 一条卷曲吸盘触腕探出 ---
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_reef_arch(s1, CX - 4, CY + 4, 22, 24, seed=51)
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            if dx * dx + dy * dy <= 9:
                put(s1, CX - 4 + dx, CY - 4 + dy, EYE_P if dy == 0 and abs(dx) <= 2 else (EYE_H if dy < 0 else EYE_G))
    draw_tentacle_bezier(s1, (CX, CY + 2), (CX + 10, CY + 10), (CX + 18, CY + 12), (CX + 26, CY + 4), 4.4, 1.5, curl_dir=-1, sucker_side=1)
    _draw_kelp_strand(s1, CX - 26, CY + 8, 12, 1)

    # --- S2 成长：4 条弯曲卷翘触腕缠绕两侧礁岩 + 露出半个章鱼头 ---
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_reef_arch(s2, CX + 4, CY - 2, 26, 28, seed=52)
    draw_reef_arch(s2, CX - 30, CY + 8, 12, 16, seed=61)
    draw_reef_arch(s2, CX + 36, CY + 6, 11, 14, seed=62)
    draw_octopus_head(s2, CX + 4, CY - 10, 13, 12)
    draw_tentacle_bezier(s2, (CX - 4, CY - 2), (CX - 18, CY + 2), (CX - 28, CY + 8), (CX - 36, CY - 4), 4.8, 1.5, curl_dir=1, sucker_side=-1)
    draw_tentacle_bezier(s2, (CX - 2, CY + 2), (CX - 10, CY + 14), (CX - 22, CY + 16), (CX - 26, CY + 24), 4.6, 1.4, curl_dir=-1, sucker_side=-1)
    draw_tentacle_bezier(s2, (CX + 10, CY + 2), (CX + 22, CY + 12), (CX + 34, CY + 8), (CX + 40, CY - 2), 4.6, 1.5, curl_dir=-1, sucker_side=1)
    draw_tentacle_bezier(s2, (CX + 4, CY + 4), (CX + 10, CY + 16), (CX + 18, CY + 22), (CX + 24, CY + 16), 4.2, 1.4, curl_dir=-1, sucker_side=1)
    _draw_kelp_strand(s2, CX - 42, CY + 10, 14, 2, teal=True)

    # --- S3 成型：章鱼主体现身礁洞 + 6 条卷曲触腕盘踞岩石与海沟 ---
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_reef_arch(s3, CX - 44, CY - 2, 13, 24, seed=71)
    draw_reef_arch(s3, CX + 48, CY - 4, 12, 22, seed=72)
    draw_reef_arch(s3, CX + 10, CY - 6, 28, 30, seed=73)
    draw_octopus_head(s3, CX + 10, CY - 16, 19, 18)
    draw_tentacle_bezier(s3, (CX - 4, CY - 4), (CX - 22, CY - 10), (CX - 36, CY + 2), (CX - 48, CY - 8), 5.6, 1.6, curl_dir=1, sucker_side=-1)
    draw_tentacle_bezier(s3, (CX - 4, CY + 2), (CX - 20, CY + 8), (CX - 32, CY + 20), (CX - 46, CY + 12), 5.4, 1.5, curl_dir=1, sucker_side=-1)
    draw_tentacle_bezier(s3, (CX + 2, CY + 4), (CX - 6, CY + 18), (CX - 20, CY + 22), (CX - 24, CY + 30), 5.2, 1.5, curl_dir=-1, sucker_side=-1)
    draw_tentacle_bezier(s3, (CX + 12, CY + 4), (CX + 14, CY + 18), (CX + 4, CY + 26), (CX + 10, CY + 32), 5.0, 1.5, curl_dir=1, sucker_side=1)
    draw_tentacle_bezier(s3, (CX + 22, CY + 2), (CX + 36, CY + 12), (CX + 48, CY + 8), (CX + 54, CY - 4), 5.4, 1.6, curl_dir=-1, sucker_side=1)
    draw_tentacle_bezier(s3, (CX + 24, CY - 4), (CX + 38, CY - 14), (CX + 50, CY - 8), (CX + 56, CY - 18), 4.8, 1.5, curl_dir=-1, sucker_side=1)
    _draw_coral_tuft(s3, CX - 34, CY + 20, 6, ((96, 62, 148, 255), (146, 102, 206, 255), (204, 168, 246, 255)), 9)

    # --- S4 奇观：巨型紫粉章鱼盘踞深海礁岩巢穴，8 条动态 S 形卷翘触腕缠岩穿沟、探出前缘！ ---
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 1. 有机礁岩拱洞群 + 幽暗海沟裂缝
    draw_reef_arch(s4, CX - 50, CY - 2, 15, 28, seed=81)
    draw_reef_arch(s4, CX + 52, CY - 4, 14, 24, seed=82)
    draw_reef_arch(s4, CX + 12, CY - 6, 32, 32, seed=84)
    draw_line(s4, CX - 34, CY + 16, CX + 14, CY + 28, CAVE_XD)
    draw_line(s4, CX - 32, CY + 17, CX + 16, CY + 29, CAVE_M)

    # 2. 后排 2 条高举卷翘触腕（在主头后方先画，构建立体景深）
    draw_tentacle_bezier(s4, (CX - 4, CY - 10), (CX - 26, CY - 22), (CX - 46, CY - 6), (CX - 58, CY - 18), 5.6, 1.6, curl_dir=1, sucker_side=-1, shadow=False)
    draw_tentacle_bezier(s4, (CX + 26, CY - 10), (CX + 42, CY - 20), (CX + 54, CY - 4), (CX + 64, CY - 14), 5.4, 1.6, curl_dir=-1, sucker_side=1, shadow=False)

    # 3. 巨型有机梨形章鱼主头（偏后右，气势恢宏）
    draw_octopus_head(s4, CX + 10, CY - 20, 23, 22)

    # 4. 前侧与左右 6 条强壮波浪卷曲活体迷宫触腕（缠绕礁石 + 探出前缘！）
    draw_tentacle_bezier(s4, (CX - 6, CY - 2), (CX - 26, CY + 2), (CX - 46, CY + 14), (CX - 62, CY + 2), 6.4, 1.7, curl_dir=1, sucker_side=-1)
    draw_tentacle_bezier(s4, (CX - 2, CY + 2), (CX - 18, CY + 12), (CX - 34, CY + 24), (CX - 48, CY + 18), 6.0, 1.7, curl_dir=1, sucker_side=-1)
    # 跨越地块前左缘的主触腕（S 形盘绕卷尖）
    draw_tentacle_bezier(s4, (CX + 4, CY + 4), (CX - 4, CY + 18), (CX - 22, CY + 24), (CX - 12, CY + 38), 6.4, 1.8, curl_dir=-1, sucker_side=-1)
    # 跨越地块前右缘的主触腕（反向 S 形卷尖）
    draw_tentacle_bezier(s4, (CX + 16, CY + 4), (CX + 10, CY + 20), (CX + 28, CY + 26), (CX + 22, CY + 38), 6.2, 1.8, curl_dir=1, sucker_side=1)
    draw_tentacle_bezier(s4, (CX + 24, CY + 2), (CX + 38, CY + 14), (CX + 52, CY + 20), (CX + 62, CY + 10), 5.8, 1.7, curl_dir=-1, sucker_side=1)
    draw_tentacle_bezier(s4, (CX + 24, CY - 2), (CX + 40, CY + 4), (CX + 52, CY + 6), (CX + 60, CY - 2), 5.0, 1.5, curl_dir=-1, sucker_side=1)

    # 5. 前景丰富海底珊瑚与飘曳海草（与触腕交错遮挡）
    for kx, ky, kh, sd in [(-58, 14, 16, 1), (58, 14, 16, 2), (-32, 26, 12, 3), (40, 26, 13, 4)]:
        _draw_kelp_strand(s4, CX + kx, CY + ky, kh, sd, teal=(sd % 2 == 0))
    _draw_coral_tuft(s4, CX - 48, CY + 20, 6, ((168, 66, 116, 255), (226, 108, 162, 255), (252, 178, 212, 255)), 15)
    _draw_coral_tuft(s4, CX + 48, CY + 20, 6, ((44, 126, 132, 255), (76, 182, 184, 255), (146, 232, 228, 255)), 16)

    base_url = "/assets/landmarks/water/abyssal-octopus-lair"
    return save_landmark(
        pub / "water/abyssal-octopus-lair",
        [s1, s2, s3, s4],
        {
            "id": "abyssal-octopus-lair",
            "name": "深海巨型章鱼巢穴",
            "subtitle": "岩洞巨眼 → 触腕缠柱 → 深海章鱼巢 → 活体触腕迷宫",
            "theme": "water",
            "medium": "water",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {
                    "stage": 1,
                    "label": "岩洞巨眼",
                    "minRichness": 0.0,
                    "src": f"{base_url}/stage_1.png",
                    "glows": [{"dx": -4, "dy": -4, "color": "#ffce54"}],
                },
                {
                    "stage": 2,
                    "label": "触腕缠柱",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "glows": [{"dx": 0, "dy": -7, "color": "#ffce54"}],
                    "animFx": [{"type": "swimming_fish", "dx": 0, "dy": 14, "rx": 38, "ry": 12, "count": 5, "color": "#a8ecff"}],
                },
                {
                    "stage": 3,
                    "label": "深海章鱼巢",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [{"dx": 2, "dy": -11, "color": "#ffd25a"}, {"dx": 14, "dy": -10, "color": "#ffd25a"}],
                    "animFx": [{"type": "swimming_fish", "dx": 0, "dy": 14, "rx": 48, "ry": 15, "count": 7, "color": "#ffd87a"}],
                },
                {
                    "stage": 4,
                    "label": "活体触腕迷宫",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": 0, "dy": -13, "color": "#ffdc6a"},
                        {"dx": 14, "dy": -12, "color": "#ffdc6a"},
                    ],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 14, "rx": 58, "ry": 18, "count": 10, "color": "#ffe082"},
                        {"type": "fireflies", "dx": 6, "dy": -8, "rx": 44, "ry": 18, "count": 9, "color": "#c6f2ff"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 03. 深海巨型水晶鳐鱼群（water）
# =============================================================================
def craft_crystal_manta_school(pub: Path) -> dict:
    """水域 09：深海巨型水晶鳐鱼群（v2 精雕重做：真实魔鬼鱼弯月双翼+双头鳍+深海钴蓝高对比背甲+晶莹多棱水晶脊+立体高度分层！）"""
    W, H = 188, 152
    CX, CY = 94, 96

    # 深钴蓝到冰青的高对比魔鬼鱼配色（在浅蓝水域上清晰跃出！）
    M_XD = (20, 48, 104, 255)
    M_D = (34, 82, 158, 255)
    M_M = (60, 128, 212, 255)
    M_L = (112, 188, 246, 255)
    M_H = (196, 238, 255, 255)
    M_BELLY = (242, 250, 255, 255)
    CRYS_D = (68, 198, 244, 255)
    CRYS_M = (138, 238, 255, 255)
    CRYS_H = (244, 254, 255, 255)
    EYE_C = (16, 28, 56, 255)
    SHAD_W = (32, 92, 126, 255)

    def draw_manta(
        img: Image.Image,
        cx: int,
        cy: int,
        scale: float = 1.0,
        facing: int = 1,
        bank: float = 0.0,
        crystal_level: int = 2,
        draw_shadow_below: int = 0,
    ) -> None:
        """
        优雅 3/4 斜侧俯瞰的真实蝠鲼（魔鬼鱼）：
        - 前缘饱满圆弧、后缘优美内凹弯月双翼（非僵硬三角形！）
        - 头部前方一对经典弯曲头鳍（双角）+ 侧位深瞳眼
        - 深钴蓝高对比背甲 + 肩部浅蓝斑纹 + 发光多棱冰蓝水晶背脊 + 飘逸长鞭尾
        """
        if draw_shadow_below > 0:
            srx = int(round(16 * scale))
            sry = int(round(6 * scale))
            _fill_ellipse(
                img, cx + facing * 2, cy + draw_shadow_below, srx, sry,
                lambda x, y, nx, ny: SHAD_W if (x + y) % 2 == 0 else None,
            )

        # 1. 飘逸细长鞭尾（自躯干后方优雅向后上方甩出）
        tail_len = int(round(20 * scale))
        for i in range(tail_len):
            u = i / max(1, tail_len - 1)
            tx = cx - facing * int(round((7 + i * 1.05) * scale))
            ty = cy - int(round((2 + i * 0.45 - math.sin(u * 4.5) * 1.8) * scale))
            put(img, tx, ty, M_XD if u < 0.45 else M_D)
            if u < 0.35:
                put(img, tx, ty + 1, M_M)

        # 2. 真实魔鬼鱼弯月宽翼（前缘凸弧 + 后缘凹弧 + 动态展翅起伏！）
        # 在局部坐标系 (u: -1..1 左右翼展, v: -1..1 前后身长) 扫描渲染，彻底告别三角形僵硬感！
        wing_span = max(10, int(round(25 * scale)))
        body_len = max(8, int(round(14 * scale)))
        for dy in range(-body_len - 8, body_len + 8):
            for dx in range(-wing_span - 2, wing_span + 3):
                # 斜侧视角旋转，使鳐鱼沿 3/4 方向游动（facing=1 向右前下方游）
                ang = -facing * (0.28 + bank * 0.12)
                ca, sa = math.cos(ang), math.sin(ang)
                lx = (dx * ca - dy * sa) / max(1.0, wing_span)  # -1..1 左右翼
                ly = (dx * sa + dy * ca) / max(1.0, body_len)   # -1=尾端, +1=头端
                ax = abs(lx)
                if ax > 1.0:
                    continue
                # 前缘凸弧（头前微平，向翼尖圆滑后掠）
                front_y = 0.85 * math.cos(ax * math.pi * 0.48) - 0.15 * (ax ** 2)
                # 后缘优雅内凹弧（呈现真实魔鬼鱼宽展飞翼的飘逸剪影！）
                back_y = -0.92 * ((1.0 - ax) ** 1.45) - 0.12 * ax
                # 翼尖优雅上扬/下压波浪
                wing_wave = -0.22 * (ax ** 1.8) + bank * lx * 0.16
                f_y = front_y + wing_wave
                b_y = back_y + wing_wave
                if b_y <= ly <= f_y:
                    # 翼面立体着色：深钴蓝背甲 + 翼缘发光冰青边 + 肩部亮蓝斑 + 腹侧微露雪白边缘
                    v_rel = (ly - b_y) / max(0.05, f_y - b_y)  # 0=后缘, 1=前缘
                    # 肩部双侧优雅浅蓝月牙斑纹（真实蝠鲼经典花纹！）
                    shoulder = (0.18 < ax < 0.48) and (0.42 < v_rel < 0.78)
                    if v_rel > 0.86 and ax < 0.65:
                        c = M_BELLY  # 前唇翻白腹缘
                    elif v_rel < 0.14:
                        c = M_L if ax > 0.35 else M_M  # 后缘透光冰青翼边
                    elif shoulder:
                        c = M_H if v_rel > 0.62 else M_L
                    elif ax < 0.20:
                        c = M_D if v_rel < 0.65 else M_M  # 中脊厚实深钴蓝
                    elif lx * facing > 0:
                        c = M_M if v_rel > 0.4 else M_D
                    else:
                        c = M_D if v_rel > 0.35 else M_XD
                    put(img, cx + dx, cy + dy, c)

        # 3. 标志性前伸弯曲双头鳍（魔鬼鱼短厚内弯“双角”，紧贴口部两侧，绝不像细腿！）与清晰侧眼
        ang = -facing * (0.28 + bank * 0.12)
        ca, sa = math.cos(ang), math.sin(ang)
        for s in (-1, 1):
            for k in range(max(3, int(round(4.5 * scale)))):
                u = k / max(1.0, 4.5 * scale)
                # 短厚圆钝头鳍：自头前两侧向内前方轻弯
                lx_h = s * (0.20 - u * 0.08) * wing_span
                ly_h = (0.74 + u * 0.24) * body_len
                px = cx + int(round(lx_h * ca + ly_h * sa))
                py = cy + int(round(-lx_h * sa + ly_h * ca))
                put(img, px, py, M_D if u < 0.55 else M_M)
                put(img, px + s, py, M_XD if u < 0.55 else M_D)
                put(img, px, py + 1, M_L)
            # 头部外侧黑亮小眼 + 白高光
            ex_l = s * 0.24 * wing_span
            ey_l = 0.64 * body_len
            ex = cx + int(round(ex_l * ca + ey_l * sa))
            ey = cy + int(round(-ex_l * sa + ey_l * ca))
            put(img, ex, ey, EYE_C)
            put(img, ex, ey - 1, M_BELLY)

        # 4. 背部晶莹多棱冰蓝水晶脊（沿中轴排列，棱面清晰发光）
        if crystal_level >= 1:
            n_crys = 2 + crystal_level
            for k in range(n_crys):
                t = (k / max(1, n_crys - 1)) * 1.1 - 0.55  # 沿中轴从尾到头
                ly_c = t * body_len * 0.85
                qx = cx + int(round(ly_c * sa))
                qy = cy + int(round(ly_c * ca)) - 1
                ch = max(2, int(round((1.8 + crystal_level * 1.0) * scale * (1.0 - abs(t) * 0.55))))
                for dz in range(ch):
                    c_col = CRYS_H if dz >= ch - 2 else (CRYS_M if dz >= ch // 2 else CRYS_D)
                    put(img, qx, qy - dz, c_col)
                    if ch >= 4 and dz < ch - 1:
                        put(img, qx + 1, qy - dz, CRYS_D if dz < 2 else CRYS_H)
                        put(img, qx - 1, qy - dz, CRYS_M)

    def draw_sparse_seabed(img: Image.Image, rich: int) -> None:
        """精致低矮海床边缘点缀（留出清澈水体天空衬托晶鳐群！）"""
        CORAL_P = ((108, 64, 152, 255), (168, 108, 214, 255), (226, 178, 248, 255))
        CORAL_PK = ((168, 66, 116, 255), (226, 108, 162, 255), (252, 178, 212, 255))
        _draw_kelp_strand(img, CX - 50, CY + 14, 10 + rich * 2, 1, teal=True)
        _draw_kelp_strand(img, CX + 50, CY + 12, 10 + rich * 2, 2, teal=False)
        if rich >= 2:
            _draw_coral_tuft(img, CX - 36, CY + 24, 5, CORAL_P, 3)
            _draw_coral_tuft(img, CX + 34, CY + 22, 5, CORAL_PK, 4)
        if rich >= 3:
            _draw_sea_rock_pillar(img, CX - 56, CY + 8, 7, 11, 91)
            _draw_sea_rock_pillar(img, CX + 56, CY + 8, 7, 10, 92)
            _draw_coral_tuft(img, CX - 4, CY + 30, 5, CORAL_PK, 5)
            _draw_coral_tuft(img, CX + 18, CY + 28, 4, CORAL_P, 6)

    # --- S1 萌芽：单只精致晶鳐幼体紧贴水面下浅潜巡游 ---
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sparse_seabed(s1, 1)
    draw_manta(s1, CX, CY + 2, scale=0.88, facing=1, bank=0.2, crystal_level=1, draw_shadow_below=12)

    # --- S2 成长：3 只错落浅潜于水面下的晶鳐 ---
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sparse_seabed(s2, 2)
    draw_manta(s2, CX - 30, CY + 8, scale=0.72, facing=1, bank=-0.2, crystal_level=1, draw_shadow_below=10)
    draw_manta(s2, CX + 2, CY - 2, scale=1.02, facing=1, bank=0.25, crystal_level=2, draw_shadow_below=14)
    draw_manta(s2, CX + 32, CY - 10, scale=0.76, facing=1, bank=0.1, crystal_level=2, draw_shadow_below=12)

    # --- S3 成型：4 只在水面下方分层巡游的迁徙晶鳐群 ---
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sparse_seabed(s3, 3)
    draw_manta(s3, CX - 40, CY + 4, scale=0.78, facing=1, bank=-0.25, crystal_level=2, draw_shadow_below=12)
    draw_manta(s3, CX - 10, CY + 14, scale=0.68, facing=1, bank=0.15, crystal_level=2, draw_shadow_below=9)
    draw_manta(s3, CX + 2, CY - 8, scale=1.18, facing=1, bank=0.3, crystal_level=3, draw_shadow_below=16)
    draw_manta(s3, CX + 38, CY + 4, scale=0.84, facing=1, bank=-0.15, crystal_level=3, draw_shadow_below=12)

    # --- S4 奇观：巨型领航晶鳐紧贴水面浅潜破浪 + 4 只水下中下层伴游晶鳐，叠加水波折射微光！ ---
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sparse_seabed(s4, 4)
    # 下层深水巡游晶鳐（带清晰海床投影）
    draw_manta(s4, CX - 42, CY + 12, scale=0.76, facing=1, bank=-0.25, crystal_level=2, draw_shadow_below=10)
    draw_manta(s4, CX + 34, CY + 14, scale=0.78, facing=1, bank=0.2, crystal_level=2, draw_shadow_below=10)
    # 中层侧翼伴游晶鳐
    draw_manta(s4, CX - 26, CY - 6, scale=0.92, facing=1, bank=0.35, crystal_level=3, draw_shadow_below=14)
    draw_manta(s4, CX + 44, CY - 6, scale=0.82, facing=1, bank=-0.2, crystal_level=3, draw_shadow_below=12)
    # 绝对主角：贴近水面浅潜、背脊水晶微破水面的巨型领航水晶鳐！
    draw_manta(s4, CX + 4, CY - 12, scale=1.46, facing=1, bank=0.22, crystal_level=4, draw_shadow_below=18)
    # 浅水折射波纹与领航鳐破水白沫弧（营造沉浸在水面下的清澈质感！）
    for rx_w, ry_w, rw in ((-36, 10, 12), (28, 14, 14), (-16, -8, 16), (18, -14, 18), (-4, -18, 14)):
        for dx in range(-rw, rw + 1):
            if abs(dx) % 2 == 0:
                wy = CY + ry_w + int(round(math.sin(dx * 0.25) * 1.2))
                put(s4, CX + rx_w + dx, wy, (226, 248, 255, 255) if abs(dx) < rw // 2 else (142, 224, 248, 255))
    for sx, sy in ((-8, -22), (20, -18), (-34, -2), (38, 2)):
        draw_sparkle(s4, CX + sx, CY + sy, CRYS_H, CRYS_M)

    base_url = "/assets/landmarks/water/crystal-manta-school"
    return save_landmark(
        pub / "water/crystal-manta-school",
        [s1, s2, s3, s4],
        {
            "id": "crystal-manta-school",
            "name": "深海巨型水晶鳐鱼群",
            "subtitle": "晶鳐幼体 → 游弋鳐影 → 晶鳐迁徙群 → 领航晶鳐天穹",
            "theme": "water",
            "medium": "water",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.28,
            "groundShadow": "none",
            "stages": [
                {
                    "stage": 1,
                    "label": "晶鳐幼体",
                    "minRichness": 0.0,
                    "src": f"{base_url}/stage_1.png",
                    "glows": [{"dx": 0, "dy": -10, "color": "#9cf2ff"}],
                },
                {
                    "stage": 2,
                    "label": "游弋鳐影",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "glows": [{"dx": 4, "dy": -16, "color": "#b4f6ff"}],
                    "animFx": [{"type": "swimming_fish", "dx": 0, "dy": 4, "rx": 42, "ry": 14, "count": 5, "color": "#a8ecff"}],
                },
                {
                    "stage": 3,
                    "label": "晶鳐迁徙群",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [{"dx": 2, "dy": -26, "color": "#c8f8ff"}, {"dx": 38, "dy": -8, "color": "#a8f2ff"}],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 4, "rx": 52, "ry": 16, "count": 7, "color": "#bef4ff"},
                        {"type": "fireflies", "dx": 0, "dy": -18, "rx": 46, "ry": 22, "count": 8, "color": "#dffcff"},
                    ],
                },
                {
                    "stage": 4,
                    "label": "领航晶鳐天穹",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": 6, "dy": -40, "color": "#e6fdff"},
                        {"dx": -26, "dy": -26, "color": "#a8f2ff"},
                        {"dx": 44, "dy": -24, "color": "#a8f2ff"},
                    ],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 4, "rx": 58, "ry": 18, "count": 9, "color": "#ccf6ff"},
                        {"type": "fireflies", "dx": 4, "dy": -22, "rx": 56, "ry": 28, "count": 14, "color": "#e8fdff"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 火山通用底层原语（玄武岩裂隙、黑曜石岩柱、炽热矿石）
# =============================================================================
BAS_XD = (30, 24, 32, 255)
BAS_D = (48, 40, 52, 255)
BAS_M = (72, 62, 76, 255)
BAS_L = (102, 90, 108, 255)
BAS_H = (134, 122, 140, 255)

MAG_D = (176, 44, 18, 255)
MAG_M = (232, 92, 26, 255)
MAG_L = (254, 162, 46, 255)
MAG_H = (255, 238, 144, 255)


def _draw_lava_crack(img: Image.Image, pts: list[tuple[int, int]], hot: bool = True) -> None:
    """细窄炽热地表熔岩裂缝（拒绝大岩浆湖，保留火山岩主体质感）"""
    for i in range(len(pts) - 1):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        steps = max(4, int(math.hypot(x1 - x0, y1 - y0)))
        for s in range(steps + 1):
            u = s / steps
            px = int(round(x0 + (x1 - x0) * u))
            py = int(round(y0 + (y1 - y0) * u))
            put(img, px, py - 1, MAG_D)
            put(img, px, py + 1, MAG_D)
            put(img, px, py, MAG_H if (hot and s % 3 == 0) else (MAG_L if hot else MAG_M))


def _draw_basalt_crag(img: Image.Image, cx: int, by: int, rx: int, h: int, seed: int = 1) -> None:
    """不规则棱角火山玄武岩柱/山丘"""
    for dz in range(h):
        t = dz / max(1, h - 1)
        cur_rx = max(2, int(round(rx * (1.0 - t * 0.56))))
        cur_ry = max(1, cur_rx // 2)
        for dx in range(-cur_rx, cur_rx + 1):
            v_bot = int(round(cur_ry * (1.0 - abs(dx) / max(1, cur_rx))))
            py = by - dz + v_bot // 2
            n = hash2(dx, dz, seed)
            if dz == h - 1:
                c = BAS_H if dx <= 0 else BAS_L
            elif dx < -cur_rx // 3:
                c = BAS_L if n > 0.45 else BAS_M
            elif dx <= cur_rx // 3:
                c = BAS_M if n > 0.45 else BAS_D
            else:
                c = BAS_D if n > 0.4 else BAS_XD
            put(img, cx + dx, py, c)


# =============================================================================
# 04. 火焰巨蕨原始森林（lava）
# =============================================================================
def craft_flame_fern_primeval_forest(pub: Path) -> dict:
    """岩浆 05：火焰巨蕨原始森林：岩缝火芽 → 烈焰幼蕨 → 羽叶火蕨林 → 火焰巨蕨原林"""
    W, H = 186, 148
    CX, CY = 93, 94

    TRUNK_D = (68, 34, 28, 255)
    TRUNK_M = (104, 52, 38, 255)
    TRUNK_L = (146, 74, 48, 255)

    FERN_XD = (158, 34, 22, 255)
    FERN_D = (206, 58, 24, 255)
    FERN_M = (238, 108, 30, 255)
    FERN_L = (252, 166, 44, 255)
    FERN_H = (255, 226, 98, 255)

    MOSS_D = (74, 78, 34, 255)
    MOSS_L = (128, 134, 48, 255)
    MOSS_H = (182, 178, 66, 255)

    def draw_moss_patch(img: Image.Image, cx: int, cy: int, rx: int, ry: int, seed: int) -> None:
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                if (dx / max(1, rx)) ** 2 + (dy / max(1, ry)) ** 2 <= 1.0:
                    n = hash2(dx, dy, seed)
                    if n > 0.38:
                        put(img, cx + dx, cy + dy, MOSS_H if n > 0.82 else (MOSS_L if n > 0.56 else MOSS_D))

    def draw_fern_frond(
        img: Image.Image,
        ox: int,
        oy: int,
        dx_end: float,
        dy_end: float,
        droop: float,
        width: float,
        golden: bool = False,
    ) -> None:
        """弧形下垂羽状火焰蕨叶（清晰齿状羽片 + 红橙金渐变！）"""
        steps = max(8, int(math.hypot(dx_end, dy_end) * 1.5))
        for i in range(steps + 1):
            u = i / steps
            px = ox + dx_end * u
            py = oy + dy_end * u + droop * (u * u)
            # 叶脉主轴
            stem_c = FERN_H if (golden and u > 0.4) else (FERN_L if u > 0.5 else FERN_M)
            put(img, int(round(px)), int(round(py)), stem_c)
            # 羽状侧裂小叶（间隔清晰，像素微缩尺度一眼辨识蕨叶特征）
            if 0.14 <= u <= 0.94 and i % 2 == 0:
                pinna_len = width * math.sin(u * math.pi)
                # 近似法线方向
                nx = -dy_end / max(1.0, math.hypot(dx_end, dy_end))
                ny = dx_end / max(1.0, math.hypot(dx_end, dy_end))
                for s in (-1, 1):
                    for k in range(1, max(2, int(round(pinna_len)) + 1)):
                        v = k / max(1.0, pinna_len)
                        lx = int(round(px + s * nx * k))
                        ly = int(round(py + s * ny * k + v * 1.2))
                        if golden:
                            c = FERN_H if (u > 0.68 and v > 0.45) else (FERN_L if u > 0.42 else (FERN_M if u > 0.18 else FERN_D))
                        else:
                            if u > 0.8 and v > 0.5:
                                c = FERN_H
                            elif u > 0.55:
                                c = FERN_L if v > 0.4 else FERN_M
                            elif u > 0.25:
                                c = FERN_D if v < 0.5 else FERN_M
                            else:
                                c = FERN_XD if s > 0 else FERN_D
                        put(img, lx, ly, c)

    def draw_flame_tree_fern(
        img: Image.Image,
        bx: int,
        by: int,
        trunk_h: int,
        frond_len: float,
        golden: bool = False,
        seed: int = 1,
    ) -> None:
        """纤维树干 + 抓地炙热根系 + 放射状多层羽叶火焰巨蕨"""
        # 抓地根系（顺应岩石缝隙展开）
        if trunk_h >= 12:
            for rdx, rdy in ((-7, 3), (-3, 5), (4, 4), (8, 2)):
                draw_line(img, bx, by - 2, bx + rdx, by + rdy, TRUNK_D)
                put(img, bx + rdx // 2, by + rdy // 2, MAG_M)
        # 略带自然弯曲的暗棕纤维树干
        tx, ty = bx, by
        lean = 1 if seed % 2 == 0 else -1
        for dz in range(trunk_h):
            t = dz / max(1, trunk_h)
            tx = bx + int(round(lean * math.sin(t * 1.6) * (2.5 if trunk_h >= 16 else 1.2)))
            ty = by - dz
            w = max(1, int(round((2.6 if trunk_h >= 22 else 1.8) * (1.0 - t * 0.35))))
            for ox in range(-w, w + 1):
                c = TRUNK_L if ox < 0 else (TRUNK_M if ox == 0 else TRUNK_D)
                if dz % 3 == 0 and ox == 0:
                    c = MAG_D
                put(img, tx + ox, ty, c)
        # 放射状两层羽叶冠层（后层略暗、前层明亮舒展）
        angles = [(-1.05, -0.35), (-0.75, -0.82), (-0.18, -1.02), (0.32, -0.95), (0.85, -0.72), (1.08, -0.25), (-0.82, 0.25), (0.82, 0.28)]
        if frond_len < 13:
            angles = angles[:6]
        for idx, (ax, ay) in enumerate(angles):
            flen = frond_len * (0.82 + 0.25 * hash2(idx, seed, 5))
            draw_fern_frond(
                img, tx, ty - 1,
                ax * flen, ay * flen * 0.65,
                droop=flen * 0.36,
                width=max(2.2, flen * 0.24),
                golden=golden or (idx % 3 == 1),
            )
        # 冠心幼芽卷曲金尖
        put(img, tx, ty - 2, FERN_H)
        put(img, tx - 1, ty - 3, FERN_L)
        put(img, tx + 1, ty - 3, FERN_H)

    # --- S1 萌芽：黑色玄武岩裂缝 + 几株红橙色幼蕨芽 ---
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_lava_crack(s1, [(CX - 18, CY + 6), (CX - 4, CY + 2), (CX + 12, CY + 5), (CX + 22, CY + 1)], hot=True)
    draw_moss_patch(s1, CX - 4, CY + 2, 12, 5, 11)
    draw_flame_tree_fern(s1, CX + 4, CY, trunk_h=3, frond_len=9.5, golden=False, seed=1)
    draw_flame_tree_fern(s1, CX - 10, CY + 5, trunk_h=2, frond_len=7.0, golden=True, seed=2)

    # --- S2 成长：幼蕨叶片展开形成大小不同植株群，覆盖岩石表面 ---
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_lava_crack(s2, [(CX - 34, CY + 10), (CX - 10, CY + 4), (CX + 16, CY + 10), (CX + 38, CY + 2)], hot=True)
    _draw_basalt_crag(s2, CX - 26, CY - 2, 8, 9, 21)
    draw_moss_patch(s2, CX, CY + 4, 24, 10, 22)
    draw_flame_tree_fern(s2, CX + 8, CY - 4, trunk_h=10, frond_len=14.0, golden=False, seed=3)
    draw_flame_tree_fern(s2, CX - 16, CY + 2, trunk_h=7, frond_len=11.5, golden=True, seed=4)
    draw_flame_tree_fern(s2, CX + 24, CY + 8, trunk_h=5, frond_len=9.5, golden=False, seed=5)
    draw_flame_tree_fern(s2, CX - 4, CY + 14, trunk_h=4, frond_len=8.5, golden=True, seed=6)

    # --- S3 成型：高大羽叶巨蕨现身，层层叠叠高低错落冠层 ---
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_lava_crack(s3, [(CX - 48, CY + 12), (CX - 16, CY + 6), (CX + 14, CY + 16), (CX + 46, CY + 6)], hot=True)
    _draw_lava_crack(s3, [(CX - 8, CY + 8), (CX + 18, CY - 4), (CX + 38, CY - 10)], hot=False)
    _draw_basalt_crag(s3, CX - 38, CY - 6, 10, 13, 31)
    draw_moss_patch(s3, CX - 6, CY + 6, 36, 15, 32)
    draw_flame_tree_fern(s3, CX - 26, CY - 10, trunk_h=16, frond_len=16.0, golden=True, seed=7)
    draw_flame_tree_fern(s3, CX + 14, CY - 10, trunk_h=24, frond_len=21.0, golden=False, seed=8)
    draw_flame_tree_fern(s3, CX + 38, CY + 2, trunk_h=12, frond_len=14.5, golden=False, seed=9)
    draw_flame_tree_fern(s3, CX - 18, CY + 12, trunk_h=11, frond_len=14.0, golden=True, seed=10)
    draw_flame_tree_fern(s3, CX + 10, CY + 18, trunk_h=9, frond_len=12.5, golden=True, seed=11)

    # --- S4 奇观：超大型火焰巨蕨盘踞后右方 + 多株中型巨蕨散布全地块 + 细密熔岩裂缝与耐热苔藓 ---
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 细窄炽热熔岩裂隙网（绝非整片岩浆湖）
    _draw_lava_crack(s4, [(CX - 56, CY + 12), (CX - 22, CY + 4), (CX + 8, CY + 18), (CX + 52, CY + 8)], hot=True)
    _draw_lava_crack(s4, [(CX - 28, CY + 22), (CX + 2, CY + 28), (CX + 34, CY + 16)], hot=True)
    _draw_lava_crack(s4, [(CX - 10, CY + 2), (CX + 16, CY - 10), (CX + 46, CY - 6)], hot=False)
    _draw_basalt_crag(s4, CX - 48, CY - 4, 11, 15, 41)
    _draw_basalt_crag(s4, CX + 48, CY - 8, 9, 13, 42)
    # 底部广布耐热橄榄金苔藓
    draw_moss_patch(s4, CX - 20, CY + 8, 32, 14, 43)
    draw_moss_patch(s4, CX + 20, CY + 10, 30, 13, 44)
    draw_moss_patch(s4, CX - 2, CY + 22, 24, 10, 45)
    # 后方次级与主超大型火焰巨蕨（主巨蕨偏后右 CX+14，绝不死板居中！）
    draw_flame_tree_fern(s4, CX - 38, CY - 12, trunk_h=20, frond_len=19.0, golden=True, seed=12)
    draw_flame_tree_fern(s4, CX - 8, CY - 16, trunk_h=17, frond_len=16.5, golden=False, seed=13)
    draw_flame_tree_fern(s4, CX + 14, CY - 14, trunk_h=34, frond_len=27.5, golden=False, seed=14)
    draw_flame_tree_fern(s4, CX + 44, CY - 2, trunk_h=19, frond_len=18.5, golden=False, seed=15)
    # 前方与两侧错落散布的中小型火蕨（羽叶自然探向四周边缘）
    draw_flame_tree_fern(s4, CX - 48, CY + 8, trunk_h=12, frond_len=15.0, golden=False, seed=16)
    draw_flame_tree_fern(s4, CX - 20, CY + 14, trunk_h=15, frond_len=17.5, golden=True, seed=17)
    draw_flame_tree_fern(s4, CX + 16, CY + 18, trunk_h=14, frond_len=16.0, golden=True, seed=18)
    draw_flame_tree_fern(s4, CX - 4, CY + 26, trunk_h=7, frond_len=11.5, golden=False, seed=19)

    base_url = "/assets/landmarks/lava/flame-fern-primeval-forest"
    return save_landmark(
        pub / "lava/flame-fern-primeval-forest",
        [s1, s2, s3, s4],
        {
            "id": "flame-fern-primeval-forest",
            "name": "火焰巨蕨原始森林",
            "subtitle": "岩缝火芽 → 烈焰幼蕨 → 羽叶火蕨林 → 火焰巨蕨原林",
            "theme": "lava",
            "medium": "lava",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.34,
            "groundShadow": "none",
            "stages": [
                {
                    "stage": 1,
                    "label": "岩缝火芽",
                    "minRichness": 0.0,
                    "src": f"{base_url}/stage_1.png",
                    "glows": [{"dx": 4, "dy": -4, "color": "#ff9e38"}],
                },
                {
                    "stage": 2,
                    "label": "烈焰幼蕨",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "glows": [{"dx": 8, "dy": -14, "color": "#ffaa3c"}],
                    "animFx": [{"type": "volcanic_ash_dust", "dx": 0, "dy": -4, "rx": 30, "ry": 14, "count": 6}],
                },
                {
                    "stage": 3,
                    "label": "羽叶火蕨林",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [{"dx": 14, "dy": -30, "color": "#ffbe48"}, {"dx": -24, "dy": -20, "color": "#ff8828"}],
                    "animFx": [
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -10, "rx": 44, "ry": 18, "count": 9},
                        {"type": "fireflies", "dx": 4, "dy": -18, "rx": 42, "ry": 20, "count": 8, "color": "#ffaa38"},
                    ],
                },
                {
                    "stage": 4,
                    "label": "火焰巨蕨原林",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": 14, "dy": -44, "color": "#ffd25a"},
                        {"dx": -36, "dy": -26, "color": "#ff9834"},
                        {"dx": 42, "dy": -16, "color": "#ff8828"},
                    ],
                    "animFx": [
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -12, "rx": 56, "ry": 22, "count": 12},
                        {"type": "fireflies", "dx": 4, "dy": -24, "rx": 54, "ry": 26, "count": 14, "color": "#ffba42"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 05. 熔岩甲虫巢穴（lava）
# =============================================================================
def craft_magma_beetle_nest(pub: Path) -> dict:
    """岩浆 06：熔岩甲虫巢穴：岩缝虫洞 → 搬矿蚁丘 → 连环黑曜巢 → 熔岩甲虫母巢"""
    W, H = 186, 142
    CX, CY = 93, 90

    SH_D = (34, 28, 40, 255)
    SH_M = (58, 48, 66, 255)
    SH_H = (92, 80, 104, 255)

    def draw_obsidian_hive(
        img: Image.Image,
        cx: int,
        by: int,
        rx: int,
        h: int,
        seed: int = 1,
        openings: int = 1,
    ) -> None:
        """不规则黑曜石甲虫巢丘（含拱形炽热巢口与顶部通风热烟孔）"""
        _draw_basalt_crag(img, cx, by, rx, h, seed)
        # 顶口微红热气口
        if h >= 14:
            for dx in (-2, -1, 0, 1):
                put(img, cx + dx, by - h + 1, MAG_M if abs(dx) <= 1 else MAG_D)
        # 拱形发光巢穴洞口
        for k in range(openings):
            ox = cx + (0 if openings == 1 else (-rx // 3 if k == 0 else rx // 3))
            oy = by - (2 if k == 0 else h // 2 - 1)
            orx = max(3, rx // 3)
            ory = max(3, h // 4)
            for dy in range(-ory, 2):
                for dx in range(-orx, orx + 1):
                    if (dx / max(1, orx)) ** 2 + (dy / max(1, ory)) ** 2 <= 1.0:
                        d = math.hypot(dx / max(1, orx), dy / max(1, ory))
                        c = MAG_H if d < 0.35 else (MAG_L if d < 0.65 else (MAG_M if d < 0.85 else MAG_D))
                        put(img, ox + dx, oy + dy, c)

    def draw_magma_beetle(
        img: Image.Image,
        cx: int,
        cy: int,
        scale: float = 1.0,
        facing: int = -1,
        carrying_ore: bool = False,
    ) -> None:
        """
        具象熔岩甲虫（非抽象色块！）：
        - 椭圆形黑曜硬壳 + 3~4 道鲜明炽橙横纹腹甲 + 头部双颚触角 + 6 条弯曲节肢足
        """
        rx = max(4, int(round(9 * scale)))
        ry = max(3, int(round(5.5 * scale)))
        # 6 条弯曲黑曜节肢足（稳稳抓地）
        for lx_t in (-0.55, 0.0, 0.55):
            lx = cx + int(round(lx_t * rx * 1.1))
            # 前侧 3 条腿
            draw_line(img, lx, cy + ry // 2, lx + int(round(lx_t * 3)), cy + ry + max(2, int(round(3 * scale))), SH_D)
            # 后侧 3 条腿
            draw_line(img, lx, cy - ry // 2, lx + int(round(lx_t * 2)), cy - ry - max(1, int(round(2 * scale))), SH_D)
        # 饱满硬壳身躯（圆弧形甲节横纹 + 光滑深色前胸盾甲，拒绝生硬竖条！）
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                nx = dx / max(1, rx)
                ny = dy / max(1, ry)
                if nx * nx + ny * ny <= 1.0:
                    # 顺应甲壳弧度弯曲的腹甲坐标（前 32% 为光滑深黑胸甲，后 68% 为 3 道弧形熔岩节纹）
                    arc_u = (dx * facing) / max(1.0, rx) - (ny * ny) * 0.28
                    in_pronotum = arc_u > 0.32
                    in_stripe = (not in_pronotum) and (arc_u > -0.78) and (int((arc_u + 1.0) * 5.2) % 2 == 0)
                    if in_stripe:
                        c = MAG_H if ny < -0.25 else (MAG_L if ny < 0.3 else MAG_M)
                    else:
                        c = SH_H if (ny < -0.38 and in_pronotum) else (SH_M if ny < 0.3 else SH_D)
                    put(img, cx + dx, cy + dy, c)
        # 头部、双螯与细长弯曲触角
        hx = cx + facing * int(round(rx * 0.92))
        hy = cy + int(round(ry * 0.25))
        hr = max(2, int(round(3.2 * scale)))
        _fill_ellipse(img, hx, hy, hr, hr, lambda x, y, nx, ny: SH_H if ny < -0.2 else SH_D)
        put(img, hx + facing * max(1, hr // 2), hy - 1, MAG_H)  # 复眼微光
        # 触角
        draw_line(img, hx, hy - hr // 2, hx + facing * int(round(6 * scale)), hy - int(round(5 * scale)), SH_M)
        draw_line(img, hx, hy, hx + facing * int(round(7 * scale)), hy - int(round(2 * scale)), SH_D)
        # 可选：双颚搬运的发光熔岩矿石！
        if carrying_ore:
            ox = hx + facing * int(round(4 * scale))
            oy = hy + 1
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    put(img, ox + dx, oy + dy, MAG_H if (dx == 0 and dy == 0) else MAG_L)

    # --- S1 萌芽：岩石裂缝 + 单个虫洞入口 + 1 只小型熔岩甲虫 ---
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_lava_crack(s1, [(CX - 18, CY + 8), (CX + 2, CY + 2), (CX + 18, CY + 6)], hot=True)
    draw_obsidian_hive(s1, CX - 6, CY + 2, 11, 10, seed=101, openings=1)
    draw_magma_beetle(s1, CX + 10, CY + 6, scale=0.72, facing=-1, carrying_ore=False)

    # --- S2 成长：多个不规则虫丘与虫洞 + 搬运矿石的甲虫 ---
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_lava_crack(s2, [(CX - 34, CY + 10), (CX - 8, CY + 4), (CX + 16, CY + 12), (CX + 34, CY + 4)], hot=True)
    draw_obsidian_hive(s2, CX + 4, CY - 4, 15, 16, seed=111, openings=1)
    draw_obsidian_hive(s2, CX - 26, CY + 4, 10, 11, seed=112, openings=1)
    draw_obsidian_hive(s2, CX + 30, CY + 8, 9, 9, seed=113, openings=1)
    draw_magma_beetle(s2, CX - 8, CY + 10, scale=0.88, facing=1, carrying_ore=True)
    draw_magma_beetle(s2, CX + 18, CY + 14, scale=0.68, facing=-1, carrying_ore=False)

    # --- S3 成型：相连黑曜石巢丘群 + 地下熔岩裂隙 + 不同体型甲虫 ---
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_lava_crack(s3, [(CX - 46, CY + 10), (CX - 14, CY + 4), (CX + 12, CY + 16), (CX + 46, CY + 8)], hot=True)
    _draw_lava_crack(s3, [(CX - 12, CY + 16), (CX + 6, CY + 24), (CX + 32, CY + 14)], hot=True)
    draw_obsidian_hive(s3, CX + 6, CY - 10, 21, 25, seed=121, openings=2)
    draw_obsidian_hive(s3, CX - 32, CY - 4, 14, 16, seed=122, openings=1)
    draw_obsidian_hive(s3, CX + 38, CY + 2, 12, 14, seed=123, openings=1)
    draw_obsidian_hive(s3, CX - 42, CY + 14, 9, 10, seed=124, openings=1)
    draw_magma_beetle(s3, CX + 4, CY + 4, scale=1.28, facing=-1, carrying_ore=False)
    draw_magma_beetle(s3, CX - 22, CY + 16, scale=0.82, facing=1, carrying_ore=True)
    draw_magma_beetle(s3, CX + 28, CY + 18, scale=0.72, facing=-1, carrying_ore=True)

    # --- S4 奇观：巨型不规则黑曜石甲虫母巢 + 边缘入口群 + 母虫坐镇 + 工虫搬矿 ---
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 围绕巢丘蜿蜒（但不淹没巢穴）的炽热熔岩裂隙
    _draw_lava_crack(s4, [(CX - 56, CY + 10), (CX - 22, CY + 2), (CX + 8, CY + 18), (CX + 54, CY + 6)], hot=True)
    _draw_lava_crack(s4, [(CX - 28, CY + 20), (CX + 2, CY + 28), (CX + 38, CY + 18)], hot=True)
    _draw_lava_crack(s4, [(CX - 4, CY + 8), (CX - 34, CY + 16)], hot=False)
    # 后方高耸不规则黑曜石主巢丘（偏后中微右，带多层炽热洞口）
    draw_obsidian_hive(s4, CX - 26, CY - 14, 16, 22, seed=131, openings=1)
    draw_obsidian_hive(s4, CX + 4, CY - 14, 26, 34, seed=132, openings=2)
    draw_obsidian_hive(s4, CX + 38, CY - 8, 15, 20, seed=133, openings=1)
    # 沿地块左右及前缘不规则分布的次级虫丘与入口
    draw_obsidian_hive(s4, CX - 52, CY + 8, 12, 13, seed=134, openings=1)
    draw_obsidian_hive(s4, CX + 52, CY + 8, 12, 14, seed=135, openings=1)
    draw_obsidian_hive(s4, CX - 18, CY + 26, 10, 9, seed=136, openings=1)
    draw_obsidian_hive(s4, CX + 24, CY + 24, 11, 10, seed=137, openings=1)
    # 主巢前方威武的巨型熔岩母甲虫（高对比横纹背甲 + 弯曲节肢）
    draw_magma_beetle(s4, CX + 6, CY + 2, scale=1.75, facing=-1, carrying_ore=False)
    # 周围不同位置忙碌搬运发光矿石的工虫
    draw_magma_beetle(s4, CX - 30, CY + 12, scale=0.92, facing=1, carrying_ore=True)
    draw_magma_beetle(s4, CX + 36, CY + 14, scale=0.88, facing=-1, carrying_ore=True)
    draw_magma_beetle(s4, CX - 4, CY + 22, scale=0.76, facing=1, carrying_ore=True)

    base_url = "/assets/landmarks/lava/magma-beetle-nest"
    return save_landmark(
        pub / "lava/magma-beetle-nest",
        [s1, s2, s3, s4],
        {
            "id": "magma-beetle-nest",
            "name": "熔岩甲虫巢穴",
            "subtitle": "岩缝虫洞 → 搬矿蚁丘 → 连环黑曜巢 → 熔岩甲虫母巢",
            "theme": "lava",
            "medium": "lava",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {
                    "stage": 1,
                    "label": "岩缝虫洞",
                    "minRichness": 0.0,
                    "src": f"{base_url}/stage_1.png",
                    "glows": [{"dx": -6, "dy": 0, "color": "#ff9e38"}],
                },
                {
                    "stage": 2,
                    "label": "搬矿蚁丘",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "glows": [{"dx": 4, "dy": -6, "color": "#ffaa3c"}],
                    "animFx": [{"type": "chimney_smoke", "dx": 4, "dy": -20, "seed": 41}],
                },
                {
                    "stage": 3,
                    "label": "连环黑曜巢",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [{"dx": 6, "dy": -14, "color": "#ffbe48"}, {"dx": -32, "dy": -6, "color": "#ff8828"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 6, "dy": -34, "seed": 43},
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -6, "rx": 46, "ry": 16, "count": 9},
                    ],
                },
                {
                    "stage": 4,
                    "label": "熔岩甲虫母巢",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": 4, "dy": -18, "color": "#ffd25a"},
                        {"dx": -26, "dy": -16, "color": "#ff942e"},
                        {"dx": 38, "dy": -10, "color": "#ff942e"},
                        {"dx": 6, "dy": 2, "color": "#ffb43e"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 4, "dy": -46, "seed": 47},
                        {"type": "chimney_smoke", "dx": -26, "dy": -34, "seed": 53},
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -8, "rx": 56, "ry": 20, "count": 12},
                        {"type": "fireflies", "dx": 2, "dy": -12, "rx": 48, "ry": 18, "count": 10, "color": "#ffaa38"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 06. 火山巨型蜥蜴栖息地（lava）
# =============================================================================
def craft_volcanic_lizard_habitat(pub: Path) -> dict:
    """岩浆 07：火山巨型蜥蜴栖息地：岩边小蜥 → 红晶幼蜥 → 盘岩晶脊蜥 → 火山晶脊巨蜥"""
    W, H = 188, 144
    CX, CY = 94, 88

    SK_XD = (36, 32, 42, 255)
    SK_D = (56, 52, 64, 255)
    SK_M = (80, 74, 88, 255)
    SK_L = (108, 102, 118, 255)
    SK_H = (138, 132, 148, 255)

    def draw_crystal_spike(img: Image.Image, bx: int, by: int, w: int, h: int, hot: bool = True) -> None:
        """背部棱柱状火山晶脊（熔岩橙红到炽黄尖端，或 S1 暗黑曜石晶刺）"""
        for dz in range(h):
            t = dz / max(1, h - 1)
            hw = max(0, int(round(w * (1.0 - t * 0.85))))
            for dx in range(-hw, hw + 1):
                if hot:
                    if t > 0.68:
                        c = MAG_H if dx <= 0 else MAG_L
                    elif t > 0.32:
                        c = MAG_L if dx <= 0 else MAG_M
                    else:
                        c = MAG_M if dx <= 0 else MAG_D
                else:
                    c = BAS_H if (dx <= 0 and t > 0.5) else (BAS_M if dx <= 0 else BAS_XD)
                put(img, bx + dx, by - dz, c)

    def draw_volcanic_lizard(
        img: Image.Image,
        cx: int,
        cy: int,
        scale: float = 1.0,
        crystal_stage: int = 4,
    ) -> None:
        """
        3/4 斜侧卧姿远古熔岩巨蜥：
        - 龙头朝向前左，壮硕身躯斜向后右延伸，粗长尾巴沿地块右前缘自然盘绕！
        - 四肢稳稳踏在玄武岩台上（绝不悬空），腹侧透出灼热熔岩鳞缝，背部耸立不规则火山晶脊山脉！
        """
        # 1. 盘绕至地块右前缘的长尾（先画远端再连回躯干）
        tail_pts = [
            (cx + 16 * scale, cy - 2 * scale),
            (cx + 30 * scale, cy + 4 * scale),
            (cx + 38 * scale, cy + 12 * scale),
            (cx + 32 * scale, cy + 20 * scale),
            (cx + 16 * scale, cy + 25 * scale),
            (cx - 2 * scale, cy + 26 * scale),
        ]
        if crystal_stage <= 2:
            tail_pts = tail_pts[:4]
        dense_t: list[tuple[float, float]] = []
        for i in range(len(tail_pts) - 1):
            x0, y0 = tail_pts[i]
            x1, y1 = tail_pts[i + 1]
            st = max(4, int(math.hypot(x1 - x0, y1 - y0) * 1.5))
            for s in range(st):
                u = s / st
                dense_t.append((x0 + (x1 - x0) * u, y0 + (y1 - y0) * u))
        dense_t.append(tail_pts[-1])
        for idx, (tx, ty) in enumerate(dense_t):
            u = idx / max(1, len(dense_t) - 1)
            r = (6.8 * (1.0 - u) + 1.4 * u) * scale
            ir = int(math.ceil(r))
            for dy in range(-ir, ir + 1):
                for dx in range(-ir, ir + 1):
                    if dx * dx + dy * dy <= r * r + 0.2:
                        if dy > r * 0.45 and u < 0.72:
                            c = MAG_M if idx % 3 == 0 else SK_XD
                        elif dy < -r * 0.35:
                            c = SK_L if dx <= 0 else SK_M
                        else:
                            c = SK_M if dy < 0 else SK_D
                        put(img, int(round(tx)) + dx, int(round(ty)) + dy, c)
            if crystal_stage >= 3 and idx % 7 == 2 and u < 0.72:
                draw_crystal_spike(img, int(round(tx)), int(round(ty - r * 0.8)), max(1, int(round(1.6 * scale))), max(2, int(round((4.5 - u * 3.0) * scale))), hot=True)

        # 2. 后侧两肢（支撑于后方岩台）
        for lx, ly in ((cx + 12 * scale, cy + 5 * scale), (cx - 12 * scale, cy + 2 * scale)):
            ix, iy = int(round(lx)), int(round(ly))
            w_leg = max(2, int(round(3.2 * scale)))
            h_leg = max(4, int(round(8.5 * scale)))
            for dz in range(h_leg):
                for dx in range(-w_leg, w_leg + 1):
                    put(img, ix + dx, iy + dz, SK_M if dx < 0 else SK_XD)
            # 爪趾紧抓岩石
            for claw in (-w_leg, 0, w_leg):
                put(img, ix + claw - 1, iy + h_leg, SK_H)

        # 3. 强健躯干（略带斜向弧度，腹侧透出灼热岩浆纹）
        body_segs = [
            (cx - 14 * scale, cy - 2 * scale, 7.2 * scale),
            (cx - 6 * scale, cy - 4 * scale, 9.4 * scale),
            (cx + 4 * scale, cy - 4 * scale, 9.8 * scale),
            (cx + 14 * scale, cy - 2 * scale, 8.2 * scale),
        ]
        for seg_i, (bx, by, br) in enumerate(body_segs):
            ir = int(math.ceil(br))
            for dy in range(-ir, ir + 1):
                for dx in range(-ir, ir + 1):
                    if (dx / br) ** 2 + (dy / (br * 0.82)) ** 2 <= 1.0:
                        px, py = int(round(bx)) + dx, int(round(by)) + dy
                        belly_crack = (dy > br * 0.32) and ((px + py) % 4 == 0)
                        scale_dot = hash2(px // 2, py // 2, 161) > 0.8
                        if belly_crack and crystal_stage >= 2:
                            c = MAG_L if (px % 2 == 0) else MAG_M
                        elif dy > br * 0.42:
                            c = MAG_M if crystal_stage >= 2 else SK_XD
                        elif dy < -br * 0.25:
                            c = SK_H if scale_dot else SK_L
                        elif dy < br * 0.15:
                            c = SK_L if scale_dot else SK_M
                        else:
                            c = SK_D
                        put(img, px, py, c)

        # 4. 前侧两只强壮屈肘爬行肢（外展肘膝 + 宽掌锐爪紧抓岩石，告别直筒柱感！）
        for leg_i, (lx, ly) in enumerate(((cx - 11 * scale, cy + 2 * scale), (cx + 9 * scale, cy + 3 * scale))):
            ix, iy = int(round(lx)), int(round(ly))
            w_leg = max(2, int(round(3.4 * scale)))
            h_leg = max(5, int(round(9.0 * scale)))
            bend = -1 if leg_i == 0 else 1
            for dz in range(h_leg):
                t = dz / max(1, h_leg - 1)
                ox_bend = int(round(math.sin(t * math.pi) * bend * 2.6 * scale + t * bend * 1.4 * scale))
                for dx in range(-w_leg, w_leg + 1):
                    c = SK_L if dx < -w_leg // 3 else (SK_M if dx <= w_leg // 3 else SK_D)
                    put(img, ix + dx + ox_bend, iy + dz, c)
            # 宽大爬行爪掌紧贴岩石
            fx = ix + int(round(bend * 1.6 * scale))
            fy = iy + h_leg
            for claw in (-w_leg - 1, -1, w_leg):
                put(img, fx + claw, fy, SK_H)
                put(img, fx + claw + bend, fy + 1, SK_L)

        # 5. 威严龙头（朝向前左，厚重吻部 + 突出眉骨 + 发光琥珀龙目 + 鼻息火星）
        hx = int(round(cx - 22 * scale))
        hy = int(round(cy - 2 * scale))
        hrx = max(5, int(round(10.0 * scale)))
        hry = max(3, int(round(6.4 * scale)))
        for dy in range(-hry, hry + 1):
            for dx in range(-hrx, hrx + 1):
                nx = dx / max(1, hrx)
                ny = dy / max(1, hry * (0.76 if nx < -0.2 else 1.0))
                if nx * nx + ny * ny <= 1.0:
                    c = SK_H if (ny < -0.35 and nx > -0.4) else (SK_L if ny < 0 else (SK_M if ny < 0.45 else SK_D))
                    put(img, hx + dx, hy + dy, c)
        # 嘴缝与发光龙目
        draw_line(img, hx - hrx + 1, hy + hry // 2, hx - 1, hy + hry // 2, SK_XD)
        ex, ey = hx - int(round(2.5 * scale)), hy - int(round(1.5 * scale))
        put(img, ex, ey, MAG_H)
        put(img, ex - 1, ey, MAG_L)
        put(img, ex, ey + 1, MAG_M)
        put(img, hx - hrx + 2, hy, MAG_L)

        # 6. 背部厚重棱柱火山晶脊山脉（宽阔宝石切面，非细针！）
        spike_defs = [
            (-16, -6, 3.0, 6.8),
            (-10, -9, 3.8, 10.2),
            (-4, -11, 4.4, 13.0),
            (3, -11, 4.5, 13.8),
            (10, -10, 4.0, 11.4),
            (16, -8, 3.2, 8.2),
            (21, -5, 2.4, 5.8),
        ]
        if crystal_stage == 1:
            for sx, sy, sw, sh in spike_defs[1:5]:
                draw_crystal_spike(img, int(round(cx + sx * scale)), int(round(cy + sy * scale)), max(1, int(round(sw * 0.6 * scale))), max(2, int(round(sh * 0.4 * scale))), hot=False)
        else:
            h_mult = 0.62 if crystal_stage == 2 else (0.85 if crystal_stage == 3 else 1.15)
            for idx, (sx, sy, sw, sh) in enumerate(spike_defs):
                draw_crystal_spike(
                    img,
                    int(round(cx + sx * scale)),
                    int(round(cy + sy * scale)),
                    max(1, int(round(sw * scale))),
                    max(3, int(round(sh * h_mult * scale))),
                    hot=True,
                )
                # S4 增绘侧排辅晶脊，形成立体火山山脉群峰！
                if crystal_stage == 4 and 1 <= idx <= 4:
                    draw_crystal_spike(
                        img,
                        int(round(cx + (sx - 2) * scale)),
                        int(round(cy + (sy + 2.5) * scale)),
                        max(1, int(round(sw * 0.72 * scale))),
                        max(3, int(round(sh * 0.68 * scale))),
                        hot=True,
                    )

    def draw_magma_egg(img: Image.Image, ex: int, ey: int, r: int = 5, cracked: bool = False) -> None:
        # 炽热裂纹火山蜥蜴蛋（S1/S2 标志性孵化演化！）
        for dy in range(-r - 1, r + 1):
            for dx in range(-r, r + 1):
                ny = dy / max(1.0, r + 0.5)
                nx = dx / max(1.0, r * (0.85 if ny < 0 else 1.0))
                if nx * nx + ny * ny <= 1.0:
                    if cracked and abs(dx - dy // 2) <= 0 and ny > -0.4:
                        c = MAG_H
                    elif nx < -0.25 and ny < 0:
                        c = BAS_L
                    elif nx < 0.35:
                        c = BAS_M
                    else:
                        c = BAS_D
                    put(img, ex + dx, ey + dy, c)

    # --- S1 萌芽：火山巢窝 + 3 颗发光裂纹熔岩蜥蜴蛋 + 1 只刚破壳的迷你小火蜥！ ---
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_lava_crack(s1, [(CX - 22, CY + 12), (CX + 2, CY + 6), (CX + 24, CY + 10)], hot=True)
    _draw_basalt_crag(s1, CX - 4, CY + 6, 18, 8, 151)
    draw_magma_egg(s1, CX - 10, CY - 2, 5, cracked=True)
    draw_magma_egg(s1, CX + 2, CY - 4, 6, cracked=True)
    draw_magma_egg(s1, CX + 11, CY, 4, cracked=False)
    draw_volcanic_lizard(s1, CX - 16, CY + 6, scale=0.42, crystal_stage=1)

    # --- S2 成长：幼蜥破巢而出（初生红晶背刺）+ 残留破蛋壳 + 双岩柱护巢 ---
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_lava_crack(s2, [(CX - 36, CY + 12), (CX - 6, CY + 8), (CX + 24, CY + 16), (CX + 40, CY + 8)], hot=True)
    _draw_basalt_crag(s2, CX - 32, CY + 2, 11, 13, 161)
    _draw_basalt_crag(s2, CX + 28, CY - 8, 12, 15, 162)
    _draw_basalt_crag(s2, CX, CY + 6, 22, 8, 163)
    draw_magma_egg(s2, CX - 26, CY + 12, 4, cracked=True)
    draw_volcanic_lizard(s2, CX + 4, CY - 2, scale=0.78, crystal_stage=2)

    # --- S3 成型：成年熔岩巨蜥盘踞高岩台 + 双熔岩沟 + 鲜明锯齿火晶山脊 ---
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_lava_crack(s3, [(CX - 48, CY + 14), (CX - 14, CY + 10), (CX + 18, CY + 20), (CX + 48, CY + 10)], hot=True)
    _draw_lava_crack(s3, [(CX - 18, CY + 20), (CX + 10, CY + 28), (CX + 38, CY + 18)], hot=True)
    _draw_basalt_crag(s3, CX - 42, CY - 2, 13, 18, 171)
    _draw_basalt_crag(s3, CX + 38, CY - 12, 14, 21, 172)
    _draw_basalt_crag(s3, CX - 2, CY + 8, 28, 9, 173)
    draw_volcanic_lizard(s3, CX + 2, CY - 3, scale=1.12, crystal_stage=3)

    # --- S4 奇观：远古火山霸主巨蜥！双排喷涌火星的活火山晶脊山脉 + 熔岩皇冠头角 + 四周喷发岩浆柱！ ---
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_lava_crack(s4, [(CX - 58, CY + 14), (CX - 20, CY + 10), (CX + 14, CY + 22), (CX + 56, CY + 10)], hot=True)
    _draw_lava_crack(s4, [(CX - 28, CY + 22), (CX + 4, CY + 30), (CX + 44, CY + 20)], hot=True)
    _draw_lava_crack(s4, [(CX - 44, CY + 2), (CX - 18, CY - 8)], hot=True)
    _draw_basalt_crag(s4, CX - 50, CY - 2, 14, 24, 181)
    _draw_basalt_crag(s4, CX + 44, CY - 14, 15, 28, 182)
    _draw_basalt_crag(s4, CX + 14, CY - 18, 12, 20, 183)
    _draw_basalt_crag(s4, CX - 2, CY + 10, 34, 10, 184)
    draw_volcanic_lizard(s4, CX + 4, CY - 4, scale=1.42, crystal_stage=4)
    # S4 专属：霸主头顶烈焰熔岩皇冠双角 + 背脊活火山口喷涌金红火花！
    draw_crystal_spike(s4, CX - 28, CY - 20, 2, 8, hot=True)
    draw_crystal_spike(s4, CX - 22, CY - 22, 2, 9, hot=True)
    for sx, sy in ((-6, -38), (6, -42), (16, -34), (-34, -28)):
        draw_sparkle(s4, CX + sx, CY + sy, MAG_H, MAG_L)
    _draw_basalt_crag(s4, CX - 42, CY + 16, 9, 9, 185)
    draw_crystal_spike(s4, CX - 44, CY + 8, 2, 7, hot=True)

    base_url = "/assets/landmarks/lava/volcanic-lizard-habitat"
    return save_landmark(
        pub / "lava/volcanic-lizard-habitat",
        [s1, s2, s3, s4],
        {
            "id": "volcanic-lizard-habitat",
            "name": "火山巨型蜥蜴栖息地",
            "subtitle": "岩边小蜥 → 红晶幼蜥 → 盘岩晶脊蜥 → 火山晶脊巨蜥",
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
                {
                    "stage": 1,
                    "label": "岩边小蜥",
                    "minRichness": 0.0,
                    "src": f"{base_url}/stage_1.png",
                    "glows": [{"dx": -10, "dy": -3, "color": "#ff9e38"}],
                },
                {
                    "stage": 2,
                    "label": "红晶幼蜥",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "glows": [{"dx": 2, "dy": -14, "color": "#ffaa3c"}],
                    "animFx": [{"type": "volcanic_ash_dust", "dx": 0, "dy": -4, "rx": 34, "ry": 14, "count": 6}],
                },
                {
                    "stage": 3,
                    "label": "盘岩晶脊蜥",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [{"dx": 2, "dy": -22, "color": "#ffbe48"}, {"dx": -24, "dy": -8, "color": "#ff942e"}],
                    "animFx": [
                        {"type": "lava_bubbles", "dx": 4, "dy": 22, "rx": 42, "ry": 12, "count": 6},
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -10, "rx": 46, "ry": 18, "count": 9},
                    ],
                },
                {
                    "stage": 4,
                    "label": "火山晶脊巨蜥",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": 6, "dy": -34, "color": "#ffd864"},
                        {"dx": -10, "dy": -30, "color": "#ffaa38"},
                        {"dx": -30, "dy": -10, "color": "#ffbe48"},
                    ],
                    "animFx": [
                        {"type": "lava_bubbles", "dx": 6, "dy": 24, "rx": 52, "ry": 14, "count": 8},
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -12, "rx": 58, "ry": 22, "count": 12},
                        {"type": "fireflies", "dx": 4, "dy": -20, "rx": 52, "ry": 24, "count": 12, "color": "#ffba42"},
                    ],
                },
            ],
        },
    )


def build_creatures_biomes(pub: Path) -> list[dict]:
    return [
        # water (3)
        craft_giant_pearl_clam_palace(pub),
        craft_abyssal_octopus_lair(pub),
        craft_crystal_manta_school(pub),
        # lava (3)
        craft_flame_fern_primeval_forest(pub),
        craft_magma_beetle_nest(pub),
        craft_volcanic_lizard_habitat(pub),
    ]
