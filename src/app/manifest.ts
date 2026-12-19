import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lê AÍ — Entenda seus direitos. Proteja seu lar.",
    short_name: "Lê AÍ",
    description:
      "Orientação em português simples sobre contratos, cartões, contas de luz e avisos de corte, com fontes oficiais. Não substitui um advogado.",
    lang: "pt-BR",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#5E636B",
    theme_color: "#5E636B",
    categories: ["utilities", "education", "finance"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
