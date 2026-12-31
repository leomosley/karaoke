import { invariant } from "@/lib/invariant";
import { BLOCK_FRAMES, toFloat, type VoicePacket } from "@/lib/voice-packet";

const CAPACITY = 2 ** 15;
const MAX_BLOCK_JUMP = CAPACITY / BLOCK_FRAMES / 2;
const WINDOW_SECONDS = 0.5;
const REMEMBERED_WINDOWS = 8;
const MIN_MARGIN = 144;
const MAX_MARGIN = 1920;
const MARGIN_STEP = 96;
const MARGIN_DECAY = 0.96;
const MIN_CUSHION = 512;
const MAX_CUSHION = 16384;
const CUSHION_GROWTH = 1.5;
const QUICK_FAILURE_SECONDS = 0.1;
const SKIP_THRESHOLD = 384;
const MAX_RATE_SHIFT = 0.004;
const FADE_STEP = 1 / 64;
const TAIL_DECAY = 0.97;
const INTERPOLATION_REACH = 3;

export type VoiceBufferStats = {
  readonly bufferedSeconds: number;
  readonly underruns: number;
  readonly peak: number;
};

export type VoiceBuffer = {
  readonly write: (packet: VoicePacket) => void;
  readonly read: (output: Float32Array) => void;
  readonly stats: () => VoiceBufferStats;
};

const interpolate = (a: number, b: number, c: number, d: number, t: number): number =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

export const createVoiceBuffer = ({
  sourceRate,
  outputRate,
  callbackFrames,
}: {
  readonly sourceRate: number;
  readonly outputRate: number;
  readonly callbackFrames: number;
}): VoiceBuffer => {
  invariant(sourceRate > 0 && outputRate > 0, "Sample rates must be positive");

  const ring = new Float32Array(CAPACITY);
  const baseRate = sourceRate / outputRate;
  const windowFrames = outputRate * WINDOW_SECONDS;

  let head = 0;
  let position = 0;
  let isStarved = true;
  let hasStarted = false;
  let gain = 0;
  let held = 0;
  let tail = 0;
  const minimumCushion = Math.min(MAX_CUSHION, Math.max(MIN_CUSHION, callbackFrames * baseRate * 1.25));
  let cushion = minimumCushion;
  let margin = MIN_MARGIN;
  let rateShift = 0;
  let windowElapsed = 0;
  let windowMinimum = Infinity;
  let recentMinimums: readonly number[] = [];
  let framesSinceResume = 0;
  let underruns = 0;
  let averageDepth = 0;
  let peak = 0;

  const at = (frame: number): number => ring[frame & (CAPACITY - 1)] ?? 0;

  const sampleAt = (exact: number): number => {
    const frame = Math.floor(exact);
    return interpolate(at(frame - 1), at(frame), at(frame + 1), at(frame + 2), exact - frame);
  };

  const store = (blockIndex: number, samples: Int16Array): void => {
    if (blockIndex < 0) return;
    const start = blockIndex * BLOCK_FRAMES;
    if (start + BLOCK_FRAMES <= head - CAPACITY) return;
    samples.forEach((sample, offset) => {
      ring[(start + offset) & (CAPACITY - 1)] = toFloat(sample);
    });
  };

  const restart = (blockIndex: number): void => {
    ring.fill(0);
    head = blockIndex * BLOCK_FRAMES;
    position = head;
    isStarved = true;
  };

  const write = ({ blockIndex, current, previous }: VoicePacket): void => {
    const jump = blockIndex - head / BLOCK_FRAMES;
    if (!hasStarted || Math.abs(jump) > MAX_BLOCK_JUMP) restart(blockIndex);
    hasStarted = true;

    const end = (blockIndex + 1) * BLOCK_FRAMES;
    for (let frame = head; frame < end - BLOCK_FRAMES; frame += 1) {
      ring[frame & (CAPACITY - 1)] = 0;
    }
    store(blockIndex - 1, previous);
    store(blockIndex, current);
    head = Math.max(head, end);
  };

  const resetWindow = (): void => {
    windowElapsed = 0;
    windowMinimum = Infinity;
  };

  const starve = (): void => {
    isStarved = true;
    tail = held;
    underruns += 1;
    margin = Math.min(MAX_MARGIN, margin + MARGIN_STEP);
    const wasUndercushioned = framesSinceResume < outputRate * QUICK_FAILURE_SECONDS;
    cushion = wasUndercushioned ? Math.min(MAX_CUSHION, cushion * CUSHION_GROWTH) : minimumCushion;
    rateShift = 0;
    recentMinimums = [];
    resetWindow();
  };

  const resumeWhenCushioned = (): void => {
    if (head - position < cushion + margin) return;
    position = head - cushion - margin;
    isStarved = false;
    framesSinceResume = 0;
    gain = 0;
    resetWindow();
  };

  const steer = (frames: number): number => {
    const depth = head - position;
    averageDepth += (depth - averageDepth) * 0.02;
    windowMinimum = Math.min(windowMinimum, depth);
    windowElapsed += frames;
    framesSinceResume += frames;
    if (windowElapsed < windowFrames) return 0;

    recentMinimums = [...recentMinimums, windowMinimum].slice(-REMEMBERED_WINDOWS);
    const reserve = frames * baseRate + INTERPOLATION_REACH + margin;
    const spare = Math.min(...recentMinimums) - reserve;
    margin = Math.max(MIN_MARGIN, margin * MARGIN_DECAY);
    resetWindow();

    const skip = spare > SKIP_THRESHOLD ? Math.floor(spare) : 0;
    rateShift =
      skip > 0 ? 0 : Math.max(-MAX_RATE_SHIFT, Math.min(MAX_RATE_SHIFT, spare / windowFrames));
    const correction = skip + rateShift * windowFrames * baseRate;
    recentMinimums = recentMinimums.map((minimum) => minimum - correction);
    return skip;
  };

  const read = (output: Float32Array): void => {
    if (isStarved) resumeWhenCushioned();
    const skip = isStarved ? 0 : steer(output.length);

    for (let index = 0; index < output.length; index += 1) {
      if (!isStarved && head - position < INTERPOLATION_REACH) starve();
      if (isStarved) {
        tail *= TAIL_DECAY;
        held = tail;
        output[index] = tail;
        continue;
      }
      const direct = sampleAt(position);
      const blend = (index + 1) / output.length;
      const mixed = skip === 0 ? direct : direct * (1 - blend) + sampleAt(position + skip) * blend;
      gain = Math.min(1, gain + FADE_STEP);
      tail *= TAIL_DECAY;
      held = mixed * gain + tail;
      output[index] = held;
      peak = Math.max(peak, Math.abs(held));
      position += baseRate * (1 + rateShift);
    }

    if (!isStarved) position += skip;
  };

  return {
    write,
    read,
    stats: () => {
      const snapshot = { bufferedSeconds: averageDepth / sourceRate, underruns, peak };
      peak = 0;
      return snapshot;
    },
  };
};
