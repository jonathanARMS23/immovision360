import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ImmoVision360 · Visite Virtuelle IA",
  description: "Visitez nos biens d'exception avec ARIA, votre guide immobilier propulsé par IA.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
