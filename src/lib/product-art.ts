export const colors = [
  ["Menta", "#40C9A2"],
  ["Lavanda", "#B29AE9"],
  ["Âmbar", "#FFB24A"],
  ["Azul", "#58ADEE"],
  ["Coral", "#FF8376"],
  ["Rosa", "#DC80B5"],
  ["Petróleo", "#279296"],
  ["Grafite", "#758499"],
] as const;

export type Slot = "box" | "unit";
export type ProductArt = { color?: string; box?: string; unit?: string };

export function validImage(key: unknown): key is string {
  return (
    typeof key === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.jpg$/.test(key)
  );
}

// A vitrine só deve receber as referências das miniaturas do catálogo.
export function publicArt(art?: ProductArt) {
  if (!art) return {};
  const clean: ProductArt = {};
  if (colors.some(([, hex]) => hex === art.color) && art.color) clean.color = art.color;
  if (validImage(art.box)) clean.box = art.box;
  if (validImage(art.unit)) clean.unit = art.unit;
  return Object.keys(clean).length ? { art: clean } : {};
}

export function automaticColor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return colors[hash % colors.length]![1];
}

export function drawing(name: string, kind: "box" | "mix" | "single") {
  if (kind === "box") return "box";
  if (kind === "mix") return "vial";
  const label = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/\b(caneta|pen|synedica)\b/i.test(label)) return "pen";
  if (/\b(vial|ampola|frasco|agua|diluente)\b/i.test(label)) return "vial";
  return "parcel";
}
