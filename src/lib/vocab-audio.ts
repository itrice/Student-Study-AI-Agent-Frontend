export interface VocabAudioManifest {
  version: number;
  zh: Record<string, string>;
  en: Record<string, string>;
}

let manifestPromise: Promise<VocabAudioManifest> | null = null;

function parseManifest(value: unknown): VocabAudioManifest {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid vocabulary audio manifest");
  }
  const source = value as { version?: unknown; zh?: unknown; en?: unknown };
  if (
    typeof source.version !== "number" ||
    !source.zh ||
    typeof source.zh !== "object" ||
    !source.en ||
    typeof source.en !== "object"
  ) {
    throw new Error("Invalid vocabulary audio manifest");
  }
  const zh: Record<string, string> = {};
  for (const [term, hash] of Object.entries(source.zh)) {
    if (typeof hash === "string" && hash) zh[term] = hash;
  }
  const en: Record<string, string> = {};
  for (const [term, hash] of Object.entries(source.en)) {
    if (typeof hash === "string" && hash) en[term] = hash;
  }
  return { version: source.version, zh, en };
}

export function loadVocabAudioManifest(
  fetcher: typeof fetch = fetch
): Promise<VocabAudioManifest> {
  if (!manifestPromise) {
    manifestPromise = fetcher("/vocab-audio/manifest.json", {
      cache: "no-cache"
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Vocabulary audio manifest unavailable");
        }
        return response.json();
      })
      .then(parseManifest)
      .catch((error) => {
        manifestPromise = null;
        throw error;
      });
  }
  return manifestPromise;
}

export function chineseAudioHash(
  manifest: VocabAudioManifest,
  term: string
): string | null {
  return manifest.zh[term.trim()] || null;
}

export function chineseAudioUrl(hash: string): string {
  return `/vocab-audio/zh/${encodeURIComponent(hash)}.mp3`;
}

export function englishAudioHash(
  manifest: VocabAudioManifest,
  term: string
): string | null {
  return manifest.en[term.trim().toLowerCase()] || null;
}

export function englishAudioUrl(hash: string): string {
  return `/vocab-audio/en/${encodeURIComponent(hash)}.mp3`;
}

export function resetVocabAudioManifestCache(): void {
  manifestPromise = null;
}
