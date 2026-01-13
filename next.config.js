/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // Don't attempt to load these modules on the client side
      config.resolve.fallback = {
        ...config.resolve.fallback,
        net: false,
        tls: false,
        fs: false,
        dns: false,
        'pg-native': false,
        'aws4': false,
        'webworker-threads': false,
        'mongodb': false,
        'pg': false,
        'mongoose': false,
        'redis': false,
        'child_process': false,
        'worker_threads': false
      };
    }
    return config;
  },
}

module.exports = nextConfig; 