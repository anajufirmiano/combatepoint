/**
 * O que o atleta escolhe no cadastro e só vai para a API no passo seguinte
 * (perfil de atleta, no onboarding). Fica só em memória: se o app reiniciar
 * no meio, o onboarding mostra o campo vazio e a pessoa escolhe de novo.
 */
let experienceLevel = '';

export const signupDraft = {
  setExperienceLevel(v: string) {
    experienceLevel = v.trim();
  },
  takeExperienceLevel(): string {
    const v = experienceLevel;
    experienceLevel = '';
    return v;
  },
  peekExperienceLevel(): string {
    return experienceLevel;
  },
};
