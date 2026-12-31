import { createVoiceBuffer, type VoiceBuffer } from "@/lib/voice-buffer";
import { decodePacket } from "@/lib/voice-packet";

const STATS_INTERVAL_QUANTA = 48;

class VoicePlayout extends AudioWorkletProcessor {
  private readonly buffer: VoiceBuffer;
  private quanta = 0;
  private isClosed = false;

  constructor(options: AudioWorkletNodeOptions) {
    super(options);
    this.buffer = createVoiceBuffer({
      sourceRate: options.processorOptions.sourceRate,
      outputRate: sampleRate,
      callbackFrames: options.processorOptions.callbackFrames,
    });
    this.port.onmessage = ({ data }: MessageEvent<ArrayBuffer | "close">) => {
      if (data === "close") {
        this.isClosed = true;
        return;
      }
      const packet = decodePacket(data);
      if (packet !== null) this.buffer.write(packet);
    };
  }

  process(_: Float32Array[][], [output]: Float32Array[][]): boolean {
    const channel = output?.[0];
    if (channel !== undefined) this.buffer.read(channel);
    this.quanta += 1;
    if (this.quanta % STATS_INTERVAL_QUANTA === 0) this.port.postMessage(this.buffer.stats());
    return !this.isClosed;
  }
}

registerProcessor("voice-playout", VoicePlayout);
