import { DEFAULT_MIX, type Mix } from "@/lib/party";
import type { VoiceBufferStats } from "@/lib/voice-buffer";
import { measureRoute, type VoiceFormat } from "@/lib/voice-link";

export type VoiceDelay = {
  readonly milliseconds: number;
  readonly outputMilliseconds: number;
  readonly bufferedMilliseconds: number;
  readonly dropouts: number;
  readonly isRelayed: boolean;
};

export type VoiceLine = {
  readonly connection: RTCPeerConnection;
  readonly channel: RTCDataChannel;
  readonly format: VoiceFormat;
};

export type Mixer = {
  readonly connect: (singerId: string, line: VoiceLine) => () => void;
  readonly setMix: (singerId: string, mix: Mix) => void;
  readonly level: (singerId: string) => number;
  readonly measureDelay: (singerId: string) => Promise<VoiceDelay | null>;
};

type Voice = {
  readonly level: () => number;
  readonly applyMix: (mix: Mix) => void;
  readonly measureDelay: () => Promise<VoiceDelay | null>;
  readonly close: () => void;
};

const ECHO_DELAY_SECONDS = 0.17;
const ECHO_FEEDBACK = 0.38;
const MAX_VOICE_GAIN = 2.5;
const SMOOTHING_SECONDS = 0.02;

const createEcho = (context: AudioContext, output: AudioNode): AudioNode => {
  const delay = new DelayNode(context, { delayTime: ECHO_DELAY_SECONDS });
  const feedback = new GainNode(context, { gain: ECHO_FEEDBACK });
  delay.connect(feedback).connect(delay);
  delay.connect(output);
  return delay;
};

const createSoftLimiter = (context: AudioContext): WaveShaperNode => {
  const curve = Float32Array.from({ length: 4097 }, (_, index) => Math.tanh((index / 2048 - 1) * 1.5));
  return new WaveShaperNode(context, { curve });
};

const createVoice = (
  context: AudioContext,
  { output, echoBus }: { readonly output: AudioNode; readonly echoBus: AudioNode },
  { connection, channel, format }: VoiceLine,
): Voice => {
  const playout = new AudioWorkletNode(context, "voice-playout", {
    numberOfInputs: 0,
    outputChannelCount: [1],
    processorOptions: {
      sourceRate: format.sampleRate,
      callbackFrames: Math.ceil(context.baseLatency * context.sampleRate),
    },
  });
  const rumbleCut = new BiquadFilterNode(context, { type: "highpass", frequency: 90 });
  const limiter = createSoftLimiter(context);
  const volume = new GainNode(context, { gain: 0 });
  const echo = new GainNode(context, { gain: 0 });
  let latest: VoiceBufferStats = { bufferedSeconds: 0, underruns: 0, peak: 0 };

  channel.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => playout.port.postMessage(data, [data]);
  playout.port.onmessage = ({ data }: MessageEvent<VoiceBufferStats>) => {
    latest = data;
  };

  playout.connect(rumbleCut).connect(volume).connect(limiter);
  limiter.connect(output);
  limiter.connect(echo).connect(echoBus);

  return {
    level: () => latest.peak,
    applyMix: (mix) => {
      volume.gain.setTargetAtTime(mix.volume * MAX_VOICE_GAIN, context.currentTime, SMOOTHING_SECONDS);
      echo.gain.setTargetAtTime(mix.echo, context.currentTime, SMOOTHING_SECONDS);
    },
    measureDelay: async () => {
      const route = await measureRoute(connection);
      if (route === null) return null;
      const outputSeconds = context.baseLatency + (context.outputLatency || 0);
      const totalSeconds =
        format.captureSeconds + route.transitSeconds + latest.bufferedSeconds + outputSeconds;
      return {
        milliseconds: Math.round(totalSeconds * 1000),
        outputMilliseconds: Math.round(outputSeconds * 1000),
        bufferedMilliseconds: Math.round(latest.bufferedSeconds * 1000),
        dropouts: latest.underruns,
        isRelayed: route.isRelayed,
      };
    },
    close: () => {
      channel.onmessage = null;
      channel.close();
      playout.port.postMessage("close");
      [playout, rumbleCut, limiter, volume, echo].forEach((node) => node.disconnect());
    },
  };
};

export const createMixer = async (
  context: AudioContext,
  output: AudioNode = context.destination,
): Promise<Mixer> => {
  await context.audioWorklet.addModule("/worklets/voice-playout.js");
  const voices = new Map<string, Voice>();
  const mixes = new Map<string, Mix>();
  const echoBus = createEcho(context, output);

  const sleepWhenSilent = (): void => {
    if (voices.size === 0) void context.suspend();
  };
  sleepWhenSilent();

  return {
    connect: (singerId, line) => {
      void context.resume();
      voices.get(singerId)?.close();
      const voice = createVoice(context, { output, echoBus }, line);
      voice.applyMix(mixes.get(singerId) ?? DEFAULT_MIX);
      voices.set(singerId, voice);
      return () => {
        if (voices.get(singerId) !== voice) return;
        voice.close();
        voices.delete(singerId);
        sleepWhenSilent();
      };
    },
    setMix: (singerId, mix) => {
      mixes.set(singerId, mix);
      voices.get(singerId)?.applyMix(mix);
    },
    level: (singerId) => voices.get(singerId)?.level() ?? 0,
    measureDelay: async (singerId) => voices.get(singerId)?.measureDelay() ?? null,
  };
};
