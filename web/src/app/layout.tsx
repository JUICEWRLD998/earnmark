import type { Metadata } from "next";
import { Inter, Inter_Tight, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { DemoProvider } from "@/lib/demo";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const interTight = Inter_Tight({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-inter-tight", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Earnmark", template: "%s · Earnmark" },
  description: "Money sent home that only the school or hospital can receive.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${interTight.variable} ${jetbrains.variable}`}>
      <body>
        <DemoProvider>
          <Header />
          {children}
          <footer className="shell fine" style={{ paddingBottom: 32 }}>
            Aevum testnet only. No real money. <Link href="/judge">Proof on chain</Link>
          </footer>
        </DemoProvider>
      </body>
    </html>
  );
}
