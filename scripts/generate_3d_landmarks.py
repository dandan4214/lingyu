#!/usr/bin/env python3
"""
灵屿 · 2.5D 像素奇观 → 真 3D GLB 模型批量生成脚本（免费开源 HuggingFace Spaces 路线）
支持自动探测并回退多个免费开源图生 3D Space：
  1. JeffreyXiang/TRELLIS（微软开源，质感最佳）
  2. tencent/Hunyuan3D-2（腾讯开源，几何规整）
  3. stabilityai/TripoSR（极速轻量，稳定保底）

用法：
  python3 scripts/generate_3d_landmarks.py --ids sea-stack-natural-arch,giant-pearl-clam-palace,great-pyramid,sunflower-windmill-farm
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
import tempfile
from pathlib import Path
from PIL import Image

REPO_ROOT = Path("/Users/zhl/.gemini/antigravity/scratch/lingyu")
PUB_ROOT = REPO_ROOT / "apps/web/public"
REG_PATH = PUB_ROOT / "assets/landmarks/registry.json"
OUT_DIR = PUB_ROOT / "assets/landmarks-3d"

DEFAULT_PILOT_IDS = [
    "sea-stack-natural-arch",    # 滨海：海蚀象鼻天然石拱（礁石滩）
    "giant-pearl-clam-palace",   # 水域：深海巨贝珍珠宫
    "great-pyramid",             # 沙原：胡夫黄金金字塔
    "sunflower-windmill-farm",   # 陆地：向日葵风车谷仓
]


def prepare_input_png(src_png: Path, dst_png: Path, size: int = 512) -> None:
    """将小尺寸像素 S4 PNG 以最近邻放大并居中铺在 512×512 透明/留白画布上，避免 AI 裁切边缘"""
    im = Image.open(src_png).convert("RGBA")
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    max_side = max(im.width, im.height, 1)
    target = int(size * 0.82)
    scale = max(1, target // max_side)
    # 先最近邻整数倍放大保留像素块质感，再适配目标尺寸
    up = im.resize((im.width * scale, im.height * scale), Image.Resampling.NEAREST)
    if max(up.width, up.height) > target:
        ratio = target / max(up.width, up.height)
        up = up.resize((max(1, int(up.width * ratio)), max(1, int(up.height * ratio))), Image.Resampling.NEAREST)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.alpha_composite(up, ((size - up.width) // 2, (size - up.height) // 2))
    canvas.save(dst_png)


def extract_glb_path(res: object) -> Path | None:
    """递归从 gradio_client 返回结构中提取 .glb 文件路径"""
    if isinstance(res, str) and res.lower().endswith(".glb") and Path(res).exists():
        return Path(res)
    if isinstance(res, dict):
        for v in res.values():
            p = extract_glb_path(v)
            if p:
                return p
    if isinstance(res, (list, tuple)):
        for item in res:
            p = extract_glb_path(item)
            if p:
                return p
    return None


def try_trellis(input_png: Path) -> Path | None:
    from gradio_client import Client, handle_file

    print("  [TRELLIS.2] Connecting to microsoft/TRELLIS.2 ...")
    client = Client("microsoft/TRELLIS.2", httpx_kwargs={"timeout": 120})
    try:
        client.predict(api_name="/start_session")
    except Exception:
        pass
    proc = client.predict(input=handle_file(str(input_png)), api_name="/preprocess_image")
    proc_path = proc.get("path") if isinstance(proc, dict) else (proc if isinstance(proc, str) else None)
    img_arg = handle_file(proc_path) if (proc_path and Path(proc_path).exists()) else handle_file(str(input_png))
    res = client.predict(
        image=img_arg,
        seed=42,
        resolution="512",
        ss_guidance_strength=7.5,
        ss_guidance_rescale=0.7,
        ss_sampling_steps=12,
        ss_rescale_t=5.0,
        shape_slat_guidance_strength=7.5,
        shape_slat_guidance_rescale=0.5,
        shape_slat_sampling_steps=12,
        shape_slat_rescale_t=3.0,
        tex_slat_guidance_strength=1.0,
        tex_slat_guidance_rescale=0.0,
        tex_slat_sampling_steps=12,
        tex_slat_rescale_t=3.0,
        decimation_target=100000,
        texture_size=1024,
        api_name="/generate_glb",
    )
    return extract_glb_path(res)


def try_hunyuan3d(input_png: Path) -> Path | None:
    from gradio_client import Client, handle_file

    print("  [Hunyuan3D-2.1] Connecting to tencent/Hunyuan3D-2.1 ...")
    client = Client("tencent/Hunyuan3D-2.1", httpx_kwargs={"timeout": 120})
    res = client.predict(
        image=handle_file(str(input_png)),
        mv_image_front=None,
        mv_image_back=None,
        mv_image_left=None,
        mv_image_right=None,
        steps=20,
        guidance_scale=5.0,
        seed=42,
        octree_resolution=128,
        check_box_rembg=False,
        num_chunks=8000,
        randomize_seed=False,
        api_name="/generation_all",
    )
    return extract_glb_path(res)


def try_triposr(input_png: Path) -> Path | None:
    from gradio_client import Client, handle_file

    print("  [TripoSR] Connecting to stabilityai/TripoSR ...")
    client = Client("stabilityai/TripoSR")
    proc = client.predict(
        input_image=handle_file(str(input_png)),
        do_remove_background=False,
        foreground_ratio=0.85,
        api_name="/preprocess",
    )
    res = client.predict(
        image=handle_file(proc) if isinstance(proc, str) and Path(proc).exists() else handle_file(str(input_png)),
        mc_resolution=128,
        api_name="/generate",
    )
    return extract_glb_path(res)


def update_manifest() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    glbs = sorted(p.stem for p in OUT_DIR.glob("*.glb"))
    manifest = {
        "version": 1,
        "models": {lid: f"/assets/landmarks-3d/{lid}.glb" for lid in glbs},
    }
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Updated manifest.json with {len(glbs)} 3D GLB models.")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--ids", type=str, default=",".join(DEFAULT_PILOT_IDS))
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    reg = json.loads(REG_PATH.read_text(encoding="utf-8"))
    by_id = {lm["id"]: lm for lm in reg["landmarks"]}
    target_ids = [s.strip() for s in args.ids.split(",") if s.strip()]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    succeeded = 0

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        for lid in target_ids:
            lm = by_id.get(lid)
            if not lm:
                print(f"[SKIP] Unknown landmark id: {lid}")
                continue
            dst_glb = OUT_DIR / f"{lid}.glb"
            if dst_glb.exists() and not args.force:
                print(f"[CACHED] {lid} -> {dst_glb}")
                succeeded += 1
                continue

            src_png = PUB_ROOT / lm["stages"][3]["src"].lstrip("/")
            prep_png = tmp_dir / f"{lid}_512.png"
            prepare_input_png(src_png, prep_png, 512)
            print(f"\n=== Generating 3D GLB for [{lm['medium']}/{lid}] {lm['name']} ===")

            glb_out: Path | None = None
            for name, fn in [("TRELLIS.2", try_trellis)]:
                try:
                    glb_out = fn(prep_png)
                    if glb_out and glb_out.exists():
                        print(f"  [OK] {name} produced {glb_out} ({glb_out.stat().st_size // 1024} KB)")
                        break
                except Exception as exc:
                    print(f"  [WARN] {name} failed: {exc}")

            if glb_out and glb_out.exists():
                shutil.copy2(glb_out, dst_glb)
                succeeded += 1
            else:
                print(f"  [FAIL] All free Spaces failed for {lid}")

    update_manifest()
    print(f"\nDone: {succeeded}/{len(target_ids)} models ready in {OUT_DIR}")
    return 0 if succeeded > 0 else 1


if __name__ == "__main__":
    sys.exit(main())
