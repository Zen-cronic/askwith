import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Still Asking",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
  description: "Sign once. Your request stays open until an interpreter is booked.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <footer className="wrap">
          <a href="/results">What we tested</a>
          <small>© Still Asking</small>
        </footer>
      </body>
    </html>
  );
}
