import { generatePlanet, type MediumType, type PlanetTheme } from '@lingyu/engine';
import type { ArchivedPlanetRecord } from '../server/store.ts';

export function getArchivedThemeOverride(record: ArchivedPlanetRecord): PlanetTheme | 'auto' {
  if (record.themeOverride !== undefined) return record.themeOverride;
  if (record.isMemoryPlanet) return 'auto';
  if (record.isDemoSample) return record.theme;

  // Older archives saved the displayed theme, even when no override was used.
  const automatic = generatePlanet(record.planetSeed);
  if (automatic.theme !== record.theme) return record.theme;
  const explicit = generatePlanet(record.planetSeed, { themeOverride: record.theme });
  const recordedCounts = record.mediumCounts ?? {};
  const matches = (planet: typeof automatic) => {
    const counts: Partial<Record<MediumType, number>> = {};
    for (const tile of record.tiles) {
      const medium = planet.tiles[tile.tileIndex]?.medium;
      if (tile.lit && medium) counts[medium] = (counts[medium] ?? 0) + 1;
    }
    return Object.keys({ ...counts, ...recordedCounts }).every((key) => {
      const medium = key as MediumType;
      return (counts[medium] ?? 0) === (recordedCounts[medium] ?? 0);
    });
  };

  const explicitMatches = matches(explicit);
  const automaticMatches = matches(automatic);
  if (explicitMatches !== automaticMatches) return automaticMatches ? 'auto' : record.theme;
  // Modern adoption seeds always started in automatic mode. Keep the legacy
  // explicit interpretation for ambiguous archives without that provenance.
  return /-R[0-9a-f]{16}-P\d+C[123](?:X\d+)?$/i.test(record.planetSeed) ? 'auto' : record.theme;
}

export function generateArchivedPlanet(record: ArchivedPlanetRecord) {
  const themeOverride = getArchivedThemeOverride(record);
  return generatePlanet(record.planetSeed, themeOverride === 'auto' ? {} : { themeOverride });
}
