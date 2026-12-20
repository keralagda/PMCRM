import type { ReactNode } from "react";
import "./globals.css";
import { ExperienceProvider } from "@/app/components/Experience";
import Shell from "@/app/components/Shell";

export const metadata = { title: "Powerline Machinery Platform" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "Inter, system-ui, sans-serif", background: "#f8fafc", color: "#1e293b" }}>
        <ExperienceProvider>
          <Shell>{children}</Shell>
        </ExperienceProvider>
      </body>
    </html>
  );
}
