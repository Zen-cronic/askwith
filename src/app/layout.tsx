import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Still Asking",
  description: "Sign once. It keeps asking until an interpreter is booked.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
