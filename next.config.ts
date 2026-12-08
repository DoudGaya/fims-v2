import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep an isolated staging preview from sharing a developer's Next build cache.
  distDir: process.env.FIMS_DIST_DIR || '.next',
  async headers() {
    return ['/api/:path*', '/auth/:path*', '/portal/:path*', '/verify-dwelling/:path*', '/verify-certificate/:path*', '/update/:path*'].map(source => ({
      source, headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, nosnippet' }],
    }));
  },
  /* config options here */
  serverExternalPackages: ['@prisma/client', 'bcryptjs', 'firebase-admin'],
  // Turbopack configuration (Next.js 16+)
  turbopack: {
    resolveExtensions: [
      '.mdx',
      '.tsx',
      '.ts',
      '.jsx',
      '.js',
      '.mjs',
      '.json',
    ],
  },
};

export default nextConfig;
