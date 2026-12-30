import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";

export const appName = "Controle Pendências";
export const appIcon = "/pendencias-192.png";

const siteOrigin = createIsomorphicFn()
  .server(() => getRequestUrl().origin)
  .client(() => window.location.origin);

// Compartilhar só a arte pública, sem caminho da ficha, token ou dados do cliente.
export function brandMeta(title: string, description: string, origin = siteOrigin()) {
  const image = new URL("/controle-pendencias-ficha.jpg", origin).href;
  return [
    { title },
    { name: "description", content: description },
    { property: "og:site_name", content: appName },
    { property: "og:locale", content: "pt_BR" },
    { property: "og:type", content: "website" },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:image", content: image },
    { property: "og:image:type", content: "image/jpeg" },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: appName },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: image },
    { name: "twitter:image:alt", content: appName },
  ];
}
