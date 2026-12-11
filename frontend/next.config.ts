import type { NextConfig } from "next";

const config: NextConfig = {
  async rewrites() {
    return [{
      source: "/api/:ruta*",
      destination: "http://127.0.0.1:8000/api/:ruta*",
    }];
  },
};

export default config;
