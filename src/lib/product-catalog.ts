import { newRound, type Data, type Product } from "./store";

/** Cria o catálogo ao primeiro cadastro e preserva as fichas e catálogos existentes. */
export function saveProductCatalog(data: Data, roundId: string | null, products: Product[]): Data {
  if (roundId === null) {
    if (data.rounds.length) return data;
    return { ...data, rounds: [{ ...newRound("Pedidos"), products }] };
  }
  return { ...data, rounds: data.rounds.map((round) => round.id === roundId ? { ...round, products } : round) };
}
