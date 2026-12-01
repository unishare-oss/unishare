import type { NextConfig } from 'next'
import { imageHosts } from './lib/image-hosts'

const API_URL = process.env.API_URL ?? 'http://localhost:3001'

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source, not built JS.
  transpilePackages: ['@unishare/config'],
  allowedDevOrigins: ['127.0.0.1'],
  output: 'standalone',
  compress: false,
  experimental: {
    // /api goes through this proxy, which gives up after 30 s by default. Gemini can think for
    // longer than that before its first word in a Noto or post AI chat reply.
    proxyTimeout: 120_000,
  },
  images: {
    remotePatterns: imageHosts.map((hostname) => ({ protocol: 'https' as const, hostname })),
  },
  async rewrites() {
    return [
      { source: '/api/:slug*', destination: `${API_URL}/api/:slug*` },
      { source: '/mcp', destination: `${API_URL}/mcp` },
      { source: '/mcp/:slug*', destination: `${API_URL}/mcp/:slug*` },
      { source: '/.well-known/:slug*', destination: `${API_URL}/.well-known/:slug*` },
    ]
  },
}

export default nextConfig
