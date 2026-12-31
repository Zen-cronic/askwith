import type { Metadata } from "next";
import { ManagerPage } from "@/components/manager";

// A private page: search engines stay out, and no other site learns its address.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function Page() {
  return <ManagerPage />;
}
