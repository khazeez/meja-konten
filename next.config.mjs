/** @type {import("next").NextConfig} */
const config = {
  poweredByHeader: false,
  serverExternalPackages: ["pg", "sharp", "@resvg/resvg-js"],
  // Dibaca saat berjalan, jadi harus ikut terbawa ke server Vercel: sertifikat, huruf, dan pembuat gambar.
  outputFileTracingIncludes: { "/*": ["./supabase-ca.crt"], "/mcp": ["./supabase-ca.crt", "./fonts/*.ttf", "./node_modules/@resvg/**/*"] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};
export default config;
