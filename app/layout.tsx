import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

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
