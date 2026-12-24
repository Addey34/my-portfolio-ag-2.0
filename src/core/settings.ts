/** Réglages visuels du visiteur (⚙), retenus d'une visite à l'autre. */
export interface Settings {
  /** Décor 3D. */
  bg: boolean;
  mouse: boolean;
  ambiance: boolean;
}

const STORAGE_KEY = 'ag-controls';

export function readSettings(): Settings {
  const settings: Settings = { bg: true, mouse: true, ambiance: true };
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? 'null'
    );
    if (stored && typeof stored === 'object')
      for (const key of Object.keys(settings) as (keyof Settings)[]) {
        const value = (stored as Record<string, unknown>)[key];
        if (typeof value === 'boolean') settings[key] = value;
      }
  } catch {
    /* stockage indisponible ou illisible → valeurs par défaut */
  }
  return settings;
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* stockage indisponible → le réglage vaut pour cette visite */
  }
}
