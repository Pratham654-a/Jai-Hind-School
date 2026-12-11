import type { MetadataRoute } from "next";

const origin = "https://jai-hind-learning.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/about", "/install"],
      disallow: ["/school", "/sign-in", "/api/"],
    },
    sitemap: `${origin}/sitemap.xml`,
  };
}
