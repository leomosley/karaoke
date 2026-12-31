"use client";

import { LyricTitle } from "@/components/lyric-title";
import { RoomQr } from "@/components/room-qr";
import type { RoomCode } from "@/lib/room";

export function StageLobby({ room }: { readonly room: RoomCode | null }) {
  if (room === null) {
    return (
      <section className="grid flex-1 place-items-center">
        <p className="text-3xl font-extrabold">Opening your room…</p>
      </section>
    );
  }

  return (
    <section className="flex min-h-0 flex-1 items-center justify-center gap-[6vw] px-[5vw]">
      <RoomQr room={room} className="size-[min(52vh,36vw)] rounded-3xl p-[1.5vw]" />
      <div className="flex flex-col gap-[2vh]">
        <LyricTitle className="text-[5.5vw]">Scan to sing</LyricTitle>
        <p className="text-[1.9vw]">
          Or go to <strong className="font-extrabold">{window.location.host}/join</strong> and enter
        </p>
        <p className="font-display text-[6vw] leading-none tracking-[0.12em] text-wipe">{room}</p>
      </div>
    </section>
  );
}
