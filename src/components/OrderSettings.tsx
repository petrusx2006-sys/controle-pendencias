import { useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { formatPhone } from "@/lib/cpf";
import { localPhone, validPhone } from "@/lib/shop";
import type { SyncStatus } from "@/lib/cloud-store";

export function OrderSettings({
  phone,
  onSave,
  status,
}: {
  phone: string;
  onSave: (value: string) => void;
  status: SyncStatus;
}) {
  const [value, setValue] = useState(formatPhone(localPhone(phone)));
  const [copied, setCopied] = useState("");
  const link = window.location.origin + "/pedido";
  const active = validPhone(phone) && status === "saved";
  const changed = localPhone(value) !== localPhone(phone);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("Link copiado.");
    } catch {
      setCopied("Selecione o endereço acima e copie o link.");
    }
  };
  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <h2 className="text-xl font-semibold">Pedidos pelo link</h2>
      <div className="space-y-3 rounded-xl border p-5">
        <h3 className="font-semibold">WhatsApp de recebimento</h3>
        <p className="text-sm text-muted-foreground">
          O cliente salva o pedido em Pendentes e confirma o envio da mensagem no WhatsApp. Sem
          número, o catálogo fica disponível apenas para consulta e montagem.
        </p>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (validPhone(value)) onSave(localPhone(value));
          }}
        >
          <label className="flex-1 space-y-1 text-sm">
            Número com DDD
            <Input
              type="tel"
              autoComplete="off"
              placeholder="(11) 99999-9999"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          <Button disabled={!validPhone(value) || !changed}>Salvar número</Button>
          {phone && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setValue("");
                onSave("");
              }}
            >
              Pausar pedidos
            </Button>
          )}
        </form>
        {changed && !validPhone(value) && (
          <p className="text-sm text-destructive">Informe o DDD e o número brasileiro.</p>
        )}
        {active && (
          <p className="flex items-center gap-2 text-sm">
            <Check size={16} /> Recebendo pedidos em {formatPhone(phone)}
          </p>
        )}
      </div>
      <div className="space-y-3 rounded-xl border p-5">
        <h3 className="font-semibold">Link permanente</h3>
        <p className="text-sm text-muted-foreground">
          Use o mesmo link para todos os clientes. Para compartilhar, abra este painel no site
          publicado.
        </p>
        <Input
          aria-label="Link permanente"
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
        />
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a href={link} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
              Ver catálogo
            </a>
          </Button>
          <Button variant="outline" onClick={copy}>
            <Copy />
            Copiar link
          </Button>
          {active && (
            <Button asChild>
              <a
                href={
                  "https://wa.me/?text=" +
                  encodeURIComponent("Escolha seus produtos e faça o pedido por aqui " + link)
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle />
                Compartilhar
              </a>
            </Button>
          )}
        </div>
        <p role="status" className="text-sm">
          {copied}
        </p>
      </div>
    </section>
  );
}
