#!/usr/bin/env python3
"""
灵屿 · 全 8 大地貌奇观美术库总构建脚本（136 套奇观 × 4 阶 = 544 张精绘像素图，全 8 地貌满编 17 套）
一键生成全部 8 大地貌资产与 registry.json，并自动注入历史 ID 语义别名（aliases）。
"""

from __future__ import annotations

import importlib.util
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

from craft_batch2_v2 import build_batch2_landmarks
from craft_biomes_creatures import build_creatures_biomes
from craft_biomes_fantasy import build_fantasy_biomes
from craft_biomes_nature import build_nature_biomes
from craft_desert_rest import build_desert_rest
from craft_fantasy_expand import build_fantasy_expand
from craft_nature_expand import build_nature_expand
from craft_pack_batch4_a import build_pack_batch4_a
from craft_pack_batch4_b import build_pack_batch4_b
from craft_pack_batch4_c import build_pack_batch4_c
from craft_pack_batch5_coast import build_pack_batch5_coast
from craft_pack_batch5_ice import build_pack_batch5_ice
from craft_pack_batch5_land import build_pack_batch5_land
from craft_pack_batch5_lava import build_pack_batch5_lava
from craft_pack_batch5_swamp import build_pack_batch5_swamp
from craft_pack_batch5_water import build_pack_batch5_water
from craft_pack_coast import build_pack_coast
from craft_pack_ice import build_pack_ice
from craft_pack_land_lava import build_pack_land_lava
from craft_pack_star_water import build_pack_star_water
from craft_pack_swamp import build_pack_swamp
from craft_scatter_props import build_scatter_props


def load_desert_batch1():
    spec = importlib.util.spec_from_file_location("craft_landmark_stages", ROOT / "craft-landmark-stages.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main() -> None:
    pub = Path("/Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/public/assets/landmarks")
    old_dock = pub / "desert/sand-sailboat-dock"
    if old_dock.exists():
        shutil.rmtree(old_dock)

    b1_mod = load_desert_batch1()
    desert_b1 = [
        b1_mod.craft_great_pyramid(pub / "desert/great-pyramid"),
        b1_mod.craft_crescent_oasis(pub / "desert/crescent-oasis"),
        b1_mod.craft_dragonblood_mesa(pub / "desert/dragonblood-mesa"),
    ]
    desert_b2 = build_batch2_landmarks(b1_mod.__dict__, pub)
    desert_rest = build_desert_rest(pub)
    nature_biomes = (
        build_nature_biomes(pub)
        + build_nature_expand(pub)
        + build_creatures_biomes(pub)
        + build_pack_coast(pub)
        + build_pack_land_lava(pub)
        + build_pack_star_water(pub)
    )
    fantasy_biomes = (
        build_fantasy_biomes(pub)
        + build_fantasy_expand(pub)
        + build_pack_ice(pub)
        + build_pack_swamp(pub)
    )

    batch4 = (
        build_pack_batch4_a(pub)
        + build_pack_batch4_b(pub)
        + build_pack_batch4_c(pub)
    )
    batch5 = (
        build_pack_batch5_lava(pub)
        + build_pack_batch5_coast(pub)
        + build_pack_batch5_swamp(pub)
        + build_pack_batch5_ice(pub)
        + build_pack_batch5_land(pub)
        + build_pack_batch5_water(pub)
    )

    # 严格按策划清单保留（含第五批 31 套补齐奇观，全 8 地貌统一 17 套，总计 136 套）
    KEPT_NON_SAND = {
        # 一、纯水域（17）
        "salt-stack-whirlpool",
        "leviathan-coral-reef",
        "sunken-galleon-treasure",
        "kelp-forest-sanctuary",
        "crystal-jellyfish-bell",
        "floating-raft-village",
        "giant-pearl-clam-palace",
        "abyssal-octopus-lair",
        "crystal-manta-school",
        "abyssal-anglerfish-trench",
        "sea-otter-shell-raft-cove",
        "hydrothermal-black-smoker",
        "nautilus-subsea-dome",
        "abyssal-maelstrom-vortex",
        "seahorse-seagrass-meadow",
        "siren-harp-reef",
        "anemone-clownfish-city",
        # 二、滨海（17）
        "coral-lighthouse",
        "pirate-shipwreck-cove",
        "harbor-wooden-crane-pier",
        "sea-stack-natural-arch",
        "hermit-crab-shell-town",
        "sea-turtle-lagoon",
        "coastal-salt-pan-windmill",
        "tropical-tiki-beach-bar",
        "cliffside-tidal-watermill",
        "whale-fall-rib-cove",
        "conch-shell-concert-hall",
        "coastal-drift-bottle-post",
        "santorini-cliff-town",
        "mangrove-stilt-houses",
        "surf-shack-barrel-wave",
        "puffin-sea-cliff",
        "moai-statue-coast",
        # 三、陆地（17）
        "botanical-glass-dome",
        "megalith-stonehenge-ring",
        "clocktower-town-square",
        "terraced-rice-mill",
        "sakura-shrine-hill",
        "sunflower-windmill-farm",
        "giant-banyan-treehouse",
        "giant-pumpkin-king-patch",
        "bamboo-koi-courtyard",
        "honeycomb-flower-estate",
        "tuscan-vineyard-winery",
        "hobbit-hill-burrows",
        "terracotta-excavation-pit",
        "great-wall-beacon-tower",
        "red-barn-sheep-pasture",
        "giant-dandelion-meadow",
        "moated-drawbridge-castle",
        # 四、岩浆（17，含原沙漠违例迁入的龙蝇沸腾岩浆池）
        "obsidian-forge",
        "magma-bridge-gate",
        "volcano-caldera-shrine",
        "volcanic-fossil-bed",
        "flame-fern-primeval-forest",
        "magma-beetle-nest",
        "volcanic-lizard-habitat",
        "magma-phoenix-pyre-nest",
        "geothermal-obsidian-gearworks",
        "crimson-obsidian-geode-forest",
        "fire-lotus-lava-springs",
        "ember-crimson-maple-grove",
        "desert-hotspring",
        "dragon-egg-hatchery",
        "dallol-sulfur-springs",
        "basalt-giants-causeway",
        "lava-minecart-foundry",
        # 六、毒沼（17）
        "spore-lantern-bridge",
        "giant-glow-mushroom",
        "tentacle-bog-pit",
        "carnivorous-pitcher-grove",
        "spider-silk-canopy-web",
        "swamp-witch-cauldron-tree",
        "giant-toad-lotus-throne",
        "glow-log-firefly-tunnel",
        "sunken-gator-totem-altar",
        "venom-alchemy-distillery",
        "ghost-pumpkin-scarecrow-bog",
        "giant-glow-lotus-pavilion",
        "bald-cypress-knees",
        "wisp-lantern-boardwalk",
        "moss-stone-golem",
        "slime-mold-network",
        "beaver-log-dam",
        # 七、冰海（17）
        "nordic-stave-chapel",
        "ice-sculpture-carousel",
        "walrus-igloo-camp",
        "snowy-pine-village",
        "nordic-snowglobe-village",
        "polar-icebreaker-harbor",
        "blue-ice-hotspring-valley",
        "frozen-mammoth-glacier",
        "aurora-reindeer-sleigh-post",
        "glacial-whale-breach",
        "frozen-waterfall-cliff",
        "polar-bear-glacier-den",
        "emperor-penguin-colony",
        "ice-fishing-camp",
        "polar-research-station",
        "frozen-bubble-lake",
        "snowman-workshop",
        # 八、液态星光（17）
        "starlight-astrolabe",
        "crescent-star-anchor",
        "constellation-harp-arch",
        "astral-hourglass-tower",
        "starlight-mirror-fountain",
        "dreamcatcher-star-loom",
        "crescent-moon-cradle",
        "comet-rail-station",
        "celestial-constellation-whale",
        "stardust-quill-library",
        "nebula-crystal-lotus",
        "floating-star-citadel",
        "starlight-balloon-port",
        "celestial-sundial-plaza",
        "starlight-origami-fleet",
        "stardust-music-box-stage",
        "constellation-glass-observatory",
    }

    # 历史命名漂移 ID 的语义别名映射（保持旧路径与存档兼容，同时支持图鉴/查询按语义 ID 检索）
    SEMANTIC_ALIASES: dict[str, list[str]] = {
        "starlight-saltflat": ["golden-sphinx"],
        "desert-hotspring": ["dragonfly-lava-pool"],
        "salt-stack-whirlpool": ["atlantis-poseidon-ruins"],
        "dreamcatcher-star-loom": ["starlight-ferris-wheel"],
        "crescent-star-anchor": ["suspended-crystal-palace"],
        "caravan-bazaar": ["desert-circus-tent"],
        "windcatcher-farm": ["desert-windmill-barn"],
        "monument-triad": ["star-arch-sanctum"],
        "amber-leviathan": ["desert-bone-graveyard"],
        "walrus-igloo-camp": ["aurora-igloo-village"],
        "ice-sculpture-carousel": ["polar-ice-sculpture-palace"],
        "crescent-moon-cradle": ["starlight-glow-sacred-tree"],
        "pirate-shipwreck-cove": ["stranded-turbine-steamer"],
        "sunken-gator-totem-altar": ["swamp-giant-gator-marsh"],
    }

    # 纯水域深度层级配置：沉水生态真正沉入清澈海水中折射，半沉水下半折射上半露水，船只/浮排稳浮水面
    WATER_LAYERS: dict[str, str] = {
        "anemone-clownfish-city": "submerged",
        "abyssal-anglerfish-trench": "submerged",
        "seahorse-seagrass-meadow": "submerged",
        "nautilus-subsea-dome": "submerged",
        "hydrothermal-black-smoker": "submerged",
        "leviathan-coral-reef": "submerged",
        "crystal-manta-school": "submerged",
        "crystal-jellyfish-bell": "half_submerged",
        "kelp-forest-sanctuary": "half_submerged",
        "abyssal-octopus-lair": "half_submerged",
        "salt-stack-whirlpool": "half_submerged",
        "giant-pearl-clam-palace": "surface",
        "sunken-galleon-treasure": "surface",
        "floating-raft-village": "surface",
        "sea-otter-shell-raft-cove": "surface",
        "siren-harp-reef": "surface",
        "abyssal-maelstrom-vortex": "surface",
    }

    scatter_map = build_scatter_props(pub)

    # 全 8 大地貌闲暇 60fps 动态特效增强表（花瓣/蒲公英绒毛/枫叶/落叶/花粉/浪花/气泡/小幽灵）
    # 按奇观题材自动追加到 S3/S4（去重同类 type），并确保 136/136 套全部拥有鲜活的闲暇动效！
    IDLE_FX_ENRICH: dict[str, list[dict]] = {
        # 🌸 樱花 / 花房 / 竹林 / 崖城花瀑 -> 樱粉飘花
        "sakura-shrine-hill": [{"type": "drifting_petals", "dx": 0, "dy": -24, "rx": 42, "ry": 20, "count": 14, "variant": "sakura"}],
        "botanical-glass-dome": [{"type": "drifting_petals", "dx": 0, "dy": -26, "rx": 30, "ry": 16, "count": 10, "variant": "sakura"}],
        "santorini-cliff-town": [{"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 36, "ry": 14, "count": 9, "variant": "sakura"}],
        "bamboo-koi-courtyard": [{"type": "drifting_petals", "dx": 0, "dy": -22, "rx": 40, "ry": 18, "count": 11, "variant": "leaf"}],
        # 🌼 巨型蒲公英 -> 随风飘舞的白色绒毛小伞！
        "giant-dandelion-meadow": [{"type": "drifting_petals", "dx": 0, "dy": -34, "rx": 44, "ry": 20, "count": 16, "variant": "dandelion"}],
        # 🍁 枫林 / 火焰巨蕨 -> 随风飘落红枫叶
        "ember-crimson-maple-grove": [{"type": "drifting_petals", "dx": 0, "dy": -24, "rx": 44, "ry": 20, "count": 14, "variant": "maple"}],
        "flame-fern-primeval-forest": [{"type": "drifting_petals", "dx": 0, "dy": -20, "rx": 42, "ry": 16, "count": 11, "variant": "maple"}],
        # 🍃 树屋 / 霍比特 / 红树林 / 落羽杉 / 葡萄庄园 / 龙血树 / 绿洲 / 星湾圣树 / 女巫树 / 萤火虫圣树 -> 随风落叶
        "giant-banyan-treehouse": [{"type": "drifting_petals", "dx": 0, "dy": -30, "rx": 44, "ry": 20, "count": 12, "variant": "leaf"}],
        "hobbit-hill-burrows": [{"type": "drifting_petals", "dx": 0, "dy": -22, "rx": 42, "ry": 16, "count": 10, "variant": "leaf"}],
        "mangrove-stilt-houses": [
            {"type": "drifting_petals", "dx": 0, "dy": -22, "rx": 40, "ry": 16, "count": 10, "variant": "leaf"},
            {"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 38, "count": 8},
        ],
        "bald-cypress-knees": [{"type": "drifting_petals", "dx": 0, "dy": -26, "rx": 42, "ry": 18, "count": 11, "variant": "leaf"}],
        "tuscan-vineyard-winery": [{"type": "drifting_petals", "dx": 0, "dy": -16, "rx": 46, "ry": 18, "count": 11, "variant": "leaf"}],
        "dragonblood-mesa": [{"type": "drifting_petals", "dx": 0, "dy": -26, "rx": 34, "ry": 16, "count": 9, "variant": "leaf"}],
        "crescent-oasis": [{"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 34, "ry": 14, "count": 8, "variant": "leaf"}],
        "crescent-moon-cradle": [{"type": "drifting_petals", "dx": 0, "dy": -26, "rx": 38, "ry": 18, "count": 10, "variant": "sakura"}],
        "swamp-witch-cauldron-tree": [
            {"type": "drifting_petals", "dx": 0, "dy": -24, "rx": 36, "ry": 16, "count": 8, "variant": "leaf"},
            {"type": "ambient_ghosts", "dx": 0, "dy": -14, "rx": 34, "height": 26, "count": 2, "color": "#c8a8ff"},
        ],
        "glow-log-firefly-tunnel": [{"type": "drifting_petals", "dx": 0, "dy": -20, "rx": 38, "ry": 16, "count": 9, "variant": "leaf"}],
        # 🌻 花海 / 向日葵 / 仙人掌花谷 / 佛怒红莲 -> 暖金飘浮花粉
        "honeycomb-flower-estate": [{"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 44, "ry": 16, "count": 14, "variant": "golden_pollen"}],
        "sunflower-windmill-farm": [{"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 44, "ry": 16, "count": 13, "variant": "golden_pollen"}],
        "cactus-bloom-valley": [{"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 40, "ry": 16, "count": 11, "variant": "golden_pollen"}],
        "fire-lotus-lava-springs": [{"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 40, "ry": 16, "count": 12, "variant": "golden_pollen"}],
        # 👻 幽灵帆船 / 幽灵南瓜 / 鬼火小径 -> 闲暇飘荡小幽灵
        "sunken-galleon-treasure": [
            {"type": "ambient_ghosts", "dx": 0, "dy": -16, "rx": 36, "height": 28, "count": 3, "color": "#b8f6ff"},
            {"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 38, "count": 8},
        ],
        "ghost-pumpkin-scarecrow-bog": [{"type": "ambient_ghosts", "dx": 0, "dy": -16, "rx": 38, "height": 26, "count": 3, "color": "#d8b4ff"}],
        "wisp-lantern-boardwalk": [{"type": "ambient_ghosts", "dx": 0, "dy": -14, "rx": 38, "height": 24, "count": 3, "color": "#a8f4ff"}],
        # 🫧 水下生态 -> 晶莹上升气泡 ○
        "anemone-clownfish-city": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 44, "height": 34, "count": 9}],
        "seahorse-seagrass-meadow": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 42, "height": 34, "count": 9}],
        "abyssal-anglerfish-trench": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 38, "height": 32, "count": 8, "color": "#9ceeff"}],
        "nautilus-subsea-dome": [{"type": "water_bubbles", "dx": 0, "dy": 2, "rx": 40, "height": 36, "count": 10}],
        "leviathan-coral-reef": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 46, "height": 32, "count": 10}],
        "kelp-forest-sanctuary": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 46, "height": 36, "count": 10}],
        "crystal-jellyfish-bell": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 44, "height": 34, "count": 8, "color": "#d8c4ff"}],
        "crystal-manta-school": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 44, "height": 30, "count": 8}],
        "abyssal-octopus-lair": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 40, "height": 32, "count": 9}],
        "salt-stack-whirlpool": [
            {"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 38, "height": 30, "count": 8},
            {"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 40, "count": 8},
        ],
        "giant-pearl-clam-palace": [{"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 36, "count": 8}],
        # 🌊 滨海 / 浪礁 / 漩涡 / 破冰船 -> 闲暇海浪飞沫
        "surf-shack-barrel-wave": [{"type": "ocean_spray", "dx": 6, "dy": 6, "rx": 38, "count": 12}],
        "puffin-sea-cliff": [{"type": "ocean_spray", "dx": 0, "dy": 10, "rx": 42, "count": 10}],
        "sea-stack-natural-arch": [{"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 40, "count": 10}],
        "harbor-wooden-crane-pier": [{"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 40, "count": 9}],
        "pirate-shipwreck-cove": [{"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 40, "count": 9}],
        "abyssal-maelstrom-vortex": [{"type": "ocean_spray", "dx": 0, "dy": 4, "rx": 42, "count": 12}],
        "siren-harp-reef": [{"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 36, "count": 8}],
        "sea-turtle-lagoon": [{"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 38, "count": 8}],
        "whale-fall-rib-cove": [{"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 38, "count": 8}],
        "glacial-whale-breach": [{"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 38, "count": 10}],
        "polar-icebreaker-harbor": [{"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 38, "count": 9}],
        "blue-ice-hotspring-valley": [{"type": "water_bubbles", "dx": 0, "dy": 2, "rx": 34, "height": 26, "count": 8, "color": "#ccf6ff"}],
        "frozen-bubble-lake": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 42, "height": 22, "count": 7, "color": "#dff8ff"}],
    }

    # 按地貌兜底闲暇动效，确保 136/136 套奇观 100% 鲜活动起来！
    BIOME_FALLBACK_FX: dict[str, list[dict]] = {
        "water": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 36, "height": 28, "count": 7}],
        "coast": [{"type": "ocean_spray", "dx": 0, "dy": 8, "rx": 36, "count": 8}],
        "land": [{"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 38, "ry": 14, "count": 8, "variant": "leaf"}],
        "sand": [{"type": "fireflies", "dx": 0, "dy": -14, "rx": 38, "ry": 14, "count": 8, "color": "#ffe296"}],
        "lava": [{"type": "volcanic_ash_dust", "dx": 0, "dy": -12, "rx": 36, "ry": 14, "count": 9}],
        "swamp": [{"type": "purple_spores", "dx": 0, "dy": -12, "rx": 38, "ry": 14, "count": 9}],
        "ice": [{"type": "snowfall", "dx": 0, "dy": -26, "span": 76, "count": 12}],
        "starlight": [{"type": "fireflies", "dx": 0, "dy": -18, "rx": 42, "ry": 18, "count": 10, "color": "#c8eeff"}],
    }

    raw_all = desert_b1 + desert_b2 + desert_rest + nature_biomes + fantasy_biomes + batch4 + batch5
    dedup: dict[str, dict] = {}
    for m in raw_all:
        if m["medium"] == "sand" or m["id"] in KEPT_NON_SAND:
            patched = dict(m)
            aliases = SEMANTIC_ALIASES.get(m["id"])
            if aliases:
                patched["aliases"] = aliases
            if m["medium"] == "water":
                patched["waterLayer"] = WATER_LAYERS.get(m["id"], "surface")
            # 群落/自然奇观启用安全随机偏移与 50% 镜像翻转，避免每块地皮死锁正中与单一朝向
            if not patched.get("terrainOverlay") and m["medium"] != "coast":
                if m.get("category") == "nature":
                    patched.setdefault("allowFlip", True)
                    patched.setdefault("anchorJitter", 0.08)
                else:
                    patched.setdefault("anchorJitter", 0.05)
            props = scatter_map.get(m["id"])
            if props:
                patched["scatterProps"] = props

            # 注入闲暇 60fps 动态特效到 S3 & S4（已有同类 type 则不重复堆叠）
            stages = [dict(st) for st in patched.get("stages", [])]
            extra_fx = IDLE_FX_ENRICH.get(m["id"], [])
            for idx_st in (2, 3):
                if idx_st >= len(stages):
                    continue
                cur_fx = list(stages[idx_st].get("animFx") or [])
                existing_types = {fx.get("type") for fx in cur_fx}
                for fx in extra_fx:
                    if fx["type"] not in existing_types:
                        fx_copy = dict(fx)
                        if idx_st == 2 and "count" in fx_copy:
                            fx_copy["count"] = max(2, int(round(fx_copy["count"] * 0.6)))
                        cur_fx.append(fx_copy)
                        existing_types.add(fx["type"])
                if idx_st == 3 and not cur_fx:
                    cur_fx.extend(BIOME_FALLBACK_FX.get(m["medium"], []))
                if cur_fx:
                    stages[idx_st]["animFx"] = cur_fx
            patched["stages"] = stages
            dedup[m["id"]] = patched
    all_metas = list(dedup.values())

    (pub / "registry.json").write_text(
        json.dumps({"version": 2, "landmarks": all_metas}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    counts: dict[str, int] = {}
    for m in all_metas:
        counts[m["medium"]] = counts.get(m["medium"], 0) + 1
    print(f"Built {len(all_metas)} landmarks ({len(all_metas) * 4} stage PNGs) across {len(counts)} biomes:")
    for k, v in sorted(counts.items()):
        print(f"  - {k}: {v} landmarks")


if __name__ == "__main__":
    main()
