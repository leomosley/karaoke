"use client";

import { MicMeter } from "@/components/mic-meter";
import { RoomQr } from "@/components/room-qr";
import type { Mixer } from "@/lib/mixer";
import type { Party } from "@/lib/party";
import type { RoomCode } from "@/lib/room";

export function StageBar({
  room,
  party,
  mixer,
  onSkip,
}: {
  readonly room: RoomCode | null;
  readonly party: Party;
  readonly mixer: Mixer;
  readonly onSkip: () => void;
}) {
  const { current, queue, singers } = party;
  const [next] = queue;

  return (
    <footer className="flex h-28 shrink-0 items-center gap-8 bg-ink px-8">
      {current !== null && room !== null && (
        <div className="flex items-center gap-4">
          <RoomQr room={room} className="size-20 rounded-lg p-1.5" />
          <p className="font-display text-2xl tracking-widest text-wipe">{room}</p>
        </div>
      )}
      <ul className="flex min-w-0 flex-1 items-center gap-6 overflow-hidden" aria-label="Singers">
        {singers.length === 0 && <li className="text-xl">No phones connected yet</li>}
        {singers.map((singer) => (
          <MicMeter key={singer.id} singer={singer} mixer={mixer} />
        ))}
      </ul>
      {next !== undefined && (
        <p className="max-w-[34vw] truncate text-xl">
          Next: <strong className="font-extrabold">{next.singerName}</strong>, {next.song.title}
        </p>
      )}
      {current !== null && (
        <button
          type="button"
          onClick={onSkip}
          className="rounded-full border-2 border-white px-6 py-2.5 text-lg font-extrabold hover:bg-white hover:text-ink"
        >
          Skip
        </button>
      )}
    </footer>
  );
}
