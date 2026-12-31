import type { SongSearch } from "@/hooks/use-song-search";
import { thumbnailUrl, type Song } from "@/lib/song";

export function SearchResults({
  search,
  onPick,
}: {
  readonly search: SongSearch;
  readonly onPick: (song: Song) => void;
}) {
  if (search.status === "failed") {
    return <p role="alert">Search isn’t working right now. Try again in a moment.</p>;
  }
  if (search.status !== "ready") return <p role="status">Searching…</p>;
  if (search.songs.length === 0) return <p>No playable karaoke versions found. Try another title.</p>;

  return (
    <ul>
      {search.songs.map((song) => (
        <li key={song.videoId}>
          <button
            type="button"
            onClick={() => onPick(song)}
            className="flex w-full items-center gap-4 rounded-xl py-2 text-left active:bg-deep"
          >
            <img
              src={thumbnailUrl(song.videoId)}
              alt=""
              loading="lazy"
              className="aspect-video w-28 shrink-0 rounded-lg bg-deep object-cover"
            />
            <span className="min-w-0">
              <span className="line-clamp-2 font-extrabold leading-snug">{song.title}</span>
              <span className="block truncate text-sm">
                {song.channel}, {song.duration}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
