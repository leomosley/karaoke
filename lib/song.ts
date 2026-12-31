import * as z from "zod/mini";

export const songSchema = z.object({
  videoId: z.string().check(z.regex(/^[\w-]{11}$/)),
  title: z.string().check(z.minLength(1), z.maxLength(300)),
  channel: z.string().check(z.maxLength(200)),
  duration: z.string().check(z.maxLength(12)),
});

export const songsSchema = z.array(songSchema);

export type Song = z.infer<typeof songSchema>;

export const thumbnailUrl = (videoId: string): string =>
  `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
