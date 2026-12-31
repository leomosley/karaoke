import { useCallback, useEffect, useReducer, useRef, useState } from "preact/hooks";
import type { Mixer } from "@/lib/mixer";
import { commandSchema, EMPTY_PARTY, reduceParty, type Party } from "@/lib/party";
import { createPeer, type Link } from "@/lib/peer";
import { createRoomCode, stagePeerId, type RoomCode } from "@/lib/room";
import { openVoiceChannel, VOICE_LABEL, voiceFormatSchema } from "@/lib/voice-link";

export type Stage = {
  readonly room: RoomCode | null;
  readonly party: Party;
  readonly finish: (entryId: string) => void;
};

export function useStage(mixer: Mixer): Stage {
  const [party, dispatch] = useReducer(reduceParty, EMPTY_PARTY);
  const [candidateRoom, setCandidateRoom] = useState<RoomCode>(createRoomCode);
  const [isReady, setIsReady] = useState(false);
  const phones = useRef(new Map<string, Link>());
  const latestParty = useRef(party);

  useEffect(() => {
    latestParty.current = party;
    phones.current.forEach((phone) => phone.send(party));
    party.singers.forEach((singer) => mixer.setMix(singer.id, singer.mix));
  }, [party, mixer]);

  useEffect(() => {
    const connectedPhones = phones.current;

    const welcomePhone = (phone: Link): void => {
      connectedPhones.set(phone.peerId, phone);
      phone.listen({
        onOpen: () => phone.send(latestParty.current),
        onMessage: (message) => {
          const command = commandSchema.safeParse(message);
          if (!command.success) return;
          dispatch({
            type: "command",
            singerId: phone.peerId,
            eventId: crypto.randomUUID(),
            command: command.data,
          });
        },
        onClose: () => {
          if (connectedPhones.get(phone.peerId) !== phone) return;
          connectedPhones.delete(phone.peerId);
          dispatch({ type: "left", singerId: phone.peerId });
        },
      });
    };

    const welcomeVoice = (line: Link): void => {
      const format = voiceFormatSchema.safeParse(line.metadata);
      if (!format.success || !connectedPhones.has(line.peerId)) return line.close();
      let hangUp: (() => void) | undefined;
      line.listen({
        onOpen: () => {
          hangUp = mixer.connect(line.peerId, {
            connection: line.connection,
            channel: openVoiceChannel(line.connection),
            format: format.data,
          });
        },
        onClose: () => hangUp?.(),
      });
    };

    const peer = createPeer({
      id: stagePeerId(candidateRoom),
      onReady: () => setIsReady(true),
      onIdTaken: () => setCandidateRoom(createRoomCode()),
      onLink: (link) => (link.label === VOICE_LABEL ? welcomeVoice(link) : welcomePhone(link)),
    });

    return () => {
      setIsReady(false);
      peer.close();
      connectedPhones.clear();
    };
  }, [candidateRoom, mixer]);

  const finish = useCallback((entryId: string) => dispatch({ type: "finished", entryId }), []);

  return { room: isReady ? candidateRoom : null, party, finish };
}
