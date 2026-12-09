import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Desarrollo: otros hosts desde los que se abre el servidor de desarrollo (127.0.0.1,
  // IP de la red local para el celular), separados por comas en DEV_HOSTS_EXTRA.
  allowedDevOrigins: (process.env.DEV_HOSTS_EXTRA ?? "")
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean),
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
