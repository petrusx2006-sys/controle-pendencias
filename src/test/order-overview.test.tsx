import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoundView } from "@/routes/index";
import { overview, timing } from "@/lib/order-overview";
import type { Client, Data } from "@/lib/store";

const now = new Date("2026-06-08T15:00:00Z");
const order = (name: string, changes: Partial<Client> = {}): Client => ({
  id: name,
  name,
  orderDate: "2026-06-05",
  deliveryBusinessDays: 1,
  items: [{ id: "i", productId: "p", qty: 2, delivered: false }],
  ...changes,
});
const data = (clients: Client[]): Data => ({
  rounds: [
    { id: "r", name: "Pedidos", products: [{ id: "p", name: "Item A", price: 10 }], clients },
  ],
});
function Panel({ clients }: { clients: Client[] }) {
  const [month, setMonth] = useState("");
  const [period, setPeriod] = useState("pendentes");
  return (
    <RoundView
      data={data(clients)}
      setData={vi.fn()}
      deleteClient={vi.fn()}
      period={period}
      onPeriod={setPeriod}
      month={month}
      onMonth={setMonth}
    />
  );
}

describe("resumo de pedidos", () => {
  afterEach(() => vi.useRealTimers());
  it("considera até três dias úteis como atenção e mantém prazos indefinidos neutros", () => {
    expect(timing(order("Hoje"), now)).toMatchObject({ tone: "soon", text: "Vence hoje" });
    expect(timing(order("Três", { deliveryBusinessDays: 4 }), now).tone).toBe("soon");
    expect(timing(order("Quatro", { deliveryBusinessDays: 5 }), now).tone).toBe("neutral");
    expect(timing(order("Sem prazo", { deliveryBusinessDays: undefined }), now)).toMatchObject({
      tone: "neutral",
      text: "Sem prazo",
    });
    expect(timing({ id: "s", name: "Sem data", items: [] }, now).text).toBe("Sem data");
  });
  it("exclui entregues e cancelados dos alertas e valores pendentes", () => {
    const late = order("Anterior", { orderDate: "2026-06-04" });
    const delivered = order("Fechado", {
      ...late,
      id: "d",
      items: late.items.map((item) => ({ ...item, delivered: true })),
    });
    const stats = overview(
      data([late, order("Hoje"), delivered, { ...late, id: "c", cancelled: true }]),
      now,
    );
    expect(stats).toMatchObject({ pending: 2, late: 1, soon: 1, oldest: 1, pendingValue: 40 });
    expect(stats.entries.map((e) => e.tone)).toEqual(["late", "soon", "done", "neutral"]);
  });
  it("abre alertas de todos os meses mesmo após uma busca e oculta dados pessoais ao fechar", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    render(
      <Panel
        clients={[
          order("Anterior", { orderDate: "2026-05-27" }),
          order("Recente", { cpf: "00000000000" }),
        ]}
      />,
    );
    fireEvent.change(screen.getByLabelText("Mês do pedido"), { target: { value: "2026-06" } });
    fireEvent.change(screen.getByLabelText("Buscar pedidos"), { target: { value: "Recente" } });
    expect(screen.queryByText("Anterior")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Em atraso/ }));
    expect(screen.getByText("Anterior")).toBeInTheDocument();
    expect(screen.queryByText("Recente")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Perto do prazo/ }));
    const toggle = screen.getByRole("button", { name: "Recente" });
    fireEvent.click(toggle);
    expect(screen.queryByText("CPF")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mostrar dados" }));
    expect(screen.getByText("CPF")).toBeInTheDocument();
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(screen.queryByText("CPF")).toBeNull();
  });
  it("mantém a seleção para PDF ao mudar a página e permite limpar tudo", () => {
    render(
      <Panel
        clients={Array.from({ length: 13 }, (_, i) =>
          order("Cliente " + String(i + 1).padStart(2, "0")),
        )}
      />,
    );
    fireEvent.click(screen.getByLabelText("Selecionar Cliente 01 para PDF"));
    fireEvent.click(screen.getByLabelText("Próxima página"));
    fireEvent.click(screen.getByLabelText("Selecionar Cliente 13 para PDF"));
    expect(screen.getByRole("button", { name: /Baixar PDF \(2\)/ })).toBeEnabled();
    fireEvent.click(screen.getByText("Limpar seleção"));
    expect(screen.getByRole("button", { name: /Baixar PDF/ })).toBeDisabled();
  });
});
