import { RealManager } from "@/components/manager";

export default async function ReplyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <RealManager key={token} token={token} />;
}
