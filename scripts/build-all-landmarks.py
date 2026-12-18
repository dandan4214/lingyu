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

    # 严格按物理属性分配 motion（石头/悬崖/建筑/硫磺柱/巨人堤道全部为 none，绝不橡胶乱抖！）
    MOTION_PROFILES: dict[str, str] = {
        # 🌊 纯水域（17）
        "sunken-galleon-treasure": "water_bob",
        "floating-raft-village": "water_bob",
        "sea-otter-shell-raft-cove": "water_bob",
        "crystal-jellyfish-bell": "water_bob",
        "crystal-manta-school": "water_bob",
        "seahorse-seagrass-meadow": "water_bob",
        "abyssal-anglerfish-trench": "water_bob",
        "abyssal-maelstrom-vortex": "vortex_spin",
        "leviathan-coral-reef": "tree_sway",
        "kelp-forest-sanctuary": "tree_sway",
        "anemone-clownfish-city": "tree_sway",
        "abyssal-octopus-lair": "breathe",
        "giant-pearl-clam-palace": "none",
        "siren-harp-reef": "none",
        "nautilus-subsea-dome": "none",
        "hydrothermal-black-smoker": "none",
        "salt-stack-whirlpool": "none",
        # 🏖️ 滨海（17）
        "coastal-drift-bottle-post": "water_bob",
        "mangrove-stilt-houses": "tree_sway",
        "tropical-tiki-beach-bar": "tree_sway",
        "sea-turtle-lagoon": "breathe",
        "hermit-crab-shell-town": "breathe",
        # 🌿 陆地（17）
        "sakura-shrine-hill": "tree_sway",
        "giant-dandelion-meadow": "tree_sway",
        "giant-banyan-treehouse": "tree_sway",
        "bamboo-koi-courtyard": "tree_sway",
        "honeycomb-flower-estate": "tree_sway",
        "giant-pumpkin-king-patch": "breathe",
        # 🌋 岩浆（17）—— 硫磺石柱、巨人堤道、晶簇林、化石床严格 none 绝不乱抖！
        "flame-fern-primeval-forest": "tree_sway",
        "ember-crimson-maple-grove": "tree_sway",
        "fire-lotus-lava-springs": "tree_sway",
        "dragon-egg-hatchery": "breathe",
        # 其余 4 地貌（毒沼/流沙/冰海/液态星光）自然植被与漂浮生物
        "bald-cypress-knees": "tree_sway",
        "swamp-witch-cauldron-tree": "tree_sway",
        "glow-log-firefly-tunnel": "tree_sway",
        "tentacle-bog-pit": "breathe",
        "carnivorous-pitcher-grove": "breathe",
        "spider-silk-canopy-web": "breathe",
        "giant-toad-lotus-throne": "breathe",
        "giant-glow-mushroom": "breathe",
        "dragonblood-mesa": "tree_sway",
        "crescent-oasis": "tree_sway",
        "crescent-moon-cradle": "tree_sway",
        "celestial-constellation-whale": "water_bob",
        "starlight-origami-fleet": "water_bob",
        "polar-icebreaker-harbor": "water_bob",
        "glacial-whale-breach": "water_bob",
    }

    # 四大板块（纯水域/滨海/陆地/岩浆）68 套奇观逐一量身定制的 60fps 闲暇动态特效！
    IDLE_FX_ENRICH: dict[str, list[dict]] = {
        # ================= 🌊 一、纯水域（17） =================
        "sunken-galleon-treasure": [{"type": "ambient_ghosts", "dx": 0, "dy": -16, "rx": 36, "height": 28, "count": 3, "color": "#b8f6ff"}],
        "floating-raft-village": [{"type": "wandering_critters", "dx": 0, "dy": -4, "rx": 30, "ry": 8, "count": 4, "variant": "villager"}],
        "giant-pearl-clam-palace": [{"type": "pearl_shimmer", "dx": 0, "dy": -20, "r": 16}],
        "abyssal-maelstrom-vortex": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 36, "height": 24, "count": 6}],
        "leviathan-coral-reef": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 46, "height": 32, "count": 9}],
        "kelp-forest-sanctuary": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 46, "height": 36, "count": 9}],
        "crystal-jellyfish-bell": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 44, "height": 34, "count": 8, "color": "#d8c4ff"}],
        "crystal-manta-school": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 44, "height": 30, "count": 8}],
        "seahorse-seagrass-meadow": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 42, "height": 34, "count": 9}],
        "anemone-clownfish-city": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 44, "height": 34, "count": 9}],
        "abyssal-octopus-lair": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 40, "height": 32, "count": 9}],
        "abyssal-anglerfish-trench": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 38, "height": 32, "count": 8, "color": "#9ceeff"}],
        "sea-otter-shell-raft-cove": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 34, "height": 22, "count": 6}],
        "siren-harp-reef": [{"type": "harp_pluck", "dx": 4, "dy": -14, "width": 16, "height": 24}],
        "nautilus-subsea-dome": [{"type": "water_bubbles", "dx": 0, "dy": 2, "rx": 40, "height": 36, "count": 10}],
        "hydrothermal-black-smoker": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 36, "height": 34, "count": 9, "color": "#ffd296"}],
        "salt-stack-whirlpool": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 38, "height": 30, "count": 8}],

        # ================= 🏖️ 二、滨海（17） =================
        "coral-lighthouse": [{"type": "drifting_clouds", "dx": 0, "dy": -46, "span": 64, "count": 2}],
        "pirate-shipwreck-cove": [{"type": "drifting_clouds", "dx": 0, "dy": -44, "span": 68, "count": 2}],
        "harbor-wooden-crane-pier": [
            {"type": "drifting_clouds", "dx": 0, "dy": -42, "span": 68, "count": 2},
            {"type": "wandering_critters", "dx": 0, "dy": 2, "rx": 28, "ry": 8, "count": 3, "variant": "villager"},
        ],
        "cliffside-tidal-watermill": [{"type": "rotating_wheel", "dx": 14, "dy": -14, "r": 10, "variant": "waterwheel"}],
        "conch-shell-concert-hall": [{"type": "musical_notes", "dx": 0, "dy": -26, "rx": 36, "height": 34, "count": 7, "color": "#ffe890"}],
        "coastal-drift-bottle-post": [{"type": "water_bubbles", "dx": 0, "dy": 6, "rx": 32, "height": 20, "count": 6}],
        "santorini-cliff-town": [
            {"type": "wandering_critters", "dx": 0, "dy": 4, "rx": 26, "ry": 8, "count": 4, "variant": "villager"},
            {"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 36, "ry": 14, "count": 8, "variant": "sakura"},
        ],
        "moai-statue-coast": [{"type": "wandering_critters", "dx": 0, "dy": 10, "rx": 36, "ry": 6, "count": 4, "variant": "bird_walk"}],
        "sea-stack-natural-arch": [
            {"type": "wandering_critters", "dx": 0, "dy": -36, "rx": 46, "ry": 12, "count": 4, "variant": "bird_fly"},
            {"type": "rolling_wave", "dx": 0, "dy": 12, "rx": 40, "count": 5},
        ],
        "puffin-sea-cliff": [
            {"type": "wandering_critters", "dx": 0, "dy": -34, "rx": 48, "ry": 14, "count": 5, "variant": "bird_fly"},
            {"type": "rolling_wave", "dx": 0, "dy": 12, "rx": 40, "count": 5},
        ],
        "sea-turtle-lagoon": [{"type": "wandering_critters", "dx": 0, "dy": -30, "rx": 44, "ry": 12, "count": 3, "variant": "bird_fly"}],
        "whale-fall-rib-cove": [{"type": "wandering_critters", "dx": 0, "dy": -28, "rx": 44, "ry": 12, "count": 4, "variant": "bird_fly"}],
        "mangrove-stilt-houses": [
            {"type": "drifting_petals", "dx": 0, "dy": -22, "rx": 40, "ry": 16, "count": 10, "variant": "leaf"},
            {"type": "wandering_critters", "dx": 0, "dy": -34, "rx": 44, "ry": 12, "count": 3, "variant": "bird_fly"},
        ],
        "hermit-crab-shell-town": [{"type": "water_bubbles", "dx": 0, "dy": 8, "rx": 34, "height": 18, "count": 5}],
        "surf-shack-barrel-wave": [{"type": "rolling_wave", "dx": 14, "dy": 4, "rx": 36, "count": 7}],
        "coastal-salt-pan-windmill": [{"type": "rotating_wheel", "dx": -14, "dy": -26, "r": 11, "variant": "windmill"}],
        "tropical-tiki-beach-bar": [{"type": "drifting_petals", "dx": 0, "dy": -20, "rx": 34, "ry": 14, "count": 7, "variant": "leaf"}],

        # ================= 🌿 三、陆地（17） =================
        "clocktower-town-square": [
            {"type": "rotating_wheel", "dx": 0, "dy": -40, "r": 5, "variant": "clock"},
            {"type": "wandering_critters", "dx": 0, "dy": 8, "rx": 32, "ry": 8, "count": 4, "variant": "villager"},
        ],
        "terraced-rice-mill": [
            {"type": "wandering_critters", "dx": 0, "dy": -32, "rx": 48, "ry": 14, "count": 4, "variant": "bird_fly"},
            {"type": "rotating_wheel", "dx": 12, "dy": -6, "r": 6, "variant": "waterwheel"},
        ],
        "giant-pumpkin-king-patch": [{"type": "spooky_grin", "dx": 0, "dy": -16}],
        "sunflower-windmill-farm": [
            {"type": "rotating_wheel", "dx": -14, "dy": -30, "r": 12, "variant": "windmill"},
            {"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 44, "ry": 16, "count": 12, "variant": "golden_pollen"},
        ],
        "sakura-shrine-hill": [{"type": "drifting_petals", "dx": 0, "dy": -24, "rx": 42, "ry": 20, "count": 14, "variant": "sakura"}],
        "red-barn-sheep-pasture": [{"type": "wandering_critters", "dx": 4, "dy": 10, "rx": 36, "ry": 10, "count": 5, "variant": "sheep"}],
        "giant-dandelion-meadow": [{"type": "drifting_petals", "dx": 0, "dy": -34, "rx": 44, "ry": 20, "count": 16, "variant": "dandelion"}],
        "giant-banyan-treehouse": [{"type": "drifting_petals", "dx": 0, "dy": -30, "rx": 44, "ry": 20, "count": 12, "variant": "leaf"}],
        "tuscan-vineyard-winery": [{"type": "drifting_petals", "dx": 0, "dy": -16, "rx": 46, "ry": 18, "count": 11, "variant": "leaf"}],
        "bamboo-koi-courtyard": [{"type": "drifting_petals", "dx": 0, "dy": -22, "rx": 40, "ry": 18, "count": 11, "variant": "leaf"}],
        "honeycomb-flower-estate": [{"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 44, "ry": 16, "count": 14, "variant": "golden_pollen"}],
        "botanical-glass-dome": [{"type": "drifting_petals", "dx": 0, "dy": -26, "rx": 30, "ry": 16, "count": 10, "variant": "sakura"}],
        "hobbit-hill-burrows": [
            {"type": "drifting_petals", "dx": 0, "dy": -22, "rx": 42, "ry": 16, "count": 9, "variant": "leaf"},
            {"type": "wandering_critters", "dx": 0, "dy": 10, "rx": 28, "ry": 8, "count": 3, "variant": "villager"},
        ],
        "moated-drawbridge-castle": [{"type": "wandering_critters", "dx": 0, "dy": -40, "rx": 46, "ry": 12, "count": 4, "variant": "bird_fly"}],

        # ================= 🌋 四、岩浆（17） =================
        "volcanic-lizard-habitat": [{"type": "wandering_critters", "dx": 0, "dy": 6, "rx": 34, "ry": 10, "count": 4, "variant": "lizard"}],
        "geothermal-obsidian-gearworks": [{"type": "rotating_wheel", "dx": 14, "dy": -16, "r": 10, "variant": "gear"}],
        "fire-lotus-lava-springs": [{"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 40, "ry": 16, "count": 12, "variant": "golden_pollen"}],
        "dragon-egg-hatchery": [{"type": "fireflies", "dx": 0, "dy": -24, "rx": 34, "ry": 16, "count": 10, "color": "#ffbc48"}],
        "flame-fern-primeval-forest": [{"type": "drifting_petals", "dx": 0, "dy": -20, "rx": 42, "ry": 16, "count": 12, "variant": "maple"}],
        "crimson-obsidian-geode-forest": [{"type": "crystal_glint", "dx": 0, "dy": -16, "rx": 40, "ry": 16, "count": 6, "color": "#ffbe96"}],
        "volcanic-fossil-bed": [{"type": "wandering_critters", "dx": 0, "dy": 4, "rx": 36, "ry": 12, "count": 5, "variant": "bug"}],
        "ember-crimson-maple-grove": [{"type": "drifting_petals", "dx": 0, "dy": -24, "rx": 44, "ry": 20, "count": 14, "variant": "maple"}],
        "basalt-giants-causeway": [
            {"type": "lava_cascade", "dx": -6, "dy": -26, "height": 28, "width": 3},
            {"type": "lava_cascade", "dx": 10, "dy": -20, "height": 24, "width": 3},
        ],
        "magma-beetle-nest": [{"type": "wandering_critters", "dx": 0, "dy": 8, "rx": 34, "ry": 10, "count": 5, "variant": "beetle"}],

        # ================= 🏜️ 五、流沙（17） =================
        "windcatcher-farm": [{"type": "rotating_wheel", "dx": -12, "dy": -30, "r": 12, "variant": "windmill"}],
        "silk-road-caravan-inn": [{"type": "wandering_critters", "dx": 0, "dy": 14, "rx": 36, "ry": 6, "count": 3, "variant": "camel"}],
        "caravan-bazaar": [{"type": "wandering_critters", "dx": 0, "dy": 12, "rx": 34, "ry": 8, "count": 4, "variant": "villager"}],
        "sandstone-citadel": [{"type": "wandering_critters", "dx": 0, "dy": 12, "rx": 32, "ry": 8, "count": 3, "variant": "villager"}],
        "desert-aqueduct": [{"type": "waterfall_spray", "dx": 4, "dy": -14, "height": 18, "width": 3}],
        "great-pyramid": [{"type": "crystal_glint", "dx": 0, "dy": -38, "rx": 14, "ry": 8, "count": 3, "color": "#ffe896"}],
        "starlight-saltflat": [{"type": "crystal_glint", "dx": -4, "dy": -24, "rx": 18, "ry": 10, "count": 3, "color": "#ffe896"}],
        "redrock-arch": [{"type": "wandering_critters", "dx": 0, "dy": -36, "rx": 46, "ry": 12, "count": 3, "variant": "bird_fly"}],
        "danxia-yardang-arch": [{"type": "wandering_critters", "dx": 0, "dy": -34, "rx": 44, "ry": 12, "count": 3, "variant": "bird_fly"}],
        "amber-leviathan": [{"type": "wandering_critters", "dx": 0, "dy": 8, "rx": 34, "ry": 10, "count": 4, "variant": "bug"}],
        "glass-conservatory": [{"type": "drifting_petals", "dx": 0, "dy": -16, "rx": 28, "ry": 12, "count": 9, "variant": "golden_pollen"}],
        "dragonblood-mesa": [{"type": "drifting_petals", "dx": 0, "dy": -26, "rx": 34, "ry": 16, "count": 9, "variant": "leaf"}],
        "crescent-oasis": [{"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 34, "ry": 14, "count": 8, "variant": "leaf"}],
        "cactus-bloom-valley": [{"type": "drifting_petals", "dx": 0, "dy": -18, "rx": 40, "ry": 16, "count": 11, "variant": "golden_pollen"}],

        # ================= 🍄 六、毒沼（17） =================
        "giant-toad-lotus-throne": [{"type": "wandering_critters", "dx": 0, "dy": 8, "rx": 34, "ry": 10, "count": 3, "variant": "frog"}],
        "giant-glow-lotus-pavilion": [{"type": "wandering_critters", "dx": 0, "dy": 8, "rx": 34, "ry": 10, "count": 3, "variant": "frog"}],
        "beaver-log-dam": [{"type": "wandering_critters", "dx": -6, "dy": 6, "rx": 28, "ry": 8, "count": 3, "variant": "beaver"}],
        "moss-stone-golem": [{"type": "spooky_grin", "dx": -2, "dy": -32}],
        "ghost-pumpkin-scarecrow-bog": [
            {"type": "spooky_grin", "dx": 0, "dy": -18},
            {"type": "ambient_ghosts", "dx": 0, "dy": -16, "rx": 38, "height": 26, "count": 3, "color": "#d8b4ff"},
        ],
        "sunken-gator-totem-altar": [{"type": "water_bubbles", "dx": 0, "dy": 8, "rx": 34, "height": 18, "count": 7, "color": "#a8f29e"}],
        "venom-alchemy-distillery": [{"type": "rotating_wheel", "dx": 16, "dy": -18, "r": 8, "variant": "gear", "color": "#a4f692"}],
        "slime-mold-network": [{"type": "crystal_glint", "dx": 0, "dy": 2, "rx": 44, "ry": 18, "count": 6, "color": "#e4ff78"}],
        "giant-glow-mushroom": [{"type": "drifting_petals", "dx": 0, "dy": -24, "rx": 38, "ry": 16, "count": 10, "variant": "golden_pollen"}],
        "spore-lantern-bridge": [{"type": "wandering_critters", "dx": 0, "dy": 0, "rx": 30, "ry": 6, "count": 3, "variant": "villager"}],
        "bald-cypress-knees": [{"type": "drifting_petals", "dx": 0, "dy": -26, "rx": 42, "ry": 18, "count": 11, "variant": "leaf"}],
        "swamp-witch-cauldron-tree": [
            {"type": "drifting_petals", "dx": 0, "dy": -24, "rx": 36, "ry": 16, "count": 8, "variant": "leaf"},
            {"type": "ambient_ghosts", "dx": 0, "dy": -14, "rx": 34, "height": 26, "count": 2, "color": "#c8a8ff"},
        ],
        "glow-log-firefly-tunnel": [{"type": "drifting_petals", "dx": 0, "dy": -20, "rx": 38, "ry": 16, "count": 9, "variant": "leaf"}],
        "wisp-lantern-boardwalk": [{"type": "ambient_ghosts", "dx": 0, "dy": -14, "rx": 38, "height": 24, "count": 3, "color": "#a8f4ff"}],

        # ================= ❄️ 七、冰海（17） =================
        "emperor-penguin-colony": [{"type": "wandering_critters", "dx": 0, "dy": 8, "rx": 38, "ry": 10, "count": 5, "variant": "penguin"}],
        "polar-bear-glacier-den": [{"type": "wandering_critters", "dx": 0, "dy": 10, "rx": 32, "ry": 8, "count": 2, "variant": "polar_bear"}],
        "ice-fishing-camp": [
            {"type": "wandering_critters", "dx": 10, "dy": 10, "rx": 24, "ry": 6, "count": 2, "variant": "penguin"},
            {"type": "water_bubbles", "dx": 0, "dy": 10, "rx": 10, "height": 14, "count": 4, "color": "#ccf6ff"},
        ],
        "polar-research-station": [{"type": "rotating_wheel", "dx": 16, "dy": -32, "r": 7, "variant": "clock", "color": "#9ceeff"}],
        "walrus-igloo-camp": [{"type": "wandering_critters", "dx": 0, "dy": 10, "rx": 34, "ry": 8, "count": 3, "variant": "villager"}],
        "snowy-pine-village": [{"type": "wandering_critters", "dx": 0, "dy": 10, "rx": 34, "ry": 8, "count": 3, "variant": "villager"}],
        "snowman-workshop": [{"type": "wandering_critters", "dx": 0, "dy": 10, "rx": 30, "ry": 8, "count": 3, "variant": "villager"}],
        "ice-sculpture-carousel": [{"type": "crystal_glint", "dx": 0, "dy": -20, "rx": 38, "ry": 16, "count": 6, "color": "#ccf4ff"}],
        "frozen-waterfall-cliff": [{"type": "crystal_glint", "dx": 0, "dy": -16, "rx": 42, "ry": 18, "count": 6, "color": "#aeeeff"}],
        "frozen-mammoth-glacier": [{"type": "crystal_glint", "dx": 0, "dy": -16, "rx": 34, "ry": 14, "count": 5, "color": "#d8f8ff"}],
        "blue-ice-hotspring-valley": [{"type": "water_bubbles", "dx": 0, "dy": 2, "rx": 34, "height": 26, "count": 8, "color": "#ccf6ff"}],
        "frozen-bubble-lake": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 42, "height": 22, "count": 7, "color": "#dff8ff"}],

        # ================= ✨ 八、液态星光（17） =================
        "constellation-harp-arch": [
            {"type": "harp_pluck", "dx": 0, "dy": -16, "width": 18, "height": 26},
            {"type": "musical_notes", "dx": 0, "dy": -30, "rx": 36, "height": 34, "count": 6, "color": "#c8eeff"},
        ],
        "starlight-balloon-port": [
            {"type": "floating_balloon", "dx": -18, "dy": -36, "rx": 8, "ry": 9, "palette": "indigo", "phase": 0.4, "amp": 4},
            {"type": "floating_balloon", "dx": 22, "dy": -42, "rx": 7, "ry": 8, "palette": "teal", "phase": 2.1, "amp": 5},
        ],
        "comet-rail-station": [{"type": "wandering_critters", "dx": 0, "dy": -36, "rx": 52, "ry": 14, "count": 2, "variant": "shooting_star"}],
        "celestial-sundial-plaza": [
            {"type": "rotating_wheel", "dx": 0, "dy": -14, "r": 9, "variant": "clock", "color": "#ffe896"},
            {"type": "crystal_glint", "dx": 0, "dy": -12, "rx": 36, "ry": 14, "count": 4, "color": "#ffe896"},
        ],
        "crescent-star-anchor": [{"type": "crystal_glint", "dx": 0, "dy": -24, "rx": 34, "ry": 16, "count": 6, "color": "#d8f2ff"}],
        "nebula-crystal-lotus": [{"type": "crystal_glint", "dx": 0, "dy": -14, "rx": 36, "ry": 14, "count": 6, "color": "#e2c8ff"}],
        "constellation-glass-observatory": [
            {"type": "wandering_critters", "dx": 0, "dy": -36, "rx": 48, "ry": 12, "count": 2, "variant": "shooting_star"},
            {"type": "drifting_petals", "dx": 0, "dy": -20, "rx": 32, "ry": 14, "count": 8, "variant": "sakura"},
        ],
        "stardust-quill-library": [{"type": "crystal_glint", "dx": 0, "dy": -22, "rx": 36, "ry": 16, "count": 5, "color": "#ffe89a"}],
        "floating-star-citadel": [{"type": "drifting_clouds", "dx": 0, "dy": -42, "span": 68, "count": 2}],
        "crescent-moon-cradle": [{"type": "drifting_petals", "dx": 0, "dy": -26, "rx": 38, "ry": 18, "count": 10, "variant": "sakura"}],
    }

    # 按地貌兜底闲暇动效，确保 136/136 套奇观 100% 鲜活动起来！
    BIOME_FALLBACK_FX: dict[str, list[dict]] = {
        "water": [{"type": "water_bubbles", "dx": 0, "dy": 4, "rx": 36, "height": 28, "count": 7}],
        "coast": [{"type": "drifting_clouds", "dx": 0, "dy": -40, "span": 64, "count": 2}],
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
            patched["motion"] = MOTION_PROFILES.get(m["id"], "none")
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
                    if fx["type"] not in existing_types or fx["type"] == "lava_cascade":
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
