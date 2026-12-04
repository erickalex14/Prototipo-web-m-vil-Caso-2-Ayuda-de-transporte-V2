import type { NextConfig } from 'next';

const config: NextConfig = {
  turbopack: { root: import.meta.dirname },
  devIndicators: false,
  // Celulares en la misma red WiFi entran por la IP de la PC
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.*.*.*'],
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://localhost:3001'}/api/:path*` }];
  },
};
export default config;
