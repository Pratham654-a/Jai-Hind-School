import type { Metadata } from "next";
import { PwaRegistration } from "@/components/pwa-registration";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Jai Hind Learning | Learn at your own pace", template: "%s | Jai Hind Learning" },
  description: "A learning space for Maharashtra State Board students in Classes 5–12.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><a className="skip" href="#main">Skip to content</a><PwaRegistration />{children}</body></html>;
}
