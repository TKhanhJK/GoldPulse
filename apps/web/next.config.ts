import path from 'path';
import type { NextConfig } from 'next';
import { getSecurityHeaders } from './lib/security-headers';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  output: process.env.DOCKER_BUILD === '1' ? 'standalone' : undefined,
  outputFileTracingRoot: path.join(__dirname, '../../'),
  transpilePackages: ['@goldpulse/database', '@goldpulse/crawler', '@goldpulse/types'],
  serverExternalPackages: ['web-push'],
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: getSecurityHeaders(),
      },
    ];
  },
  webpack: (config) => {
    // Vô hiệu hóa resolve symlinks để tránh lỗi readlink EINVAL trên Windows / OneDrive
    config.resolve.symlinks = false;
    return config;
  },
};

export default nextConfig;
