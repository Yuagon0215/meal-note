import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Meal Note",
    short_name: "Meal Note",
    description: "毎日の食事とPFCをシンプルに記録します。",
    start_url: "/launch",
    scope: "/",
    display: "standalone",
    background_color: "#0B0F0F",
    theme_color: "#0B0F0F",
    lang: "ja",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
