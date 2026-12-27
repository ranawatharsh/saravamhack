import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://atithi-voice-concierge.vercel.app"),
  title: "Atithi — AI Voice Concierge for Hotels & Resorts",
  description:
    "Atithi is a 24/7 multilingual voice concierge for hotels and resorts. Guests speak naturally; Atithi takes room service orders, sends housekeeping, fixes issues, settles bills and answers questions — built with Sarvam AI (Saaras v4, Sarvam-105B, Bulbul v4 Flash, Mayura).",
  applicationName: "Atithi",
  keywords: ["Sarvam AI", "voice agent", "hotel concierge", "Indian languages", "AI hackathon"],
  openGraph: {
    title: "Atithi — AI Voice Concierge for Hotels & Resorts",
    description:
      "A 24/7 multilingual voice concierge that takes room service orders, handles checkout and routes every guest request to the front desk — in 11 Indian languages.",
    type: "website",
    url: "/",
    siteName: "Atithi",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "Atithi voice concierge — a guest asks, Atithi gets it done" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Atithi — AI Voice Concierge for Hotels & Resorts",
    description:
      "Speak in any Indian language — Atithi takes the order, settles the bill and updates the front desk. Built with Sarvam AI.",
    images: ["/og.jpg"],
  },
};

export const viewport: Viewport = {
  themeColor: "#0B3A30",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
