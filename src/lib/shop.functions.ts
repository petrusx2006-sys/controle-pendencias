import { createServerFn } from "@tanstack/react-start";
import { catalog, checkoutSchema, validPhone, type Checkout } from "./shop";

export const loadCatalog = createServerFn({ method: "GET" }).handler(async () => {
  const { setResponseHeader } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "no-store");
  const { snapshot } = await import("./orders.server");
  const { state } = await snapshot();
  return {
    products: catalog(state?.rounds[0]?.products ?? []),
    enabled: validPhone(state?.orderPhone ?? ""),
  };
});

export const submitOrder = createServerFn({ method: "POST" })
  .validator((input: Checkout) => checkoutSchema.safeParse(input).data ?? null)
  .handler(async ({ data }) => {
    if (!data) return { error: "Confira os dados de entrega e o pedido." } as const;
    const { receiveOrder } = await import("./orders.server");
    const { allowAttempt } = await import("./limits.server");
    try {
      if (!(await allowAttempt("order")))
        return { error: "Muitos envios. Aguarde 10 minutos antes de tentar novamente." } as const;
      return await receiveOrder(data);
    } catch {
      return {
        error: "Não foi possível confirmar o pedido. Tente novamente nesta página.",
      } as const;
    }
  });
