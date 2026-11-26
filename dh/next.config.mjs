/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Native renderer + font files must ship with the server functions that build print files.
    serverComponentsExternalPackages: ["@resvg/resvg-js"],
    outputFileTracingIncludes: {
      "/api/**/*": ["./public/fonts/**/*"],
    },
  },
  images: { unoptimized: true },
};
export default nextConfig;
