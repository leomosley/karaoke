import type { Metadata, Viewport } from "next";
import { Dela_Gothic_One, M_PLUS_Rounded_1c } from "next/font/google";
import "./globals.css";

const dela = Dela_Gothic_One({ weight: "400", subsets: ["latin"], variable: "--font-dela" });
const rounded = M_PLUS_Rounded_1c({
  weight: ["500", "800"],
  subsets: ["latin"],
  variable: "--font-rounded",
});

export const metadata: Metadata = {
  title: "Karaoke",
  description: "Your TV is the stage. Your phone is the mic.",
};

export const viewport: Viewport = {
  themeColor: "#1626c9",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { readonly children: React.ReactNode }) {
  return (
    <html lang="en" className={`${dela.variable} ${rounded.variable}`}>
      <body className="font-sans font-medium antialiased">{children}</body>
    </html>
  );
}
