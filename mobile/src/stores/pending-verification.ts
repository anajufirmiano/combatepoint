import { create } from 'zustand';

/**
 * Conta criada (ou login) com e-mail ainda não confirmado. A senha fica só na memória,
 * nunca no disco, e serve apenas para corrigir o e-mail na tela do código.
 */
type PendingVerification = {
  email: string | null;
  password: string | null;
  set: (email: string, password: string) => void;
  clear: () => void;
};

export const usePendingVerification = create<PendingVerification>((set) => ({
  email: null,
  password: null,
  set: (email, password) => set({ email, password }),
  clear: () => set({ email: null, password: null }),
}));
