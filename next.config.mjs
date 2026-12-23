import { fileURLToPath } from 'node:url';
import { createJiti } from 'jiti';

const jiti = createJiti(fileURLToPath(import.meta.url));

await jiti.import('./src/env');

const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['twitter-api-v2']
};

export default nextConfig;
