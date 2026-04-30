import type {Metadata} from 'next';
import './globals.css';
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: 'StarKB — GitHub Stars Knowledge Base',
  description: 'Transform your GitHub stars into an AI-powered knowledge base',
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    // "dark" class activates the dark theme CSS variables in globals.css
    <html lang="en" className={cn("dark font-sans", geist.variable)}>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
