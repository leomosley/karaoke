"use client";

import { useEffect, useRef, useState } from "react";
import { loadYouTubeApi } from "@/lib/youtube-iframe";

export function YouTubePlayer({
  videoId,
  isPaused,
  onEnd,
  onFailure,
}: {
  readonly videoId: string;
  readonly isPaused: boolean;
  readonly onEnd: () => void;
  readonly onFailure: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onEnd, onFailure });
  const [player, setPlayer] = useState<YT.Player | null>(null);

  useEffect(() => {
    callbacks.current = { onEnd, onFailure };
  }, [onEnd, onFailure]);

  useEffect(() => {
    let isCancelled = false;
    let created: YT.Player | undefined;

    loadYouTubeApi()
      .then((api) => {
        if (isCancelled || container.current === null) return;
        const mount = document.createElement("div");
        container.current.replaceChildren(mount);
        created = new api.Player(mount, {
          width: "100%",
          height: "100%",
          videoId,
          playerVars: { autoplay: 1, controls: 0, disablekb: 1, iv_load_policy: 3, playsinline: 1, rel: 0 },
          events: {
            onReady: ({ target }) => {
              target.playVideo();
              setPlayer(target);
            },
            onStateChange: ({ data }) => {
              if (data === api.PlayerState.ENDED) callbacks.current.onEnd();
            },
            onError: () => callbacks.current.onFailure(),
          },
        });
      })
      .catch(() => {
        if (!isCancelled) callbacks.current.onFailure();
      });

    return () => {
      isCancelled = true;
      created?.destroy();
    };
  }, [videoId]);

  useEffect(() => {
    if (isPaused) player?.pauseVideo();
    else player?.playVideo();
  }, [player, isPaused]);

  return <div ref={container} className="min-h-0 flex-1 bg-black" />;
}
