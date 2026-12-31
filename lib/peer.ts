import * as z from "zod/mini";

const SIGNALING_URL = "wss://0.peerjs.com/peerjs";
const HEARTBEAT_MS = 5000;
const RECONNECT_MS = 3000;
const OPEN_TIMEOUT_MS = 12000;
const CONTROL_CHANNEL_ID = 0;

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    {
      urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478"],
      username: "peerjs",
      credential: "peerjsp",
    },
  ],
};

const sessionDescriptionSchema = z.object({
  type: z.enum(["offer", "answer"]),
  sdp: z.string(),
});

const serverMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("OPEN") }),
  z.object({ type: z.literal("ID-TAKEN") }),
  z.object({ type: z.literal("EXPIRE"), src: z.string() }),
  z.object({
    type: z.literal("OFFER"),
    src: z.string(),
    payload: z.object({
      connectionId: z.string(),
      label: z.string(),
      metadata: z.optional(z.unknown()),
      sdp: sessionDescriptionSchema,
    }),
  }),
  z.object({
    type: z.literal("ANSWER"),
    src: z.string(),
    payload: z.object({ connectionId: z.string(), sdp: sessionDescriptionSchema }),
  }),
  z.object({
    type: z.literal("CANDIDATE"),
    src: z.string(),
    payload: z.object({
      connectionId: z.string(),
      candidate: z.looseObject({ candidate: z.string() }),
    }),
  }),
]);

type ServerMessage = z.infer<typeof serverMessageSchema>;

type Signal = {
  readonly type: "OFFER" | "ANSWER" | "CANDIDATE";
  readonly dst: string;
  readonly payload: Readonly<Record<string, unknown>>;
};

type LinkHandlers = {
  readonly onOpen?: () => void;
  readonly onMessage?: (message: unknown) => void;
  readonly onClose?: () => void;
};

export type Link = {
  readonly peerId: string;
  readonly label: string;
  readonly metadata: unknown;
  readonly connection: RTCPeerConnection;
  readonly isOpen: () => boolean;
  readonly send: (message: unknown) => void;
  readonly close: () => void;
  readonly listen: (handlers: LinkHandlers) => void;
};

export type Peer = {
  readonly connect: (
    peerId: string,
    options: { readonly label: string; readonly metadata?: unknown },
  ) => Link;
  readonly close: () => void;
};

const parseJson = (text: unknown): unknown => {
  try {
    return JSON.parse(String(text));
  } catch {
    return undefined;
  }
};

const createLink = ({
  peerId,
  label,
  metadata,
  onClosed,
}: Pick<Link, "peerId" | "label" | "metadata"> & { readonly onClosed: () => void }): Link => {
  const connection = new RTCPeerConnection(RTC_CONFIG);
  const channel = connection.createDataChannel("control", {
    negotiated: true,
    id: CONTROL_CHANNEL_ID,
  });
  let handlers: LinkHandlers = {};
  let isClosed = false;

  const close = (): void => {
    if (isClosed) return;
    isClosed = true;
    clearTimeout(openTimeout);
    connection.close();
    onClosed();
    handlers.onClose?.();
  };
  const openTimeout = setTimeout(close, OPEN_TIMEOUT_MS);

  channel.onopen = () => {
    clearTimeout(openTimeout);
    handlers.onOpen?.();
  };
  channel.onmessage = ({ data }) => handlers.onMessage?.(parseJson(data));
  channel.onclose = close;
  connection.oniceconnectionstatechange = () => {
    if (["disconnected", "failed"].includes(connection.iceConnectionState)) close();
  };

  return {
    peerId,
    label,
    metadata,
    connection,
    close,
    isOpen: () => channel.readyState === "open",
    send: (message) => {
      if (channel.readyState === "open") channel.send(JSON.stringify(message));
    },
    listen: (next) => {
      handlers = next;
    },
  };
};

export const createPeer = ({
  id,
  onReady,
  onIdTaken,
  onUnavailable,
  onLink,
}: {
  readonly id: string;
  readonly onReady?: () => void;
  readonly onIdTaken?: () => void;
  readonly onUnavailable?: (peerId: string) => void;
  readonly onLink?: (link: Link) => void;
}): Peer => {
  const token = crypto.randomUUID();
  const links = new Map<string, Link>();
  let socket: WebSocket | undefined;
  let outbox: readonly Signal[] = [];
  let isRegistered = false;
  let isClosed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  const signal = (message: Signal): void => {
    if (isRegistered) socket?.send(JSON.stringify(message));
    else outbox = [...outbox, message];
  };

  const registerLink = (
    connectionId: string,
    details: Pick<Link, "peerId" | "label" | "metadata">,
  ): Link => {
    const link = createLink({ ...details, onClosed: () => links.delete(connectionId) });
    links.set(connectionId, link);
    link.connection.onicecandidate = ({ candidate }) => {
      if (candidate === null) return;
      signal({ type: "CANDIDATE", dst: link.peerId, payload: { connectionId, type: "data", candidate } });
    };
    return link;
  };

  const describe = async (
    type: "OFFER" | "ANSWER",
    connectionId: string,
    { connection, peerId }: Link,
    details: Readonly<Record<string, unknown>> = {},
  ): Promise<void> => {
    await connection.setLocalDescription();
    const sdp = connection.localDescription;
    signal({ type, dst: peerId, payload: { ...details, connectionId, type: "data", sdp } });
  };

  const answer = async (message: Extract<ServerMessage, { type: "OFFER" }>): Promise<void> => {
    const { connectionId, label, metadata, sdp } = message.payload;
    if (onLink === undefined || links.has(connectionId)) return;
    const link = registerLink(connectionId, { peerId: message.src, label, metadata });
    onLink(link);
    await link.connection.setRemoteDescription(sdp);
    await describe("ANSWER", connectionId, link);
  };

  const receive = async (message: ServerMessage): Promise<void> => {
    switch (message.type) {
      case "OPEN":
        isRegistered = true;
        outbox.forEach(signal);
        outbox = [];
        return onReady?.();
      case "ID-TAKEN":
        return onIdTaken?.();
      case "EXPIRE":
        return onUnavailable?.(message.src);
      case "OFFER":
        return answer(message);
      case "ANSWER":
        return links
          .get(message.payload.connectionId)
          ?.connection.setRemoteDescription(message.payload.sdp);
      case "CANDIDATE":
        return links
          .get(message.payload.connectionId)
          ?.connection.addIceCandidate(message.payload.candidate);
    }
  };

  const openSocket = (): void => {
    const query = new URLSearchParams({ key: "peerjs", id, token, version: "1.5.5" });
    socket = new WebSocket(`${SIGNALING_URL}?${query}`);
    socket.onmessage = ({ data }) => {
      const message = serverMessageSchema.safeParse(parseJson(data));
      if (message.success && !isClosed) void receive(message.data).catch(() => undefined);
    };
    socket.onclose = () => {
      isRegistered = false;
      if (!isClosed) reconnectTimer = setTimeout(openSocket, RECONNECT_MS);
    };
  };

  const heartbeat = setInterval(() => {
    if (isRegistered) socket?.send(JSON.stringify({ type: "HEARTBEAT" }));
  }, HEARTBEAT_MS);

  openSocket();

  return {
    connect: (peerId, { label, metadata }) => {
      const connectionId = crypto.randomUUID();
      const link = registerLink(connectionId, { peerId, label, metadata });
      void describe("OFFER", connectionId, link, {
        label,
        metadata,
        reliable: true,
        serialization: "json",
      }).catch(link.close);
      return link;
    },
    close: () => {
      isClosed = true;
      clearInterval(heartbeat);
      clearTimeout(reconnectTimer);
      [...links.values()].forEach((link) => link.close());
      socket?.close();
    },
  };
};
