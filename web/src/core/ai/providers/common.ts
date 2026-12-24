// Small helpers shared by adapters.

import { isAiError, redactSecrets } from '../errors';
import type { CallContext } from '../http';
import type { TestResult } from '../types';
import { tl } from '../../../i18n';

/** Turns any error from a connection test into { ok: false } with a safe Vietnamese message. */
export function testFailure(e: unknown, ctx: CallContext): TestResult {
  if (isAiError(e)) return { ok: false, code: e.code, message: e.message };
  return { ok: false, code: 'network', message: redactSecrets(tl`Không kiểm tra được kết nối tới ${ctx.label}.`) };
}

/** A picture (or any file) from base64 (an inline part, a b64_json, the payload of a data: URL). Throws on bad base64. */
export function blobFromBase64(data: string, mime: string): Blob {
  const bin = atob(data.replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/** "data:image/png;base64,AAAA" → its mime and payload; null for anything else. */
export function parseDataUrl(url: string): { mime: string; data: string } | null {
  const m = /^data:([^;,]+)(?:;[^,]*)?;base64,(.+)$/s.exec(url.trim());
  return m ? { mime: m[1], data: m[2] } : null;
}

/** Header values must be ISO-8859-1 (fetch throws otherwise): strip diacritics and anything non-ASCII. */
export function asciiHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7e]/g, '')
    .trim();
}
