import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WhatsappImport } from "@/components/WhatsappImport";

describe("cadastro por mensagem", () => {
  it("permite conferir e corrigir os dados antes de cadastrar", () => {
    const save = vi.fn();
    const saveName = vi.fn();
    render(<WhatsappImport onSave={save} onSaveName={saveName} />);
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
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: "Pessoa Exemplo", items: [expect.objectContaining({ name: "Produto A", quantity: 3 })] }));
  });

  it("continua permitindo cadastrar apenas um nome", () => {
    const saveName = vi.fn();
    render(<WhatsappImport onSave={vi.fn()} onSaveName={saveName} />);
    fireEvent.change(screen.getByLabelText(/novo cliente/i), { target: { value: "Pessoa Exemplo" } });
    fireEvent.click(screen.getByRole("button", { name: /^adicionar cliente$/i }));
    expect(saveName).toHaveBeenCalledWith("Pessoa Exemplo");
  });
});
