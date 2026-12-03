export interface MilkPreset {
  id: string;
  label: string;
  density: number; // kg/L
  note: string;
}

export const MILK_PRESETS: MilkPreset[] = [
  {
    id: 'vaccino-intero',
    label: 'Latte vaccino intero',
    density: 1.03,
    note: 'Standard medio a 20 °C (1,028–1,034 kg/L)',
  },
  {
    id: 'vaccino-parz-scremato',
    label: 'Latte vaccino parz. scremato',
    density: 1.032,
    note: 'Meno grassi, densità leggermente più alta',
  },
  {
    id: 'vaccino-scremato',
    label: 'Latte vaccino scremato',
    density: 1.035,
    note: 'Privo di grasso, densità maggiore',
  },
  {
    id: 'bufala',
    label: 'Latte di bufala',
    density: 1.033,
    note: 'Ricco di grassi e proteine',
  },
  {
    id: 'capra',
    label: 'Latte di capra',
    density: 1.031,
    note: 'Media a 20 °C',
  },
  {
    id: 'pecora',
    label: 'Latte di pecora',
    density: 1.037,
    note: 'Elevato residuo secco',
  },
  {
    id: 'custom',
    label: 'Densità personalizzata',
    density: 1.03,
    note: 'Inserisci il valore misurato (es. da lattodensimetro)',
  },
];

/**
 * Parses a numeric string accepting both comma and dot as decimal separator.
 */
export function parseDecimalInput(raw: string): number | null {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (normalized === '' || normalized === '.' || normalized === '-') {
    return null;
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}

/**
 * Formats a number using Italian locale (comma decimal separator).
 */
export function formatDecimal(value: number, maxFractionDigits = 2): string {
  return value.toLocaleString('it-IT', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  });
}

/**
 * Converts quintals (1 q = 100 kg) to liters using milk density (kg/L).
 */
export function quintalsToLiters(quintals: number, densityKgPerL: number): number {
  if (densityKgPerL <= 0) return 0;
  return (quintals * 100) / densityKgPerL;
}

/**
 * Converts liters to quintals (1 q = 100 kg) using milk density (kg/L).
 */
export function litersToQuintals(liters: number, densityKgPerL: number): number {
  return (liters * densityKgPerL) / 100;
}
