import { findMatchingProduct } from "./product-match";
import { formatPhone, onlyDigits } from "./cpf";
import { newClient, uid, type Product } from "./store";

export type ImportedOrderItem = { name: string; quantity: number | null; source: string; productId?: string | undefined; learnAlias?: boolean | undefined };
export type WhatsappDraft = {
  name: string; phone: string; email: string; paymentMethod: string; cpf: string; cep: string; street: string; number: string;
  complement: string; neighborhood: string; city: string; state: string;
  items: ImportedOrderItem[]; unrecognized: string[];
};

const fieldNames: Record<string, keyof Omit<WhatsappDraft, "items" | "unrecognized">> = {
  nome: "name", "nome completo": "name", cliente: "name",
  telefone: "phone", celular: "phone", whatsapp: "phone", "telefone whatsapp": "phone",
  "numero de celular": "phone", "numero do celular": "phone", "numero celular": "phone",
  "numero de telefone": "phone", "numero do telefone": "phone", "numero de whatsapp": "phone",
  email: "email", "e mail": "email", "forma de pagamento": "paymentMethod", pagamento: "paymentMethod",
  cpf: "cpf", cep: "cep", rua: "street", logradouro: "street", endereco: "street",
  numero: "number", complemento: "complement", bairro: "neighborhood",
  cidade: "city", municipio: "city", estado: "state", uf: "state",
};
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const states = new Set("AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" "));

/** Remove o código do Brasil apenas quando o número tem DDD e tamanho válido. */
export function normalizeImportedPhone(value: string): string {
  const digits = onlyDigits(value);
  const isBrazilianCountryCode = digits.startsWith("55") && (digits.length === 12 || digits.length === 13);
  if (value.trim().startsWith("+") && !isBrazilianCountryCode) return value.trim();
  const local = isBrazilianCountryCode ? digits.slice(2) : digits;
  return local.length === 10 || local.length === 11 ? formatPhone(local) : value.trim();
}

/** Analisa apenas rótulos e quantidades explícitos; trechos desconhecidos são preservados. */
export function parseWhatsappMessage(message: string): WhatsappDraft {
  const draft: WhatsappDraft = { name: "", phone: "", email: "", paymentMethod: "", cpf: "", cep: "", street: "", number: "", complement: "", neighborhood: "", city: "", state: "", items: [], unrecognized: [] };
  let inItems = false;
  let awaitingPayment = false;
  for (const raw of message.split(/\r?\n/)) {
    const line = raw.trim().replace(/^[*•\-\s]+/, "").replace(/\*+$/g, "").trim();
    if (!line) continue;
    const heading = normalize(line);
    if (awaitingPayment && !line.includes(":")) {
      if (/^(?:pix|cart[aã]o(?: de (?:cr[eé]dito|d[eé]bito))?|dinheiro|transfer[eê]ncia|boleto)$/i.test(line)) {
        draft.paymentMethod = line;
        awaitingPayment = false;
        continue;
      }
      awaitingPayment = false;
    }
    if (/^(?:formulario de entrega|meus dados|dados do cliente|endereco de entrega|realizei um pedido pelo site e quero fazer o pagamento)$/.test(heading) || /^pedido [a-z]*\d+$/.test(heading)) { inItems = false; continue; }
    if (["itens", "pedido", "pedidos", "produtos"].includes(heading)) { inItems = true; continue; }
    if (inItems && /^produto\s+quantidade$/i.test(normalize(line))) continue;
    const labeled = line.match(/^([^:]{1,50}):\s*(.*)$/);
    if (labeled) {
      awaitingPayment = false;
      const label = normalize(labeled[1] ?? "");
      const value = (labeled[2] ?? "").trim().replace(/^\*+|\*+$/g, "").trim();
      const key = fieldNames[label];
      if (key) {
        if (key === "paymentMethod" && !value) awaitingPayment = true;
        if (value) {
          const city = key === "city" ? value.match(/^(.+?)\s*\/\s*([A-Za-z]{2})$/) : null;
          if (city && states.has(city[2]!.toUpperCase())) {
            draft.city = city[1]!.trim();
            if (!draft.state) draft.state = city[2]!.toUpperCase();
          } else draft[key] = key === "phone" ? normalizeImportedPhone(value) : value;
        }
        inItems = false; continue;
      }
      if (["frete", "total", "subtotal", "valor total"].includes(label) || (label === "produtos" && /^R\$\s*[\d.,]+/i.test(value))) { inItems = false; continue; }
      if (["pedido", "pedidos", "produto", "produtos", "itens"].includes(label)) {
        inItems = true;
        if (!value) continue;
        addItem(draft, value);
        continue;
      }
    }
    if (inItems) addItem(draft, line);
    else draft.unrecognized.push(raw.trim());
  }
  return draft;
}

function addItem(draft: WhatsappDraft, source: string) {
  const item = parseItem(source);
  // Uma antiga taxa da loja não é um produto do pedido.
  if (/(?:^|\s)taxa do box mix$/i.test(normalize(item.name))) return;
  draft.items.push(item);
}

function parseItem(source: string): ImportedOrderItem {
  // Valores enviados pela loja não substituem o preço cadastrado no aplicativo.
  const itemText = source.replace(/\s*:\s*R\$\s*[\d.,]+\s*$/i, "").trim();
  const prefix = itemText.match(/^(\d+)\s*(?:x|×|un(?:idades?)?\b)\s*(.+)$/i);
  const suffix = itemText.match(/^(.+?)\s*(?:x|×)\s*(\d+)\s*$/i);
  const column = itemText.match(/^(.+?)(?:\t+|\s{2,})(\d+)\s*$/);
  // Alguns nomes começam com número e hífen; não trate o prefixo como quantidade.
  const numericProductName = /^5\s*-\s*(?:amino|amini|htp)\b/i.test(itemText);
  const hyphenPrefix = numericProductName ? null : itemText.match(/^(\d+)\s*-\s*(\S.*)$/);
  const barePrefix = numericProductName ? null : itemText.match(/^(\d+)\s+(.+)$/);
  const quantity = prefix ? Number(prefix[1]) : suffix ? Number(suffix[2]) : column ? Number(column[2]) : hyphenPrefix ? Number(hyphenPrefix[1]) : barePrefix ? Number(barePrefix[1]) : null;
  const name = (prefix?.[2] ?? suffix?.[1] ?? column?.[1] ?? hyphenPrefix?.[2] ?? barePrefix?.[2] ?? itemText).trim().replace(/[,;]+\s*$/, "").trim();
  return { name, quantity: quantity && quantity > 0 ? quantity : null, source };
}


export function buildWhatsappOrder(draft: WhatsappDraft, existing: Product[]) {
  const products = [...existing];
  const items = draft.items.map((item) => {
    if (!item.name.trim() || !Number.isSafeInteger(item.quantity) || !item.quantity || item.quantity < 1 || item.quantity > 10000) throw new Error("Confira os produtos e as quantidades.");
    const product = item.productId ? products.find((candidate) => candidate.id === item.productId && !candidate.archived) : findMatchingProduct(item.name, products);
    if (item.productId && !product) throw new Error("O produto selecionado não está mais disponível. Confira o pedido.");
    if (!product) throw new Error("Selecione o produto correspondente na tabela.");
    return { id: uid(), productId: product.id, qty: item.quantity, delivered: false };
  });
  if (!draft.name.trim() || !items.length) throw new Error("Informe o nome e pelo menos um produto.");
  const phone = normalizeImportedPhone(draft.phone);
  return {
    products,
    client: {
      ...newClient(draft.name.trim()), nome_completo: draft.name.trim(), telefone: phone,
      email: draft.email.trim(), paymentMethod: draft.paymentMethod.trim(), cpf: draft.cpf.trim(), cep: draft.cep.trim(),
      rua: draft.street.trim(), numero: draft.number.trim(), complemento: draft.complement.trim(),
      bairro: draft.neighborhood.trim(), cidade: draft.city.trim(), estado: draft.state.trim(), items,
    },
  };
}
