import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const APP_NAME = "Lê AÍ";
const TAGLINE = "Entenda seus direitos. Proteja seu lar.";
const DESCRIPTION =
  "Fotografe contratos, propostas de cartão, contas de luz ou avisos de corte e receba orientação em português simples, com fontes oficiais. Gratuito. O Lê AÍ não é advogado e não substitui orientação jurídica profissional.";

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — ${TAGLINE}`,
    template: `%s · ${APP_NAME}`,
  },
  description: DESCRIPTION,
  applicationName: APP_NAME,
  authors: [{ name: "Team K-MAP" }],
  keywords: [
    "direitos do consumidor",
    "contrato",
    "Procon-SP",
    "Defensoria Pública SP",
    "conta de luz",
    "aviso de corte",
    "Perus",
    "São Paulo",
  ],
  // Phone numbers are rendered as explicit tel: links; avoid iOS auto-linking random digits like CNPJs.
  formatDetection: { telephone: false, email: false, address: false },
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: "black-translucent",
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: APP_NAME,
    title: `${APP_NAME} — ${TAGLINE}`,
    description: DESCRIPTION,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#5E636B",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="pt-BR" dir="ltr" className={`${outfit.variable} h-full antialiased`}>
      <body className="min-h-dvh font-sans">
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-full focus:bg-lime focus:px-5 focus:py-3 focus:font-semibold focus:text-ink"
        >
          Pular para o conteúdo
        </a>
        <div
          id="conteudo"
          className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col bg-graphite min-[30rem]:my-6 min-[30rem]:min-h-[calc(100dvh-3rem)] min-[30rem]:overflow-clip min-[30rem]:rounded-[2.75rem] min-[30rem]:shadow-[0_40px_80px_-30px_rgb(20_22_27/0.6)]"
        >
          {children}
        </div>
      </body>
    </html>
  );
}
