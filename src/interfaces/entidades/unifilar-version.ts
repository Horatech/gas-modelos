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

export const UnifilarVersionSchema = z
  .object({
    _id: z.string().optional(),
    idUnifilar: z
      .string()
      .meta({ "x-bson": "objectId", "x-ref": "UnifilarSchema" }),
    idCliente: z.string().meta({ "x-bson": "objectId" }),
    svg: z.string(),
    autor: z.string(),
    idAutor: z.string().optional().meta({ "x-bson": "objectId" }),
    fecha: z.string().meta({ "x-bson": "date" }),
    nota: z.string().optional(),
    /** Presente sólo si la versión fue publicada. */
    fechaPublicacion: z.string().optional().meta({ "x-bson": "date" }),
    /** Quién la publicó por última vez (la versión 0 no lo tiene: la publicó el import). */
    publicadaPor: z.string().optional(),
    idPublicadaPor: z.string().optional().meta({ "x-bson": "objectId" }),
  })
  .meta({ "x-collection": "unifilarversiones" });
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

/**
 * Alta de un unifilar nuevo desde el editor.
 * Plan: `gas-insideht-doc/docs/superpowers/plans/2026-12-09-editor-unifilares-3.md`.
 */
export const NuevoUnifilarSchema = z.object({
  nombre: z.string().trim().min(1).max(120),
  svg: z.string().min(1),
  nota: z.string().optional(),
});
export type INuevoUnifilar = z.infer<typeof NuevoUnifilarSchema>;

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
  /** Nodos de la navegación con `destino.idUnifilar` = este unifilar. */
  nodos: number;
  /** `origen !== 'editor'` o alguna versión con `fechaPublicacion`. */
  publicado: boolean;
}
