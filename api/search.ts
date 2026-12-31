import { z } from "zod";
import { searchKaraoke } from "../lib/youtube.js";

const querySchema = z.string().trim().min(2).max(100);

export async function GET(request: Request): Promise<Response> {
  const query = querySchema.safeParse(new URL(request.url).searchParams.get("q"));
  if (!query.success) {
    return Response.json({ error: "Search needs 2 to 100 characters" }, { status: 400 });
  }

  const songs = await searchKaraoke(query.data).catch(() => null);
  if (songs === null) {
    return Response.json({ error: "Song search is unavailable" }, { status: 502 });
  }

  const cacheControl = songs.length > 0 ? "public, s-maxage=86400" : "no-store";
  return Response.json(songs, { headers: { "cache-control": cacheControl } });
}
