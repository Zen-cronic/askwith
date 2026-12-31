import { PrivateBoard } from "@/components/board";

export default async function WorkerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PrivateBoard key={token} token={token} />;
}
