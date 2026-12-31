import { JoinGate } from "@/components/join-gate";
import { mount } from "@/src/mount";

const room = new URLSearchParams(window.location.search).get("room") ?? "";

mount(<JoinGate initialRoom={room} />);
