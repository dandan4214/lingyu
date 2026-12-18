#!/usr/bin/env python3
"""
灵屿奇观美术库入库脚本（Landmark Ingestion & Multi-Stage Builder）
功能：
1. 读取任意来源的等距像素/体素原图（Itch.io / MagicaVoxel / AI 生成原图）；
2. 自动洪泛去除纯色背景（支持品红 #FF00FF 或自动采样四角背景色）；
3. 裁剪紧致包围盒 + 按目标像素画幅最近邻/清晰降采样；
4. 可选量化到指定星球母调色板（保证 30 块地皮色调和谐）；
5. 自动从同一基准像素锚点派生 4 阶像素对齐成长形态：
   - stage_1.png: 沙埋石基 + 木质脚手架雏形
   - stage_2.png: 半建主体 + 上沿脚手架
   - stage_3.png: 完整奇观成品
   - stage_4.png: 奇观态（星辉镀金微光粒子点缀）
"""

from __future__ import annotations

import argparse
import collections
import json
import math
import os
from pathlib import Path
from typing import Iterable, Tuple
from PIL import Image, ImageDraw

RGB = Tuple[int, int, int]

# 严格对齐灵屿 MEDIUM_REGISTRY.sand + PALETTES.sandB / palm / cactus / water / gold 的无黑边母调色板
DESERT_MASTER_PALETTE: list[RGB] = [
    # 柔和暖褐阴影（彻底摒弃死黑/深红褐硬描边，对齐程序化地皮的无黑边像素质感）
    (102, 74, 42), (122, 90, 50), (148, 111, 63),
    # 核心流沙与砂岩建筑主阶梯（对齐 sand.top & sandB）
    (173, 133, 75), (179, 139, 82), (201, 158, 93), (207, 165, 100),
    (222, 184, 120), (229, 190, 130), (232, 199, 139), (245, 217, 166),
    # 浅暖赭石（用于红岩台地，低饱和不刺眼）
    (142, 94, 58), (168, 114, 72), (194, 138, 90), (214, 162, 112),
    # 暖金高光与琥珀发光（对齐 PALETTES.gold）
    (168, 111, 20), (212, 155, 34), (239, 194, 71), (255, 240, 160),
    # 绿洲浅海与青瓷穹顶（对齐 water & iceCrys）
    (61, 134, 163), (77, 155, 184), (98, 178, 207), (136, 199, 232), (194, 232, 250),
    # 棕榈与龙血树冠（对齐 PALETTES.palm & cactus，柔和鼠尾草绿）
    (54, 96, 56), (66, 117, 58), (97, 156, 66), (135, 190, 90), (182, 220, 125),
    # 象牙石壁（暖白不发灰）
    (196, 188, 170), (226, 218, 200), (246, 240, 226),
]


def color_dist_sq(a: RGB, b: RGB) -> int:
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2


def is_bg_pixel(rgb: RGB, ref: RGB, tol: int, magenta_mode: bool) -> bool:
    r, g, b = rgb
    if magenta_mode:
        # 品红背景：红蓝高、绿明显低
        if r > 155 and b > 145 and g < min(r, b) - 45:
            return True
    return color_dist_sq(rgb, ref) <= tol * tol


def remove_background_floodfill(img: Image.Image, tol: int = 58) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # 采样四个角的中位/代表颜色
    corners = [px[0, 0][:3], px[w - 1, 0][:3], px[0, h - 1][:3], px[w - 1, h - 1][:3]]
    ref = corners[0]
    magenta_mode = ref[0] > 170 and ref[2] > 160 and ref[1] < 110

    visited = [[False] * w for _ in range(h)]
    q: collections.deque[tuple[int, int]] = collections.deque()

    for x in range(w):
        for y in (0, h - 1):
            if px[x, y][3] == 0 or is_bg_pixel(px[x, y][:3], ref, tol, magenta_mode):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and (px[x, y][3] == 0 or is_bg_pixel(px[x, y][:3], ref, tol, magenta_mode)):
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                p = px[nx, ny]
                if p[3] == 0 or is_bg_pixel(p[:3], ref, tol, magenta_mode):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # 额外清除 1px 品红溢色边缘
    if magenta_mode:
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if r > 140 and b > 130 and g < min(r, b) - 38:
                    px[x, y] = (0, 0, 0, 0)

    return rgba


def quantize_to_palette(img: Image.Image, palette: Iterable[RGB]) -> Image.Image:
    pal = list(palette)
    out = img.copy()
    w, h = out.size
    px = out.load()
    cache: dict[RGB, RGB] = {}
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 140:
                px[x, y] = (0, 0, 0, 0)
                continue
            key = (r, g, b)
            mapped = cache.get(key)
            if mapped is None:
                mapped = min(pal, key=lambda c: color_dist_sq(key, c))
                cache[key] = mapped
            px[x, y] = (mapped[0], mapped[1], mapped[2], 255)
    return out


def soften_dark_outlines(img: Image.Image) -> Image.Image:
    """柔化外部黑边/深褐硬轮廓，让外部素材融入灵屿的无黑边 2.5D 像素画风"""
    out = img.copy()
    w, h = out.size
    px = out.load()
    src = img.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = src[x, y]
            if a < 140:
                continue
            # 检查是否处于外轮廓边缘且亮度偏暗
            is_edge = False
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if nx < 0 or nx >= w or ny < 0 or ny >= h or src[nx, ny][3] < 140:
                    is_edge = True
                    break
            luma = 0.299 * r + 0.587 * g + 0.114 * b
            if is_edge and luma < 85:
                # 采集周围非透明亮色邻居的平均值，轻微压暗 18% 替代死黑描边
                nr = ng = nb = cnt = 0
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < w and 0 <= ny < h:
                            pr, pg, pb, pa = src[nx, ny]
                            if pa >= 140 and (0.299 * pr + 0.587 * pg + 0.114 * pb) >= 85:
                                nr += pr
                                ng += pg
                                nb += pb
                                cnt += 1
                if cnt > 0:
                    px[x, y] = (int(nr / cnt * 0.82), int(ng / cnt * 0.82), int(nb / cnt * 0.82), 255)
    return out


def crop_and_pixelate(img: Image.Image, canvas_w: int, canvas_h: int, fill_ratio: float = 1.0) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        raise ValueError("Image is completely transparent after background removal.")
    cropped = img.crop(bbox)
    cw, ch = cropped.size
    target_w = max(20, int(round(canvas_w * fill_ratio)))
    target_h = max(20, int(round(canvas_h * fill_ratio)))
    scale = min(target_w / cw, target_h / ch)
    nw = max(16, int(round(cw * scale)))
    nh = max(16, int(round(ch * scale)))
    # 先 BOX 抗锯齿缩小保留完整造型，再柔化暗描边并在调色板量化中锁定硬边像素风
    resized = cropped.resize((nw, nh), Image.Resampling.BOX)

    # 居中放入固定画布，底部统一对齐同一锚点高度（留 2px 余量），确保 4 阶从小到大原地生长不偏移！
    canvas = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    ox = (canvas_w - nw) // 2
    oy = canvas_h - nh - 2
    canvas.paste(resized, (ox, oy))
    return canvas


def build_growth_stages_from_clean(
    clean_img: Image.Image,
    canvas_w: int,
    canvas_h: int,
    palette_lock: bool,
) -> tuple[Image.Image, Image.Image, Image.Image, Image.Image]:
    """
    有机“从小到大”4 阶生长（绝不拦腰截断！）：
    - Stage 1（萌芽/初筑）：48% 完整微缩形态
    - Stage 2（成长/扩建）：72% 中型完整形态
    - Stage 3（繁盛/落成）：100% 宏伟完整形态
    - Stage 4（星辉/奇观）：100% 宏伟完整形态 + 顶部星辉金芒与漂浮光点
    """
    def make_stage(ratio: float) -> Image.Image:
        im = crop_and_pixelate(clean_img, canvas_w, canvas_h, fill_ratio=ratio)
        im = soften_dark_outlines(im)
        if palette_lock:
            im = quantize_to_palette(im, DESERT_MASTER_PALETTE)
        return im

    s1 = make_stage(0.48)
    s2 = make_stage(0.72)
    s3 = make_stage(1.0)

    # Stage 4: 奇观态 —— 在完整成品上点缀星辉金芒与漂浮微光
    s4 = s3.copy()
    bbox = s3.getbbox()
    assert bbox is not None
    x0, y0, x1, y1 = bbox
    obj_h = max(1, y1 - y0)
    cx = (x0 + x1) // 2
    span = max(8, (x1 - x0) // 4)
    d4 = ImageDraw.Draw(s4)
    gold_bright = (255, 240, 160, 255)
    gold_mid = (239, 194, 71, 255)
    star_cyan = (194, 232, 250, 255)
    peak_y = max(2, y0 - 2)
    d4.point((cx, peak_y), fill=gold_bright)
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        if 0 <= cx + dx < canvas_w and 0 <= peak_y + dy < canvas_h:
            d4.point((cx + dx, peak_y + dy), fill=gold_mid)
    sparkles = [
        (max(2, x0 + 3), max(4, y0 + obj_h // 3), gold_bright),
        (min(canvas_w - 3, x1 - 3), max(4, y0 + obj_h // 4), star_cyan),
        (max(2, cx - span - 2), max(4, y0 + obj_h // 2), star_cyan),
        (min(canvas_w - 3, cx + span + 2), max(4, y0 + obj_h // 2 - 4), gold_mid),
    ]
    for sx, sy, col in sparkles:
        d4.point((sx, sy), fill=col)

    return s1, s2, s3, s4


def process_landmark(
    input_path: Path,
    out_dir: Path,
    landmark_id: str,
    name: str,
    subtitle: str,
    theme: str,
    medium: str,
    category: str,
    max_w: int = 88,
    max_h: int = 88,
    palette_lock: bool = True,
) -> dict:
    raw = Image.open(input_path)
    clean = remove_background_floodfill(raw)
    s1, s2, s3, s4 = build_growth_stages_from_clean(clean, max_w, max_h, palette_lock)
    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate((s1, s2, s3, s4), start=1):
        im.save(out_dir / f"stage_{idx}.png")

    bbox = s3.getbbox() or (0, 0, max_w, max_h)
    anchor_x = (bbox[0] + bbox[2]) // 2
    anchor_y = bbox[3] - 4
    base_url = f"/assets/landmarks/{theme}/{landmark_id}"

    meta = {
        "id": landmark_id,
        "name": name,
        "subtitle": subtitle,
        "theme": theme,
        "medium": medium,
        "category": category,
        "logicalWidth": max_w,
        "logicalHeight": max_h,
        "anchorX": anchor_x,
        "anchorY": anchor_y,
        "footprintRadius": 0.22,
        "sourceTag": "sample-palette-locked",
        "stages": [
            {"stage": 1, "label": "初生雏形", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
            {"stage": 2, "label": "稳步成长", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
            {
                "stage": 3,
                "label": "繁盛落成",
                "minRichness": 0.58,
                "src": f"{base_url}/stage_3.png",
                "glows": [{"dx": 0, "dy": -int((bbox[3] - bbox[1]) * 0.42), "color": "#efc247"}],
            },
            {
                "stage": 4,
                "label": "星辉奇观",
                "minRichness": 0.82,
                "src": f"{base_url}/stage_4.png",
                "glows": [
                    {"dx": 0, "dy": -(bbox[3] - bbox[1]) + 2, "color": "#fff0a0", "isBeacon": True},
                    {"dx": -12, "dy": -int((bbox[3] - bbox[1]) * 0.52), "color": "#c2e8fa"},
                    {"dx": 12, "dy": -int((bbox[3] - bbox[1]) * 0.46), "color": "#efc247"},
                ],
            },
        ],
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


def main() -> None:
    parser = argparse.ArgumentParser(description="Import a raw landmark image into Lingyu's pixel landmark library.")
    parser.add_argument("--input", required=True, help="Raw PNG/JPG path")
    parser.add_argument("--out-dir", required=True, help="Target landmark directory")
    parser.add_argument("--id", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--subtitle", default="")
    parser.add_argument("--theme", default="desert")
    parser.add_argument("--medium", default="sand")
    parser.add_argument("--category", default="wonder")
    parser.add_argument("--size", type=int, default=88)
    parser.add_argument("--no-palette-lock", action="store_true")
    args = parser.parse_args()

    meta = process_landmark(
        input_path=Path(args.input),
        out_dir=Path(args.out_dir),
        landmark_id=args.id,
        name=args.name,
        subtitle=args.subtitle,
        theme=args.theme,
        medium=args.medium,
        category=args.category,
        max_w=args.size,
        max_h=args.size,
        palette_lock=not args.no_palette_lock,
    )
    print(f"Imported landmark '{meta['id']}' -> {args.out_dir} (anchor={meta['anchorX']},{meta['anchorY']})")


if __name__ == "__main__":
    main()
