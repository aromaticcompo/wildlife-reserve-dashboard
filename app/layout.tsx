import type { Metadata } from "next";
import { Bitter, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const bitter = Bitter({
  weight: ["600", "700"],
  subsets: ["latin"],
  variable: "--font-bitter",
});

export const metadata: Metadata = {
  title: "Wildlife reserve dashboard",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${bitter.variable}`}>
      <body className="flex min-h-dvh flex-col bg-page font-sans text-text antialiased">
        {children}
      </body>
    </html>
  );
}
