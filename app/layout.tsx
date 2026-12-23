import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, EB_Garamond, Montserrat } from "next/font/google";
import "./globals.css";

const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});
const body = EB_Garamond({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-body", display: "swap" });
const ui = Montserrat({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-ui", display: "swap" });

export const metadata: Metadata = {
  title: "Srivarshini U R — Beneath the Surface",
  description:
    "An immersive underwater aquarium portfolio by Srivarshini U R — AI/ML Engineer in the Making, Developer, Creative Thinker.",
};

export const viewport: Viewport = {
  themeColor: "#031221",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${ui.variable}`}>
      <body>{children}</body>
    </html>
  );
}
