import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { TooltipProvider } from "radix-ui/tooltip";
import { Toaster } from "sonner";
import { AppShell } from "@/components/AppShell";
import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/ui/themes";


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets : ["latin"],
  axes :["opsz"],
})

export const metadata: Metadata = {
  title: "Outpost : Agentic Workspace",
  description: "An AI agent that draws and writes alongside for you and your team, live.",
};


export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    
     <ClerkProvider
         appearance={{
        theme: dark,
        variables: { colorPrimary: "oklch(0.74 0.16 55)" },
      }}
     >

    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
      <TooltipProvider>
          <AppShell>
              {children}
          </AppShell>
      </TooltipProvider>
      

      <Toaster richColors/>
    </html>

    </ClerkProvider>
  );
}
