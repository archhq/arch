const UNSAFE = /[^A-Za-z0-9_]/g;

export const safeId = (name: string): string => {
  const cleaned = name.replace(UNSAFE, "_");
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `_${cleaned}`;
};

export const quoteLabel = (text: string): string => `"${text.replaceAll('"', "#quot;")}"`;
