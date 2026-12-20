import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RetroAvia OS — Command Center",
    short_name: "RetroAvia OS",
    description: "Sistema operativo privato per gestire produzione, magazzino, finanze e crescita virale RetroAvia.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#080606",
    theme_color: "#080606",
    lang: "it",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  }
}
