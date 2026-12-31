import { createMixer, type VoiceDelay } from "@/lib/mixer";
import { captureStream, openVoiceChannel } from "@/lib/voice-link";

type Endpoint = { readonly host: string; readonly port: number };
type Ports = { readonly stagePortForPhone: number; readonly phonePortForStage: number };
type Pipeline = "harness-floor" | "webrtc-call" | "raw-worklet";

declare global {
  interface Window {
    startWifi: (phone: Endpoint, stage: Endpoint) => Promise<Ports>;
    runBench: typeof runBench;
  }
}

const PROBE_SOURCE = `
registerProcessor("probe", class extends AudioWorkletProcessor {
  quiet = 0;
  process([input]) {
    const loud = (input[0] ?? []).some((sample) => Math.abs(sample) > 0.08);
    if (loud && this.quiet > 40) this.port.postMessage(Date.now());
    this.quiet = loud ? 0 : this.quiet + 1;
    return true;
  }
});`;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const addProbe = async (context: AudioContext): Promise<{ node: AudioWorkletNode; heard: number[] }> => {
  await context.audioWorklet.addModule(
    URL.createObjectURL(new Blob([PROBE_SOURCE], { type: "text/javascript" })),
  );
  const node = new AudioWorkletNode(context, "probe");
  const heard: number[] = [];
  node.port.onmessage = ({ data }) => heard.push(data);
  node.connect(new GainNode(context, { gain: 0 })).connect(context.destination);
  return { node, heard };
};

const gatherCandidate = (connection: RTCPeerConnection): Promise<RTCIceCandidate> =>
  new Promise((resolve) => {
    connection.addEventListener("icecandidate", ({ candidate }) => {
      const isUsable = candidate?.protocol === "udp" && /^\d+(\.\d+){3}$/.test(candidate.address ?? "");
      if (candidate !== null && isUsable) resolve(candidate);
    });
  });

const endpointOf = ({ address, port }: RTCIceCandidate): Endpoint => ({ host: address!, port: port! });

const rerouted = (candidate: RTCIceCandidate, port: number): RTCIceCandidateInit => ({
  sdpMid: candidate.sdpMid,
  sdpMLineIndex: candidate.sdpMLineIndex,
  candidate: candidate.candidate.replace(` ${candidate.port} typ`, ` ${port} typ`),
});

const withoutCandidates = ({ type, sdp }: RTCSessionDescription): RTCSessionDescriptionInit => ({
  type,
  sdp: sdp.replace(/a=candidate.*\r\n/g, ""),
});

const tuneOpus = (sdp: string): string =>
  sdp.replace(/useinbandfec=1/g, "useinbandfec=1;maxaveragebitrate=128000;usedtx=0\r\na=ptime:10");

const connect = async (phone: RTCPeerConnection, stage: RTCPeerConnection): Promise<void> => {
  const candidates = Promise.all([gatherCandidate(phone), gatherCandidate(stage)]);
  await phone.setLocalDescription();
  await stage.setRemoteDescription(withoutCandidates(phone.localDescription!));
  const answer = await stage.createAnswer();
  await stage.setLocalDescription({ type: "answer", sdp: tuneOpus(answer.sdp!) });
  await phone.setRemoteDescription(withoutCandidates(stage.localDescription!));

  const [phoneCandidate, stageCandidate] = await candidates;
  const ports = await window.startWifi(endpointOf(phoneCandidate), endpointOf(stageCandidate));
  await phone.addIceCandidate(rerouted(stageCandidate, ports.stagePortForPhone));
  await stage.addIceCandidate(rerouted(phoneCandidate, ports.phonePortForStage));
};

type BenchResult = { readonly delays: readonly number[]; readonly buffer: VoiceDelay | null };
type MeasureBuffer = () => Promise<VoiceDelay | null>;

const withoutBuffer: MeasureBuffer = async () => null;

const startFloor = async (
  context: AudioContext,
  stream: MediaStream,
  output: AudioNode,
): Promise<MeasureBuffer> => {
  context.createMediaStreamSource(stream).connect(output);
  return withoutBuffer;
};

const startCall = async (
  context: AudioContext,
  stream: MediaStream,
  output: AudioNode,
  phone: RTCPeerConnection,
  stage: RTCPeerConnection,
): Promise<MeasureBuffer> => {
  stage.ontrack = ({ streams: [remote], receiver }) => {
    Object.assign(receiver, { jitterBufferTarget: 0 });
    const sink = new Audio();
    sink.srcObject = remote!;
    sink.muted = true;
    void sink.play();
    context
      .createMediaStreamSource(remote!)
      .connect(new BiquadFilterNode(context, { type: "highpass", frequency: 90 }))
      .connect(new DynamicsCompressorNode(context, { threshold: -22, ratio: 3, attack: 0.005 }))
      .connect(output);
  };
  stream.getTracks().forEach((track) => phone.addTrack(track, stream));
  await connect(phone, stage);
  return withoutBuffer;
};

const startRaw = async (
  context: AudioContext,
  stream: MediaStream,
  output: AudioNode,
  phone: RTCPeerConnection,
  stage: RTCPeerConnection,
): Promise<MeasureBuffer> => {
  const microphone = await captureStream(new AudioContext({ latencyHint: 0 }), stream);
  const mixer = await createMixer(context, output);
  mixer.setMix("bench", { volume: 0.6, echo: 0 });
  mixer.connect("bench", { connection: stage, channel: openVoiceChannel(stage), format: microphone.format });
  microphone.sendTo(openVoiceChannel(phone));
  await connect(phone, stage);
  return () => mixer.measureDelay("bench");
};

const PIPELINES = {
  "harness-floor": startFloor,
  "webrtc-call": startCall,
  "raw-worklet": startRaw,
} satisfies Record<Pipeline, typeof startCall>;

async function runBench(pipeline: Pipeline, seconds: number): Promise<BenchResult> {
  const mouth = new AudioContext({ latencyHint: 0 });
  const speaker = new AudioContext({ latencyHint: 0 });
  await Promise.all([mouth.resume(), speaker.resume()]);
  const [sung, played] = await Promise.all([addProbe(mouth), addProbe(speaker)]);
  const voice = new MediaStreamAudioDestinationNode(mouth);
  const burst = new GainNode(mouth, { gain: 0 });
  const tone = new OscillatorNode(mouth, { frequency: 1000 });
  tone.connect(burst);
  burst.connect(voice);
  burst.connect(sung.node);
  tone.start();

  const [phone, stage] = [new RTCPeerConnection(), new RTCPeerConnection()];
  const measureBuffer = await PIPELINES[pipeline](speaker, voice.stream, played.node, phone, stage);
  await wait(4000);

  const measuringFrom = Date.now();
  const endsAt = measuringFrom + seconds * 1000;
  while (Date.now() < endsAt) {
    burst.gain.setValueAtTime(0.5, mouth.currentTime + 0.01);
    burst.gain.setValueAtTime(0, mouth.currentTime + 0.06);
    await wait(430 + Math.random() * 50);
  }
  await wait(600);
  const buffer = await measureBuffer();
  [phone, stage].forEach((connection) => connection.close());

  const delays = sung.heard
    .filter((time) => time >= measuringFrom)
    .flatMap((time) => played.heard.filter((echo) => echo >= time && echo < time + 400).slice(0, 1).map((echo) => echo - time));
  return { delays, buffer };
}

window.runBench = runBench;
