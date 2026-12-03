import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  computeTotalsByMilkType,
  formatMonthLabel,
  getEntryDate,
} from './historyUtils';

export interface HistoryEntry {
  id: string;
  quintals: number;
  liters: number;
  density: number;
  milkLabel: string;
  createdAt: string;
  createdAtIso?: string;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  preset: string;
  customDensity: string;
  dairyName: string;
}

const DB_NAME = 'convertitore-latte-db';
const DB_VERSION = 1;
const SETTINGS_STORE = 'settings';
const HISTORY_STORE = 'history';

const LEGACY_KEYS = {
  theme: 'latte_theme_mode',
  preset: 'latte_milk_preset',
  customDensity: 'latte_custom_density',
  history: 'latte_history',
} as const;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE);
      }
      if (!db.objectStoreNames.contains(HISTORY_STORE)) {
        db.createObjectStore(HISTORY_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function reqPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Requests persistent storage from the browser so local data is protected
 * against automatic eviction on Android and iOS.
 */
export async function requestPersistentStorage(): Promise<boolean | null> {
  if (!navigator.storage?.persist) {
    return null;
  }
  try {
    const alreadyPersisted = await navigator.storage.persisted?.();
    if (alreadyPersisted) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export async function loadPersistedData(): Promise<{
  settings: Partial<AppSettings>;
  history: HistoryEntry[];
}> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return { settings: {}, history: [] };
  }

  const db = await openDatabase();
  try {
    const tx = db.transaction([SETTINGS_STORE, HISTORY_STORE], 'readonly');
    const settingsStore = tx.objectStore(SETTINGS_STORE);
    const historyStore = tx.objectStore(HISTORY_STORE);

    const [theme, preset, customDensity, dairyName, historyList] =
      await Promise.all([
        reqPromise<AppSettings['theme'] | undefined>(settingsStore.get('theme')),
        reqPromise<string | undefined>(settingsStore.get('preset')),
        reqPromise<string | undefined>(settingsStore.get('customDensity')),
        reqPromise<string | undefined>(settingsStore.get('dairyName')),
        reqPromise<HistoryEntry[]>(historyStore.getAll()),
      ]);

    const settings: Partial<AppSettings> = {};
    if (theme) settings.theme = theme;
    if (preset) settings.preset = preset;
    if (customDensity) settings.customDensity = customDensity;
    if (dairyName !== undefined) settings.dairyName = dairyName;

    // One-time migration from legacy localStorage if IndexedDB is empty
    const hasLegacyHistory = Boolean(localStorage.getItem(LEGACY_KEYS.history));
    const hasLegacySettings = Boolean(
      localStorage.getItem(LEGACY_KEYS.theme) ||
        localStorage.getItem(LEGACY_KEYS.preset) ||
        localStorage.getItem(LEGACY_KEYS.customDensity)
    );

    if (
      historyList.length === 0 &&
      Object.keys(settings).length === 0 &&
      (hasLegacyHistory || hasLegacySettings)
    ) {
      const legacyTheme = localStorage.getItem(LEGACY_KEYS.theme);
      if (legacyTheme === 'dark' || legacyTheme === 'light') {
        settings.theme = legacyTheme;
      }
      const legacyPreset = localStorage.getItem(LEGACY_KEYS.preset);
      if (legacyPreset) settings.preset = legacyPreset;
      const legacyDensity = localStorage.getItem(LEGACY_KEYS.customDensity);
      if (legacyDensity) settings.customDensity = legacyDensity;

      let migratedHistory: HistoryEntry[] = [];
      try {
        const raw = localStorage.getItem(LEGACY_KEYS.history);
        migratedHistory = raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
      } catch {
        migratedHistory = [];
      }

      await saveSettingsToIDB(settings);
      await replaceHistoryInIDB(migratedHistory);

      return { settings, history: migratedHistory };
    }

    // Sort newest first using createdAtIso or id timestamp prefix
    const sorted = [...historyList].sort((a, b) => {
      const aTime = a.createdAtIso
        ? Date.parse(a.createdAtIso)
        : Number(a.id.split('-')[0]) || 0;
      const bTime = b.createdAtIso
        ? Date.parse(b.createdAtIso)
        : Number(b.id.split('-')[0]) || 0;
      return bTime - aTime;
    });

    return { settings, history: sorted };
  } finally {
    db.close();
  }
}

export async function saveSettingsToIDB(
  settings: Partial<AppSettings>
): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  const db = await openDatabase();
  try {
    const tx = db.transaction(SETTINGS_STORE, 'readwrite');
    const store = tx.objectStore(SETTINGS_STORE);
    if (settings.theme !== undefined) store.put(settings.theme, 'theme');
    if (settings.preset !== undefined) store.put(settings.preset, 'preset');
    if (settings.customDensity !== undefined) {
      store.put(settings.customDensity, 'customDensity');
    }
    if (settings.dairyName !== undefined) {
      store.put(settings.dairyName, 'dairyName');
    }
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function replaceHistoryInIDB(
  entries: HistoryEntry[]
): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  const db = await openDatabase();
  try {
    const tx = db.transaction(HISTORY_STORE, 'readwrite');
    const store = tx.objectStore(HISTORY_STORE);
    store.clear();
    for (const entry of entries) {
      store.put(entry);
    }
    await txDone(tx);
  } finally {
    db.close();
  }
}

export interface ExportOptions {
  dairyName: string;
  periodKey: string; // 'all' | 'YYYY-MM'
  milkType: string; // 'all' | specific milkLabel
}

function sanitizeUnderscorePart(value: string): string {
  return value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function getPeriodLabel(periodKey: string): string {
  return periodKey === 'all' ? 'Tutti i dati' : formatMonthLabel(periodKey);
}

export function getExportFilename(
  options: ExportOptions,
  ext: 'pdf' | 'csv'
): string {
  const dairyPart = sanitizeUnderscorePart(options.dairyName) || 'Caseificio';
  const milkPart =
    options.milkType && options.milkType !== 'all'
      ? sanitizeUnderscorePart(options.milkType)
      : 'Tutti_i_Tipi';
  const periodPart = sanitizeUnderscorePart(getPeriodLabel(options.periodKey));
  return `Latte_${dairyPart}_${milkPart}_${periodPart}.${ext}`;
}

export function buildCsvContent(entries: HistoryEntry[]): string {
  const ordered = [...entries].sort(
    (a, b) => getEntryDate(a).getTime() - getEntryDate(b).getTime()
  );
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const fmtQ = (v: number) => v.toFixed(3).replace('.', ',');
  const fmtKg = (v: number) => v.toFixed(1).replace('.', ',');
  const fmtL = (v: number) => v.toFixed(2).replace('.', ',');

  const header =
    'Data/Ora;Tipo Latte;Quintali (q);Chilogrammi (kg);Litri (L);Densità (kg/L)';
  const rows = ordered.map((item) => {
    const dateLabel = getEntryDate(item).toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    return [
      escape(dateLabel),
      escape(item.milkLabel),
      fmtQ(item.quintals),
      fmtKg(item.quintals * 100),
      fmtL(item.liters),
      item.density.toFixed(3).replace('.', ','),
    ].join(';');
  });

  const byType = computeTotalsByMilkType(ordered);
  const typeRows =
    byType.length > 1
      ? byType.map((t) =>
          [
            escape('SUBTOTALE PER TIPO'),
            escape(`${t.milkLabel} (${t.count} voci)`),
            fmtQ(t.quintals),
            fmtKg(t.quintals * 100),
            fmtL(t.liters),
            '',
          ].join(';')
        )
      : [];

  const totals = ordered.reduce(
    (acc, item) => ({
      quintals: acc.quintals + item.quintals,
      liters: acc.liters + item.liters,
    }),
    { quintals: 0, liters: 0 }
  );

  const totalRow = [
    escape('TOTALE'),
    escape(`${ordered.length} voci`),
    fmtQ(totals.quintals),
    fmtKg(totals.quintals * 100),
    fmtL(totals.liters),
    '',
  ].join(';');

  return '\uFEFF' + [header, ...rows, ...typeRows, totalRow].join('\r\n');
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  history: HistoryEntry[];
}

export function parseBackupJson(raw: string): HistoryEntry[] {
  const parsed = JSON.parse(raw) as unknown;
  const items = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' &&
        parsed !== null &&
        Array.isArray((parsed as BackupPayload).history)
      ? (parsed as BackupPayload).history
      : null;

  if (!items) {
    throw new Error('Formato backup non valido');
  }

  return items.filter(
    (item): item is HistoryEntry =>
      typeof item === 'object' &&
      item !== null &&
      typeof item.id === 'string' &&
      typeof item.quintals === 'number' &&
      Number.isFinite(item.quintals) &&
      typeof item.liters === 'number' &&
      Number.isFinite(item.liters) &&
      typeof item.density === 'number' &&
      Number.isFinite(item.density) &&
      typeof item.milkLabel === 'string' &&
      typeof item.createdAt === 'string'
  );
}

export function exportHistoryToPdf(
  entries: HistoryEntry[],
  options: ExportOptions
): void {
  const ordered = [...entries].sort(
    (a, b) => getEntryDate(a).getTime() - getEntryDate(b).getTime()
  );
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('it-IT');
  const periodLabel = getPeriodLabel(options.periodKey);
  const dairyLabel = options.dairyName.trim() || 'Caseificio';
  const milkTypeLabel =
    options.milkType && options.milkType !== 'all'
      ? options.milkType
      : 'Tutti i tipi';

  // Ottimizzato per stampa in bianco e nero
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text(dairyLabel, 14, 17);

  doc.setFontSize(11.5);
  doc.setTextColor(0, 0, 0);
  doc.text(`Periodo: ${periodLabel}`, 14, 24);
  doc.text(`Tipo di latte: ${milkTypeLabel}`, 14, 30);

  doc.setFontSize(8.5);
  doc.setTextColor(80, 80, 80);
  doc.text(`Esportato il ${nowStr}`, 14, 36);

  const totals = ordered.reduce(
    (acc, item) => ({
      quintals: acc.quintals + item.quintals,
      liters: acc.liters + item.liters,
    }),
    { quintals: 0, liters: 0 }
  );

  const fmtQ = (v: number) =>
    v.toLocaleString('it-IT', { maximumFractionDigits: 3 });
  const fmtKg = (v: number) =>
    v.toLocaleString('it-IT', { maximumFractionDigits: 1 });
  const fmtL = (v: number) =>
    v.toLocaleString('it-IT', { maximumFractionDigits: 2 });

  autoTable(doc, {
    startY: 41,
    theme: 'grid',
    head: [['Data / Ora', 'Tipo di latte', 'Quintali (q)', 'Kg', 'Litri (L)', 'Densità']],
    body: ordered.map((item) => {
      const dateLabel = getEntryDate(item).toLocaleString('it-IT', {
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
      return [
        dateLabel,
        item.milkLabel,
        fmtQ(item.quintals),
        fmtKg(item.quintals * 100),
        fmtL(item.liters),
        `${item.density.toLocaleString('it-IT', {
          minimumFractionDigits: 3,
          maximumFractionDigits: 3,
        })} kg/L`,
      ];
    }),
    foot: [
      [
        'TOTALE',
        `${ordered.length} voci`,
        fmtQ(totals.quintals),
        fmtKg(totals.quintals * 100),
        fmtL(totals.liters),
        '',
      ],
    ],
    showFoot: 'lastPage',
    styles: {
      fontSize: 9,
      cellPadding: 2.5,
      textColor: [0, 0, 0],
      lineColor: [110, 110, 110],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [230, 230, 230],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
    },
    footStyles: {
      fillColor: [230, 230, 230],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
    },
    alternateRowStyles: { fillColor: [248, 248, 248] },
  });

  // Seconda tabella dei totali per tipo solo nei PDF complessivi con piu tipologie
  const byType = computeTotalsByMilkType(ordered);
  if (options.milkType === 'all' && byType.length > 1) {
    const docWithTable = doc as jsPDF & {
      lastAutoTable?: { finalY: number };
    };
    const nextY = (docWithTable.lastAutoTable?.finalY ?? 60) + 8;
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.text('Totali per tipo di latte', 14, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      theme: 'grid',
      head: [['Tipo di latte', 'Voci', 'Quintali (q)', 'Kg', 'Litri (L)']],
      body: byType.map((t) => [
        t.milkLabel,
        String(t.count),
        fmtQ(t.quintals),
        fmtKg(t.quintals * 100),
        fmtL(t.liters),
      ]),
      foot: [
        [
          'TOTALE GENERALE',
          String(ordered.length),
          fmtQ(totals.quintals),
          fmtKg(totals.quintals * 100),
          fmtL(totals.liters),
        ],
      ],
      showFoot: 'lastPage',
      styles: {
        fontSize: 9,
        cellPadding: 2.2,
        textColor: [0, 0, 0],
        lineColor: [110, 110, 110],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [230, 230, 230],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
      },
      footStyles: {
        fillColor: [230, 230, 230],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
      },
    });
  }

  doc.save(getExportFilename(options, 'pdf'));
}
