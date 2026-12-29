import { describe, expect, it } from "vitest";
import { buildWhatsappOrder, normalizeImportedPhone, parseWhatsappMessage } from "@/lib/whatsapp-import";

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

  it("reconhece quantidade antes do produto e número de celular com +55", () => {
    const draft = parseWhatsappMessage("NOME: Pessoa Exemplo\nNÚMERO: 670\nNUMERO DE CELULAR: +55 11 99999-9999\nPEDIDO:\n5 Produto A 60mg\n2 Produto B 20mg,\n1 Produto C;\nÁgua para produtos\nForma de pagamento: Pix");
    expect(draft.number).toBe("670");
    expect(draft.phone).toBe("(11) 99999-9999");
    expect(draft.items.map(({ name, quantity }) => ({ name, quantity }))).toEqual([
      { name: "Produto A 60mg", quantity: 5 }, { name: "Produto B 20mg", quantity: 2 },
      { name: "Produto C", quantity: 1 }, { name: "Água para produtos", quantity: null },
    ]);
    expect(draft.paymentMethod).toBe("Pix");
    expect(buildWhatsappOrder({ ...draft, items: draft.items.slice(0, 3) }, []).client.telefone).toBe("(11) 99999-9999");
  });

  it("lê quantidades seguidas de hífen e preserva hífens no nome do produto", () => {
    const draft = parseWhatsappMessage("NOME: Pessoa Exemplo\nPEDIDO:\n4-PRODUTO A 20MG\n2-PRODUTO-B\n2-PRODUTO+C 10MG\n7-PRODUTO D 60MG\n2  Produto E 20mg\n2 Produto F\n5-Amino-1MQ 50mg\n2-5-Amino-1MQ 50mg");
    expect(draft.items.map(({ name, quantity }) => ({ name, quantity }))).toEqual([
      { name: "PRODUTO A 20MG", quantity: 4 }, { name: "PRODUTO-B", quantity: 2 },
      { name: "PRODUTO+C 10MG", quantity: 2 }, { name: "PRODUTO D 60MG", quantity: 7 },
      { name: "Produto E 20mg", quantity: 2 }, { name: "Produto F", quantity: 2 },
      { name: "5-Amino-1MQ 50mg", quantity: null }, { name: "5-Amino-1MQ 50mg", quantity: 2 },
    ]);
  });

  it("preserva telefone internacional diferente do Brasil e DDD 55 sem código de país", () => {
    expect(normalizeImportedPhone("+1 212 555 0100")).toBe("+1 212 555 0100");
    expect(normalizeImportedPhone("(55) 99999-9999")).toBe("(55) 99999-9999");
  });

  it("lê itens antes dos dados, ignora valores e frete e separa cidade e UF", () => {
    const draft = parseWhatsappMessage("*Pedido AB123*\nRealizei um pedido pelo site e quero fazer o pagamento.\n\n*Itens*\n6× Box 1 · Produto A · 60 mg (ampola): R$ 2.100,00\n2× Box 1 · Produto B · 20 mg: R$ 100,00\n1× Box Mix 1 · Taxa do Box Mix: R$ 350,00\n\nProdutos: R$ 2.550,00\nFrete: Grátis\n*Total: R$ 2.550,00*\n\n*Meus dados*\nNome: Pessoa Exemplo\nCPF: 000.000.000-00\nE-mail: pessoa@exemplo.test\nTelefone: (11) 99999-9999\n\n*Endereço de entrega*\nCEP: 12345-000\nRua: Rua Teste\nNúmero: 100\nBairro: Centro\nCidade: Cidade Exemplo/SP");
    expect(draft).toMatchObject({ name: "Pessoa Exemplo", phone: "(11) 99999-9999", street: "Rua Teste", city: "Cidade Exemplo", state: "SP", unrecognized: [] });
    expect(draft.items.map(({ name, quantity }) => ({ name, quantity }))).toEqual([
      { name: "Box 1 · Produto A · 60 mg (ampola)", quantity: 6 },
      { name: "Box 1 · Produto B · 20 mg", quantity: 2 },
    ]);
    const order = buildWhatsappOrder(draft, []);
    expect(order.products.every((product) => product.price === null)).toBe(true);
  });

  it("utiliza o produto escolhido na tabela sem substituir seu preço", () => {
    const draft = parseWhatsappMessage("Nome: Pessoa Exemplo\nItens:\n2× Nome diferente: R$ 999,00");
    draft.items[0]!.productId = "catalog-1";
    const result = buildWhatsappOrder(draft, [{ id: "catalog-1", name: "Nome da tabela", price: 17 }]);
    expect(result.products).toEqual([{ id: "catalog-1", name: "Nome da tabela", price: 17 }]);
    expect(result.client.items[0]).toMatchObject({ productId: "catalog-1", qty: 2 });
  });
});
