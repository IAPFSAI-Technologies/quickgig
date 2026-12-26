import { TIER_THRESHOLDS } from '@quickgig/shared';

// Tier thresholds follow the client prototype: Bronze at 10 completed shifts,
// Silver at 50, Gold at 100, each also gated on average rating.
export function computeTier({ completedShifts, averageRating }: { completedShifts: number; averageRating: number }) {
  const thresholds: { bronze: number; silver: number; gold: number } = TIER_THRESHOLDS;
  let name = 'Newcomer';
  let next: string = 'Bronze';
  let target = thresholds.bronze;
  if (completedShifts >= thresholds.gold && averageRating >= 4.8) {
    name = 'Gold'; next = 'Gold'; target = thresholds.gold;
  } else if (completedShifts >= thresholds.silver && averageRating >= 4.5) {
    name = 'Silver'; next = 'Gold'; target = thresholds.gold;
  } else if (completedShifts >= thresholds.bronze && averageRating >= 4.0) {
    name = 'Bronze'; next = 'Silver'; target = thresholds.silver;
  }
  return { name, next, target, progress: Math.min(100, Math.round((completedShifts / target) * 100)) };
}
