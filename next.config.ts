import type { NextConfig } from "next";

// The private pages. As headers these also cover what the browser fetches before it has read the page.
const config: NextConfig = {
  headers: async () =>
    ["/w", "/r"].map((source) => ({
      source,
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    })),
};

export default config;
