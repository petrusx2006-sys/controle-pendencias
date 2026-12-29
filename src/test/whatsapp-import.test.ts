import { describe, expect, it } from "vitest";
import { buildWhatsappOrder, parseWhatsappMessage } from "@/lib/whatsapp-import";

describe("importação de mensagem", () => {
  it("extrai campos identificados e pedidos com quantidade explícita", () => {
    const draft = parseWhatsappMessage("Nome completo: Cliente Exemplo\nCPF: 000.000.000-00\nEndereço: Rua Teste\nNúmero: 12\nPedidos:\n2x Produto A\nProduto B x 3");
    expect(draft).toMatchObject({ name: "Cliente Exemplo", cpf: "000.000.000-00", street: "Rua Teste", number: "12" });
    expect(draft.items.map(({ name, quantity }) => ({ name, quantity }))).toEqual([{ name: "Produto A", quantity: 2 }, { name: "Produto B", quantity: 3 }]);
  });

  it("preserva quantidade incerta e linhas não reconhecidas para conferência", () => {
    const draft = parseWhatsappMessage("Observação livre\nItens:\nProduto C");
    expect(draft.unrecognized).toEqual(["Observação livre"]);
    expect(draft.items[0]).toMatchObject({ name: "Produto C", quantity: null });
  });

  it("lê produtos separados por tabulação e os campos após a lista", () => {
    const draft = parseWhatsappMessage("*FORMULÁRIO DE ENTREGA\nNOME: Pessoa Fictícia\nE-mail: pessoa@exemplo.test\nPEDIDO:\nProduto\t Quantidade\nProduto 60 mg\t 2\nOutro 20 mg     3\nForma de pagamento : PIX");
    expect(draft.items.map(({ name, quantity }) => ({ name, quantity }))).toEqual([{ name: "Produto 60 mg", quantity: 2 }, { name: "Outro 20 mg", quantity: 3 }]);
    expect(draft.email).toBe("pessoa@exemplo.test");
    expect(draft.paymentMethod).toBe("PIX");
    expect(draft.unrecognized).toEqual([]);
  });

  it("reutiliza produtos existentes, preserva preço e cria novos sem preço", () => {
    const draft = parseWhatsappMessage("NOME: Pessoa Fictícia\nCelular: 55 - 11999999999\nE-mail: pessoa@exemplo.test\nPEDIDO:\nProduto A   2\nProduto B   3\nForma de pagamento: PIX");
    const result = buildWhatsappOrder(draft, [{ id: "p1", name: "produto a", price: 42 }]);
    expect(result.products).toHaveLength(2);
    expect(result.products[0]).toMatchObject({ id: "p1", price: 42 });
    expect(result.products[1]).toMatchObject({ name: "Produto B", price: null });
    expect(result.client).toMatchObject({ telefone: "(11) 99999-9999", email: "pessoa@exemplo.test", paymentMethod: "PIX" });
    expect(result.client.items.map((item) => item.qty)).toEqual([2, 3]);
  });
});
