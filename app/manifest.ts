import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FROG Coffee Club — Gauthier, Casablanca",
    short_name: "FROG Club",
    description: "Specialty coffee, vinyl culture, workshops & member club in Gauthier, Casablanca.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F0E6",
    theme_color: "#294936",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
