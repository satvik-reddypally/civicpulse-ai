export interface Language {
  name: string;
  native: string;
  /** BCP-47 tag used for speech recognition and speech synthesis. */
  tag: string;
}

export const LANGUAGES: Language[] = [
  { name: 'English', native: 'English', tag: 'en-IN' },
  { name: 'Hindi', native: 'हिन्दी', tag: 'hi-IN' },
  { name: 'Gujarati', native: 'ગુજરાતી', tag: 'gu-IN' },
  { name: 'Telugu', native: 'తెలుగు', tag: 'te-IN' },
  { name: 'Tamil', native: 'தமிழ்', tag: 'ta-IN' },
  { name: 'Marathi', native: 'मराठी', tag: 'mr-IN' },
  { name: 'Kannada', native: 'ಕನ್ನಡ', tag: 'kn-IN' },
  { name: 'Bengali', native: 'বাংলা', tag: 'bn-IN' },
  { name: 'Malayalam', native: 'മലയാളം', tag: 'ml-IN' },
];

export const LANGUAGE_NAMES = LANGUAGES.map((l) => l.name);

export function languageTag(name: string | undefined): string {
  return LANGUAGES.find((l) => l.name === name)?.tag ?? 'en-IN';
}
