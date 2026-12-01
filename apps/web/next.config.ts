import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: process.env.DOCKER_BUILD === '1' ? 'standalone' : undefined,
  transpilePackages: ['@goldpulse/database', '@goldpulse/crawler', '@goldpulse/types'],
  webpack: (config) => {
    // Vô hiệu hóa resolve symlinks để tránh lỗi readlink EINVAL trên Windows / OneDrive
    config.resolve.symlinks = false;
    return config;
  },
};

export default nextConfig;
