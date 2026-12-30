export type SpeechEngine = "legacy" | "kitten-nano" | "kitten-micro";
export type SpeechVoice = "bella" | "jasper" | "luna" | "bruno" | "rosie" | "hugo" | "kiki" | "leo";
export type SpeechPreferences = { speechEngine?: SpeechEngine; speechVoice?: SpeechVoice };

export const speechVoices: Record<SpeechVoice, string> = {
  bella: "Bella · warm", jasper: "Jasper · conversational", luna: "Luna · calm",
  bruno: "Bruno · deep", rosie: "Rosie · friendly", hugo: "Hugo · authoritative",
  kiki: "Kiki · lively", leo: "Leo · relaxed",
};

// The lightweight Kitten model is English-only. Don't mispronounce Arabic or
// other non-Latin text; the existing engine handles these as before.
export function neuralModel(prefs: SpeechPreferences, text: string, language?: string) {
  if (prefs.speechEngine !== "kitten-nano" && prefs.speechEngine !== "kitten-micro") return null;
  if (language && !/^en(?:-|$)/i.test(language)) return null;
  if ([...text].some(c => /\p{Letter}/u.test(c) && !/\p{Script=Latin}/u.test(c))) return null;
  return prefs.speechEngine === "kitten-nano" ? "nano-int8" : "micro";
}
