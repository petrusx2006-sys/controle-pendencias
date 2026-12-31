import { TeamSettings } from "./TeamSettings";
import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LockKeyhole } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { passwordChangeSchema } from "@/lib/account";
import { changeOrganizerPassword } from "@/lib/organizer.functions";

export function Settings({ admin = false }: { admin?: boolean }) {
  const changePassword = useServerFn(changeOrganizerPassword);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setSuccess(false);
    const parsed = passwordChangeSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Confira os campos.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const result = await changePassword({ data: parsed.data });
      if (result.error) {
        setError(result.error);
        return;
      }
      form.reset();
      setSuccess(true);
    } catch {
      setError("Não foi possível confirmar a alteração. Verifique sua sessão e tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-xl space-y-5">
      <h2 className="text-xl font-semibold">Configurações</h2>
      {admin && <TeamSettings />}
      <form
        className="space-y-4 rounded-xl border bg-card p-5"
        onSubmit={submit}
        onChange={() => {
          setSuccess(false);
          setError("");
        }}
      >
        <h3 className="flex items-center gap-2 font-semibold">
          <LockKeyhole size={18} />
          Alterar senha
        </h3>
        <p className="text-sm text-muted-foreground">
          Escolha uma senha exclusiva com pelo menos 12 caracteres. Ao salvar, os outros
          dispositivos desta conta precisarão entrar novamente.
        </p>
        {(
          [
            ["current", "Senha atual"],
            ["next", "Nova senha"],
            ["confirmation", "Confirmar nova senha"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="grid gap-1.5 text-sm font-medium">
            {label}
            <Input
              type="password"
              name={key}
              required
              maxLength={128}
              autoComplete={key === "current" ? "current-password" : "new-password"}
              disabled={busy}
            />
          </label>
        ))}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="text-sm font-medium">
            Senha alterada. Use a nova senha no próximo acesso.
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Salvando…" : "Salvar nova senha"}
        </Button>
      </form>
    </section>
  );
}
