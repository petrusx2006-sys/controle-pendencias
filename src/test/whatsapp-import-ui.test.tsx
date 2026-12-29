import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WhatsappImport } from "@/components/WhatsappImport";

describe("cadastro por mensagem", () => {
  it("permite conferir e corrigir os dados antes de cadastrar", () => {
    const save = vi.fn();
    render(<WhatsappImport onSave={save} />);
    fireEvent.click(screen.getByRole("button", { name: /cadastrar colando/i }));
    fireEvent.change(screen.getByLabelText(/cole a mensagem/i), { target: { value: "NOME: Pessoa Exemplo\nPEDIDO:\nProduto A\t2" } });
    fireEvent.click(screen.getByRole("button", { name: /ler mensagem/i }));
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Quantidade"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: /cadastrar cliente e pedido/i }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: "Pessoa Exemplo", items: [expect.objectContaining({ name: "Produto A", quantity: 3 })] }));
  });
});
