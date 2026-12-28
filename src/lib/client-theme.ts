const LEGACY_ROUND_NAMES = new Set(["1ª compra coletiva", "2ª compra coletiva"]);

// Somente as duas compras originais mantêm o formulário claro anterior.
// Toda compra criada depois delas usa a identidade visual de marca.
export function usesConexaoChinaTheme(roundName: string): boolean {
  return !LEGACY_ROUND_NAMES.has(roundName.trim().toLocaleLowerCase("pt-BR"));
}
