import { z } from 'zod';

import type { LatLng, OpenMatTag, RegisterIn } from '@/api/types';
import { emailSchema, passwordSchema } from '@/lib/forms';

const confirm = z.string().min(1, 'Repita a senha');

const INSTAGRAM_USER = /^[A-Za-z0-9._]{1,30}$/;

/** Aceita "@academia", "academia" ou o link do perfil; devolve só o usuário (ou null). */
export function normalizeInstagram(value?: string | null): string | null {
  if (!value) return null;
  const v = value
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '')
    .split('?')[0]
    .replace(/^\/+|\/+$/g, '')
    .replace(/^@+/, '');
  return v || null;
}

export const instagramSchema = z
  .string()
  .trim()
  .optional()
  .refine((v) => {
    const user = normalizeInstagram(v);
    return user === null || INSTAGRAM_USER.test(user);
  }, 'Use o @ da academia (letras, números, . e _)');

const text = z.string().trim().optional();

/**
 * Cadastro por perfil. Atleta: nome + academia que frequenta (opcional).
 * Academia / Organizador: nome da academia, endereço, ponto no mapa,
 * modalidades e Instagram.
 */
export const registerSchema = z
  .object({
    role: z.enum(['athlete', 'gym']),
    full_name: z.string().trim().max(120, 'Nome muito longo').optional(),
    home_gym: z
      .object({ id: z.string().nullable(), name: z.string().trim().max(120, 'Nome muito longo') })
      .optional(),
    gym_name: z.string().trim().max(120, 'Nome muito longo').optional(),
    street: text,
    number: text,
    neighborhood: text,
    city: text,
    state: text,
    modality_ids: z.array(z.number()).optional(),
    location: z.object({ lat: z.number(), lng: z.number() }).nullable().optional(),
    instagram: instagramSchema,
    whatsapp: z.string().trim().max(30, 'Número muito longo').optional(),
    head_instructor: z.string().trim().max(120, 'Até 120 caracteres').optional(),
    open_mat_tags: z.array(z.enum(['kimono', 'no_gi', 'free', 'visitor_fee'])).optional(),
    experience_level: z.string().trim().max(60, 'Até 60 caracteres').optional(),
    email: emailSchema,
    password: passwordSchema,
    confirm,
  })
  .superRefine((v, ctx) => {
    const need = (ok: boolean, path: string, message: string) => {
      if (!ok) ctx.addIssue({ code: 'custom', path: [path], message });
    };
    if (v.role === 'athlete') {
      need((v.full_name ?? '').length >= 2, 'full_name', 'Informe seu nome completo');
      return;
    }
    need((v.gym_name ?? '').length >= 2, 'gym_name', 'Informe o nome da academia');
    need((v.street ?? '').length >= 2, 'street', 'Informe a rua');
    need((v.neighborhood ?? '').length >= 2, 'neighborhood', 'Informe o bairro');
    need((v.city ?? '').length >= 2, 'city', 'Informe a cidade');
    need(/^[A-Za-z]{2}$/.test(v.state ?? ''), 'state', 'UF com 2 letras');
    need((v.modality_ids ?? []).length > 0, 'modality_ids', 'Escolha pelo menos uma modalidade');
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'As senhas não conferem' });
export type RegisterValues = z.infer<typeof registerSchema>;

const blankToNull = (v?: string) => (v && v.trim() ? v.trim() : null);

/** Monta o corpo do POST /auth/register a partir do formulário. */
export function registerBody(v: RegisterValues, location: LatLng): RegisterIn {
  const base = { email: v.email.trim(), password: v.password, role: v.role };
  if (v.role === 'athlete') {
    const home = v.home_gym;
    return {
      ...base,
      full_name: (v.full_name ?? '').trim(),
      home_gym_id: home?.id ?? null,
      home_gym_name: home && !home.id ? blankToNull(home.name) : null,
    };
  }
  return {
    ...base,
    gym: {
      name: (v.gym_name ?? '').trim(),
      street: blankToNull(v.street),
      number: blankToNull(v.number),
      neighborhood: blankToNull(v.neighborhood),
      city: (v.city ?? '').trim(),
      state: (v.state ?? '').trim().toUpperCase(),
      location,
      modality_ids: v.modality_ids ?? [],
      instagram: normalizeInstagram(v.instagram),
      whatsapp: blankToNull(v.whatsapp),
      head_instructor: blankToNull(v.head_instructor),
      open_mat_tags: (v.open_mat_tags ?? []) as OpenMatTag[],
    },
  };
}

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
