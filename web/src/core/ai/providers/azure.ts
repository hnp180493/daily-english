// Azure OpenAI inside the "Máy chủ tương thích OpenAI" kind (owner 2026-12-20: "add vào loại có sẵn chứ đừng đẻ thêm
// provider"): a base URL on an Azure host (the resource's endpoint, e.g. https://my-res.openai.azure.com) switches the
// same OpenAI Chat Completions adapter to Azure's way of calling it:
// - the key goes in an `api-key` header, not `Authorization: Bearer`;
// - the "model" is the learner's DEPLOYMENT name;
// - API version empty (or "v1") = the v1 API, `<endpoint>/openai/v1/chat/completions` with the deployment as `model`;
//   a dated version (e.g. 2024-10-21) = `<endpoint>/openai/deployments/<deployment>/chat/completions?api-version=…`.
// Docs (checked 2026-12-20): https://learn.microsoft.com/azure/ai-foundry/openai/reference
// Not tried with a real Azure resource (no key here): CORS from a browser page included.

/** Hosts of Azure OpenAI resources (classic, Cognitive Services multi-service, AI Foundry). */
const AZURE_HOST = /\.(openai\.azure\.com|cognitiveservices\.azure\.com|services\.ai\.azure\.com)$/i;

/** True when the base URL is an Azure OpenAI endpoint. */
export function isAzureUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' && AZURE_HOST.test(u.hostname);
  } catch {
    return false;
  }
}

/** An API version worth sending: "v1", or a date with an optional "-preview" (anything else is dropped). */
export function cleanApiVersion(v: unknown): string {
  const s = typeof v === 'string' ? v.trim() : '';
  return /^(v1|\d{4}-\d{2}-\d{2}(-preview)?)$/i.test(s) ? s.toLowerCase() : '';
}

/** True when the requests go to the v1 API (no dated version). */
export function azureV1(apiVersion: string | undefined): boolean {
  const v = cleanApiVersion(apiVersion);
  return !v || v === 'v1';
}

/** The chat completions URL of an Azure endpoint (only its origin is used: a pasted "/openai/…" path is ignored). */
export function azureChatUrl(baseUrl: string, deployment: string, apiVersion: string | undefined): string {
  const origin = new URL(baseUrl.trim()).origin;
  const v = cleanApiVersion(apiVersion);
  if (azureV1(v)) return `${origin}/openai/v1/chat/completions`;
  return `${origin}/openai/deployments/${encodeURIComponent(deployment.trim())}/chat/completions?api-version=${encodeURIComponent(v)}`;
}
