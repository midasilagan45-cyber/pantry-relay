import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Keep the same variable font family without a network fetch during build.
const geistSans = localFont({ src: "./fonts/Geist-Variable.woff2", variable: "--font-geist-sans", weight: "100 900", display: "swap" });
const geistMono = localFont({ src: "./fonts/GeistMono-Variable.woff2", variable: "--font-geist-mono", weight: "100 900", display: "swap" });

export const metadata: Metadata = {
  title: "PantryRelay — shift handoffs for volunteer food pantries",
  description:
    "PantryRelay helps volunteer-run community food pantries coordinate shifts, track donated food before it expires, pack household boxes, and hand off notes between shifts. Built on AWS Amplify.",
};

export default function RootLayout({ children }: {children: React.ReactNode}) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
