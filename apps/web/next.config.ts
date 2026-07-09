import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Sortie autonome : produit `.next/standalone` (server.js + deps minimales)
  // pour une image Docker légère en 2 stages (cf. apps/web/Dockerfile).
  output: "standalone",
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
  },
};

export default nextConfig;
