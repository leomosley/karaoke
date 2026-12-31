import { describe, expect, it } from "vitest";
import { EMPTY_PARTY, reduceParty, type Command, type Party } from "@/lib/party";
import type { Song } from "@/lib/song";

const song = (title: string): Song => ({
  videoId: "yvEcMrstp80",
  title,
  channel: "Zoom",
  duration: "3:00",
});

const send = (party: Party, eventId: string, command: Command, singerId = "ana"): Party =>
  reduceParty(party, { type: "command", singerId, eventId, command });

const partyWithSongs = (...titles: readonly string[]): Party =>
  titles.reduce(
    (party, title) => send(party, title, { type: "enqueue", song: song(title) }),
    send(EMPTY_PARTY, "hello", { type: "hello", name: "Ana" }),
  );

describe("party", () => {
  it("plays the first song and queues the rest", () => {
    const party = partyWithSongs("one", "two", "three");
    expect(party.current?.id).toBe("one");
    expect(party.queue.map(({ id }) => id)).toEqual(["two", "three"]);
  });

  it("advances once when two phones skip the same song", () => {
    const skip: Command = { type: "skip", entryId: "one" };
    const party = send(send(partyWithSongs("one", "two", "three"), "a", skip), "b", skip);
    expect(party.current?.id).toBe("two");
  });

  it("ignores phones that have not introduced themselves", () => {
    const party = send(EMPTY_PARTY, "x", { type: "enqueue", song: song("x") }, "stranger");
    expect(party).toEqual(EMPTY_PARTY);
  });

  it("keeps the songs of a singer who drops out", () => {
    const party = reduceParty(partyWithSongs("one", "two"), { type: "left", singerId: "ana" });
    expect(party.singers).toEqual([]);
    expect(party.queue).toHaveLength(1);
  });
});
