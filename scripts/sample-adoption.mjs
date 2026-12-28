import { ALL_PLANET_MEDIA, createRng, generateAdoptionCandidates, hashString } from '../packages/engine/src/index.ts';

const rounds = Number(process.argv[2] ?? 8000);
if (!Number.isInteger(rounds) || rounds <= 0) throw new Error('请输入正整数轮数');
const rng = createRng(0x134192b);
const hex = (digits) => Math.floor(rng() * 16 ** digits).toString(16).padStart(digits, '0');
const inputs = Array.from({ length: rounds }, () => ({
  base: `LY-2026-${hex(4).toUpperCase()}`,
  roundId: hex(8) + hex(8),
}));

const sum = (keys, counts) => {
  for (const key of keys) counts[key] = (counts[key] ?? 0) + 1;
};

function sample(label, { demo = false, planetNumber = 1, seen = [] } = {}) {
  const groups = {};
  const seenCounts = seen.reduce((counts, medium) => {
    counts[medium] = (counts[medium] ?? 0) + 1;
    return counts;
  }, {});
  for (const { base, roundId } of inputs) {
    const seed = demo ? 'LY-2026-A7' : base;
    const basis = `LY-${hashString(seed).toString(36)}-R${roundId}`;
    const preferred = [...ALL_PLANET_MEDIA].sort((a, b) =>
      (seenCounts[a] ?? 0) - (seenCounts[b] ?? 0) ||
      hashString(`ADOPT_MEDIA:${basis}:${planetNumber}:${a}`) - hashString(`ADOPT_MEDIA:${basis}:${planetNumber}:${b}`),
    ).slice(0, 3);
    const boost = (!seen.length || preferred.includes('land') || preferred.includes('starlight')) && hashString(`ADOPT_BALANCED_MIX:${basis}:${planetNumber}`) % 100 < 30;
    const keys = ['all', boost ? 'boost-search' : 'ordinary-search'];
    const candidates = generateAdoptionCandidates(seed, planetNumber, seen, roundId);
    const traits = candidates.map(({ planet }) => {
      const { id, primaryMedium, secondaryMedium } = planet.archetype;
      const landStarlight = ['land_x_starlight', 'starlight_x_land'].includes(id);
      const landTiles = planet.tiles.filter((tile) => tile.medium === 'land').length;
      return [
        `shape:${planet.shape}`, `ring:${planet.ring}`, `primary:${primaryMedium}`,
        `pair:${id}`, primaryMedium === secondaryMedium ? 'pair:pure' : 'pair:mixed',
        ...(landStarlight ? ['land-starlight'] : []),
        ...(landStarlight && landTiles >= 13 && landTiles <= 17 ? ['land-starlight-balanced'] : []),
        ...(planet.ring === 'none' ? [] : ['ring:any']),
        ...(seen.length && !seen.includes(primaryMedium) ? ['primary:unseen'] : []),
      ];
    });
    for (const key of keys) {
      const group = groups[key] ??= { rounds: 0, cards: 0, perCard: {}, atLeastOne: {} };
      group.rounds++;
      group.cards += candidates.length;
      sum(traits.flat(), group.perCard);
      sum(new Set(traits.flat()), group.atLeastOne);
    }
  }
  return { label, groups };
}

console.log(JSON.stringify([
  sample('real-new'),
  sample('demo-new', { demo: true }),
  sample('real-history-land-starlight', {
    planetNumber: 2,
    seen: [...Array(18).fill('land'), ...Array(12).fill('starlight')],
  }),
  sample('real-history-water-sand', {
    planetNumber: 2,
    seen: [...Array(18).fill('water'), ...Array(12).fill('sand')],
  }),
], null, 2));
