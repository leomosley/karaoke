import { expect, it } from "vitest";
import { parseSearchResponse } from "@/lib/youtube";

it("extracts complete videos at any depth and drops livestreams without a length", () => {
  const video = {
    videoId: "yvEcMrstp80",
    title: { runs: [{ text: "Queen " }, { text: "Karaoke" }] },
    ownerText: { runs: [{ text: "Zoom" }] },
    lengthText: { simpleText: "6:05" },
  };
  const { lengthText: _, ...livestream } = video;
  const response = { a: [{ b: [{ videoRenderer: video }, { videoRenderer: livestream }] }] };

  expect(parseSearchResponse(response)).toEqual([
    { videoId: "yvEcMrstp80", title: "Queen Karaoke", channel: "Zoom", duration: "6:05" },
  ]);
});
