import * as z from "zod/mini";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_LENGTH = 4;

export const roomCodeSchema = z
  .string()
  .check(z.trim(), z.toUpperCase(), z.regex(new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`)))
  .brand<"RoomCode">();

export type RoomCode = z.infer<typeof roomCodeSchema>;

export const createRoomCode = (): RoomCode =>
  roomCodeSchema.parse(
    Array.from(
      crypto.getRandomValues(new Uint32Array(CODE_LENGTH)),
      (value) => ALPHABET[value % ALPHABET.length],
    ).join(""),
  );

export const stagePeerId = (room: RoomCode): string => `mosly-karaoke-${room}`;

export const joinUrl = (origin: string, room: RoomCode): string => `${origin}/join?room=${room}`;
