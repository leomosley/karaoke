import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { partySchema, type Command, type Party } from "@/lib/party";
import { createPeer, type Link, type Peer } from "@/lib/peer";
import { stagePeerId, type RoomCode } from "@/lib/room";
import { openMicrophone, openVoiceChannel, VOICE_LABEL, type Microphone } from "@/lib/voice-link";

const RETRY_MS = 2500;
const VOICE_RETRY_MS = 500;

export type MicState = "off" | "starting" | "live" | "blocked";
export type LinkState = "connecting" | "connected" | "missing";

export type Remote = {
  readonly link: LinkState;
  readonly party: Party | null;
  readonly singerId: string;
  readonly mic: MicState;
  readonly send: (command: Command) => void;
  readonly toggleMic: () => Promise<void>;
};

export function useRemote(room: RoomCode, name: string): Remote {
  const [singerId] = useState(() => crypto.randomUUID());
  const [link, setLink] = useState<LinkState>("connecting");
  const [party, setParty] = useState<Party | null>(null);
  const [mic, setMic] = useState<MicState>("off");
  const peerRef = useRef<Peer | null>(null);
  const stageRef = useRef<Link | null>(null);
  const voiceRef = useRef<Link | null>(null);
  const microphoneRef = useRef<Microphone | null>(null);

  const send = useCallback((command: Command): void => stageRef.current?.send(command), []);

  const stopMic = useCallback((): void => {
    microphoneRef.current?.stop();
    microphoneRef.current = null;
    const line = voiceRef.current;
    voiceRef.current = null;
    line?.close();
    setMic("off");
    send({ type: "setLive", isLive: false });
  }, [send]);

  const openVoiceLine = useCallback((): void => {
    const microphone = microphoneRef.current;
    if (peerRef.current === null || microphone === null) return;
    microphone.sendTo(null);
    const previousLine = voiceRef.current;
    const line = peerRef.current.connect(stagePeerId(room), {
      label: VOICE_LABEL,
      metadata: microphone.format,
    });
    voiceRef.current = line;
    previousLine?.close();
    line.listen({
      onOpen: () => {
        if (voiceRef.current === line) microphone.sendTo(openVoiceChannel(line.connection));
      },
      onClose: () => {
        if (voiceRef.current !== line) return;
        voiceRef.current = null;
        setTimeout(() => {
          if (voiceRef.current === null && stageRef.current?.isOpen()) openVoiceLine();
        }, VOICE_RETRY_MS);
      },
    });
    send({ type: "setLive", isLive: true });
  }, [room, send]);

  useEffect(() => {
    let isCancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const peer = createPeer({
      id: singerId,
      onUnavailable: () => {
        if (stageRef.current?.isOpen()) return;
        setLink("missing");
        stageRef.current?.close();
      },
    });
    peerRef.current = peer;

    const connect = (): void => {
      const stage = peer.connect(stagePeerId(room), { label: "phone" });
      stageRef.current = stage;
      stage.listen({
        onOpen: () => {
          setLink("connected");
          stage.send({ type: "hello", name } satisfies Command);
          openVoiceLine();
        },
        onMessage: (message) => {
          const next = partySchema.safeParse(message);
          if (next.success) setParty(next.data);
        },
        onClose: () => {
          if (isCancelled) return;
          setLink((current) => (current === "missing" ? "missing" : "connecting"));
          retryTimer = setTimeout(connect, RETRY_MS);
        },
      });
    };
    connect();

    return () => {
      isCancelled = true;
      clearTimeout(retryTimer);
      peer.close();
      peerRef.current = null;
      stageRef.current = null;
    };
  }, [room, name, singerId, openVoiceLine]);

  useEffect(() => () => microphoneRef.current?.stop(), []);

  const toggleMic = useCallback(async (): Promise<void> => {
    if (microphoneRef.current !== null) return stopMic();
    setMic("starting");
    try {
      const microphone = await openMicrophone();
      microphone.onEnded(stopMic);
      microphoneRef.current = microphone;
      setMic("live");
      openVoiceLine();
    } catch {
      setMic("blocked");
    }
  }, [openVoiceLine, stopMic]);

  return { link, party, singerId, mic, send, toggleMic };
}
