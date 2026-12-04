/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Next.js đã nén response mặc định (gzip); khai báo rõ để khỏi ai tắt nhầm.
  compress: true,
};

module.exports = nextConfig;
