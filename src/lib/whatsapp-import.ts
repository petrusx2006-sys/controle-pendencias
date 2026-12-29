import { formatPhone, onlyDigits } from "./cpf";
import { newClient, uid, type Product } from "./store";

export type ImportedOrderItem = { name: string; quantity: number | null; source: string };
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
  for (const raw of message.split(/\r?\n/)) {
    const line = raw.trim().replace(/^[*•\-\s]+/, "").replace(/\*+$/g, "").trim();
    if (!line) continue;
    if (/^formulario de entrega$/i.test(normalize(line))) continue;
    if (inItems && /^produto\s+quantidade$/i.test(normalize(line))) continue;
    const labeled = line.match(/^([^:]{1,50}):\s*(.*)$/);
    if (labeled) {
      const label = normalize(labeled[1] ?? "");
      const value = (labeled[2] ?? "").trim().replace(/^\*+|\*+$/g, "").trim();
      const key = fieldNames[label];
      if (key) { if (value) draft[key] = key === "phone" ? normalizeImportedPhone(value) : value; inItems = false; continue; }
      if (["pedido", "pedidos", "produto", "produtos", "itens"].includes(label)) {
        inItems = true;
        if (!value) continue;
        draft.items.push(parseItem(value));
        continue;
      }
    }
    if (inItems) draft.items.push(parseItem(line));
    else draft.unrecognized.push(raw.trim());
  }
  return draft;
}

function parseItem(source: string): ImportedOrderItem {
  const prefix = source.match(/^(\d+)\s*(?:x|×|un(?:idades?)?\b)\s*(.+)$/i);
  const suffix = source.match(/^(.+?)\s*(?:x|×)\s*(\d+)\s*$/i);
  const column = source.match(/^(.+?)(?:\t+|\s{2,})(\d+)\s*$/);
  const barePrefix = source.match(/^(\d+)\s+(.+)$/);
  const quantity = prefix ? Number(prefix[1]) : suffix ? Number(suffix[2]) : column ? Number(column[2]) : barePrefix ? Number(barePrefix[1]) : null;
  const name = (prefix?.[2] ?? suffix?.[1] ?? column?.[1] ?? barePrefix?.[2] ?? source).trim().replace(/[,;]+\s*$/, "").trim();
  return { name, quantity: quantity && quantity > 0 ? quantity : null, source };
}


export function buildWhatsappOrder(draft: WhatsappDraft, existing: Product[]) {
  const products = [...existing];
  const items = draft.items.map((item) => {
    if (!item.name.trim() || !Number.isSafeInteger(item.quantity) || !item.quantity || item.quantity < 1 || item.quantity > 10000) throw new Error("Confira os produtos e as quantidades.");
    let product = products.find((candidate) => normalize(candidate.name) === normalize(item.name));
    if (!product) {
      product = { id: uid(), name: item.name.trim(), price: null };
      products.push(product);
    }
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
