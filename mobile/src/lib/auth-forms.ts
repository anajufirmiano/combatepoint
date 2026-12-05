import { z } from 'zod';

import type { LatLng, RegisterIn } from '@/api/types';
import { ageFromText, parseBirthDate } from '@/lib/grading';
import { type VisitorFeeValue, feeAmountError, feeToBody } from '@/lib/visitor-fee';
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
 * Cadastro por perfil. Atleta: nome, nascimento, sexo, uma ou mais modalidades
 * com graduação e academia que frequenta (opcional).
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
    visitor_fee: z.custom<VisitorFeeValue>().optional(),
    birth: z.string().optional(),
    sex: z.enum(['male', 'female']).optional(),
    /** Atleta: uma ou mais modalidades, cada uma com a sua graduação. */
    modalities: z
      .array(z.object({ modality_id: z.number(), rank_id: z.number().nullable(), degree: z.number().nullable() }))
      .optional(),
    email: emailSchema,
    password: passwordSchema,
    confirm,
    accept_terms: z.boolean().optional(),
    guardian_consent: z.boolean().optional(),
    /** Criança (menos de 12): nome completo do pai, mãe ou responsável legal. */
    guardian_name: z.string().trim().max(120, 'Nome muito longo').optional(),
    /** Academia: quem cadastra declara ter 18 anos ou mais. */
    adult_declaration: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    const need = (ok: boolean, path: string, message: string) => {
      if (!ok) ctx.addIssue({ code: 'custom', path: [path], message });
    };
    need(!!v.accept_terms, 'accept_terms', 'Aceite os Termos de Uso e a Política de Privacidade');
    if (v.role === 'athlete') {
      need((v.full_name ?? '').length >= 2, 'full_name', 'Informe seu nome completo');
      need(ageFromText(v.birth) != null, 'birth', 'Data inválida (DD/MM/AAAA)');
      need(!!v.sex, 'sex', 'Escolha o sexo');
      const mods = v.modalities ?? [];
      need(mods.length > 0, 'modalities', 'Escolha pelo menos uma modalidade');
      mods.forEach((m, i) => {
        if (m.rank_id == null) {
          ctx.addIssue({ code: 'custom', path: ['modalities', i, 'rank_id'], message: 'Escolha a graduação' });
        }
      });
      need(!isMinor(v.birth) || !!v.guardian_consent, 'guardian_consent', 'Menores de 18 anos precisam da autorização do responsável');
      need(
        !isChild(v.birth) || isFullName(v.guardian_name),
        'guardian_name',
        'Informe o nome completo do pai, mãe ou responsável',
      );
      return;
    }
    need(!!v.adult_declaration, 'adult_declaration', 'Para cadastrar uma academia, você precisa ter 18 anos ou mais');
    need((v.gym_name ?? '').length >= 2, 'gym_name', 'Informe o nome da academia');
    need((v.street ?? '').length >= 2, 'street', 'Informe a rua');
    need((v.neighborhood ?? '').length >= 2, 'neighborhood', 'Informe o bairro');
    need((v.city ?? '').length >= 2, 'city', 'Informe a cidade');
    need(/^[A-Za-z]{2}$/.test(v.state ?? ''), 'state', 'UF com 2 letras');
    need((v.modality_ids ?? []).length > 0, 'modality_ids', 'Escolha pelo menos uma modalidade');
    const feeError = v.visitor_fee ? feeAmountError(v.visitor_fee) : null;
    need(!feeError, 'visitor_fee', feeError ?? '');
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'As senhas não conferem' });
export type RegisterValues = z.infer<typeof registerSchema>;

/** Menor de 18 anos pela data digitada (LGPD art. 14: precisa do responsável). */
export function isMinor(birth?: string): boolean {
  const age = ageFromText(birth);
  return age != null && age < 18;
}

/** Criança (menos de 12 anos, ECA art. 2º): o cadastro é feito pelo responsável (LGPD art. 14, § 1º). */
export function isChild(birth?: string): boolean {
  const age = ageFromText(birth);
  return age != null && age < 12;
}

/** Nome e sobrenome (o mesmo critério da API). */
export function isFullName(name?: string | null): boolean {
  const n = (name ?? '').trim().replace(/\s+/g, ' ');
  return n.length >= 5 && n.includes(' ');
}

const blankToNull = (v?: string) => (v && v.trim() ? v.trim() : null);

/** Monta o corpo do POST /auth/register a partir do formulário. */
export function registerBody(v: RegisterValues, location: LatLng): RegisterIn {
  const base = { email: v.email.trim(), password: v.password, role: v.role, accept_terms: !!v.accept_terms };
  if (v.role === 'athlete') {
    const home = v.home_gym;
    return {
      ...base,
      ...(isMinor(v.birth) ? { guardian_consent: !!v.guardian_consent } : {}),
      ...(isChild(v.birth) ? { guardian_name: (v.guardian_name ?? '').trim() } : {}),
      full_name: (v.full_name ?? '').trim(),
      birth_date: parseBirthDate(v.birth),
      sex: v.sex ?? null,
      modalities: (v.modalities ?? []).map((m) => ({ modality_id: m.modality_id, rank_id: m.rank_id, degree: m.degree })),
      home_gym_id: home?.id ?? null,
      home_gym_name: home && !home.id ? blankToNull(home.name) : null,
    };
  }
  return {
    ...base,
    adult_declaration: !!v.adult_declaration,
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
      ...(v.visitor_fee ? feeToBody(v.visitor_fee) : {}),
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

export const verifyEmailSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'O código tem 6 números'),
});
export type VerifyEmailValues = z.infer<typeof verifyEmailSchema>;

export const changeEmailSchema = z.object({ email: emailSchema });
export type ChangeEmailValues = z.infer<typeof changeEmailSchema>;

/** 42 -> "0:42", 60 -> "1:00" (contagem para reenviar o código). */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** O login respondeu que a conta existe, a senha confere, mas o e-mail não foi confirmado. */
export const EMAIL_NOT_VERIFIED = 'email_not_verified';
export function isEmailNotVerified(response?: Response): boolean {
  return response?.status === 403 && response.headers.get('x-error-code') === EMAIL_NOT_VERIFIED;
}

/** Segundos do cabeçalho Retry-After (429), com 60 s se vier vazio. */
export function retryAfterSeconds(response?: Response, fallback = 60): number {
  const value = Number(response?.headers.get('retry-after'));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
