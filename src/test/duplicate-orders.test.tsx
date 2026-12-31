import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { WhatsappImport } from "@/components/WhatsappImport";
import { findPreviousOrders } from "@/lib/duplicate-orders";
import { buildWhatsappOrder } from "@/lib/whatsapp-import";
import type { Client, Round } from "@/lib/store";

const products = [
  { id: "p", name: "Produto A 10mg", price: 20 },
  { id: "q", name: "Produto B 20mg", price: 30 },
];
const client: Client = {
  id: "one",
  name: "João Exemplo",
  cpf: "123.456.789-00",
  telefone: "(11) 99999-2222",
  email: "exemplo@example.org",
  orderDate: "2025-03-05",
  items: [{ id: "1", productId: "p", qty: 2, delivered: false }],
};
const round: Round = { id: "main", name: "Principal", products, clients: [client] };
const form = "NOME: Joao Exemplo\nCPF: 123 456 789 00\nPEDIDO:\n2 Produto A 10mg";
const paste = (value: string) =>
  fireEvent.change(screen.getByLabelText(/novo cliente/i), { target: { value } });
const button = (name: string) => screen.getByRole("button", { name });
const add = () => fireEvent.click(button("Adicionar cliente"));
const save = () => button("Cadastrar cliente e pedido");

it("avisa assim que a mesma mensagem é colada pela segunda vez e exige confirmação", () => {
  const saved = vi.fn();
  function Panel() {
    const [clients, setClients] = useState<Client[]>([]);
    return (
      <WhatsappImport
        products={products}
        rounds={[{ ...round, clients }]}
        onSaveName={vi.fn()}
        onSave={(draft, orderDate) => {
          saved();
          setClients([...clients, { ...buildWhatsappOrder(draft, products).client, orderDate }]);
        }}
      />
    );
  }
  render(<Panel />);
  fireEvent.change(screen.getByLabelText("Data do pedido"), { target: { value: "2025-03-05" } });
  paste(form);
  add();
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(save());
  expect(saved).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText("Data do pedido"), { target: { value: "2026-02-09" } });
  paste(form);
  expect(screen.getByRole("alert")).toHaveTextContent("Possível ficha repetida");
  expect(screen.getByRole("alert")).toHaveTextContent("05/03/2025 · Pendente");
  expect(screen.getByRole("alert")).not.toHaveTextContent("123 456");
  add();
  expect(save()).toBeDisabled();
  fireEvent.click(save());
  expect(saved).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("checkbox"));
  expect(save()).toBeEnabled();
  fireEvent.change(screen.getByLabelText("Data do pedido"), { target: { value: "2026-02-10" } });
  expect(save()).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(save());
  expect(saved).toHaveBeenCalledTimes(2);
});

it("reavalia alterações de quantidade, cliente e produto sem bloquear compras diferentes", () => {
  const saved = vi.fn();
  render(
    <WhatsappImport products={products} rounds={[round]} onSaveName={vi.fn()} onSave={saved} />,
  );
  paste(form);
  add();
  fireEvent.click(screen.getByRole("checkbox"));
  const quantity = screen.getByLabelText("Quantidade");
  fireEvent.change(quantity, { target: { value: "3" } });
  expect(screen.getByRole("alert")).toHaveTextContent("Cliente já cadastrado");
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(save()).toBeEnabled();
  fireEvent.change(quantity, { target: { value: "2" } });
  expect(save()).toBeDisabled();
  fireEvent.change(screen.getByLabelText("CPF"), { target: { value: "99988877766" } });
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.change(screen.getByLabelText("CPF"), { target: { value: "12345678900" } });
  expect(save()).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Produto da tabela"), { target: { value: "q" } });
  fireEvent.click(save());
  expect(saved).toHaveBeenCalledOnce();
});

it("sinaliza nomes iguais no cadastro simples e descarta só a nova ficha", () => {
  const saved = vi.fn();
  render(
    <WhatsappImport products={products} rounds={[round]} onSaveName={saved} onSave={vi.fn()} />,
  );
  paste("  JOAO    EXEMPLO ");
  expect(screen.getByRole("alert")).toHaveTextContent("Já existe uma ficha com esse nome");
  expect(button("Adicionar cliente")).toBeDisabled();
  fireEvent.click(button("Descartar nova ficha"));
  expect(screen.getByLabelText(/novo cliente/i)).toHaveValue("");
  expect(saved).not.toHaveBeenCalled();
  paste("João Exemplo");
  fireEvent.click(screen.getByRole("checkbox"));
  add();
  expect(saved).toHaveBeenCalledOnce();
});

it("usa contato e nome sem CPF e não confunde CPFs distintos ou familiares com o mesmo telefone", () => {
  const person = { name: "Joao exemplo", phone: "+55 11 99999-2222" };
  expect(findPreviousOrders(person, [round])[0]?.reason).toBe("nome e celular");
  expect(
    findPreviousOrders({ name: person.name, email: "EXEMPLO@example.org" }, [round])[0]?.reason,
  ).toBe("nome e e-mail");
  expect(findPreviousOrders({ ...person, cpf: "55566677788" }, [round])).toHaveLength(0);
  expect(findPreviousOrders({ ...person, name: "Maria" }, [round])).toHaveLength(0);
  expect(findPreviousOrders({ ...person, phone: "11977778888" }, [round])).toHaveLength(0);
});

it("prioriza pedidos com os mesmos itens em qualquer ordem e soma linhas repetidas de catálogos anteriores", () => {
  const old: Round = {
    id: "old",
    name: "Anterior",
    products: [
      { id: "x", name: "Produto A 10 mg", price: 50 },
      { ...products[1]!, id: "y" },
    ],
    clients: [
      {
        ...client,
        id: "old",
        orderDate: "2024-02-01",
        items: [
          { id: "2", productId: "y", qty: 1, delivered: true },
          { id: "3", productId: "x", qty: 2, delivered: true },
        ],
      },
      { ...client, id: "other", orderDate: "2025-12-12", cancelled: true, items: [] },
    ],
  };
  const items = ["p", "q", "p"].map((productId) => ({
    productId,
    quantity: 1,
    name: "item",
    source: "",
  }));
  const matches = findPreviousOrders({ name: client.name, items }, [round, old]);
  expect(matches.map((m) => [m.sameItems, m.status])).toEqual([
    [true, "Entregue"],
    [false, "Cancelado"],
    [false, "Pendente"],
  ]);
  expect(
    findPreviousOrders({ name: client.name, items: [{ name: "item", quantity: 2, source: "" }] }, [
      round,
    ])[0]?.sameItems,
  ).toBe(false);
});

it("deixa cadastrar novamente após remover a ficha, mas continua alertando se outra ficha coincidir", () => {
  const draft = {
    name: client.name,
    cpf: client.cpf!,
    items: [{ name: "Produto A 10mg", quantity: 2, productId: "p", source: "" }],
  };
  expect(findPreviousOrders(draft, [{ ...round, clients: [] }])).toEqual([]);
  expect(findPreviousOrders(draft, [{ ...round, clients: [client] }])).toHaveLength(1);
});
