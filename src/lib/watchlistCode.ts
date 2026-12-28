import * as v from "valibot";

/**
 * Watchlist codes: the whole watchlist as one string that can be pasted
 * anywhere, e.g. `aniwari1.eNpr...`. The part after the version is compressed
 * JSON in URL-safe Base64, so it contains no spaces, quotes or line breaks. The
 * zlib format has a checksum, which reveals codes that are not complete.
 */

const PREFIX = "aniwari";
const VERSION = 1;

/** Codes can come from other people, so their content is limited. */
const MAX_JSON_BYTES = 10 * 1024 * 1024;
const MAX_EPISODE = 5000;

export interface WatchlistEntry {
  malId: number;
  title: string;
  imageUrl: string;
  visibility?: "visible" | "hidden";
  titleVariants?: Record<string, string>;
  /** Ids of the watched episodes. */
  watched: number[];
  mappingType: "batch" | "single";
  searchString?: string;
  episodeCountOverride?: number;
  preferredTitleType?: string;
  customTitle?: string;
}

/** Writes sorted numbers as ranges, e.g. `1-12,14`. */
export const toRanges = (numbers: number[]): string => {
  const ranges: [number, number][] = [];
  for (const n of [...new Set(numbers)].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && n === last[1] + 1) last[1] = n;
    else ranges.push([n, n]);
  }
  return ranges.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(",");
};

export const fromRanges = (ranges: string): number[] => {
  const numbers = new Set<number>();
  for (const range of ranges.split(",").filter(Boolean)) {
    const [from, to = from] = range.split("-").map(Number);
    for (let n = from; n <= Math.min(to, MAX_EPISODE); n++) numbers.add(n);
  }
  return [...numbers];
};

// short keys and left out defaults keep the code short
const entrySchema = v.object({
  /** MAL id */
  i: v.pipe(v.number(), v.integer(), v.minValue(1)),
  /** title, which also names the vault folder */
  t: v.pipe(v.string(), v.minLength(1)),
  /** image; anything but a web address is dropped */
  u: v.pipe(
    v.optional(v.string(), ""),
    v.transform((url) => (url.startsWith("https://") ? url : "")),
  ),
  /** watched episodes */
  w: v.optional(v.pipe(v.string(), v.regex(/^\d+(-\d+)?(,\d+(-\d+)?)*$/))),
  /** title variants */
  v: v.optional(v.record(v.string(), v.string())),
  /** hidden (1) or shown (0) by the user */
  h: v.optional(v.picklist([0, 1])),
  /** batch mode */
  b: v.optional(v.literal(1)),
  /** search string */
  s: v.optional(v.string()),
  /** episode count override */
  c: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  /** preferred title type */
  p: v.optional(v.string()),
  /** custom title */
  n: v.optional(v.string()),
});
const payloadSchema = v.array(entrySchema);

const pack = (entry: WatchlistEntry): v.InferInput<typeof entrySchema> => ({
  i: entry.malId,
  t: entry.title,
  u: entry.imageUrl || undefined,
  w: toRanges(entry.watched) || undefined,
  v: entry.titleVariants,
  h: entry.visibility && (entry.visibility === "hidden" ? 1 : 0),
  b: entry.mappingType === "batch" ? 1 : undefined,
  s: entry.searchString,
  c: entry.episodeCountOverride,
  p: entry.preferredTitleType,
  n: entry.customTitle,
});

const unpack = (e: v.InferOutput<typeof entrySchema>): WatchlistEntry => ({
  malId: e.i,
  title: e.t,
  imageUrl: e.u,
  visibility: e.h === undefined ? undefined : e.h ? "hidden" : "visible",
  titleVariants: e.v,
  watched: fromRanges(e.w ?? ""),
  mappingType: e.b === 1 ? "batch" : "single",
  searchString: e.s,
  episodeCountOverride: e.c,
  preferredTitleType: e.p,
  customTitle: e.n,
});

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
};

const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(
    atob(text.replaceAll("-", "+").replaceAll("_", "/")),
    (char) => char.charCodeAt(0),
  );

/** Reads a stream to its end, giving up once it gets too long. */
const readAll = async (
  stream: ReadableStream<Uint8Array>,
  maxBytes = Infinity,
): Promise<Uint8Array<ArrayBuffer>> => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("The watchlist is too large.");
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
};

export const encodeWatchlist = async (
  entries: WatchlistEntry[],
): Promise<string> => {
  const json = new Blob([JSON.stringify(entries.map(pack))]);
  const compressed = await readAll(
    json.stream().pipeThrough(new CompressionStream("deflate")),
  );
  return `${PREFIX}${VERSION}.${toBase64Url(compressed)}`;
};

/** Throws an error that can be shown to the user if the code is not usable. */
export const decodeWatchlist = async (
  code: string,
): Promise<WatchlistEntry[]> => {
  // chats and mail clients may break a long line
  const match = /^aniwari(\d+)\.([\w-]+)$/.exec(code.replace(/\s/g, ""));
  if (!match) {
    throw new Error("This is not an Aniwari watchlist code.");
  }
  if (Number(match[1]) !== VERSION) {
    throw new Error("This code was made by a newer version of Aniwari.");
  }

  let payload: unknown;
  try {
    const json = await readAll(
      new Blob([fromBase64Url(match[2])])
        .stream()
        .pipeThrough(new DecompressionStream("deflate")),
      MAX_JSON_BYTES,
    );
    payload = JSON.parse(new TextDecoder().decode(json));
  } catch (e) {
    throw new Error("The code is damaged or not complete.", { cause: e });
  }

  const result = v.safeParse(payloadSchema, payload);
  if (!result.success) {
    throw new Error("The code contains data that cannot be read.");
  }
  return result.output.map(unpack);
};
