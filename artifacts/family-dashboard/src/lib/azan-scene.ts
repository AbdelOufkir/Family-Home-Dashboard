export const AZAN_SCENES = {
  Fajr: { arabic: "الفجر", subtitle: "The first light of dawn" },
  Dhuhr: { arabic: "الظهر", subtitle: "A pause in the light of midday" },
  Asr: { arabic: "العصر", subtitle: "The afternoon light" },
  Maghrib: { arabic: "المغرب", subtitle: "The sun has set" },
  Isha: { arabic: "العشاء", subtitle: "The stillness of night" },
} as const;

export type AzanPrayer = keyof typeof AZAN_SCENES;

export function azanScenePrayer(playing: string | null, enabled: boolean): AzanPrayer | null {
  return enabled && playing && Object.prototype.hasOwnProperty.call(AZAN_SCENES, playing)
    ? playing as AzanPrayer
    : null;
}
