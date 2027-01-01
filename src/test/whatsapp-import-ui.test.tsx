import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WhatsappImport } from "@/components/WhatsappImport";

describe("cadastro por mensagem", () => {
  it("permite conferir e corrigir os dados antes de cadastrar", () => {
    const save = vi.fn();
    const saveName = vi.fn();
    render(
      <WhatsappImport
        onSave={save}
        onSaveName={saveName}
        products={[{ id: "p1", name: "Produto A", price: 17 }]}
      />,
    );
    fireEvent.change(screen.getByLabelText("Data do pedido"), { target: { value: "2026-02-12" } });
    fireEvent.change(screen.getByLabelText(/novo cliente/i), {
      target: {
        value:
          "NOME: Pessoa Exemplo\nCPF: 123.456.789-00\nRUA: Rua Exemplo\nCEP: 12345-000\nPEDIDO:\nProduto A\t2",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
    expect(save).not.toHaveBeenCalled();
    expect(saveName).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Nome")).toHaveValue("Pessoa Exemplo");
    expect(screen.getByLabelText("CPF")).toHaveValue("123.456.789-00");
    expect(screen.getByLabelText("Endereço")).toHaveValue("Rua Exemplo");
    expect(screen.getByLabelText("CEP")).toHaveValue("12345-000");
    fireEvent.change(screen.getByLabelText("Quantidade"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: /cadastrar cliente e pedido/i }));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Pessoa Exemplo",
        items: [expect.objectContaining({ name: "Produto A", quantity: 3 })],
      }),
      "2026-02-12",
    );
  });

  it("continua permitindo cadastrar apenas um nome", () => {
    const saveName = vi.fn();
    render(<WhatsappImport onSave={vi.fn()} onSaveName={saveName} />);
    fireEvent.change(screen.getByLabelText("Data do pedido"), { target: { value: "2026-01-15" } });
    fireEvent.change(screen.getByLabelText(/novo cliente/i), {
      target: { value: "Pessoa Exemplo" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
    expect(saveName).toHaveBeenCalledWith("Pessoa Exemplo", "2026-01-15");
  });

  it("permite vincular o item ao produto da tabela antes de salvar", () => {
    const save = vi.fn();
    render(
      <WhatsappImport
        onSave={save}
        onSaveName={vi.fn()}
        products={[{ id: "p1", name: "Produto da tabela", price: 17 }]}
      />,
    );
    fireEvent.change(screen.getByLabelText(/novo cliente/i), {
      target: { value: "Nome: Pessoa Exemplo\nItens:\n2× Nome recebido: R$ 999,00" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
    fireEvent.change(screen.getByLabelText("Produto da tabela"), { target: { value: "p1" } });
    fireEvent.click(screen.getByRole("button", { name: /cadastrar cliente e pedido/i }));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [expect.objectContaining({ name: "Nome recebido", quantity: 2, productId: "p1" })],
      }),
      expect.any(String),
    );
  });
  it("exige escolher um produto existente e mostra sugestões quando falta a dose", () => {
    const save = vi.fn();
    render(
      <WhatsappImport
        onSave={save}
        onSaveName={vi.fn()}
        products={[
          { id: "10", name: "TESAMORELIN 10mg", price: 163 },
          { id: "20", name: "TESAMORELIN 20mg", price: 244 },
        ]}
      />,
    );
    fireEvent.change(screen.getByLabelText(/novo cliente/i), {
      target: { value: "Nome: Pessoa Exemplo\nItens:\n2 tesa" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
    expect(screen.getByRole("button", { name: /cadastrar cliente e pedido/i })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "TESAMORELIN 20mg" }));
    fireEvent.click(screen.getByRole("button", { name: /cadastrar cliente e pedido/i }));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [expect.objectContaining({ productId: "20", quantity: 2 })],
      }),
      expect.any(String),
    );
  });

  it("não permite cadastrar itens quando não há produtos na tabela", () => {
    render(<WhatsappImport onSave={vi.fn()} onSaveName={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/novo cliente/i), {
      target: { value: "Nome: Pessoa Exemplo\nItens:\n2 Produto" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
    expect(screen.getByRole("button", { name: /cadastrar cliente e pedido/i })).toBeDisabled();
  });
});

it("confere o formulário com abreviações e destaca dosagens incertas", () => {
  const products = [
    { id: "w", name: "WOLVERINE (BPC157 + TB500) 20mg", price: 150.16 },
    { id: "ss", name: "SS-31", price: 259.99 },
    { id: "m", name: "MOTS-C 40mg", price: 218.05 },
    { id: "n", name: "NAD+ 1000mg", price: 110.84 },
    { id: "r", name: "RETATRUTIDA 60mg", price: 191.9 },
    { id: "rita", name: "RITA 60mg (Retatrutida Marca China de Verdade)", price: 215 },
    { id: "t", name: "TIRZEPATIDA 60mg", price: 174.6 },
    { id: "tereza", name: "TEREZA 60mg (Tirzepatida Marca China de Verdade)", price: 195 },
    { id: "c", name: "CAGRILINTIDE 10mg", price: 199.85 },
    { id: "k", name: "KPV 10mg", price: 137.09 },
    { id: "s", name: "Selank + Semax 20mg", price: 139.6 },
    { id: "can", name: "Caneta Synedica (Retatrutida 40mg)", price: 300 },
  ];
  render(<WhatsappImport onSave={vi.fn()} onSaveName={vi.fn()} products={products} />);
  fireEvent.change(screen.getByLabelText(/novo cliente/i), {
    target: {
      value: [
        "*FORMULÁRIO DE ENTREGA",
        "NOME: Pessoa Exemplo",
        "PEDIDO:",
        "3 tb + bpc 20mg",
        "1 ss31 50mg",
        "1 motsc 40mg",
        "1 nad1000",
        "11 reta 60mg",
        "7 tirze 60mg",
        "1 cagri 10mg",
        "1 kpv 10mg",
        "1 semax + selank 10mg",
        "1 caneta SYNEDICA",
        "Forma de pagamento :",
        "Pix",
      ].join("\n"),
    },
  });
  fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
  const selects = screen.getAllByLabelText("Produto da tabela");
  expect(selects.map((element) => (element as HTMLSelectElement).value)).toEqual([
    "w",
    "",
    "m",
    "",
    "r",
    "t",
    "c",
    "k",
    "",
    "",
  ]);
  expect(screen.getAllByText(/Não identificado automaticamente/)).toHaveLength(4);
  expect(screen.getByRole("button", { name: "SS-31" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "NAD+ 1000mg" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Selank + Semax 20mg" })).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Caneta Synedica (Retatrutida 40mg)" }),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Forma de pagamento")).toHaveValue("Pix");
  expect(screen.getByRole("button", { name: /cadastrar cliente e pedido/i })).toBeDisabled();
});

it("identifica BB como a combinação da tabela no cadastro da ficha", () => {
  const products = [{ id: "combo", name: "BPC157 + TB500 20mg", price: 100 }];
  const save = vi.fn();
  render(<WhatsappImport onSave={save} onSaveName={vi.fn()} products={products} />);
  fireEvent.change(screen.getByLabelText(/novo cliente/i), {
    target: { value: "NOME: Cliente Teste\nPEDIDO:\n2 BB" },
  });
  fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
  expect(screen.getByLabelText("Produto da tabela")).toHaveValue("combo");
  fireEvent.click(screen.getByRole("button", { name: /cadastrar cliente e pedido/i }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      items: [expect.objectContaining({ productId: "combo", quantity: 2 })],
    }),
    expect.any(String),
  );
});

it("reconhece água bac na ficha como a água bacteriostática do catálogo", () => {
  const products = [
    { id: "water3", name: "Água Bacteriostática 3ml", price: 10 },
    { id: "other", name: "Águas para peptídeos", price: 5 },
  ];
  const save = vi.fn();
  render(<WhatsappImport onSave={save} onSaveName={vi.fn()} products={products} />);
  fireEvent.change(screen.getByLabelText(/novo cliente/i), {
    target: { value: "NOME: Cliente Teste\nPEDIDO:\n2 água bac" },
  });
  fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
  expect(screen.getByLabelText("Produto da tabela")).toHaveValue("water3");
  fireEvent.click(screen.getByRole("button", { name: /cadastrar cliente e pedido/i }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      items: [expect.objectContaining({ productId: "water3", quantity: 2 })],
    }),
    expect.any(String),
  );
});
