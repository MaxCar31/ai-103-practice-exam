import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const imageUrl = `${protocol}://${host}/og-v2.png`;

  return {
    title: "Examen de práctica AI-103 | Aplicaciones y agentes de Azure AI",
    description:
      "Simulador completo y no oficial del examen de práctica AI-103, alineado con la guía de habilidades de Microsoft de abril de 2026.",
    openGraph: {
      title: "Examen de práctica AI-103",
      description: "226 preguntas originales · 51 por intento · 9 desplegables de código",
      type: "website",
      images: [{ url: imageUrl, width: 1731, height: 909, alt: "Examen de práctica AI-103" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Examen de práctica AI-103",
      description: "Práctica alineada con el esquema oficial para Developing AI Apps and Agents on Azure",
      images: [imageUrl],
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
