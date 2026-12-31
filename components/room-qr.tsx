import { useMemo } from "preact/hooks";
import { encode } from "uqr";
import { joinUrl, type RoomCode } from "@/lib/room";

const describeModules = (url: string): { readonly size: number; readonly path: string } => {
  const { data, size } = encode(url, { border: 0 });
  const path = data
    .flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");
  return { size, path };
};

export function RoomQr({ room, className }: { readonly room: RoomCode; readonly className: string }) {
  const { size, path } = useMemo(
    () => describeModules(joinUrl(window.location.origin, room)),
    [room],
  );

  return (
    <div className={`shrink-0 bg-white ${className}`}>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        shape-rendering="crispEdges"
        role="img"
        aria-label="Scan to join"
        className="size-full fill-ink"
      >
        <path d={path} />
      </svg>
    </div>
  );
}
