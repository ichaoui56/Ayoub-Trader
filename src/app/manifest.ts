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
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}