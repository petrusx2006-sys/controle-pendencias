import { useEffect, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { UsersRound, UserPlus } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { createMemberSchema, type Identity } from "@/lib/account";
import { addTeamMember, getTeam, removeTeamMember } from "@/lib/organizer.functions";

export function TeamSettings() {
  const load = useServerFn(getTeam);
  const add = useServerFn(addTeamMember);
  const remove = useServerFn(removeTeamMember);
  const [members, setMembers] = useState<Identity[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    load()
      .then((rows) => {
        if (active) setMembers(rows);
      })
      .catch(() => {
        if (active) setError("Não foi possível carregar a equipe.");
      });
    return () => {
      active = false;
    };
  }, [load, version]);
  async function run(action: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const message = await action();
      if (message) {
        setNotice(message);
        refresh((v) => v + 1);
      }
    } catch {
      setError(
        "Não foi possível atualizar a equipe. Confira sua conexão e seu acesso de administrador.",
      );
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = createMemberSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!input.success) {
      setNotice("");
      setError(input.error.issues[0]?.message ?? "Confira os campos.");
      return;
    }
    void run(async () => {
      const result = await add({ data: input.data });
      if (result.error) {
        setError(result.error);
        return "";
      }
      form.reset();
      return "Conta criada. Informe o usuário e a senha inicial à pessoa em particular.";
    });
  }
  function revoke(person: Identity) {
    if (
      !confirm(
        "Remover o acesso de " +
          person.name +
          "? As alterações anteriores continuarão no histórico.",
      )
    )
      return;
    void run(async () => {
      await remove({ data: person.username });
      return "Acesso de " + person.name + " removido.";
    });
  }
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5" aria-label="Equipe">
      <h3 className="flex items-center gap-2 font-semibold">
        <UsersRound size={18} />
        Equipe
      </h3>
      <p className="text-sm text-muted-foreground">
        Crie uma conta por pessoa. Cada usuário pode editar pedidos e alterar a própria senha. Só o
        administrador gerencia a equipe.
      </p>
      <form className="grid gap-3" onSubmit={submit}>
        <label className="grid gap-1.5 text-sm font-medium">
          Nome de usuário
          <Input
            autoComplete="off"
            name="username"
            placeholder="Ex. Ana Silva"
            maxLength={64}
            required
            disabled={busy}
          />
          <span className="text-xs font-normal text-muted-foreground">
            Este nome serve para entrar e aparece no histórico. Use nomes distintos.
          </span>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Senha inicial
          <Input
            type="password"
            name="password"
            autoComplete="new-password"
            required
            maxLength={128}
            placeholder="Pelo menos 12 caracteres"
            disabled={busy}
          />
        </label>
        <Button type="submit" className="justify-self-start" disabled={busy}>
          <UserPlus size={16} />
          Criar usuário
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      <div className="divide-y border-t text-sm">
        <p className="py-3 font-medium">admin · Administrador</p>
        {members?.map((person) => (
          <div
            key={person.username}
            className="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <span className="break-all">{person.name}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              aria-label={"Remover acesso de " + person.name}
              onClick={() => revoke(person)}
            >
              Remover acesso
            </Button>
          </div>
        ))}
        {!members && !error && <p className="pt-2 text-muted-foreground">Carregando equipe…</p>}
      </div>
    </section>
  );
}
