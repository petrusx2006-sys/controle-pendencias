import { z } from "zod";

export const passwordChangeSchema = z
  .object({
    current: z.string().min(1, "Digite a senha atual.").max(128),
    next: z
      .string()
      .min(12, "Use pelo menos 12 caracteres na nova senha.")
      .max(128)
      .refine(
        (value) => value.trim().length >= 12,
        "Use pelo menos 12 caracteres sem contar espaços nas pontas.",
      ),
    confirmation: z.string().max(128),
  })
  .refine(
    ({ next, confirmation }) => next === confirmation,
    "A confirmação não corresponde à nova senha.",
  )
  .refine(({ current, next }) => current !== next, "Escolha uma senha diferente da atual.");

export type PasswordChange = z.infer<typeof passwordChangeSchema>;
