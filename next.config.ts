import type { NextConfig } from 'next';

import { parsePublicEnv } from './src/env.public';

const deployEnv = process.env.VERCEL_ENV ?? '';

// Fails the build (or boot) if API mocking is switched on for a production deployment.
parsePublicEnv({ ...process.env, NEXT_PUBLIC_DEPLOY_ENV: deployEnv });

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_DEPLOY_ENV: deployEnv },
};

export default nextConfig;
