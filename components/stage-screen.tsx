"use client";

import { useCallback, useState } from "react";
import { StageBar } from "@/components/stage-bar";
import { StageLobby } from "@/components/stage-lobby";
import { YouTubePlayer } from "@/components/youtube-player";
import { useStage } from "@/hooks/use-stage";
import { useWakeLock } from "@/hooks/use-wake-lock";
import type { Mixer } from "@/lib/mixer";

export function StageScreen({ mixer }: { readonly mixer: Mixer }) {
  const { room, party, finish } = useStage(mixer);
  const [failedTitle, setFailedTitle] = useState<string | null>(null);
  const { current } = party;
  useWakeLock();

  const handleEnd = useCallback(() => {
    if (current === null) return;
    setFailedTitle(null);
    finish(current.id);
  }, [current, finish]);

  const handleFailure = useCallback(() => {
    if (current === null) return;
    setFailedTitle(current.song.title);
    finish(current.id);
  }, [current, finish]);

  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      {current === null ? (
        <StageLobby room={room} />
      ) : (
        <YouTubePlayer
          key={current.id}
          videoId={current.song.videoId}
          isPaused={party.isPaused}
          onEnd={handleEnd}
          onFailure={handleFailure}
        />
      )}
      {failedTitle !== null && (
        <p role="status" className="bg-live px-8 py-2 text-lg font-extrabold text-ink">
          Couldn’t play {failedTitle}. Try another version.
        </p>
      )}
      <StageBar room={room} party={party} mixer={mixer} onSkip={handleEnd} />
    </main>
  );
}
