import type { ReactNode } from "react";
import "./globals.css";
import { ExperienceProvider } from "@/app/components/Experience";
import Shell from "@/app/components/Shell";

export const metadata = { title: "Powerline Machinery Platform" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ExperienceProvider>
          <Shell>{children}</Shell>
        </ExperienceProvider>
      </body>
    </html>
  );
}
