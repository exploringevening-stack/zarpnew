/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow HMR when the dev server is opened via LAN IP (e.g. phone / another machine).
  // Add more hosts or override via NEXT_ALLOWED_DEV_ORIGINS=comma,separated,hosts
  allowedDevOrigins: [
    ...(process.env.NEXT_ALLOWED_DEV_ORIGINS?.split(',')
      .map((h) => h.trim())
      .filter(Boolean) ?? []),
    '192.168.1.8',
  ],
};

export default nextConfig;
