import type { Command, Party } from "@/lib/party";

const CONTROL = "rounded-full border-2 border-white px-4 py-2 font-extrabold";

export function NowPlaying({
  party,
  singerId,
  onCommand,
}: {
  readonly party: Party;
  readonly singerId: string | null;
  readonly onCommand: (command: Command) => void;
}) {
  const { current, isPaused } = party;

  if (current === null) {
    return (
      <header className="bg-ink px-5 py-4">
        <p className="text-lg font-extrabold">The stage is empty. Pick a song.</p>
      </header>
    );
  }

  const isMyTurn = current.singerId === singerId;

  return (
    <header className="flex items-center gap-3 bg-ink px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className={isMyTurn ? "font-extrabold text-wipe" : ""}>
          {isMyTurn ? "You’re up" : `${current.singerName} is up`}
        </p>
        <p className="truncate text-lg font-extrabold">{current.song.title}</p>
      </div>
      <button
        type="button"
        className={CONTROL}
        onClick={() => onCommand({ type: "setPaused", isPaused: !isPaused })}
      >
        {isPaused ? "Play" : "Pause"}
      </button>
      <button
        type="button"
        className={CONTROL}
        onClick={() => onCommand({ type: "skip", entryId: current.id })}
      >
        Skip
      </button>
    </header>
  );
}
