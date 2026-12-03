import type { Metadata, Viewport } from "next";
import { Newsreader, Figtree, JetBrains_Mono, Caveat } from "next/font/google";
import { AuthProvider } from "@/lib/auth-context";
import { Toaster } from "sonner";
import "./globals.css";

const newsreader = Newsreader({
  weight: ["400", "500"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

const figtree = Figtree({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const caveat = Caveat({
  weight: ["500", "600"],
  subsets: ["latin"],
  variable: "--font-hand",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAF8F4",
};

export const metadata: Metadata = {
  title: {
    template: "%s | Anuvaad",
    default: "Anuvaad — Understand any code in plain English",
  },
  description:
    "Paste any code, read it in plain English, edit the English directly, and watch the code update automatically.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_FRONTEND_URL || "https://getanuvaad.vercel.app"),
  manifest: "/manifest.json",
  openGraph: {
    title: "Anuvaad — Understand any code in plain English",
    description:
      "Paste any code, read it in plain English, and rewrite it effortlessly.",
    type: "website",
    siteName: "Anuvaad",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${figtree.variable} ${jetbrainsMono.variable} ${caveat.variable} h-full antialiased`}
    >
      <body className="min-h-screen bg-[#FAF8F4] text-[#18181B] font-sans antialiased overflow-x-hidden">
        <AuthProvider>
          {children}
          <Toaster position="bottom-right" richColors />
        </AuthProvider>
      </body>
    </html>
  );
}
