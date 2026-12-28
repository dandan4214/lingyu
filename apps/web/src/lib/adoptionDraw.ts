import type { MediumType } from '@lingyu/engine';

export interface AdoptionDraw {
  roundId: string;
  refreshed: boolean;
  /** Saved with the round so another session can replay the same three picks. */
  basis?: {
    planetSeed: string;
    planetNumber: number;
    seenMedia: MediumType[];
  };
}
