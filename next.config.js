/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation in tooling.
 */
import "./src/shared/config/env.js";
import { adminHeaders, securityHeaders } from "./src/shared/config/security-headers.js";

/** @type {import("next").NextConfig} */
const config = {
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin", headers: adminHeaders },
      { source: "/admin/:path*", headers: adminHeaders },
      { source: "/api/admin/:path*", headers: adminHeaders },
    ];
  },
};

export default config;
