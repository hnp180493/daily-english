// The browser's own English voice.
const synth = (): SpeechSynthesis | undefined => globalThis.window?.speechSynthesis;
export const hush = (): void => synth()?.cancel();
/** Returns false when this browser cannot speak. Several sentences are read one after another. */
export function say(...texts: string[]): boolean {
  const s = synth();
  if (!s) return false;
  s.cancel();
  const voices = s.getVoices().filter((v) => /^en[-_]US/i.test(v.lang));
  const voice = voices.find((v) => /natural|google|samantha|ava/i.test(v.name)) ?? voices[0];
  for (const text of texts) {
    const u = new SpeechSynthesisUtterance(text.replace(/[“”"]/g, ''));
    u.lang = 'en-US';
    if (voice) u.voice = voice;
    s.speak(u);
  }
  return true;
}
