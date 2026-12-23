import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // `next dev` would otherwise write an AGENTS.md into the project.
  agentRules: false,
  // The Docker image and deploy/deploy.sh set STANDALONE to get a self-contained server bundle.
  output: process.env.STANDALONE ? 'standalone' : undefined,
  // Monorepo root, so standalone tracing picks up workspace packages.
  outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
  // @wedding/shared ships TypeScript source.
  transpilePackages: ['@wedding/shared'],
};

export default nextConfig;
