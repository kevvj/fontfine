import { signal } from '@angular/core';

/** Lista personal de íconos por corregir. Vive solo en este navegador: no se envía a ningún lado. */
export interface ReporteIcono { icono: string; version: string; motivo: string; detalles: string }

const CLAVE = 'reportes', MODO = 'modo-reporte';
const leer = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const cargar = (): ReporteIcono[] => { try { const l = JSON.parse(leer(CLAVE) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };

/** Se prende con ?report=on (y se apaga con ?report=off); queda recordado en este navegador. */
function iniciarModo(): boolean {
  const p = new URLSearchParams(location.search).get('report');
  try {
    if (p === 'on') localStorage.setItem(MODO, '1');
    if (p === 'off') localStorage.removeItem(MODO);
  } catch { /* sin almacenamiento */ }
  return leer(MODO) === '1';
}

export const modoReporte = signal(iniciarModo());
export const reportes = signal<ReporteIcono[]>(cargar());

/** Devuelve false si el navegador no pudo guardar. */
export function guardarReportes(cambiar: (l: ReporteIcono[]) => ReporteIcono[]): boolean {
  const nueva = cambiar(cargar());
  try { localStorage.setItem(CLAVE, JSON.stringify(nueva)); } catch { return false; }
  reportes.set(nueva);
  return true;
}

export const textoReportes = (): string =>
  reportes().map((r) => ['- ' + r.icono + ' (' + r.version + ')', r.motivo, r.detalles.replace(/\s+/g, ' ').trim()].filter(Boolean).join(': ')).join('\n');
