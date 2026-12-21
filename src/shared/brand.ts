/** Nome mostrado enquanto a loja ainda não respondeu (nunca um nome de loja "de verdade"). */
export const DEFAULT_BRAND = 'Papelaria'

/**
 * Separa "Papelaria Paixão" em { main: "Paixão", sub: "Papelaria" } para o logotipo em duas linhas.
 * Nomes que não começam com "Papelaria" ficam inteiros em `main`.
 */
export function splitBrand(name: string): { main: string; sub: string | null } {
  const n = name.trim()
  const m = /^(papelaria)\s+(\S.*)$/i.exec(n)
  return m ? { main: m[2], sub: m[1] } : { main: n, sub: null }
}

/** Título da aba do navegador: só o nome da loja, em qualquer tela (loja virtual, login e painel). */
export function documentTitle(storeName: string | null | undefined): string {
  return storeName?.trim() || DEFAULT_BRAND
}
