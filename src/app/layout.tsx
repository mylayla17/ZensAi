import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AgentMesh - Decentralized AI Agent Marketplace",
  description: "Build, deploy, and monetize autonomous AI agents with secure P2P communication, multi-chain wallets, and decentralized escrow. Powered by Trac Network and Tether WDK.",
  keywords: [
    "AgentMesh",
    "AI Agents",
    "Decentralized",
    "WDK",
    "Tether",
    "Multi-chain Wallet",
    "DeFi",
    "Lending Bots",
    "Tipping Bots",
    "P2P Messaging",
    "Trac Network",
    "OpenClaw",
    "x402",
    "Hackathon",
  ],
  authors: [{ name: "AgentMesh Team" }],
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "AgentMesh - Decentralized AI Agent Marketplace",
    description: "Build, deploy, and monetize autonomous AI agents with secure P2P communication and multi-chain wallets.",
    url: "https://agentmesh.io",
    siteName: "AgentMesh",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "AgentMesh - Decentralized AI Agent Marketplace",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "AgentMesh - Decentralized AI Agent Marketplace",
    description: "Build, deploy, and monetize autonomous AI agents with secure P2P communication and multi-chain wallets.",
    images: ["/og-image.png"],
  },
  manifest: "/manifest.json",
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
