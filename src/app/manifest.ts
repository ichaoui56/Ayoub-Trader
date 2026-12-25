import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ayoub Trader",
    short_name: "Ayoub Trader",
    description: "Trading education and services from Ayoub Trader.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#07120b",
    theme_color: "#07120b",
    icons: [
      {
        src: "/Ayoub-trader-icon.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/Ayoub-trader-icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}