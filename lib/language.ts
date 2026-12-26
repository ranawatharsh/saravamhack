// Language helpers shared by server and browser code.

export const SUPPORTED_TTS_LANGS = [
  "en-IN",
  "hi-IN",
  "bn-IN",
  "gu-IN",
  "kn-IN",
  "ml-IN",
  "mr-IN",
  "od-IN",
  "pa-IN",
  "ta-IN",
  "te-IN",
] as const;

export const LANGUAGE_LABELS: Record<string, string> = {
  "en-IN": "English",
  "hi-IN": "Hindi",
  "bn-IN": "Bengali",
  "gu-IN": "Gujarati",
  "kn-IN": "Kannada",
  "ml-IN": "Malayalam",
  "mr-IN": "Marathi",
  "od-IN": "Odia",
  "pa-IN": "Punjabi",
  "ta-IN": "Tamil",
  "te-IN": "Telugu",
};

/** Languages supported by the Mayura translation model. */
export const MAYURA_LANGS = new Set([
  "en-IN",
  "hi-IN",
  "bn-IN",
  "gu-IN",
  "kn-IN",
  "ml-IN",
  "mr-IN",
  "od-IN",
  "pa-IN",
  "ta-IN",
  "te-IN",
]);

const SCRIPT_TESTS: Array<[RegExp, string]> = [
  [/[\u0900-\u097F]/, "hi-IN"], // Devanagari (Hindi, Marathi)
  [/[\u0980-\u09FF]/, "bn-IN"], // Bengali
  [/[\u0A00-\u0A7F]/, "pa-IN"], // Gurmukhi
  [/[\u0A80-\u0AFF]/, "gu-IN"], // Gujarati
  [/[\u0B00-\u0B7F]/, "od-IN"], // Odia
  [/[\u0B80-\u0BFF]/, "ta-IN"], // Tamil
  [/[\u0C00-\u0C7F]/, "te-IN"], // Telugu
  [/[\u0C80-\u0CFF]/, "kn-IN"], // Kannada
  [/[\u0D00-\u0D7F]/, "ml-IN"], // Malayalam
];

/** Best-effort script based language detection for text typed or generated. */
export function detectLanguageFromText(text: string): string {
  for (const [re, code] of SCRIPT_TESTS) {
    if (re.test(text)) return code;
  }
  return "en-IN";
}

/** Map any BCP-47-ish code returned by STT to a language Bulbul can speak. */
export function normalizeSpeechLang(code: string | undefined | null): string {
  if (!code) return "en-IN";
  const lower = code.toLowerCase();
  if (lower.startsWith("en")) return "en-IN";
  if (lower.startsWith("hi")) return "hi-IN";
  if (lower.startsWith("bn")) return "bn-IN";
  if (lower.startsWith("gu")) return "gu-IN";
  if (lower.startsWith("kn")) return "kn-IN";
  if (lower.startsWith("ml")) return "ml-IN";
  if (lower.startsWith("mr")) return "mr-IN";
  if (lower.startsWith("od") || lower.startsWith("or")) return "od-IN";
  if (lower.startsWith("pa")) return "pa-IN";
  if (lower.startsWith("ta")) return "ta-IN";
  if (lower.startsWith("te")) return "te-IN";
  return "en-IN";
}

/** True when the text contains a non-Latin Indic script. */
export function hasIndicScript(text: string): boolean {
  for (const [re] of SCRIPT_TESTS) {
    if (re.test(text)) return true;
  }
  return false;
}

export function languageLabel(code: string | undefined): string {
  if (!code) return "";
  return LANGUAGE_LABELS[normalizeSpeechLang(code)] ?? code;
}
