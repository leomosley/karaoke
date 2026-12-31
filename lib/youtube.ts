import { z } from "zod";
import { songSchema, type Song } from "@/lib/song";

const SEARCH_URL = "https://www.youtube.com/youtubei/v1/search?prettyPrint=false";
const VIDEOS_ONLY = "EgIQAQ==";
const MAX_CANDIDATES = 20;

const runsSchema = z.object({ runs: z.array(z.object({ text: z.string() })).min(1) });

const videoRendererSchema = z
  .object({
    videoId: z.string(),
    title: runsSchema,
    ownerText: runsSchema,
    lengthText: z.object({ simpleText: z.string() }),
  })
  .transform((video) => ({
    videoId: video.videoId,
    title: joinRuns(video.title),
    channel: joinRuns(video.ownerText),
    duration: video.lengthText.simpleText,
  }))
  .pipe(songSchema);

const joinRuns = ({ runs }: z.infer<typeof runsSchema>): string =>
  runs.map((run) => run.text).join("");

const findVideoRenderers = (node: unknown): readonly unknown[] => {
  if (typeof node !== "object" || node === null) return [];
  if ("videoRenderer" in node) return [node.videoRenderer];
  return Object.values(node).flatMap(findVideoRenderers);
};

export const parseSearchResponse = (response: unknown): readonly Song[] =>
  findVideoRenderers(response).flatMap((renderer) => {
    const parsed = videoRendererSchema.safeParse(renderer);
    return parsed.success ? [parsed.data] : [];
  });

const isEmbeddable = async ({ videoId }: Song): Promise<boolean> => {
  const watchUrl = encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`);
  const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${watchUrl}`, {
    signal: AbortSignal.timeout(4000),
  }).catch(() => null);
  return response?.ok ?? false;
};

export const searchKaraoke = async (query: string): Promise<readonly Song[]> => {
  const response = await fetch(SEARCH_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      context: { client: { clientName: "WEB", clientVersion: "2.20250101.00.00", hl: "en" } },
      query: `${query} karaoke`,
      params: VIDEOS_ONLY,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`YouTube search failed with ${response.status}`);

  const candidates = parseSearchResponse(await response.json()).slice(0, MAX_CANDIDATES);
  const embeddable = await Promise.all(candidates.map(isEmbeddable));
  return candidates.filter((_, index) => embeddable[index]);
};
