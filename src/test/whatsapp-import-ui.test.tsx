import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WhatsappImport } from "@/components/WhatsappImport";

describe("cadastro por mensagem", () => {
  it("permite conferir e corrigir os dados antes de cadastrar", () => {
    const save = vi.fn();
    const saveName = vi.fn();
    render(<WhatsappImport onSave={save} onSaveName={saveName} products={[{ id: "p1", name: "Produto A", price: 17 }]} />);
    fireEvent.change(screen.getByLabelText("Data do pedido"), { target: { value: "2026-02-12" } });
    fireEvent.change(screen.getByLabelText(/novo cliente/i), { target: { value: "NOME: Pessoa Exemplo\nCPF: 123.456.789-00\nRUA: Rua Exemplo\nCEP: 12345-000\nPEDIDO:\nProduto A\t2" } });
    fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
    expect(save).not.toHaveBeenCalled();
    expect(saveName).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Nome")).toHaveValue("Pessoa Exemplo");
    expect(screen.getByLabelText("CPF")).toHaveValue("123.456.789-00");
    expect(screen.getByLabelText("Endereço")).toHaveValue("Rua Exemplo");
    expect(screen.getByLabelText("CEP")).toHaveValue("12345-000");
    fireEvent.change(screen.getByLabelText("Quantidade"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: /cadastrar cliente e pedido/i }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: "Pessoa Exemplo", items: [expect.objectContaining({ name: "Produto A", quantity: 3 })] }), "2026-02-12");
  });

  it("continua permitindo cadastrar apenas um nome", () => {
    const saveName = vi.fn();
    render(<WhatsappImport onSave={vi.fn()} onSaveName={saveName} />);
    fireEvent.change(screen.getByLabelText("Data do pedido"), { target: { value: "2026-01-15" } });
    fireEvent.change(screen.getByLabelText(/novo cliente/i), { target: { value: "Pessoa Exemplo" } });
    fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
    expect(saveName).toHaveBeenCalledWith("Pessoa Exemplo", "2026-01-15");
  });

  it("permite vincular o item ao produto da tabela antes de salvar", () => {
    const save = vi.fn();
    render(<WhatsappImport onSave={save} onSaveName={vi.fn()} products={[{ id: "p1", name: "Produto da tabela", price: 17 }]} />);
    fireEvent.change(screen.getByLabelText(/novo cliente/i), { target: { value: "Nome: Pessoa Exemplo\nItens:\n2× Nome recebido: R$ 999,00" } });
    fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
    fireEvent.change(screen.getByLabelText("Produto da tabela"), { target: { value: "p1" } });
    fireEvent.click(screen.getByRole("button", { name: /cadastrar cliente e pedido/i }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ items: [expect.objectContaining({ name: "Nome recebido", quantity: 2, productId: "p1" })] }), expect.any(String));
  });
  it("exige escolher um produto existente e mostra sugestões quando falta a dose", () => {
    const save = vi.fn();
    render(<WhatsappImport onSave={save} onSaveName={vi.fn()} products={[{ id: "10", name: "TESAMORELIN 10mg", price: 163 }, { id: "20", name: "TESAMORELIN 20mg", price: 244 }]} />);
    fireEvent.change(screen.getByLabelText(/novo cliente/i), { target: { value: "Nome: Pessoa Exemplo\nItens:\n2 tesa" } });
    fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
    expect(screen.getByRole("button", { name: /cadastrar cliente e pedido/i })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "TESAMORELIN 20mg" }));
    fireEvent.click(screen.getByRole("button", { name: /cadastrar cliente e pedido/i }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ items: [expect.objectContaining({ productId: "20", quantity: 2 })] }), expect.any(String));
  });

  it("não permite cadastrar itens quando não há produtos na tabela", () => {
    render(<WhatsappImport onSave={vi.fn()} onSaveName={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/novo cliente/i), { target: { value: "Nome: Pessoa Exemplo\nItens:\n2 Produto" } });
    fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
    expect(screen.getByRole("button", { name: /cadastrar cliente e pedido/i })).toBeDisabled();
  });

});
