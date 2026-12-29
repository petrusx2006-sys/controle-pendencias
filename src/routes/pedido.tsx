import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Shop } from "@/components/Shop";
import { loadCatalog, submitOrder } from "@/lib/shop.functions";

export const Route = createFileRoute("/pedido")({
  head: () => ({
    meta: [
      { title: "Monte seu pedido" },
      { name: "description", content: "Consulte os produtos, monte seus boxes e envie o pedido." },
      { property: "og:title", content: "Monte seu pedido" },
      {
        property: "og:description",
        content: "Consulte os preços, escolha seus produtos e envie o pedido.",
      },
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
