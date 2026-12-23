/** Gmail polling frequency, not an LLM call frequency. Processed messages remain deduplicated. */
export function homeworkPollMinutes(value: string | undefined): number {
  const minutes = Number(value);
  return Number.isFinite(minutes) && minutes >= 15 && minutes <= 1440
    ? minutes
    : 60;
}
