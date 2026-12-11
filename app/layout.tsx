import type { Metadata } from "next";
import { PwaRegistration } from "@/components/pwa-registration";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://jai-hind-learning.vercel.app"),
  title: { default: "Jai Hind Learning – Built by Pratham Patil", template: "%s | Jai Hind Learning" },
  description: "Explore original sample lessons, worked examples and study tools for Maharashtra State Board learners in Classes 5–12. Built by Pratham Patil.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><a className="skip" href="#main">Skip to content</a><PwaRegistration />{children}</body></html>;
}
