/**
 * Versiones de un unifilar editado en el "Editor de Unifilares".
 *
 * Diseño: `gas-insideht-doc/docs/superpowers/specs/2026-11-30-editor-unifilares-design.md`.
 *
 * - Cada guardado crea una versión inmutable con el SVG completo; la última
 *   versión publicada es la que ve el resto del sistema.
 * - `IResumenVersion` es la versión sin `svg`, para listar sin bajar los SVG.
 */
import { z } from "zod";
import type { IUnifilar, OrigenUnifilar } from "./unifilar";

export const UnifilarVersionSchema = z.object({
  _id: z.string().optional(),
  idUnifilar: z.string(),
  idCliente: z.string(),
  svg: z.string(),
  autor: z.string(),
  idAutor: z.string().optional(),
  fecha: z.string(),
  nota: z.string().optional(),
  /** Presente sólo si la versión fue publicada. */
  fechaPublicacion: z.string().optional(),
  /** Quién la publicó por última vez (la versión 0 no lo tiene: la publicó el import). */
  publicadaPor: z.string().optional(),
  idPublicadaPor: z.string().optional(),
});
export type IUnifilarVersion = z.infer<typeof UnifilarVersionSchema>;

export type IResumenVersion = Omit<IUnifilarVersion, "svg">;

export const GuardarVersionSchema = z.object({
  svg: z.string().min(1),
  nota: z.string().optional(),
  /** Versión sobre la que se editó; `null` si es la primera. */
  idBase: z.string().nullable(),
});
export type IGuardarVersion = z.infer<typeof GuardarVersionSchema>;

export const PublicarVersionSchema = z.object({
  idVersion: z.string(),
  shaPublicado: z.string(),
});
export type IPublicarVersion = z.infer<typeof PublicarVersionSchema>;

/** Lo que devuelve el editor al abrir un unifilar. */
export interface IEditorUnifilar {
  unifilar: IUnifilar;
  shaPublicado: string;
  /** De la más nueva a la más vieja. */
  versiones: IResumenVersion[];
}

/** Fila del listado de unifilares. */
export interface IResumenUnifilar {
  _id: string;
  nombre: string;
  origen: OrigenUnifilar;
  fechaImportacion?: string;
  versiones: number;
  /** La versión más nueva no tiene `fechaPublicacion`. */
  borrador: boolean;
  ultimaVersion?: string;
}
