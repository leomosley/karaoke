import { JoinGate } from "@/components/join-gate";

export default async function JoinPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ readonly room?: string | string[] }>;
}) {
  const { room } = await searchParams;
  return <JoinGate initialRoom={typeof room === "string" ? room : ""} />;
}
