import type { NextConfig } from "next";

const isStaticExport = process.env.STATIC_EXPORT === "1";
const repoBasePath = isStaticExport ? process.env.NEXT_PUBLIC_BASE_PATH || "/jewelry-codex" : "";

const nextConfig: NextConfig = {
  ...(isStaticExport
    ? {
        output: "export",
        trailingSlash: true,
        basePath: repoBasePath,
        assetPrefix: repoBasePath,
      }
    : {
        allowedDevOrigins: [
          "*.trycloudflare.com",
          "spatial-michigan-javascript-trend.trycloudflare.com",
        ],
      }),
  env: {
    NEXT_PUBLIC_BASE_PATH: repoBasePath,
  },
  images: {
    unoptimized: true,
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      sharp$: false,
      "onnxruntime-node$": false,
    };
    return config;
  },
};

export default nextConfig;
