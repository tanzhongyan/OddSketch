/** Number of Quick, Draw! drawings sampled per class for stage d recognition filtering. */
export const RECOGNISED_SAMPLE_SIZE = 5_000;

const QUICKDRAW_BASE_URL = "https://storage.googleapis.com/quickdraw_dataset/full/simplified";

/** Converts a contract label (e.g. `flying_saucer`) to the Quick, Draw! NDJSON filename stem. */
export function quickDrawDatasetName(label: string): string {
  return label.replace(/_/g, " ");
}

/**
 * Computes the recognised share (0..1) from an iterable of Quick, Draw! NDJSON lines,
 * reading at most `limit` valid JSON lines.
 */
export function recognisedRateFromLines(
  lines: Iterable<string>,
  limit: number = RECOGNISED_SAMPLE_SIZE,
): number {
  let total = 0;
  let recognised = 0;

  for (const raw of lines) {
    if (total >= limit) break;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    let parsed: { recognized?: unknown };
    try {
      parsed = JSON.parse(trimmed) as { recognized?: unknown };
    } catch {
      continue;
    }
    if (typeof parsed.recognized !== "boolean") continue;
    total += 1;
    if (parsed.recognized) recognised += 1;
  }

  return total === 0 ? 0 : Number((recognised / total).toFixed(4));
}

async function streamClassRecognisedRate(
  label: string,
  sampleSize: number,
  fetcher: typeof fetch,
): Promise<number> {
  const file = encodeURIComponent(`${quickDrawDatasetName(label)}.ndjson`);
  const response = await fetcher(`${QUICKDRAW_BASE_URL}/${file}`);
  if (!response.ok || !response.body) {
    throw new Error(`Failed to fetch Quick, Draw! NDJSON for "${label}" (${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let total = 0;
  let recognised = 0;

  try {
    while (total < sampleSize) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIdx = buffer.indexOf("\n");
      while (newlineIdx !== -1 && total < sampleSize) {
        const line = buffer.slice(0, newlineIdx).trim();
        buffer = buffer.slice(newlineIdx + 1);
        if (line) {
          try {
            const parsed = JSON.parse(line) as { recognized?: unknown };
            if (typeof parsed.recognized === "boolean") {
              total += 1;
              if (parsed.recognized) recognised += 1;
            }
          } catch {
            // Skip malformed NDJSON lines.
          }
        }
        newlineIdx = buffer.indexOf("\n");
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }

  return total === 0 ? 0 : Number((recognised / total).toFixed(4));
}

/**
 * Streams the Quick, Draw! `recognized` flag for up to `sampleSize` drawings per class.
 */
export async function recognisedRates(
  classes: readonly string[],
  options?: { sampleSize?: number; fetcher?: typeof fetch },
): Promise<Record<string, number>> {
  const sampleSize = options?.sampleSize ?? RECOGNISED_SAMPLE_SIZE;
  const fetcher = options?.fetcher ?? fetch;
  const rates: Record<string, number> = {};

  for (const label of classes) {
    rates[label] = await streamClassRecognisedRate(label, sampleSize, fetcher);
  }

  return rates;
}
