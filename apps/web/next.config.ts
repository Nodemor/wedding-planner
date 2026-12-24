import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // `next dev` would otherwise write an AGENTS.md into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The Docker image and deploy/deploy.sh set STANDALONE to get a self-contained server bundle.
  output: process.env.STANDALONE ? 'standalone' : undefined,
  // Monorepo root, so standalone tracing picks up workspace packages.
  outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
  // @wedding/shared ships TypeScript source.
  transpilePackages: ['@wedding/shared'],
  poweredByHeader: false,
  // For every file. The content security policy is per request and set in src/proxy.ts.
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
  ],
};

export default nextConfig;
