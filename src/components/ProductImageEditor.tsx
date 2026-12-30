import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, ImagePlus, RotateCcw, Upload } from "lucide-react";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";
import { ProductPicture } from "./ProductArt";
import { automaticColor, colors, publicArt, type Slot, type ProductArt } from "@/lib/product-art";
import { uploadProductImage } from "@/lib/product-images.functions";
import type { Product } from "@/lib/store";

type Props = { product: Product; onSave: (art: ProductArt) => void };

// Desenha apenas os pixels, sem conservar nome, localização e outros metadados do original.
async function thumbnail(file: File): Promise<Blob> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024)
    throw new Error("Formato ou tamanho inválido.");
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    const w = image.naturalWidth,
      h = image.naturalHeight;
    if (!w || !h || w * h > 50000000) throw new Error("Dimensões inválidas.");
    const scale = Math.min(1, 640 / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Erro ao criar imagem.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob && blob.size <= 512 * 1024 ? resolve(blob) : reject(new Error("Erro na miniatura.")),
        "image/jpeg",
        0.86,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ProductImageEditor({ product, onSave }: Props) {
  const upload = useServerFn(uploadProductImage);
  const latest = useRef(onSave);
  latest.current = onSave;
  const boxed = product.boxPrice != null;
  const [open, setOpen] = useState(false);
  const [slot, setSlot] = useState<Slot>(boxed ? "box" : "unit");
  const [art, setArt] = useState<ProductArt>({});
  const [previews, setPreviews] = useState<Partial<Record<Slot, string>>>({});
  const preview = previews[slot];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<Partial<Record<Slot, Blob>>>({});
  const kind = slot === "box" ? "box" : boxed ? "mix" : "single";
  const hasImage = !!(preview || art[slot]);
  const color = art.color ?? automaticColor(product.id);
  function reset() {
    pending.current = {};
    setPreviews({});
    setError("");
  }
  function toggle(value: boolean) {
    if (busy) return;
    reset();
    setArt(publicArt(product.art).art ?? {});
    setSlot(boxed ? "box" : "unit");
    setOpen(value);
  }
  async function pick(file: File) {
    setBusy(true);
    setError("");
    try {
      const image = await thumbnail(file);
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(image);
      });
      pending.current[slot] = image;
      setPreviews({ ...previews, [slot]: url });
    } catch {
      setError("Escolha uma imagem JPG, PNG ou WebP de até 12 MB.");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      const next = { ...art };
      for (const target of ["box", "unit"] as const) {
        const file = pending.current[target];
        if (!file) continue;
        const form = new FormData();
        form.set("image", file, "produto.jpg");
        next[target] = await upload({ data: form });
        delete pending.current[target];
        setArt({ ...next });
      }
      latest.current(next);
      reset();
      setOpen(false);
    } catch {
      setError("Não foi possível salvar a imagem. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="cp-art-edit"
          title="Editar imagem e cor"
          aria-label={"Editar imagem de " + product.name}
        >
          <ProductPicture product={product} kind={boxed ? "box" : "single"} />
          <ImagePlus size={15} />
        </button>
      </DialogTrigger>
      {open && (
        <DialogContent className="cp-art-modal max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-md gap-3 overflow-y-auto rounded-2xl bg-white p-5">
          <DialogTitle>Imagem do produto</DialogTitle>
          <DialogDescription className="pr-4 font-semibold break-words">
            {product.name}
          </DialogDescription>
          {boxed && (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
              {(["box", "unit"] as const).map((s) => (
                <Button
                  key={s}
                  aria-pressed={slot === s}
                  variant={slot === s ? "default" : "ghost"}
                  disabled={busy}
                  onClick={() => {
                    setSlot(s);
                    setError("");
                  }}
                >
                  {s === "box" ? "Box fechado" : "Unidade no Mix"}
                </Button>
              ))}
            </div>
          )}
          <div className="cp-art-preview">
            {preview ? (
              <img alt="Prévia da imagem" src={preview} />
            ) : (
              <ProductPicture product={{ ...product, art }} kind={kind} />
            )}
          </div>
          {hasImage ? (
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2 text-sm text-primary underline"
              disabled={busy}
              onClick={() => {
                setError("");
                delete pending.current[slot];
                const urls = { ...previews };
                delete urls[slot];
                setPreviews(urls);
                const next = { ...art };
                delete next[slot];
                setArt(next);
              }}
            >
              <RotateCcw size={15} />
              Voltar à ilustração automática
            </button>
          ) : (
            <fieldset disabled={busy}>
              <legend className="mb-2 text-sm font-semibold">Cor da ilustração</legend>
              <div className="flex justify-between gap-1">
                {colors.map(([label, hex]) => (
                  <button
                    type="button"
                    aria-label={label}
                    title={label}
                    key={hex}
                    aria-pressed={color === hex}
                    className="cp-swatch"
                    style={{ background: hex }}
                    onClick={() => setArt({ ...art, color: hex })}
                  >
                    {color === hex && <Check size={17} />}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <label className="relative flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-semibold text-primary focus-within:ring-2">
            <Upload size={16} />
            {hasImage ? "Trocar imagem" : "Enviar imagem"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              className="absolute inset-0 w-full cursor-pointer opacity-0"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void pick(file);
              }}
            />
          </label>
          <p className="text-xs leading-5 text-muted-foreground">
            JPG, PNG ou WebP de até 12 MB. A imagem ficará visível para quem acessar o catálogo.
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => toggle(false)}>
              Cancelar
            </Button>
            <Button disabled={busy} onClick={() => void save()}>
              {busy ? "Processando…" : "Salvar imagem"}
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
