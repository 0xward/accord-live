import type { Metadata } from "next";
import { Fraunces, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AccordLive — Cross-Language Negotiation Table & Misunderstanding Guard",
  description:
    "Speak your language, hear their translated voice in real time, and intercept hidden cross-language commercial ambiguities before locking the deal.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${jakarta.variable} ${mono.variable}`}
    >
      <body className="font-sans antialiased selection:bg-amber-300/30 selection:text-amber-100">
        {children}
      </body>
    </html>
  );
}
