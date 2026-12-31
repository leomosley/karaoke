"use client";

import Link from "next/link";
import { useState } from "react";
import { LyricTitle } from "@/components/lyric-title";
import { StageScreen } from "@/components/stage-screen";
import { createMixer, type Mixer } from "@/lib/mixer";

export function StageGate() {
  const [mixer, setMixer] = useState<Mixer | null>(null);

  const openStage = async (): Promise<void> => {
    const context = new AudioContext({ latencyHint: 0 });
    void context.resume();
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    setMixer(await createMixer(context));
  };

  if (mixer !== null) return <StageScreen mixer={mixer} />;

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-8 px-6 py-12 sm:px-[8vw]">
      <LyricTitle className="text-[clamp(3rem,11vw,11rem)]">Karaoke</LyricTitle>
      <p className="max-w-xl text-xl sm:text-3xl">
        Open this on the TV. Phones scan in, pick the songs and become the mics.
      </p>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
        <button
          type="button"
          onClick={openStage}
          className="rounded-full bg-wipe px-9 py-4 text-xl font-extrabold text-ink hover:bg-white sm:text-2xl"
        >
          Start on this screen
        </button>
        <Link href="/join" className="py-3 text-lg font-extrabold underline underline-offset-4">
          Join from a phone
        </Link>
      </div>
    </main>
  );
}
