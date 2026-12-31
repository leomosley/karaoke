import { z } from "zod";

export const songSchema = z.object({
  videoId: z.string().regex(/^[\w-]{11}$/),
  title: z.string().min(1).max(300),
  channel: z.string().max(200),
  duration: z.string().max(12),
});

export const songsSchema = z.array(songSchema);

export type Song = z.infer<typeof songSchema>;

export const thumbnailUrl = (videoId: string): string =>
  `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
