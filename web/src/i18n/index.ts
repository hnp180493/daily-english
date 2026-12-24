// The AI layer shared with Nghe Nối Âm (src/core/ai) asks for these; this app speaks Vietnamese only.
export type Lang = 'vi' | 'en';
export const getLang = (): Lang => 'vi';
export const tr = (s: string): string => s;
export const tl = (parts: TemplateStringsArray, ...values: unknown[]): string => parts.reduce((out, p, i) => out + String(values[i - 1]) + p);
