import { useEffect, useRef, useState } from "preact/hooks";
import type { Mixer, VoiceDelay } from "@/lib/mixer";
import type { Singer } from "@/lib/party";

const DELAY_POLL_MS = 3000;
const LEVEL_POLL_MS = 150;

const describeMic = (isLive: boolean, delay: VoiceDelay | null): string => {
  if (!isLive) return "Mic off";
  if (delay === null) return "Mic on";
  const summary = `${delay.milliseconds} ms, ${delay.outputMilliseconds} from this screen`;
  return delay.isRelayed ? `${summary}, via relay` : summary;
};

export function MicMeter({ singer, mixer }: { readonly singer: Singer; readonly mixer: Mixer }) {
  const fill = useRef<HTMLSpanElement>(null);

  const [delay, setDelay] = useState<VoiceDelay | null>(null);

  useEffect(() => {
    if (!singer.isLive) return setDelay(null);
    const poll = setInterval(
      () => void mixer.measureDelay(singer.id).then(setDelay, () => setDelay(null)),
      DELAY_POLL_MS,
    );
    return () => clearInterval(poll);
  }, [mixer, singer.id, singer.isLive]);

  useEffect(() => {
    if (!singer.isLive) return fill.current?.style.setProperty("transform", "scaleY(0)");
    const draw = (): void =>
      fill.current?.style.setProperty("transform", `scaleY(${mixer.level(singer.id)})`);
    const timer = setInterval(draw, LEVEL_POLL_MS);
    return () => clearInterval(timer);
  }, [mixer, singer.id, singer.isLive]);

  return (
    <li className="flex items-center gap-3">
      <span className="h-12 w-4 overflow-hidden rounded-full bg-screen">
        <span ref={fill} className="block size-full origin-bottom scale-y-0 bg-wipe" />
      </span>
      <span>
        <span className="block text-xl font-extrabold">{singer.name}</span>
        <span className="block text-base">{describeMic(singer.isLive, delay)}</span>
      </span>
    </li>
  );
}
