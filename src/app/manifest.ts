import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AREA — A Nigerian Digital Society",
    short_name: "AREA",
    description: "Your people. Your streets. Your AREA.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#10110f",
    theme_color: "#10110f",
    orientation: "portrait",
    icons: [
      { src: "/area-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" },
    ],
    categories: ["social", "lifestyle"],
  };
}
