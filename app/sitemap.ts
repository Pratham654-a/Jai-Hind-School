import type { MetadataRoute } from "next";

const origin = "https://jai-hind-learning.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: origin, changeFrequency: "monthly", priority: 1 },
    { url: `${origin}/about`, changeFrequency: "yearly", priority: 0.6 },
    { url: `${origin}/install`, changeFrequency: "yearly", priority: 0.4 },
  ];
}
