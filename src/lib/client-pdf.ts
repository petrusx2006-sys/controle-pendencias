import { jsPDF } from "jspdf";
import type { Client, Product } from "./store";

export type PdfClient = { name: string; address: string; products: { name: string; quantity: number }[] };

export function clientPdfData(clients: Client[], products: Product[]): PdfClient[] {
  return clients.map((c) => ({
    name: c.nome_completo?.trim() || c.name,
    address: [
      `Nome completo: ${c.nome_completo?.trim() || "—"}`,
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
      name: products.find((p) => p.id === item.productId)?.name ?? "Produto removido",
      quantity: item.qty,
    })),
  }));
}

// Layout A4 (mm): duas fichas por página; uma ficha grande ocupa o espaço que precisar.
const PAGE_W = 210, PAGE_H = 297, M = 12, GAP = 8, PAD = 6, LINE = 5;
const CARD_W = PAGE_W - 2 * M;
const SLOT_H = (PAGE_H - 2 * M - GAP) / 2;
const MAX_H = PAGE_H - 2 * M;
const HEADER_H = 12;
const TEXT_W = CARD_W - 2 * PAD;
const QTY_W = 18;

type Row = { qty: string; lines: string[] };
type Card = { name: string; address: string[]; rows: Row[]; continued: boolean };
export type PlacedCard = Card & { page: number; y: number; h: number };

const measure = (c: Card) =>
  HEADER_H + 4 +
  (c.continued ? 0 : LINE + c.address.length * LINE + 4) +
  LINE + 2 +
  Math.max(1, c.rows.length) * 1.5 + c.rows.reduce((s, r) => s + r.lines.length * LINE, 0) + (c.rows.length ? 0 : LINE) +
  PAD;

export function layoutClientCards(doc: jsPDF, clients: PdfClient[]): PlacedCard[] {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const cards: Card[] = [];
  for (const cl of clients) {
    const address: string[] = doc.splitTextToSize(cl.address || "Não informado", TEXT_W);
    const rows: Row[] = cl.products.map((p) => ({ qty: String(p.quantity), lines: doc.splitTextToSize(p.name, TEXT_W - QTY_W) }));
    // Divide fichas que não cabem nem numa página inteira.
    let card: Card = { name: cl.name, address, rows: [], continued: false };
    for (const r of rows) {
      if (card.rows.length && measure({ ...card, rows: [...card.rows, r] }) > MAX_H) {
        cards.push(card);
        card = { name: cl.name, address, rows: [], continued: true };
      }
      card.rows.push(r);
    }
    cards.push(card);
  }
  const placed: PlacedCard[] = [];
  let page = 0, y = M;
  for (const card of cards) {
    const h = Math.min(MAX_H, Math.max(SLOT_H, measure(card)));
    if (y > M && y + h > PAGE_H - M + 0.01) { page++; y = M; }
    placed.push({ ...card, page, y, h });
    y += h + GAP;
  }
  return placed;
}

export function createClientPdf(clients: Client[], products: Product[]): Blob {
  return createClientPdfFromData(clientPdfData(clients, products));
}

export function createClientPdfFromData(clients: PdfClient[]): Blob {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const placed = layoutClientCards(doc, clients);
  let current = 0;
  for (const card of placed) {
    if (card.page > current) { doc.addPage(); current = card.page; }
    const x = M;
    let y = card.y;
    // Faixa do nome
    doc.setFillColor(238, 240, 243);
    doc.roundedRect(x, y, CARD_W, HEADER_H, 3, 3, "F");
    doc.rect(x, y + HEADER_H - 3, CARD_W, 3, "F");
    // Moldura da ficha
    doc.setDrawColor(150);
    doc.setLineWidth(0.4);
    doc.roundedRect(x, y, CARD_W, card.h, 3, 3, "S");
    doc.line(x, y + HEADER_H, x + CARD_W, y + HEADER_H);
    doc.setTextColor(20);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    const title = card.continued ? `${card.name} (continuação)` : card.name;
    doc.text(doc.splitTextToSize(title, TEXT_W)[0] ?? "", x + PAD, y + 8);
    y += HEADER_H + 4;

    const label = (text: string) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(110);
      doc.text(text, x + PAD, y + 3);
    };

    if (!card.continued) {
      label("ENDEREÇO");
      y += LINE;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(20);
      for (const line of card.address) { doc.text(line, x + PAD, y + 3.5); y += LINE; }
      y += 4;
    }

    label("QTD");
    doc.text("PRODUTO", x + PAD + QTY_W, y + 3);
    y += LINE + 2;
    doc.setDrawColor(210);
    doc.setLineWidth(0.2);
    doc.line(x + PAD, y - 1.5, x + CARD_W - PAD, y - 1.5);
    doc.setFontSize(10);
    doc.setTextColor(20);
    if (!card.rows.length) {
      doc.setFont("helvetica", "normal");
      doc.text("Nenhum produto cadastrado", x + PAD, y + 3.5);
    }
    for (const row of card.rows) {
      doc.setFont("helvetica", "bold");
      doc.text(row.qty, x + PAD, y + 3.5);
      doc.setFont("helvetica", "normal");
      row.lines.forEach((line, i) => doc.text(line, x + PAD + QTY_W, y + 3.5 + i * LINE));
      y += row.lines.length * LINE + 1.5;
      doc.line(x + PAD, y - 0.5, x + CARD_W - PAD, y - 0.5);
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

