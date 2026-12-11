import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Jai Hind Learning",
    short_name: "Jai Hind",
    description: "A sample learning space for Maharashtra State Board students in Classes 5–12.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fcfcff",
    theme_color: "#483bd3",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
