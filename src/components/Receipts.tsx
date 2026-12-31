import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileImage, FileText, Loader2, Paperclip, Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { receiptAccept, receiptMime, sizeError, type Receipt } from "@/lib/receipts";
import { listReceipts, uploadReceipt, fetchReceipt, deleteReceipt } from "@/lib/receipts.functions";

const dateOf = (file: Receipt) =>
  new Date(Number(file.name.slice(0, 13))).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
const format = (file: Receipt) => file.name.split(".")[1]!.toUpperCase();
const label = (file: Receipt) => format(file) + " · " + dateOf(file);

export function Receipts({ clientId }: { clientId: string }) {
  const list = useServerFn(listReceipts);
  const upload = useServerFn(uploadReceipt);
  const download = useServerFn(fetchReceipt);
  const remove = useServerFn(deleteReceipt);
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [version, refresh] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<{ file: Receipt; blob: Blob } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    list({ data: { clientId } })
      .then((rows) => {
        if (active) setFiles(rows);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [clientId, list, version]);

  async function run(message: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(message);
    setNotice("");
    setError("");
    try {
      await action();
    } catch {
      setError("Não foi possível concluir. Confira a conexão e a sessão e tente novamente.");
    } finally {
      setBusy("");
    }
  }

  function attach(file: File) {
    return run("Anexando…", async () => {
      const invalid = sizeError(file.size);
      if (invalid) {
        setError(invalid);
        return;
      }
      const form = new FormData();
      form.set("clientId", clientId);
      form.set("file", file);
      const result = await upload({ data: form });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setFiles((current) => [result.receipt, ...current]);
      if (failed) refresh((v) => v + 1);
      window.dispatchEvent(new Event("receiptsChanged"));
      setNotice("Comprovante anexado.");
    });
  }
  function view(file: Receipt) {
    return run("Abrindo…", async () => {
      const response = await download({ data: { clientId, name: file.name } });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (blob.type !== receiptMime(file.name)) throw new Error();
      setPreview({ file, blob });
    });
  }
  function erase(file: Receipt) {
    if (
      !confirm(
        "Excluir o comprovante " + label(file) + " desta ficha? Esta ação não poderá ser desfeita.",
      )
    )
      return;
    return run("Excluindo…", async () => {
      await remove({ data: { clientId, name: file.name } });
      setFiles((current) => current.filter((f) => f.name !== file.name));
      window.dispatchEvent(new Event("receiptsChanged"));
      setNotice("Comprovante excluído.");
    });
  }
  return (
    <section
      aria-label="Comprovantes de pagamento"
      className="my-3 space-y-2 rounded-lg border bg-background/60 p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Comprovantes de pagamento</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            PDF ou imagem de até 10 MB por arquivo. Visível apenas no painel.
          </p>
        </div>
        <input
          hidden
          type="file"
          aria-label="Selecionar comprovante"
          ref={input}
          accept={receiptAccept}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void attach(file);
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading || !!busy}
          onClick={() => input.current?.click()}
        >
          <Paperclip />
          Anexar comprovante
        </Button>
      </div>
      {failed && (
        <p role="alert" className="text-xs text-destructive">
          Não foi possível consultar os anexos.{" "}
          <button
            type="button"
            className="underline"
            disabled={!!busy}
            onClick={() => refresh((v) => v + 1)}
          >
            Tentar novamente
          </button>
        </p>
      )}
      {files.map((file) => {
        const Icon = file.name.endsWith(".pdf") ? FileText : FileImage;
        return (
          <div key={file.name} className="flex flex-wrap items-center gap-2 border-t pt-2 text-xs">
            <Icon size={17} className="text-muted-foreground" />
            <span className="mr-auto">
              {label(file)}
              {file.size > 0 ? " · " + Math.ceil(file.size / 1024) + " KB" : ""}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!!busy}
              onClick={() => void view(file)}
            >
              Abrir
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="text-destructive"
              disabled={!!busy}
              aria-label={"Excluir comprovante " + label(file)}
              onClick={() => void erase(file)}
            >
              <Trash2 />
            </Button>
          </div>
        );
      })}
      {(busy || loading || notice) && (
        <p role="status" className="flex items-center gap-1 text-xs text-muted-foreground">
          {(busy || loading) && <Loader2 className="size-3 animate-spin" />}
          {busy || (loading ? "Consultando anexos…" : notice)}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {preview && <ReceiptPreview {...preview} close={() => setPreview(null)} />}
    </section>
  );
}

function ReceiptPreview({ file, blob, close }: { file: Receipt; blob: Blob; close: () => void }) {
  const [url, setUrl] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const src = URL.createObjectURL(blob);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [blob]);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Comprovante de pagamento</DialogTitle>
          <DialogDescription>
            {label(file)} · Se a prévia não abrir, baixe o arquivo.
          </DialogDescription>
        </DialogHeader>
        {url && (
          <>
            {blob.type === "application/pdf" ? (
              <iframe
                title="Comprovante em PDF"
                src={url}
                className="h-[58dvh] w-full rounded border"
              />
            ) : unavailable ? (
              <p className="text-sm">Seu navegador não exibe esta imagem.</p>
            ) : (
              <img
                src={url}
                alt="Comprovante de pagamento"
                onError={() => setUnavailable(true)}
                className="mx-auto max-h-[58dvh] max-w-full object-contain"
              />
            )}
            <Button asChild>
              <a href={url} download={"comprovante-" + file.name}>
                <Download />
                Baixar comprovante
              </a>
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
