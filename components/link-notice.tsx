import type { LinkState } from "@/hooks/use-remote";
import type { RoomCode } from "@/lib/room";

export function LinkNotice({
  room,
  link,
  onLeave,
}: {
  readonly room: RoomCode;
  readonly link: LinkState;
  readonly onLeave: () => void;
}) {
  const isMissing = link === "missing";

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="font-display text-3xl">
        {isMissing ? `Can’t find room ${room}` : `Connecting to ${room}…`}
      </h1>
      <p className="text-lg">
        {isMissing
          ? "Check the code on the TV. We’ll keep trying in the meantime."
          : "Keep your phone on the same wifi as the TV."}
      </p>
      <button
        type="button"
        onClick={onLeave}
        className="self-start py-3 text-lg font-extrabold underline underline-offset-4"
      >
        Change code
      </button>
    </main>
  );
}
