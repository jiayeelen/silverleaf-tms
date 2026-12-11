import type { Metadata } from "next";
import { Public_Sans } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { UpdateWatcher } from "@/components/update-watcher";
import "./globals.css";

const publicSans = Public_Sans({ variable: "--font-sans", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "Training Management System", template: "%s · Training Management System" },
  description: "Employee training applications, approvals, records and compliance for Silverleaf General Hospital (fictional).",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${publicSans.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <TooltipProvider>
            {children}
            <Toaster position="top-right" closeButton />
            <UpdateWatcher />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
