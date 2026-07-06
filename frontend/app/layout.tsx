import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { Toaster } from "@/components/ui/toast";
import { ErrorBoundary } from "@/components/error-boundary";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: {
    default: "SellMind AI — AI-Powered Facebook Business Automation",
    template: "%s | SellMind AI",
  },
  description:
    "Automate your Facebook page with AI. Reply to messages, comments and orders 24/7. Built for serious sellers.",
  keywords: [
    "Facebook AI",
    "Facebook Messenger bot",
    "AI customer service",
    "SellMind AI",
    "social commerce automation",
  ],
  authors: [{ name: "SellMind AI" }],
  openGraph: {
    title: "SellMind AI — AI-Powered Facebook Business Automation",
    description:
      "Automate your Facebook page with AI. Reply to messages, comments and orders 24/7.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SellMind AI",
    description: "AI-Powered Facebook Business Automation",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <body className="min-h-screen font-sans">
        <ErrorBoundary>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            {children}
            <Toaster />
          </ThemeProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
