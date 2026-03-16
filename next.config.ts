import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  
  typescript: {
    ignoreBuildErrors: true,
  },
  
  reactStrictMode: false,
  
  // Handle native modules that don't work with Turbopack
  // Use --webpack flag in package.json scripts for builds
  serverExternalPackages: [
    'sodium-native',
    'sodium-universal',
    'bcrypt',
    'bcryptjs',
    'ethereum-cryptography',
    '@noble/secp256k1',
    '@noble/ed25519',
    '@tetherto/wdk-wallet-evm',
  ],
  
  // Webpack configuration for native modules
  webpack: (config, { isServer }) => {
    if (isServer) {
      // Mark native modules as external on server side
      config.externals = config.externals || [];
      
      // Add sodium-native and related packages as externals
      const nativeModules = [
        'sodium-native',
        'sodium-universal',
        '@tetherto/wdk-wallet-evm',
      ];
      
      nativeModules.forEach(module => {
        if (Array.isArray(config.externals)) {
          config.externals.push(new RegExp(module));
        }
      });
    }
    
    // Handle missing modules gracefully
    config.resolve = config.resolve || {};
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      net: false,
      tls: false,
      child_process: false,
      crypto: false,
      stream: false,
      http: false,
      https: false,
      zlib: false,
      path: false,
      os: false,
    };
    
    return config;
  },
};

export default nextConfig;
