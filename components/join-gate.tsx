"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LyricTitle } from "@/components/lyric-title";
import { RemoteScreen } from "@/components/remote-screen";
import { singerNameSchema } from "@/lib/party";
import { roomCodeSchema, type RoomCode } from "@/lib/room";

const NAME_KEY = "karaoke-name";
const FIELD = "rounded-2xl bg-white px-5 py-4 text-xl font-extrabold text-ink placeholder:text-ink/55";

type Session = { readonly room: RoomCode; readonly name: string };

export function JoinGate({ initialRoom }: { readonly initialRoom: string }) {
  const [code, setCode] = useState(initialRoom);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => setName(localStorage.getItem(NAME_KEY) ?? ""), []);

  const join = (event: FormEvent): void => {
    event.preventDefault();
    const room = roomCodeSchema.safeParse(code);
    const singer = singerNameSchema.safeParse(name);
    if (!room.success) return setError("Enter the 4 letter code shown on the TV.");
    if (!singer.success) return setError("Enter a name so people know who’s singing.");
    localStorage.setItem(NAME_KEY, singer.data);
    setSession({ room: room.data, name: singer.data });
  };

  if (session !== null) {
    return <RemoteScreen {...session} onLeave={() => setSession(null)} />;
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-7 px-6 py-10">
      <LyricTitle className="text-5xl">Grab the mic</LyricTitle>
      <form onSubmit={join} className="flex flex-col gap-5" noValidate>
        <label className="flex flex-col gap-2">
          Your name
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={24}
            autoComplete="nickname"
            className={FIELD}
          />
        </label>
        <label className="flex flex-col gap-2">
          Code on the TV
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            maxLength={4}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className={`${FIELD} tracking-[0.3em]`}
          />
        </label>
        {error !== null && (
          <p role="alert" className="rounded-xl bg-live px-4 py-3 font-extrabold text-ink">
            {error}
          </p>
        )}
        <button type="submit" className="rounded-full bg-wipe py-4 text-xl font-extrabold text-ink">
          Join
        </button>
      </form>
    </main>
  );
}
