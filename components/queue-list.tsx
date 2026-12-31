import type { QueueEntry } from "@/lib/party";

export function QueueList({
  queue,
  onRemove,
}: {
  readonly queue: readonly QueueEntry[];
  readonly onRemove: (entryId: string) => void;
}) {
  if (queue.length === 0) return null;

  return (
    <>
      <h2 className="mb-1 text-lg font-extrabold">Up next</h2>
      <ol className="mb-7 divide-y divide-white/25">
        {queue.map((entry) => (
          <li key={entry.id} className="flex items-center gap-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate font-extrabold">{entry.song.title}</p>
              <p>{entry.singerName}</p>
            </div>
            <button
              type="button"
              onClick={() => onRemove(entry.id)}
              aria-label={`Remove ${entry.song.title}`}
              className="px-2 py-3 font-extrabold underline underline-offset-4"
            >
              Remove
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}
