"use client";

import type { DataConnection, Peer } from "peerjs";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Mixer } from "@/lib/mixer";
import { commandSchema, EMPTY_PARTY, reduceParty, type Party } from "@/lib/party";
import { createRoomCode, stagePeerId, type RoomCode } from "@/lib/room";
import { closeWhenLinkDrops, openVoiceChannel, VOICE_LABEL, voiceFormatSchema } from "@/lib/voice-link";

const SIGNALING_RETRY_MS = 3000;

export type Stage = {
  readonly room: RoomCode | null;
  readonly party: Party;
  readonly finish: (entryId: string) => void;
};

export function useStage(mixer: Mixer): Stage {
  const [party, dispatch] = useReducer(reduceParty, EMPTY_PARTY);
  const [candidateRoom, setCandidateRoom] = useState<RoomCode>(createRoomCode);
  const [isOpen, setIsOpen] = useState(false);
  const phones = useRef(new Map<string, DataConnection>());
  const latestParty = useRef(party);

  useEffect(() => {
    latestParty.current = party;
    phones.current.forEach((phone) => phone.open && void phone.send(party));
    party.singers.forEach((singer) => mixer.setMix(singer.id, singer.mix));
  }, [party, mixer]);

  useEffect(() => {
    const connectedPhones = phones.current;
    let peer: Peer | undefined;
    let isCancelled = false;

    const welcome = (phone: DataConnection): void => {
      connectedPhones.set(phone.peer, phone);
      closeWhenLinkDrops(phone);
      phone.on("open", () => void phone.send(latestParty.current));
      phone.on("data", (data) => {
        const command = commandSchema.safeParse(data);
        if (!command.success) return;
        dispatch({
          type: "command",
          singerId: phone.peer,
          eventId: crypto.randomUUID(),
          command: command.data,
        });
      });
      phone.on("close", () => {
        if (connectedPhones.get(phone.peer) !== phone) return;
        connectedPhones.delete(phone.peer);
        dispatch({ type: "left", singerId: phone.peer });
      });
    };

    const welcomeVoice = (line: DataConnection): void => {
      const format = voiceFormatSchema.safeParse(line.metadata);
      if (!format.success || !connectedPhones.has(line.peer)) return line.close();
      closeWhenLinkDrops(line);
      line.on("open", () => {
        const hangUp = mixer.connect(line.peer, {
          connection: line.peerConnection,
          channel: openVoiceChannel(line.peerConnection),
          format: format.data,
        });
        line.on("close", hangUp);
      });
    };

    const open = async (): Promise<void> => {
      const { Peer } = await import("peerjs");
      if (isCancelled) return;
      peer = new Peer(stagePeerId(candidateRoom));
      const activePeer = peer;

      activePeer.on("open", () => setIsOpen(true));
      activePeer.on("connection", (connection) =>
        connection.label === VOICE_LABEL ? welcomeVoice(connection) : welcome(connection),
      );
      activePeer.on("error", (error) => {
        if (error.type === "unavailable-id") setCandidateRoom(createRoomCode());
      });
      activePeer.on("disconnected", () => {
        setTimeout(() => {
          if (!isCancelled && !activePeer.destroyed) activePeer.reconnect();
        }, SIGNALING_RETRY_MS);
      });
    };

    void open();
    return () => {
      isCancelled = true;
      setIsOpen(false);
      connectedPhones.clear();
      peer?.destroy();
    };
  }, [candidateRoom, mixer]);

  const finish = useCallback((entryId: string) => dispatch({ type: "finished", entryId }), []);

  return { room: isOpen ? candidateRoom : null, party, finish };
}
