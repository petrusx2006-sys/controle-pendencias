import { onlyDigits } from "./cpf";

export type CepAddress = { rua: string; bairro: string; cidade: string; estado: string };

// Busca rua, bairro, cidade e UF de um CEP no ViaCEP. Retorna null se o CEP não existir.
export async function fetchCep(cep: string): Promise<CepAddress | null> {
  const d = onlyDigits(cep);
  if (d.length !== 8) return null;
  const r = (await (await fetch(`https://viacep.com.br/ws/${d}/json/`)).json()) as {
    erro?: boolean | string; logradouro?: string; bairro?: string; localidade?: string; uf?: string;
  };
  if (r.erro) return null;
  return { rua: r.logradouro ?? "", bairro: r.bairro ?? "", cidade: r.localidade ?? "", estado: r.uf ?? "" };
}
