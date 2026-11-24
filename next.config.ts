import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "dxuytnffxfdpwcrkqrxn.supabase.co", pathname: "/storage/v1/object/public/photos/**", search: "" }],
    formats: ["image/webp"],
    qualities: [75],
    minimumCacheTTL: 86400,
  },
};

export default nextConfig;
