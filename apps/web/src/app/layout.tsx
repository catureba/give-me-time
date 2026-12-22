import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Give Me Time",
  description: "Organizador pessoal de tarefas",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${geist.className} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
