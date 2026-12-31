"use client";

import { useState } from "react";
import { QueueList } from "@/components/queue-list";
import { SearchResults } from "@/components/search-results";
import { useSongSearch } from "@/hooks/use-song-search";
import type { Command, Party } from "@/lib/party";

const CROWD_PLEASERS = [
  "Mr. Brightside",
  "Bohemian Rhapsody",
  "Dancing Queen",
  "Don’t Stop Believin’",
  "I Want It That Way",
  "Valerie",
  "Pink Pony Club",
  "Sweet Caroline",
  "Wonderwall",
  "Total Eclipse of the Heart",
] as const;

export function SongPicker({
  party,
  onCommand,
}: {
  readonly party: Party;
  readonly onCommand: (command: Command) => void;
}) {
  const [query, setQuery] = useState("");
  const search = useSongSearch(query);

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="px-5 py-4">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search song or artist"
          aria-label="Search song or artist"
          maxLength={100}
          className="w-full rounded-full bg-white px-6 py-3.5 text-lg font-extrabold text-ink placeholder:text-ink/60"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        {search.status === "idle" ? (
          <>
            <QueueList queue={party.queue} onRemove={(entryId) => onCommand({ type: "remove", entryId })} />
            <h2 className="mb-3 text-lg font-extrabold">Crowd pleasers</h2>
            <ul className="flex flex-wrap gap-2.5">
              {CROWD_PLEASERS.map((title) => (
                <li key={title}>
                  <button
                    type="button"
                    onClick={() => setQuery(title)}
                    className="rounded-full bg-deep px-4 py-2.5 font-extrabold active:bg-ink"
                  >
                    {title}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <SearchResults
            search={search}
            onPick={(song) => {
              onCommand({ type: "enqueue", song });
              setQuery("");
            }}
          />
        )}
      </div>
    </section>
  );
}
