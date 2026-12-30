import { brandMeta } from "@/lib/site-brand";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/cadastro/")({
  head: () => ({
    meta: brandMeta(
      "Cadastro de entrega · Controle Pendências",
      "Use o link pessoal enviado pela organização.",
    ),
  }),
  component: () => (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Cadastro para entrega</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Agora cada cliente tem o seu próprio link. Peça à organização o seu link pessoal para
        informar CPF e endereço.
      </p>
    </div>
  ),
});
