export function unicodeLength(text: string): number {
  return Array.from(text).length;
}

export function dictationPauseSeconds(text: string): number {
  return 3 + 2 * unicodeLength(text);
}

export interface VoiceLike {
  lang: string;
  name: string;
}

export function isChineseVoice(voice: VoiceLike): boolean {
  return (
    /^(zh|cmn)([-_]|$)/i.test(voice.lang) ||
    /中文|普通话|chinese|mandarin/i.test(voice.name)
  );
}

export function findChineseVoice<T extends VoiceLike>(
  voices: readonly T[]
): T | null {
  return voices.find(isChineseVoice) || null;
}

export function isEnglishVoice(voice: VoiceLike): boolean {
  return /^en([-_]|$)/i.test(voice.lang) || /english/i.test(voice.name);
}

export function findEnglishVoice<T extends VoiceLike>(
  voices: readonly T[]
): T | null {
  return voices.find(isEnglishVoice) || null;
}
