"use client";

import { LinkNotice } from "@/components/link-notice";
import { MicDock } from "@/components/mic-dock";
import { NowPlaying } from "@/components/now-playing";
import { SongPicker } from "@/components/song-picker";
import { useRemote } from "@/hooks/use-remote";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { DEFAULT_MIX } from "@/lib/party";
import type { RoomCode } from "@/lib/room";

export function RemoteScreen({
  room,
  name,
  onLeave,
}: {
  readonly room: RoomCode;
  readonly name: string;
  readonly onLeave: () => void;
}) {
  const { link, party, singerId, mic, send, toggleMic } = useRemote(room, name);
  useWakeLock();

  if (party === null || link !== "connected") {
    return <LinkNotice room={room} link={link} onLeave={onLeave} />;
  }

  const mix = party.singers.find(({ id }) => id === singerId)?.mix ?? DEFAULT_MIX;

  return (
    <main className="mx-auto flex h-dvh max-w-xl flex-col">
      <NowPlaying party={party} singerId={singerId} onCommand={send} />
      <SongPicker party={party} onCommand={send} />
      <MicDock mic={mic} mix={mix} onToggle={toggleMic} onMix={(next) => send({ type: "setMix", mix: next })} />
    </main>
  );
}
