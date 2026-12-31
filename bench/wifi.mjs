import { createSocket } from "node:dgram";

const bindSocket = () =>
  new Promise((resolve) => {
    const socket = createSocket("udp4");
    socket.bind(0, "0.0.0.0", () => resolve(socket));
  });

const forward = (from, to, destination, profile, link) => {
  let lastRelease = 0;
  from.on("message", (message) => {
    if (Math.random() < profile.loss) return;
    const now = performance.now();
    const stallRemaining = profile.stallMs - (now % profile.stallEveryMs);
    const delay = profile.delayMs + Math.random() * profile.jitterMs + Math.max(0, stallRemaining);
    lastRelease = Math.max(lastRelease, now + delay);
    setTimeout(() => {
      if (!link.isClosed) to.send(message, destination.port, destination.host);
    }, lastRelease - now);
  });
};

export const startWifi = async ({ phone, stage, profile }) => {
  const [facingPhone, facingStage] = await Promise.all([bindSocket(), bindSocket()]);
  const link = { isClosed: false };
  forward(facingPhone, facingStage, stage, profile, link);
  forward(facingStage, facingPhone, phone, profile, link);
  return {
    stagePortForPhone: facingPhone.address().port,
    phonePortForStage: facingStage.address().port,
    stop: () => {
      link.isClosed = true;
      [facingPhone, facingStage].forEach((socket) => socket.close());
    },
  };
};
