import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "RRHH",
    template: "%s · RRHH",
  },
  description: "Personal, categorías, disciplina, vacaciones y liquidación de sueldos.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={inter.variable}>
      <body className="min-h-svh bg-canvas text-text">{children}</body>
    </html>
  );
}
