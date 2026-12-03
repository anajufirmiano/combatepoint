import { z } from 'zod';

import { emailSchema, passwordSchema } from '@/lib/forms';

const confirm = z.string().min(1, 'Repita a senha');

export const registerSchema = z
  .object({
    role: z.enum(['athlete', 'gym']),
    full_name: z
      .string()
      .trim()
      .min(2, 'Informe seu nome completo')
      .max(120, 'Nome muito longo'),
    email: emailSchema,
    password: passwordSchema,
    confirm,
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'As senhas não conferem' });
export type RegisterValues = z.infer<typeof registerSchema>;

export const forgotSchema = z.object({ email: emailSchema });
export type ForgotValues = z.infer<typeof forgotSchema>;

export const resetSchema = z
  .object({
    code: z.string().trim().regex(/^\d{6}$/, 'O código tem 6 números'),
    password: passwordSchema,
    confirm,
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'As senhas não conferem' });
export type ResetValues = z.infer<typeof resetSchema>;
