import { MixSlider } from "@/components/mix-slider";
import type { MicState } from "@/hooks/use-remote";
import type { Mix } from "@/lib/party";

const MIC_LOOKS: Record<MicState, { readonly label: string; readonly className: string }> = {
  off: { label: "Turn mic on", className: "bg-wipe" },
  starting: { label: "Starting mic…", className: "bg-white" },
  live: { label: "Mic is live, tap to mute", className: "bg-live" },
  blocked: { label: "Try mic again", className: "bg-wipe" },
};

export function MicDock({
  mic,
  mix,
  onToggle,
  onMix,
}: {
  readonly mic: MicState;
  readonly mix: Mix;
  readonly onToggle: () => void;
  readonly onMix: (mix: Mix) => void;
}) {
  const { label, className } = MIC_LOOKS[mic];

  return (
    <footer className="flex flex-col gap-4 bg-ink px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      {mic === "blocked" && (
        <p role="alert">Your browser blocked the mic. Allow it in the site settings, then try again.</p>
      )}
      {mic === "live" && (
        <div className="flex gap-6">
          <MixSlider label="Volume" value={mix.volume} onChange={(volume) => onMix({ ...mix, volume })} />
          <MixSlider label="Echo" value={mix.echo} onChange={(echo) => onMix({ ...mix, echo })} />
        </div>
      )}
      <button
        type="button"
        onClick={onToggle}
        disabled={mic === "starting"}
        className={`rounded-full py-5 text-xl font-extrabold text-ink ${className}`}
      >
        {label}
      </button>
    </footer>
  );
}
