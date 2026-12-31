import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RoundView } from "@/routes/index";
import { createClientPdfFromData } from "@/lib/client-pdf";
import type { Client, Data } from "@/lib/store";

vi.mock("@/lib/client-pdf", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/client-pdf")>()),
  createClientPdfFromData: vi.fn(() => new Blob(["pdf"], { type: "application/pdf" })),
  downloadClientPdf: vi.fn(async () => {}),
}));

const client = (id: string, name: string, orderDate: string, delivered = false): Client => ({
  id,
  name,
  orderDate,
  createdAt: "2026-12-29T12:00:00Z",
  items: [{ id: `item-${id}`, productId: "same-id", qty: 1, delivered }],
});
const data: Data = {
  rounds: [
    {
      id: "first",
      name: "Primeiro",
      products: [{ id: "same-id", name: "Produto A", price: 10 }],
      clients: [
        client("new", "Novo", "2026-12-20"),
        client("delivered", "Entregue", "2025-01-01", true),
      ],
    },
    {
      id: "second",
      name: "Segundo",
      products: [{ id: "same-id", name: "Produto B", price: 20 }],
      clients: [
        client("old", "Antigo", "2026-09-25"),
        { ...client("cancel", "Cancelado", "2025-01-01"), cancelled: true },
      ],
    },
  ],
};

describe("lista de pendentes", () => {
  it("exibe pedidos de todos os catálogos pela data do pedido e preserva as fichas de origem", () => {
    const setData = vi.fn();
    render(<RoundView data={data} setData={setData} deleteClient={vi.fn()} period="pendentes" />);
    const dates = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(dates).toEqual(["25/09/2026", "20/12/2026"]);
    expect(screen.queryByText("Entregue")).not.toBeInTheDocument();
    expect(screen.queryByText("Cancelado")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Antigo/ }));
    fireEvent.change(screen.getByLabelText("Data do pedido"), { target: { value: "2026-09-26" } });
    const updated = setData.mock.calls.at(-1)![0] as Data;
    expect(updated.rounds[0]!.clients[0]!.orderDate).toBe("2026-12-20");
    expect(updated.rounds[1]!.clients[0]!.orderDate).toBe("2026-09-26");
  });

  it("mantém os produtos de cada catálogo ao exportar fichas selecionadas", () => {
    render(<RoundView data={data} setData={vi.fn()} deleteClient={vi.fn()} period="pendentes" />);
    fireEvent.click(screen.getByLabelText("Selecionar Antigo para PDF"));
    fireEvent.click(screen.getByLabelText("Selecionar Novo para PDF"));
    fireEvent.click(screen.getByRole("button", { name: /Baixar PDF/ }));
    expect(vi.mocked(createClientPdfFromData)).toHaveBeenCalledWith([
      expect.objectContaining({ name: "Novo", products: [{ name: "Produto A", quantity: 1 }] }),
      expect.objectContaining({ name: "Antigo", products: [{ name: "Produto B", quantity: 1 }] }),
    ]);
  });
});

it("abre contato pelo WhatsApp sem gerar link ou cobrança", () => {
  const call = vi.spyOn(window, "open").mockImplementation(() => null);
  const customer = { ...client("a", "Ana", "2026-12-20"), telefone: "11987654321" };
  const sample: Data = {
    rounds: [{ id: "r", name: "Pedidos", products: [], clients: [customer] }],
  };
  render(<RoundView data={sample} setData={vi.fn()} deleteClient={vi.fn()} period="pendentes" />);
  fireEvent.click(screen.getByRole("button", { name: /Ana/ }));
  fireEvent.click(screen.getByRole("button", { name: "WhatsApp" }));
  const url = new URL(call.mock.calls[0]![0] as string);
  expect(url.origin + url.pathname).toBe("https://wa.me/5511987654321");
  expect(url.searchParams.get("text")).toContain("organização China de Verdade");
  expect(url.searchParams.get("text")).toContain("sobre o seu pedido");
  expect(url.searchParams.get("text")).not.toContain("http");
  fireEvent.click(screen.getByRole("button", { name: "Pagamento e comprovantes" }));
  expect(screen.queryByText("Cobrar no WhatsApp")).toBeNull();
  expect(screen.queryByText("Copiar link do cliente")).not.toBeInTheDocument();
  call.mockRestore();
});

it("abre dados, produtos e pagamento imediatamente dentro dos respectivos blocos", () => {
  const sample: Data = {
    rounds: [
      {
        id: "r",
        name: "Pedidos",
        products: [{ id: "p", name: "Produto Teste", price: 12 }],
        clients: [
          {
            ...client("c", "Ana", "2026-12-20"),
            items: [{ id: "i", productId: "p", qty: 2, delivered: false }],
          },
        ],
      },
    ],
  };
  render(<RoundView data={sample} setData={vi.fn()} deleteClient={vi.fn()} period="pendentes" />);
  fireEvent.click(screen.getByRole("button", { name: /Ana/ }));
  const dataButton = screen.getByRole("button", { name: "Mostrar dados" });
  const dataSection = dataButton.parentElement!;
  fireEvent.click(dataButton);
  expect(dataButton).toHaveAttribute("aria-expanded", "true");
  expect(dataSection.querySelector('input[autocomplete="postal-code"]')).toBeInTheDocument();
  const itemButton = screen.getByRole("button", { name: "Conferir itens" });
  const itemSection = itemButton.parentElement!;
  fireEvent.click(itemButton);
  expect(itemButton).toHaveAttribute("aria-expanded", "true");
  expect(itemSection.querySelector("table")).toBeInTheDocument();
  expect(dataSection.querySelector('input[autocomplete="postal-code"]')).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Ocultar itens" }));
  expect(itemSection.querySelector("table")).toBeNull();
  const payButton = screen.getByRole("button", { name: "Pagamento e comprovantes" });
  const paySection = payButton.parentElement!;
  fireEvent.click(payButton);
  expect(paySection).toHaveTextContent("Confirmar pagamento");
});

it("mostra liberação parcial e completa na própria linha do produto", () => {
  const customer = {
    ...client("a", "Ana", "2026-12-20"),
    items: [{ id: "i", productId: "p", qty: 2, delivered: false }],
  };
  const sample: Data = {
    rounds: [
      {
        id: "r",
        name: "Pedidos",
        products: [{ id: "p", name: "CBL", price: 10 }],
        clients: [customer],
      },
    ],
    inventory: { balances: { p: 2 }, releases: { a: { i: 1 } }, movements: [], operations: [] },
  };
  const { rerender } = render(
    <RoundView data={sample} setData={vi.fn()} deleteClient={vi.fn()} period="pendentes" />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Ana/ }));
  expect(screen.getByText("1 de 2 liberado(s) · faltam 1")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Conferir itens" }));
  const checkbox = screen.getByRole("checkbox", { name: "Marcar CBL como entregue" });
  expect(checkbox).not.toBeChecked();
  expect(checkbox).toBeDisabled();
  expect(checkbox.closest("tr")).toHaveClass("bg-amber-50");
  const full = structuredClone(sample);
  full.inventory!.releases["a"]!["i"] = 2;
  full.rounds[0]!.clients[0]!.items[0]!.delivered = true;
  rerender(<RoundView data={full} setData={vi.fn()} deleteClient={vi.fn()} period="todos" />);
  expect(screen.getByRole("checkbox", { name: "Marcar CBL como entregue" })).toBeChecked();
  expect(
    screen.getByRole("checkbox", { name: "Marcar CBL como entregue" }).closest("tr"),
  ).toHaveClass("bg-delivered");
});
