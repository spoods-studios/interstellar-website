export function normalizeBase(raw: string | undefined): string {
  const value = raw && raw.length > 0 ? raw : '/';
  return value.endsWith('/') ? value : `${value}/`;
}

export const base: string = normalizeBase(import.meta.env?.BASE_URL);
