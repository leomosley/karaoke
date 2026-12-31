import { BLOCK_FRAMES, encodePacket, toInt16 } from "@/lib/voice-packet";

class VoiceCapture extends AudioWorkletProcessor {
  private blockIndex = 0;
  private filled = 0;
  private current = new Int16Array(BLOCK_FRAMES);
  private previous = new Int16Array(BLOCK_FRAMES);

  process([input]: Float32Array[][]): boolean {
    const samples = input?.[0];
    if (samples === undefined) return true;
    for (const sample of samples) {
      this.current[this.filled] = toInt16(sample);
      this.filled += 1;
      if (this.filled === BLOCK_FRAMES) this.flush();
    }
    return true;
  }

  private flush(): void {
    const packet = encodePacket({
      blockIndex: this.blockIndex,
      current: this.current,
      previous: this.previous,
    });
    this.port.postMessage(packet, [packet]);
    [this.current, this.previous] = [this.previous, this.current];
    this.blockIndex += 1;
    this.filled = 0;
  }
}

registerProcessor("voice-capture", VoiceCapture);
