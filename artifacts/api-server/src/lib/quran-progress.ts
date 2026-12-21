/** Pure domain rules. Persistence must enforce a unique verification per household/member/ayah
 * and a unique completion event per household/member/surah in one transaction. */
export type Scoring = Readonly<{ ayahXp: number; completionXpPerAyah: number }>;
export const defaultScoring: Scoring = { ayahXp: 10, completionXpPerAyah: 5 };
const counts = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6] as const;
export function ayahCount(surah: number): number {
  if (!Number.isInteger(surah) || surah < 1 || surah > counts.length) throw new RangeError("Invalid surah");
  return counts[surah - 1]!;
}
function checkedAyah(ayah: number, total: number): number {
  if (!Number.isInteger(ayah) || ayah < 1 || ayah > total) throw new RangeError("Invalid ayah");
  return ayah;
}
function checkedPoints(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0 || value > 10000) throw new RangeError("Invalid XP rate");
  return value;
}
export function summarizeProgress(surah: number, verified: readonly number[], target: number) {
  const total = ayahCount(surah);
  if (!Number.isInteger(target) || target < 1 || target > 286) throw new RangeError("Invalid daily target");
  const known = new Set(verified.map(a => checkedAyah(a, total)));
  const nextAyat = Array.from({ length: total }, (_, i) => i + 1).filter(a => !known.has(a)).slice(0, target);
  return { total, memorized: known.size, percent: Math.round(known.size * 100 / total), complete: known.size === total, nextAyat };
}
/** Computes the proposed award; the caller must persist progress and award atomically.
 * Completion requires an explicit full-surah recitation check, separate from individual ayat.
 * Previously memorized ayat can be imported without creating award events. */
export function verificationAward(surah: number, ayah: number, verified: readonly number[], scoring: Scoring = defaultScoring): number {
  const total = ayahCount(surah);
  checkedAyah(ayah, total);
  const rate = checkedPoints(scoring.ayahXp);
  const known = new Set(verified.map(a => checkedAyah(a, total)));
  return known.has(ayah) ? 0 : rate;
}
export function completionAward(surah: number, verified: readonly number[], alreadyAwarded: boolean, scoring: Scoring = defaultScoring): number {
  const rate = checkedPoints(scoring.completionXpPerAyah);
  const progress = summarizeProgress(surah, verified, 1);
  return progress.complete && !alreadyAwarded ? progress.total * rate : 0;
}


export type AssignmentRange = { startAyah: number; endAyah: number };

export function summarizeAssignment(surah: number, verified: readonly number[], target: number, range: AssignmentRange) {
  const progress = summarizeProgress(surah, verified, target);
  const start = checkedAyah(range.startAyah, progress.total);
  const end = checkedAyah(range.endAyah, progress.total);
  if (end < start) throw new RangeError("End ayah precedes start ayah");
  const known = new Set(verified);
  const size = end - start + 1;
  const remaining = Array.from({ length: size }, (_, i) => start + i).filter(a => !known.has(a));
  return {
    ...progress,
    startAyah: start,
    endAyah: end,
    assignmentMemorized: size - remaining.length,
    assignmentComplete: remaining.length === 0,
    nextAyat: remaining.slice(0, target),
  };
}
