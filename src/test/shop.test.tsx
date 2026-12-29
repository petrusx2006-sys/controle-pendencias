import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Shop } from "@/components/Shop";
import { OrderSettings } from "@/components/OrderSettings";
import { catalog, checkoutSchema, quote, type Checkout } from "@/lib/shop";

const products = catalog([
  { id: "a", name: "Azul", price: 10.01, boxPrice: 100.05 },
  { id: "b", name: "Verde", price: 20, boxPrice: 200 },
  { id: "s", name: "Caneta", price: 30 },
  { id: "t", name: "Arquivo", price: 10, archived: true },
]);
const button = (name: string) => screen.getAllByRole("button", { name })[0]!;
const click = (name: string) => fireEvent.click(button(name));

it("permite configurar o WhatsApp depois e bloqueia a finalização sem número", () => {
  const save = vi.fn();
  const { unmount } = render(<OrderSettings phone="" status="saved" onSave={save} />);
  expect(screen.getByLabelText("Link permanente")).toHaveValue(window.location.origin + "/pedido");
  fireEvent.change(screen.getByLabelText("Número com DDD"), {
    target: { value: "+55 (11) 99999-2222" },
  });
  click("Salvar número");
  expect(save).toHaveBeenCalledWith("11999992222");
  unmount();
  render(<Shop products={products} enabled={false} send={vi.fn()} openWhatsApp={vi.fn()} />);
  click("Adicionar Azul");
  expect(button("Continuar para entrega")).toBeDisabled();
  expect(screen.queryByText("Arquivo")).toBeNull();
});

it("combina boxes e avulsos, registra antes do WhatsApp e protege os dados de entrega", async () => {
  const open = vi.fn();
  const send = vi.fn(async (input: Checkout) => {
    expect(open).not.toHaveBeenCalled();
    checkoutSchema.parse(input);
    return { code: "TEST1234", phone: "11999992222" };
  });
  render(<Shop products={products} enabled send={send} openWhatsApp={open} />);
  click("Adicionar Azul");
  click("Avulsos");
  click("Adicionar Caneta");
  click("Box Mix");
  for (let i = 0; i < 4; i++) click("Adicionar Azul");
  for (let i = 0; i < 5; i++) click("Adicionar Verde");
  expect(button("Continuar para entrega")).toBeDisabled();
  expect(screen.getAllByText("Falta 1 unidade").length).toBeGreaterThan(0);
  click("Adicionar Verde");
  expect(button("Adicionar Azul")).toBeDisabled();
  click("Adicionar Mix ao pedido");
  click("Continuar para entrega");
  const delivery = {
    nome_completo: "Teste Cliente",
    cpf: "52998224725",
    telefone: "11999991111",
    email: "teste@example.org",
    cep: "01001000",
    estado: "sp",
    rua: "Rua Exemplo",
    numero: "10",
    bairro: "Centro",
    cidade: "São Paulo",
  };
  for (const [key, value] of Object.entries(delivery))
    fireEvent.change(document.querySelector('[name="' + key + '"]')!, { target: { value } });
  click("Finalizar pedido e abrir WhatsApp");
  await screen.findByText("Pedido TEST1234 recebido");
  expect(send).toHaveBeenCalledOnce();
  const input = send.mock.calls[0]![0];
  expect(input.groups.map((g) => g.kind)).toEqual(["box", "single", "mix"]);
  expect(quote(input.groups, products).total).toBe(29009);
  expect(open).toHaveBeenCalledOnce();
  const url = new URL(open.mock.calls[0]![0]);
  expect(url.origin + url.pathname).toBe("https://wa.me/5511999992222");
  const message = url.searchParams.get("text")!;
  expect(message).toContain("TEST1234");
  expect(message).toContain("290,09");
  for (const v of [input.delivery.cpf, delivery.email, delivery.rua])
    expect(message).not.toContain(v);
}, 10000);
