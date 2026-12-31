import { invariant } from "@/lib/invariant";

export const BLOCK_FRAMES = 256;

const HEADER_BYTES = 4;
const BLOCK_BYTES = BLOCK_FRAMES * Int16Array.BYTES_PER_ELEMENT;
const PACKET_BYTES = HEADER_BYTES + BLOCK_BYTES * 2;
const INT16_SCALE = 32767;

export type VoicePacket = {
  readonly blockIndex: number;
  readonly current: Int16Array;
  readonly previous: Int16Array;
};

export const toInt16 = (sample: number): number =>
  Math.round(Math.max(-1, Math.min(1, sample)) * INT16_SCALE);

export const toFloat = (sample: number): number => sample / INT16_SCALE;

export const encodePacket = ({ blockIndex, current, previous }: VoicePacket): ArrayBuffer => {
  invariant(
    current.length === BLOCK_FRAMES && previous.length === BLOCK_FRAMES,
    "A voice packet carries two full blocks",
  );
  const buffer = new ArrayBuffer(PACKET_BYTES);
  new DataView(buffer).setUint32(0, blockIndex);
  new Int16Array(buffer, HEADER_BYTES, BLOCK_FRAMES).set(current);
  new Int16Array(buffer, HEADER_BYTES + BLOCK_BYTES, BLOCK_FRAMES).set(previous);
  return buffer;
};

export const decodePacket = (buffer: ArrayBuffer): VoicePacket | null => {
  if (buffer.byteLength !== PACKET_BYTES) return null;
  return {
    blockIndex: new DataView(buffer).getUint32(0),
    current: new Int16Array(buffer, HEADER_BYTES, BLOCK_FRAMES),
    previous: new Int16Array(buffer, HEADER_BYTES + BLOCK_BYTES, BLOCK_FRAMES),
  };
};
