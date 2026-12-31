import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { InventoryPanel, ReleaseStock } from "@/components/Inventory";
const api = vi.hoisted(() => ({ readInventory: vi.fn(), updateInventory: vi.fn() }));
vi.mock("@/lib/inventory.functions", () => api);
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
const products = [{ id: "a", name: "Produto A", price: 10 }];
it("oferece botões de adicionar e retirar com a quantidade digitada ou uma unidade", async () => {
  api.readInventory.mockResolvedValue({
    balances: { a: 4 },
    releases: {},
    movements: [],
    operations: [],
  });
  api.updateInventory.mockResolvedValue({ ok: true });
  render(<InventoryPanel products={products} />);
  await screen.findByText("Produto A");
  const input = screen.getByLabelText("Quantidade para movimentar");
  fireEvent.change(input, { target: { value: "23" } });
  fireEvent.click(screen.getByRole("button", { name: "Adicionar ao estoque" }));
  await waitFor(() =>
    expect(api.updateInventory).toHaveBeenCalledWith({
      data: expect.objectContaining({ kind: "adjustment", productId: "a", delta: 23 }),
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Retirar do estoque" })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Retirar do estoque" }));
  await waitFor(() =>
    expect(api.updateInventory).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ delta: -1 }),
    }),
  );
});
it("permite selecionar e liberar parte do pedido, mantendo a entrega separada", async () => {
  api.readInventory.mockResolvedValue({
    balances: { a: 8 },
    releases: { c: { i: 2 } },
    movements: [],
    operations: [],
  });
  api.updateInventory.mockResolvedValue({ ok: true });
  const client = {
    id: "c",
    name: "Cliente",
    items: [{ id: "i", productId: "a", qty: 10, delivered: false }],
  };
  render(<ReleaseStock client={client} products={products} disabled={false} />);
  fireEvent.click(screen.getByText("Liberar produtos do estoque"));
  await screen.findByText(/Pedido 10/);
  fireEvent.click(screen.getByLabelText("Selecionar Produto A"));
  const amount = screen.getByLabelText("Liberar Produto A");
  expect(amount).toHaveValue(1);
  fireEvent.change(amount, { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirmar liberação" }));
  await waitFor(() =>
    expect(api.updateInventory).toHaveBeenCalledWith({
      data: expect.objectContaining({
        kind: "release",
        clientId: "c",
        lines: [{ itemId: "i", qty: 3 }],
      }),
    }),
  );
  expect(client.items[0]!.delivered).toBe(false);
  expect(
    within(screen.getByText(/Pedido 10/).parentElement!).getByText(/Estoque 8/),
  ).toBeInTheDocument();
});
