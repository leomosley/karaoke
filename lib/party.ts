import { z } from "zod";
import { songSchema } from "@/lib/song";

const MAX_QUEUE_LENGTH = 100;

export const mixSchema = z.object({
  volume: z.number().min(0).max(1),
  echo: z.number().min(0).max(1),
});

export type Mix = z.infer<typeof mixSchema>;

export const DEFAULT_MIX: Mix = { volume: 0.6, echo: 0 };

export const singerNameSchema = z.string().trim().min(1).max(24);

const singerSchema = z.object({
  id: z.string(),
  name: singerNameSchema,
  isLive: z.boolean(),
  mix: mixSchema,
});

const entrySchema = z.object({
  id: z.string(),
  song: songSchema,
  singerId: z.string(),
  singerName: singerNameSchema,
});

export const partySchema = z.object({
  current: entrySchema.nullable(),
  queue: z.array(entrySchema).readonly(),
  isPaused: z.boolean(),
  singers: z.array(singerSchema).readonly(),
});

export type Singer = z.infer<typeof singerSchema>;
export type QueueEntry = z.infer<typeof entrySchema>;
export type Party = z.infer<typeof partySchema>;

export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hello"), name: singerNameSchema }),
  z.object({ type: z.literal("enqueue"), song: songSchema }),
  z.object({ type: z.literal("remove"), entryId: z.string() }),
  z.object({ type: z.literal("skip"), entryId: z.string() }),
  z.object({ type: z.literal("setPaused"), isPaused: z.boolean() }),
  z.object({ type: z.literal("setMix"), mix: mixSchema }),
  z.object({ type: z.literal("setLive"), isLive: z.boolean() }),
]);

export type Command = z.infer<typeof commandSchema>;

export type PartyEvent =
  | { readonly type: "command"; readonly singerId: string; readonly eventId: string; readonly command: Command }
  | { readonly type: "finished"; readonly entryId: string }
  | { readonly type: "left"; readonly singerId: string };

export const EMPTY_PARTY: Party = { current: null, queue: [], isPaused: false, singers: [] };

const advance = (party: Party, finishedEntryId: string): Party => {
  if (party.current?.id !== finishedEntryId) return party;
  const [next = null, ...queue] = party.queue;
  return { ...party, current: next, queue, isPaused: false };
};

const enqueue = (party: Party, entry: QueueEntry): Party => {
  if (party.current === null) return { ...party, current: entry, isPaused: false };
  if (party.queue.length >= MAX_QUEUE_LENGTH) return party;
  return { ...party, queue: [...party.queue, entry] };
};

const updateSinger = (party: Party, singerId: string, change: Partial<Singer>): Party => ({
  ...party,
  singers: party.singers.map((singer) =>
    singer.id === singerId ? { ...singer, ...change } : singer,
  ),
});

const greet = (party: Party, singerId: string, name: string): Party => {
  if (party.singers.some((singer) => singer.id === singerId)) {
    return updateSinger(party, singerId, { name });
  }
  const singer: Singer = { id: singerId, name, isLive: false, mix: DEFAULT_MIX };
  return { ...party, singers: [...party.singers, singer] };
};

const applyCommand = (
  party: Party,
  singerId: string,
  eventId: string,
  command: Command,
): Party => {
  if (command.type === "hello") return greet(party, singerId, command.name);

  const singer = party.singers.find(({ id }) => id === singerId);
  if (singer === undefined) return party;

  switch (command.type) {
    case "enqueue":
      return enqueue(party, { id: eventId, song: command.song, singerId, singerName: singer.name });
    case "remove":
      return { ...party, queue: party.queue.filter(({ id }) => id !== command.entryId) };
    case "skip":
      return advance(party, command.entryId);
    case "setPaused":
      return { ...party, isPaused: party.current !== null && command.isPaused };
    case "setMix":
      return updateSinger(party, singerId, { mix: command.mix });
    case "setLive":
      return updateSinger(party, singerId, { isLive: command.isLive });
  }
};

export const reduceParty = (party: Party, event: PartyEvent): Party => {
  switch (event.type) {
    case "command":
      return applyCommand(party, event.singerId, event.eventId, event.command);
    case "finished":
      return advance(party, event.entryId);
    case "left":
      return { ...party, singers: party.singers.filter(({ id }) => id !== event.singerId) };
  }
};
