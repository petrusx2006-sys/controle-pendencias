import { jsPDF } from "jspdf";
import type { Client, Product } from "./store";

export type PdfClient = { name: string; address: string; products: { name: string; quantity: number }[] };

export function clientPdfData(clients: Client[], products: Product[]): PdfClient[] {
  return clients.map((c) => ({
    name: c.nome_completo?.trim() || c.name,
    address: [
      `Nome completo: ${c.nome_completo?.trim() || c.name.trim() || "—"}`,
      `CPF: ${c.cpf || "—"}`,
      `Rua: ${c.rua || "—"}`,
      `Número: ${c.numero || "—"}`,
      `Bairro: ${c.bairro || "—"}`,
      `Complemento: ${c.complemento || "—"}`,
      `Cidade: ${c.cidade || "—"}`,
      `Estado: ${c.estado || "—"}`,
      `CEP: ${c.cep || "—"}`,
    ].join("\n"),
    products: c.items.map((item) => ({
      name: item.sale?.name ?? products.find((p) => p.id === item.productId)?.name ?? "Produto removido",
      quantity: item.qty,
    })),
  }));
}

// Medidas em pontos, seguindo a ficha de referência: quatro por página A4.
const PAGE_W = 595.28, MARGIN = 24, CARD_TOP = 43, CARD_W = PAGE_W - 2 * MARGIN;
const CARD_H = 187, CARD_GAP = 8, HEADER_H = 23, COLUMN_X = MARGIN + CARD_W * 0.75;
const PAD = 8, FONT_SIZE = 9, LINE_H = 14, BODY_BASELINE = 39;
const LINES_PER_CARD = Math.floor((CARD_H - BODY_BASELINE - 8) / LINE_H) + 1;
const LEFT_TEXT_W = COLUMN_X - MARGIN - 2 * PAD;
const RIGHT_TEXT_W = PAGE_W - MARGIN - COLUMN_X - 2 * PAD;

type AddressLine = { label: string; text: string; indent: number };
export type PlacedCard = {
  number: number; name: string; page: number; y: number; h: number;
  address: AddressLine[]; products: string[]; continued: boolean;
};

function wrapAddress(doc: jsPDF, address: string): AddressLine[] {
  const result: AddressLine[] = [];
  for (const field of (address || "Não informado").split("\n")) {
    const parts = field.match(/^([^:]+):\s*(.*)$/);
    const label = parts ? `${parts[1]!.trim().toLocaleUpperCase("pt-BR") === "NOME COMPLETO" ? "NOME" : parts[1]!.trim().toLocaleUpperCase("pt-BR")}:` : "";
    const value = parts ? parts[2] || "—" : field;
    doc.setFont("helvetica", "bold");
    const indent = label ? doc.getTextWidth(`${label} `) : 0;
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(value || "—", LEFT_TEXT_W - indent) as string[];
    for (let i = 0; i < lines.length; i++) result.push({ label: i === 0 ? label : "", text: lines[i]!, indent });
  }
  return result;
}

/** Divide textos longos em fichas de continuação, sem cortar dados ou produtos. */
export function layoutClientCards(doc: jsPDF, clients: PdfClient[]): PlacedCard[] {
  doc.setFontSize(FONT_SIZE);
  const cards: PlacedCard[] = [];
  for (const [index, client] of clients.entries()) {
    const address = wrapAddress(doc, client.address);
    doc.setFont("helvetica", "normal");
    const productChunks: string[][] = [[]];
    const rows = client.products.length
      ? client.products.map((product) => doc.splitTextToSize(`${product.quantity} × ${product.name}`, RIGHT_TEXT_W) as string[])
      : [["Nenhum produto cadastrado"]];
    for (const row of rows) {
      const remaining = [...row];
      let current = productChunks[productChunks.length - 1]!;
      // Não separe um produto entre fichas quando ele cabe inteiro na próxima.
      if (current.length && current.length + remaining.length > LINES_PER_CARD) {
        current = [];
        productChunks.push(current);
      }
      while (remaining.length) {
        current.push(...remaining.splice(0, LINES_PER_CARD - current.length));
        if (remaining.length) {
          current = [];
          productChunks.push(current);
        }
      }
    }
    const parts = Math.max(1, Math.ceil(address.length / LINES_PER_CARD), productChunks.length);
    for (let part = 0; part < parts; part++) {
      const position = cards.length;
      cards.push({
        number: index + 1, name: client.name, page: Math.floor(position / 4),
        y: CARD_TOP + (position % 4) * (CARD_H + CARD_GAP), h: CARD_H,
        address: address.slice(part * LINES_PER_CARD, (part + 1) * LINES_PER_CARD),
        products: productChunks[part] ?? [],
        continued: part > 0,
      });
    }
  }
  return cards;
}

export function createClientPdf(clients: Client[], products: Product[]): Blob {
  return createClientPdfFromData(clientPdfData(clients, products));
}

export function createClientPdfFromData(clients: PdfClient[]): Blob {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const cards = layoutClientCards(doc, clients);
  const pageCount = Math.max(1, Math.ceil(cards.length / 4));
  for (let page = 0; page < pageCount; page++) {
    if (page) doc.addPage();
    doc.setTextColor(25);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("FICHAS DE ENTREGA", MARGIN, 27);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Página ${page + 1} de ${pageCount}`, PAGE_W - MARGIN, 27, { align: "right" });

    for (const card of cards.filter((item) => item.page === page)) {
      const { y } = card;
      const number = String(card.number).padStart(2, "0");
      doc.setFillColor(238, 238, 238);
      doc.rect(MARGIN, y, CARD_W, HEADER_H, "F");
      doc.setDrawColor(119, 119, 119);
      doc.setLineWidth(1);
      doc.rect(MARGIN, y, CARD_W, CARD_H);
      doc.setLineDashPattern([3, 3], 0);
      doc.line(COLUMN_X, y, COLUMN_X, y + CARD_H);
      doc.setLineDashPattern([], 0);
      doc.setTextColor(25);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(`FICHA ${number} | ${card.continued ? "CONTINUAÇÃO" : "DESTINATÁRIO"}`, MARGIN + PAD, y + 15);
      doc.setFontSize(12.5);
      doc.text("PRODUTOS", COLUMN_X + PAD, y + 15);
      doc.setFontSize(8);
      doc.text(number, PAGE_W - MARGIN - PAD, y + 15, { align: "right" });

      doc.setFontSize(FONT_SIZE);
      card.address.forEach((line, i) => {
        const baseline = y + BODY_BASELINE + i * LINE_H;
        doc.setFont("helvetica", "bold");
        if (line.label) doc.text(line.label, MARGIN + PAD, baseline);
        doc.setFont("helvetica", "normal");
        doc.text(line.text, MARGIN + PAD + line.indent, baseline);
      });
      doc.setFont("helvetica", "normal");
      card.products.forEach((line, i) => doc.text(line, COLUMN_X + PAD, y + BODY_BASELINE + i * LINE_H));
    }
  }
  return doc.output("blob");
}

export async function downloadClientPdf(blob: Blob) {
  const filename = "fichas-clientes.pdf";
  const file = new File([blob], filename, { type: "application/pdf" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; }
    catch (e) { if ((e as DOMException).name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

