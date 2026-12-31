"use client";

import type { DataConnection, Peer } from "peerjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { partySchema, type Command, type Party } from "@/lib/party";
import { stagePeerId, type RoomCode } from "@/lib/room";
import {
  closeWhenLinkDrops,
  openMicrophone,
  openVoiceChannel,
  VOICE_LABEL,
  type Microphone,
} from "@/lib/voice-link";

const RETRY_MS = 2500;
const VOICE_RETRY_MS = 500;

export type MicState = "off" | "starting" | "live" | "blocked";
export type LinkState = "connecting" | "connected" | "missing";

export type Remote = {
  readonly link: LinkState;
  readonly party: Party | null;
  readonly singerId: string | null;
  readonly mic: MicState;
  readonly send: (command: Command) => void;
  readonly toggleMic: () => Promise<void>;
};

export function useRemote(room: RoomCode, name: string): Remote {
  const [link, setLink] = useState<LinkState>("connecting");
  const [party, setParty] = useState<Party | null>(null);
  const [singerId, setSingerId] = useState<string | null>(null);
  const [mic, setMic] = useState<MicState>("off");
  const peerRef = useRef<Peer | null>(null);
  const stageRef = useRef<DataConnection | null>(null);
  const voiceRef = useRef<DataConnection | null>(null);
  const microphoneRef = useRef<Microphone | null>(null);

  const send = useCallback((command: Command): void => {
    if (stageRef.current?.open) void stageRef.current.send(command);
  }, []);

  const stopMic = useCallback((): void => {
    microphoneRef.current?.stop();
    microphoneRef.current = null;
    voiceRef.current?.close();
    voiceRef.current = null;
    setMic("off");
    send({ type: "setLive", isLive: false });
  }, [send]);

  const openVoiceLine = useCallback((): void => {
    const microphone = microphoneRef.current;
    if (peerRef.current === null || microphone === null) return;
    microphone.sendTo(null);
    voiceRef.current?.close();

    const line = peerRef.current.connect(stagePeerId(room), {
      label: VOICE_LABEL,
      metadata: microphone.format,
      reliable: true,
    });
    voiceRef.current = line;
    closeWhenLinkDrops(line);
    line.on("open", () => {
      if (voiceRef.current === line) microphone.sendTo(openVoiceChannel(line.peerConnection));
    });
    line.on("close", () => {
      if (voiceRef.current !== line || !stageRef.current?.open) return;
      voiceRef.current = null;
      setTimeout(() => {
        if (voiceRef.current === null && stageRef.current?.open) openVoiceLine();
      }, VOICE_RETRY_MS);
    });
    send({ type: "setLive", isLive: true });
  }, [room, send]);

  useEffect(() => {
    let isCancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const connect = (peer: Peer): void => {
      if (isCancelled || peer.destroyed) return;
      if (peer.disconnected) {
        peer.reconnect();
        return retry(peer);
      }
      const stage = peer.connect(stagePeerId(room), { reliable: true });
      stageRef.current = stage;
      closeWhenLinkDrops(stage);
      stage.on("open", () => {
        clearTimeout(retryTimer);
        setLink("connected");
        void stage.send({ type: "hello", name } satisfies Command);
        openVoiceLine();
      });
      stage.on("data", (data) => {
        const next = partySchema.safeParse(data);
        if (next.success) setParty(next.data);
      });
      stage.on("close", () => {
        if (stageRef.current !== stage) return;
        setLink("connecting");
        retry(peer);
      });
    };

    const retry = (peer: Peer): void => {
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => connect(peer), RETRY_MS);
    };

    const start = async (): Promise<void> => {
      const { Peer } = await import("peerjs");
      if (isCancelled) return;
      const peer = new Peer();
      peerRef.current = peer;
      peer.once("open", (id) => {
        setSingerId(id);
        connect(peer);
      });
      peer.on("disconnected", () => {
        if (!stageRef.current?.open) retry(peer);
      });
      peer.on("error", (error) => {
        if (error.type === "peer-unavailable") setLink("missing");
        if (!stageRef.current?.open) retry(peer);
      });
    };

    void start();
    return () => {
      isCancelled = true;
      clearTimeout(retryTimer);
      peerRef.current?.destroy();
      peerRef.current = null;
      stageRef.current = null;
    };
  }, [room, name, openVoiceLine]);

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
