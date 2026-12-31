import { z } from "zod";

const newPassword = z
  .string()
  .min(12, "Use pelo menos 12 caracteres na nova senha.")
  .max(128)
  .refine(
    (value) => value.trim().length >= 12,
    "Use pelo menos 12 caracteres sem contar espaços nas pontas.",
  );

export const passwordChangeSchema = z
  .object({
    current: z.string().min(1, "Digite a senha atual.").max(128),
    next: newPassword,
    confirmation: z.string().max(128),
  })
  .refine(
    ({ next, confirmation }) => next === confirmation,
    "A confirmação não corresponde à nova senha.",
  )
  .refine(({ current, next }) => current !== next, "Escolha uma senha diferente da atual.");

export type PasswordChange = z.infer<typeof passwordChangeSchema>;

// O nome de usuário também identifica a pessoa no histórico.
export const usernameSchema = z
  .string()
  .trim()
  .max(64)
  .transform((value) => value.normalize("NFC").replace(/\s+/g, " ").toLocaleLowerCase("pt-BR"))
  .pipe(
    z
      .string()
      .regex(/^[\p{L}][\p{L}0-9 ._'-]{1,63}$/u, "Informe um nome de usuário de 2 a 64 caracteres."),
  );

export const memberSchema = usernameSchema.refine(
  (name) => !["admin", "administrador", "cliente", "sistema"].includes(name),
  "Esse nome de usuário é reservado.",
);
export const createMemberSchema = z.object({ username: memberSchema, password: newPassword });
export type Identity = { username: string; name: string; admin: boolean };
export function identity(username: string): Identity {
  const admin = username === "admin";
  const name = admin
    ? "Administrador"
    : username.replace(/(^|[ ._-])\p{L}/gu, (letter) => letter.toLocaleUpperCase("pt-BR"));
  return { username, name, admin };
}
