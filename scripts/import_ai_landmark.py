"""
灵屿 · AI 像素原型图（2×2 四阶精灵表）高精抠图与像素化导入管线（import_ai_landmark.py）
核心能力：
1. 将 Nano Banana 生成的 2×2 四阶原型图自动切分为 S1 / S2 / S3 / S4 四象限；
2. 边界连通 Flood-Fill 去背景 + 1px 外缘去白边（严格保护主体内部白色高光/雪花/盐山/白帆不被挖空！）；
3. 剔除边缘孤立噪点，按四阶自然比例缩放到灵屿原生逻辑画幅（180×144 等）；
4. 硬 Alpha 阈值 + 洁净像素调色板量化（Crisp Pixel Art，零抗锯齿糊边、零灰边、零纵向断层）。
"""

from __future__ import annotations

import json
from collections import deque
from pathlib import Path
from PIL import Image

RGBA = tuple[int, int, int, int]


def _color_dist_sq(c1: tuple[int, int, int], c2: tuple[int, int, int]) -> int:
    return (c1[0] - c2[0]) ** 2 + (c1[1] - c2[1]) ** 2 + (c1[2] - c2[2]) ** 2


def _remove_bg_floodfill(im: Image.Image, tol: int = 38, defringe: bool = True) -> Image.Image:
    """从四条外边缘出发的 BFS Flood-Fill 去背景，严格保护主体内部浅色/白色像素！"""
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()

    # 采样四个角点计算背景基准色（取中位或均值）
    corners = [px[2, 2][:3], px[w - 3, 2][:3], px[2, h - 3][:3], px[w - 3, h - 3][:3]]
    bg = (
        sum(c[0] for c in corners) // 4,
        sum(c[1] for c in corners) // 4,
        sum(c[2] for c in corners) // 4,
    )
    tol_sq = tol * tol

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def try_push(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a < 16 or _color_dist_sq((r, g, b), bg) <= tol_sq:
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_push(x, 0)
        try_push(x, h - 1)
    for y in range(h):
        try_push(0, y)
        try_push(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        if x > 0:
            try_push(x - 1, y)
        if x + 1 < w:
            try_push(x + 1, y)
        if y > 0:
            try_push(x, y - 1)
        if y + 1 < h:
            try_push(x, y + 1)

    # 1px 外缘去白边/去背景杂色晕染（仅削弱与透明背景相邻且高度接近背景色的半混合边缘像素）
    if defringe:
        fringe_sq = (tol + 32) ** 2
        to_clear: list[tuple[int, int]] = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0:
                    if _color_dist_sq((r, g, b), bg) <= fringe_sq:
                        to_clear.append((x, y))
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)

    # 清除被树干/支架/拱门围住的封闭纯背景小空洞（例如棕榈树干之间、蟹腿之间、水车辐条之间的纯白空隙！）
    # 严格限制：仅清除与背景色极度接近（dist <= 16）的连通域，避免误删内部米白/奶油/雪白主体
    inner_tol_sq = 16 * 16
    vis2 = bytearray(w * h)
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            idx = y * w + x
            if vis2[idx] or px[x, y][3] == 0:
                continue
            r, g, b, _ = px[x, y]
            if _color_dist_sq((r, g, b), bg) > inner_tol_sq:
                continue
            pocket: list[tuple[int, int]] = []
            pq: deque[tuple[int, int]] = deque([(x, y)])
            vis2[idx] = 1
            while pq:
                cx, cy = pq.popleft()
                pocket.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        nidx = ny * w + nx
                        if not vis2[nidx] and px[nx, ny][3] > 0:
                            if _color_dist_sq(px[nx, ny][:3], bg) <= inner_tol_sq:
                                vis2[nidx] = 1
                                pq.append((nx, ny))
            # 仅清除面积适中的封闭背景空洞（12 ~ 18% 画面），保留极小 1~4px 眼白/高光点！
            if 12 <= len(pocket) <= int(w * h * 0.18):
                for cx, cy in pocket:
                    px[cx, cy] = (0, 0, 0, 0)

    return im


def _keep_main_components(im: Image.Image, min_ratio: float = 0.008) -> Image.Image:
    """剔除背景角落残留的孤立小文字/噪点碎片，保留主体及合理附属物"""
    w, h = im.size
    px = im.load()
    visited = bytearray(w * h)
    comps: list[list[tuple[int, int]]] = []

    for y in range(h):
        for x in range(w):
            if visited[y * w + x] or px[x, y][3] == 0:
                continue
            comp: list[tuple[int, int]] = []
            q: deque[tuple[int, int]] = deque([(x, y)])
            visited[y * w + x] = 1
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h and not visited[ny * w + nx] and px[nx, ny][3] > 0:
                        visited[ny * w + nx] = 1
                        q.append((nx, ny))
            comps.append(comp)

    if not comps:
        return im
    max_sz = max(len(c) for c in comps)
    thresh = max(16, int(max_sz * min_ratio))
    for comp in comps:
        if len(comp) < thresh:
            for x, y in comp:
                px[x, y] = (0, 0, 0, 0)
    return im


def _crisp_pixelize(
    im: Image.Image,
    target_w: int,
    target_h: int,
    colors: int = 44,
) -> Image.Image:
    """将高清精灵干净降采样为纯正 Crisp Pixel Art（零糊边、硬透明边界、洁净调色板）"""
    # 先用 BOX 降采样保留精细像素结构（避免 LANCZOS 产生振铃白边）
    small = im.resize((max(1, target_w), max(1, target_h)), Image.Resampling.BOX)
    sw, sh = small.size
    px = small.load()

    # 提取纯不透明前景做中位切分调色板量化（保持色彩干净和谐，避免 AI 渐变噪点）
    rgb = Image.new("RGB", (sw, sh), (0, 0, 0))
    rgb_px = rgb.load()
    mask = bytearray(sw * sh)
    for y in range(sh):
        for x in range(sw):
            r, g, b, a = px[x, y]
            if a >= 155:
                mask[y * sw + x] = 1
                rgb_px[x, y] = (r, g, b)

    q_rgb = rgb.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    q_px = q_rgb.load()

    out = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    out_px = out.load()
    for y in range(sh):
        for x in range(sw):
            if mask[y * sw + x]:
                r, g, b = q_px[x, y]
                out_px[x, y] = (r, g, b, 255)
    return out


def extract_ai_landmark(
    sheet_path: Path,
    out_dir: Path,
    meta: dict,
    tol: int = 38,
    stage_scales: tuple[float, float, float, float] = (0.44, 0.64, 0.84, 1.00),
    bottom_offset: int = 24,
    colors: int = 48,
) -> dict:
    """
    从 2×2 四阶原型图提取 S1..S4 并写入 out_dir/stage_1..4.png + meta.json。
    - bottom_offset: 精灵底缘相对于 anchorY 的向下偏移（等距前景延伸量，典型 18~28px）
    """
    sheet = Image.open(sheet_path).convert("RGBA")
    sw, sh = sheet.size
    hw, hh = sw // 2, sh // 2
    # 轻微内缩 4px 避开可能存在的边缘缝线
    pad = 4
    quads = [
        sheet.crop((pad, pad, hw - pad, hh - pad)),
        sheet.crop((hw + pad, pad, sw - pad, hh - pad)),
        sheet.crop((pad, hh + pad, hw - pad, sh - pad)),
        sheet.crop((hw + pad, hh + pad, sw - pad, sh - pad)),
    ]

    W = int(meta["logicalWidth"])
    H = int(meta["logicalHeight"])
    CX = int(meta["anchorX"])
    CY = int(meta["anchorY"])

    # S4 最大可用包围框（确保舒展覆盖地块又不越出画布）
    max_w = W - 12
    max_h = CY + bottom_offset - 8

    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, qim in enumerate(quads):
        cleaned = _remove_bg_floodfill(qim, tol=tol, defringe=True)
        cleaned = _keep_main_components(cleaned)
        bbox = cleaned.getbbox()
        if not bbox:
            raise RuntimeError(f"Empty foreground in {sheet_path} stage {idx + 1}")
        cropped = cleaned.crop(bbox)
        cw, ch = cropped.size

        # 按阶段缩放系数计算目标尺寸（保持原始长宽比，S1 小巧 → S4 宏伟！）
        sc = stage_scales[idx]
        fit_ratio = min((max_w * sc) / max(1, cw), (max_h * sc) / max(1, ch))
        tw = max(12, int(round(cw * fit_ratio)))
        th = max(12, int(round(ch * fit_ratio)))

        pixelized = _crisp_pixelize(cropped, tw, th, colors=colors)

        canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 底缘随阶段略微向前延展，确保各阶稳稳扎根于地块中心 (CX, CY)
        stage_bot = CY + int(round(bottom_offset * (0.45 + 0.55 * sc)))
        ox = CX - tw // 2
        oy = max(2, min(H - th - 1, stage_bot - th))
        canvas.alpha_composite(pixelized, (ox, oy))
        canvas.save(out_dir / f"stage_{idx + 1}.png")

    (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta
