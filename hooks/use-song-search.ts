"use client";

import { useEffect, useState } from "react";
import { songsSchema, type Song } from "@/lib/song";

const DEBOUNCE_MS = 350;
const MIN_QUERY_LENGTH = 2;

export type SongSearch =
  | { readonly status: "idle" | "loading" | "failed" }
  | { readonly status: "ready"; readonly songs: readonly Song[] };

const fetchSongs = async (query: string, signal: AbortSignal): Promise<readonly Song[]> => {
  const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal });
  if (!response.ok) throw new Error(`Search failed with ${response.status}`);
  return songsSchema.parse(await response.json());
};

export function useSongSearch(rawQuery: string): SongSearch {
  const query = rawQuery.trim();
  const [search, setSearch] = useState<SongSearch>({ status: "idle" });

  useEffect(() => {
    if (query.length < MIN_QUERY_LENGTH) return setSearch({ status: "idle" });

    const controller = new AbortController();
    setSearch({ status: "loading" });
    const timer = setTimeout(() => {
      fetchSongs(query, controller.signal)
        .then((songs) => setSearch({ status: "ready", songs }))
        .catch(() => {
          if (!controller.signal.aborted) setSearch({ status: "failed" });
        });
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return search;
}
