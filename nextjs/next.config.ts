import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/cron/daily-report": ["./src/email-templates/**/*.html"],
  },
};

export default nextConfig;
