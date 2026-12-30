import { beforeEach, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ProductPicture } from "@/components/ProductArt";
import { ProductImageEditor } from "@/components/ProductImageEditor";
import { Shop } from "@/components/Shop";
import { catalog, quote } from "@/lib/shop";
import { automaticColor, validImage } from "@/lib/product-art";
import { saveImage, readImage, removeUnusedImages } from "@/lib/product-images.server";
import type { Product, Data } from "@/lib/store";

const storage = vi.hoisted(() => ({
  getBucket: vi.fn(),
  createBucket: vi.fn(),
  from: vi.fn(),
  requireOrganizer: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/lib/organizer.server", () => storage);
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { storage } }));
vi.mock("@/lib/product-images.functions", () => ({ uploadProductImage: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
const product = { id: "p1", name: "Produto A", boxPrice: 900, price: 100 };
const box = crypto.randomUUID() + ".jpg";
const unit = crypto.randomUUID() + ".jpg";
const data = (products: Product[]): Data => ({
  rounds: [{ id: "r", name: "R", clients: [], products }],
});
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
beforeEach(() => {
  vi.resetAllMocks();
  storage.getBucket.mockResolvedValue({ data: { public: false } });
  storage.from.mockReturnValue(storage);
  storage.upload.mockResolvedValue({ error: null });
  storage.remove.mockResolvedValue({ error: null });
});

it("usa dez frascos por box, um vial no mix, uma caneta avulsa e soma o mix em montagem", () => {
  const { container } = render(
    <Shop
      products={catalog([product, { id: "can", name: "Caneta", price: 1 }])}
      enabled
      send={vi.fn()}
      openWhatsApp={vi.fn()}
    />,
  );
  expect(container.querySelectorAll('[data-art="box"] use')).toHaveLength(10);
  click("Adicionar Produto A");
  expect(container.querySelector(".cp-cart-bar")).toHaveTextContent("900,00");
  click("Box Mix");
  expect(container.querySelector('[data-art="vial"]')).not.toBeNull();
  click("Adicionar Produto A");
  expect(container.querySelector(".cp-cart-bar")).toHaveTextContent("1.000,00");
  expect(screen.getByRole("button", { name: "Continuar para entrega" })).toBeDisabled();
  click("Avulsos");
  expect(container.querySelector('[data-art="pen"]')).not.toBeNull();
});
it("seleciona fotos independentes e volta ao desenho se a foto falhar", () => {
  const p = { ...product, art: { box, unit } };
  const { container, rerender } = render(<ProductPicture product={p} kind="box" />);
  expect(container.querySelector("img")).toHaveAttribute("src", "/api/public/catalogo/" + box);
  rerender(<ProductPicture product={p} kind="mix" />);
  const img = container.querySelector("img")!;
  expect(img).toHaveAttribute("src", "/api/public/catalogo/" + unit);
  fireEvent.error(img);
  expect(container.querySelector('[data-art="vial"]')).not.toBeNull();
});
it("edita cor e retira apenas a imagem escolhida", () => {
  const save = vi.fn();
  render(<ProductImageEditor product={{ ...product, art: { unit, box } }} onSave={save} />);
  click("Editar imagem de Produto A");
  click("Unidade no Mix");
  click("Voltar à ilustração automática");
  click("Azul");
  click("Salvar imagem");
  expect(save).toHaveBeenCalledWith({ box, color: "#58ADEE" });
});
it("não divulga outras propriedades nem muda a cotação ao trocar a imagem", () => {
  const art = { box, unit: "../../private", color: "url(falso)", contact: "privado" };
  const offers = catalog([{ ...product, art }]);
  expect(offers[0]?.art).toEqual({ box });
  const rows = [{ id: product.id, qty: 10 }];
  expect(quote([{ kind: "box", rows }], offers)).toEqual(
    quote([{ kind: "box", rows }], catalog([product])),
  );
  expect(automaticColor("p1")).not.toBe(automaticColor("p2"));
});
it("exige sessão e rejeita tipo, tamanho e conteúdo inválidos", async () => {
  storage.requireOrganizer.mockRejectedValueOnce(new Error("Acesso restrito"));
  await expect(saveImage(null)).rejects.toThrow("Acesso restrito");
  const bad = new File(["abc".repeat(100)], "abc.jpg", { type: "image/jpeg" });
  Object.defineProperty(bad, "arrayBuffer", { value: async () => new Uint8Array(300).buffer });
  await expect(saveImage(bad)).rejects.toThrow("JPEG inválido");
  await expect(
    saveImage(new File([new Uint8Array(524289)], "g.jpg", { type: "image/jpeg" })),
  ).rejects.toThrow();
  render(<ProductImageEditor product={product} onSave={vi.fn()} />);
  click("Editar imagem de Produto A");
  fireEvent.change(screen.getByLabelText("Enviar imagem"), {
    target: { files: [new File(["<svg/>"], "f.svg", { type: "image/svg+xml" })] },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("JPG, PNG ou WebP");
  expect(storage.getBucket).not.toHaveBeenCalled();
  expect((await readImage("../order-receipts/" + box)).status).toBe(404);
  expect(storage.from).not.toHaveBeenCalled();
});
it("isola as miniaturas dos comprovantes e remove somente as imagens substituídas", async () => {
  storage.getBucket.mockResolvedValueOnce({ error: { status: 404 } });
  storage.createBucket.mockResolvedValueOnce({ error: null });
  const bytes = Uint8Array.from([255, 216, 255, 224, ...new Array(20).fill(0), 255, 217]);
  const image = new File([bytes], "nome-privado.jpg", { type: "image/jpeg" });
  Object.defineProperty(image, "arrayBuffer", { value: async () => bytes.buffer });
  const key = await saveImage(image);
  expect(validImage(key)).toBe(true);
  expect(storage.createBucket).toHaveBeenCalledWith(
    "catalog-thumbnails",
    expect.objectContaining({ public: false }),
  );
  storage.download.mockResolvedValue({ data: bytes });
  expect((await readImage(key)).headers.get("content-type")).toBe("image/jpeg");
  await removeUnusedImages(
    data([{ ...product, art: { box, unit } }]),
    data([{ ...product, art: { box: key, unit } }]),
  );
  expect(storage.remove).toHaveBeenCalledWith([box]);
  expect(storage.from.mock.calls.map(([id]) => id)).toEqual(Array(3).fill("catalog-thumbnails"));
});
