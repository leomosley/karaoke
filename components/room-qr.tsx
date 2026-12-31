"use client";

import { QRCodeSVG } from "qrcode.react";
import { joinUrl, type RoomCode } from "@/lib/room";

export function RoomQr({ room, className }: { readonly room: RoomCode; readonly className: string }) {
  return (
    <div className={`shrink-0 bg-white ${className}`}>
      <QRCodeSVG
        value={joinUrl(window.location.origin, room)}
        title="Scan to join"
        fgColor="#070b3d"
        className="size-full"
      />
    </div>
  );
}
