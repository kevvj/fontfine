import { Component, ElementRef, afterNextRender, computed, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { ICONOS } from '../data/icons.generated';
import { Icono, VERSIONES, Version, normalizar, soloThinSolid } from '../data/types';
import { t } from '../data/i18n';
import { SvgPipe } from '../svg.pipe';
import { clave, guardarReportes, marcarVistos, reportes, textoReportes } from './reports';

type Parte = Version | 'all';

/** Formulario personal para anotar íconos por corregir (ver reports.ts). */
@Component({ selector: 'app-reporte', imports: [SvgPipe], templateUrl: './report.html', styleUrl: './report.css' })
export class Reporte {
  readonly inicial = input<Icono | null>(null);
  readonly versionInicial = input<Version | null>(null);
  readonly cerrar = output<void>();
  readonly avisar = output<string>();

  protected readonly t = t;
  protected readonly motivos = ['overflow', 'unclear', 'variant', 'other'];
  protected readonly busqueda = signal('');
  protected readonly icono = linkedSignal<Icono | null>(() => this.inicial());
  protected readonly version = linkedSignal<Parte>(() => this.versionInicial() ?? 'all');
  protected readonly motivo = signal('');
  protected readonly detalles = signal('');
  protected readonly reportes = reportes;

  protected readonly opciones = computed(() => {
    const q = normalizar(this.busqueda());
    if (!q) return [];
    const puntaje = (i: Icono): number => {
      const n = normalizar(i.nombre.replace(/-/g, ' '));
      if (n === q || i.nombre === q) return 0;
      if (n.startsWith(q)) return 1;
      if (n.includes(q) || i.nombre.includes(q)) return 2;
      return i.etiquetas.some((e) => normalizar(e).startsWith(q)) ? 3 : 9;
    };
    return ICONOS.map((i) => ({ i, p: puntaje(i) }))
      .filter((x) => x.p < 9)
      .sort((a, b) => a.p - b.p || a.i.nombre.length - b.i.nombre.length)
      .slice(0, 12)
      .map((x) => x.i);
  });
  protected readonly versiones = computed(() => {
    const i = this.icono();
    return i && soloThinSolid(i) ? VERSIONES.filter((v) => v.id === 'thin' || v.id === 'solid') : VERSIONES;
  });
  /** Versión válida para el ícono elegido (las marcas solo tienen Thin y Solid). */
  protected readonly parte = computed<Parte>(() => (this.versiones().some((v) => v.id === this.version()) ? this.version() : 'all'));
  protected readonly vista = computed<Version>(() => { const p = this.parte(); return p === 'all' ? 'light' : p; });

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  constructor() {
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }

  protected elegir(i: Icono): void {
    this.icono.set(i);
    this.busqueda.set('');
  }

  protected elegirPrimero(e: Event): void {
    e.preventDefault();
    const i = this.opciones()[0];
    if (i) this.elegir(i);
  }

  protected fondo(e: MouseEvent): void {
    if (e.target === this.dialogo().nativeElement) this.dialogo().nativeElement.close();
  }

  protected guardar(e: Event): void {
    e.preventDefault();
    const i = this.icono();
    if (!i) return;
    const ok = guardarReportes((l) => [...l, { icono: i.nombre, version: this.parte(), motivo: this.motivo(), detalles: this.detalles() }]);
    // Si algo está mal, deja de estar visto bien.
    const p = this.parte();
    if (ok) marcarVistos((p === 'all' ? this.versiones().map((v) => v.id) : [p]).map((v) => clave(i.nombre, v)), false);
    this.avisar.emit(ok ? t().reporteGuardado : t().reporteFallo);
    if (ok) this.dialogo().nativeElement.close();
  }

  protected quitar(n: number): void {
    guardarReportes((l) => l.filter((_, i) => i !== n));
  }

  protected vaciar(): void {
    guardarReportes(() => []);
  }

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(textoReportes());
      this.avisar.emit(t().reportesCopiados);
    } catch {
      this.avisar.emit(t().noCopiado);
    }
  }
}
