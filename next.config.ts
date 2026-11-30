import type { NextConfig } from 'next';

import { parsePublicEnv } from './src/env.public';
import { API_CSP, SECURITY_HEADERS } from './src/server/security/headers';

const deployEnv = process.env.VERCEL_ENV ?? '';

// Fails the build (or boot) if API mocking is switched on for a production deployment.
parsePublicEnv({ ...process.env, NEXT_PUBLIC_DEPLOY_ENV: deployEnv });

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_DEPLOY_ENV: deployEnv },
  // The page CSP carries a nonce and is set in proxy.ts.
  headers: async () => [
    { source: '/:path*', headers: SECURITY_HEADERS },
    { source: '/api/:path*', headers: [API_CSP] },
  ],
};

export default nextConfig;
