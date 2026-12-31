import type { DataConnection } from "peerjs";
import { z } from "zod";
import { BLOCK_FRAMES } from "@/lib/voice-packet";

const VOICE_CHANNEL_ID = 100;
const MAX_BACKLOG_BYTES = 4096;
const ASSUMED_INPUT_LATENCY_SECONDS = 0.01;

const MIC_CONSTRAINTS = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  channelCount: 1,
  latency: 0,
} satisfies MediaTrackConstraints & { readonly latency: number };

export const VOICE_LABEL = "voice";

export const voiceFormatSchema = z.object({
  sampleRate: z.number().min(8000).max(192000),
  captureSeconds: z.number().min(0).max(1),
});

export type VoiceFormat = z.infer<typeof voiceFormatSchema>;

export type Microphone = {
  readonly format: VoiceFormat;
  readonly sendTo: (channel: RTCDataChannel | null) => void;
  readonly onEnded: (listener: () => void) => void;
  readonly stop: () => void;
};

export const openVoiceChannel = (connection: RTCPeerConnection): RTCDataChannel => {
  const channel = connection.createDataChannel(VOICE_LABEL, {
    negotiated: true,
    id: VOICE_CHANNEL_ID,
    ordered: false,
    maxRetransmits: 0,
  });
  channel.binaryType = "arraybuffer";
  return channel;
};

const inputLatency = (stream: MediaStream): number => {
  const settings: MediaTrackSettings & { readonly latency?: number } =
    stream.getAudioTracks()[0]?.getSettings() ?? {};
  return settings.latency ?? ASSUMED_INPUT_LATENCY_SECONDS;
};

export const captureStream = async (
  context: AudioContext,
  stream: MediaStream,
): Promise<Microphone> => {
  await context.audioWorklet.addModule("/worklets/voice-capture.js");
  const source = context.createMediaStreamSource(stream);
  const capture = new AudioWorkletNode(context, "voice-capture", {
    channelCount: 1,
    channelCountMode: "explicit",
  });
  source.connect(capture).connect(context.destination);

  let target: RTCDataChannel | null = null;
  capture.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
    if (target?.readyState !== "open" || target.bufferedAmount > MAX_BACKLOG_BYTES) return;
    target.send(data);
  };

  return {
    format: {
      sampleRate: context.sampleRate,
      captureSeconds: Math.min(1, inputLatency(stream) + BLOCK_FRAMES / context.sampleRate),
    },
    sendTo: (channel) => {
      target = channel;
    },
    onEnded: (listener) =>
      stream.getAudioTracks().forEach((track) => track.addEventListener("ended", listener)),
    stop: () => {
      target = null;
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
    },
  };
};

export const openMicrophone = async (): Promise<Microphone> => {
  const context = new AudioContext({ latencyHint: 0 });
  void context.resume();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: MIC_CONSTRAINTS });
    await context.resume();
    return await captureStream(context, stream);
  } catch (error) {
    void context.close();
    throw error;
  }
};

export type VoiceRoute = { readonly transitSeconds: number; readonly isRelayed: boolean };

export const measureRoute = async (connection: RTCPeerConnection): Promise<VoiceRoute | null> => {
  const reports = [...(await connection.getStats()).values()];
  const pair = reports.find(
    (report) => report.type === "candidate-pair" && report.nominated && report.state === "succeeded",
  );
  if (pair?.currentRoundTripTime === undefined) return null;
  const isRelayed = reports.some(
    ({ id, candidateType }) =>
      (id === pair.localCandidateId || id === pair.remoteCandidateId) && candidateType === "relay",
  );
  return { transitSeconds: pair.currentRoundTripTime / 2, isRelayed };
};

export const closeWhenLinkDrops = (connection: DataConnection): void => {
  connection.on("iceStateChanged", (state) => {
    if (state === "disconnected" || state === "failed") connection.close();
  });
};
