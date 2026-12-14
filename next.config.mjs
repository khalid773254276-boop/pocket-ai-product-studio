/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  images: {
    unoptimized: true,
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
      };
    }

    if (config.optimization && Array.isArray(config.optimization.minimizer)) {
      const mjsExcludePattern = /(ort[.-].*\.mjs|static\/media\/.*\.mjs)$/;

      for (const plugin of config.optimization.minimizer) {
        const isTerser =
          plugin?.constructor?.name === 'TerserPlugin' ||
          plugin?.options?.terserOptions !== undefined;

        if (isTerser && plugin.options) {
          const currentExclude = plugin.options.exclude;

          if (!currentExclude) {
            plugin.options.exclude = mjsExcludePattern;
          } else if (Array.isArray(currentExclude)) {
            plugin.options.exclude = [...currentExclude, mjsExcludePattern];
          } else {
            plugin.options.exclude = [currentExclude, mjsExcludePattern];
          }
        }
      }
    }

    return config;
  },
};

export default nextConfig;
