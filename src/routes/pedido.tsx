import { brandMeta } from "@/lib/site-brand";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Shop } from "@/components/Shop";
import { loadCatalog, submitOrder } from "@/lib/shop.functions";

export const Route = createFileRoute("/pedido")({
  head: () => ({
    links: [{ rel: "manifest", href: "/pedido.webmanifest" }],
    meta: [
      ...brandMeta(
        "Monte seu pedido · Controle Pendências",
        "Consulte os preços, escolha seus produtos e envie o pedido.",
      ),
      { name: "apple-mobile-web-app-title", content: "Pedidos" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  loader: () => loadCatalog(),
  component: OrderPage,
  errorComponent: () => (
    <main className="mx-auto max-w-lg p-8">
      Não foi possível carregar a tabela.{" "}
      <a className="underline" href="/pedido">
        Tentar de novo
      </a>
    </main>
  ),
});

function OrderPage() {
  const catalog = Route.useLoaderData();
  const submit = useServerFn(submitOrder);
  return (
    <Shop
      {...catalog}
      send={(data) => submit({ data })}
      openWhatsApp={(url) => window.location.assign(url)}
    />
  );
}
