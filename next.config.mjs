/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  swcMinify: false,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        os: false,
        crypto: false,
        module: false,
      };

      config.resolve.alias = {
        ...config.resolve.alias,
        'onnxruntime-node': false,
      };
    }

    if (config.optimization && Array.isArray(config.optimization.minimizer)) {
      for (const minimizer of config.optimization.minimizer) {
        if (minimizer && minimizer.options) {
          const existingExclude = minimizer.options.exclude;
          const excludeList = Array.isArray(existingExclude)
            ? existingExclude
            : existingExclude
              ? [existingExclude]
              : [];

          minimizer.options.exclude = [
            ...excludeList,
            /static\/media\/.*\.mjs$/,
            /ort\..*\.mjs$/,
            /onnxruntime-web/,
          ];
        }
      }
    }

    return config;
  },
};

export default nextConfig;
