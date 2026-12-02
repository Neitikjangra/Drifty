import type { MetadataRoute } from "next";

/** Web app manifest: Drifty can be installed from the browser ("Add to Home Screen"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Drifty",
    short_name: "Drifty",
    description: "Client rooms for agencies: AI change lists, drift checks and dispute-proof approvals.",
    // Opens on the home page; signed-in people are sent on to their projects (proxy.ts).
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    background_color: "#0b0c0e",
    theme_color: "#0b0c0e",
    icons: [
      { src: "/brand/icon-lime-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icon-lime-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icon-lime-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
