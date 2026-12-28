import { onlyDigits } from "./cpf";
import type { Client } from "./store";

export function matchesClientSearch(client: Pick<Client, "name" | "telefone" | "cpf">, query: string): boolean {
  const text = query.trim().toLocaleLowerCase("pt-BR");
  if (!text || client.name.toLocaleLowerCase("pt-BR").includes(text)) return true;
  // Only numeric searches match contact fields; punctuation is ignored.
  if (!/^[\d\s()+.\-]+$/.test(text)) return false;
  const digits = onlyDigits(text);
  if (!digits) return false;
  return [client.telefone, client.cpf].some((value) => onlyDigits(value ?? "").includes(digits));
}