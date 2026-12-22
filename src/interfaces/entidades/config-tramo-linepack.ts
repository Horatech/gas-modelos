/**
 * Lo que un administrador configura sobre un tramo de linepack: el sentido de
 * flujo y si es una derivación. El proveedor no publica ninguno de los dos.
 *
 * Un documento por cliente y `codigo` de tramo. Va **aparte de
 * `TramoLinepack`**, que se pisa en cada importación.
 *
 * Un dato ausente o `null` es "sin configurar": en el sentido rige
 * `origen → destino`; en derivación vale "sin identificar", **nunca "no"**.
 */

import { z } from "zod";

/** Respecto de `origen → destino` del tramo. */
export const SentidoTramoLinepackSchema = z.enum(["a-favor", "en-contra"]);
export type SentidoTramoLinepack = z.infer<typeof SentidoTramoLinepackSchema>;

export const DerivacionTramoLinepackSchema = z.enum([
  "si",
  "no",
  "sin-identificar",
]);
export type DerivacionTramoLinepack = z.infer<
  typeof DerivacionTramoLinepackSchema
>;

const valores = {
  /** Sin valor, rige `origen → destino`. */
  sentidoConfigurado: SentidoTramoLinepackSchema.nullable().optional(),
  /** Sin valor, "sin identificar". */
  esDerivacion: DerivacionTramoLinepackSchema.nullable().optional(),
  /** De dónde sale `esDerivacion` (documento y fila, por ejemplo). */
  fuenteDerivacion: z.string().nullable().optional(),
};

/** Lo que se carga para un tramo: el body del `PUT`. */
export const ValoresConfigTramoLinepackSchema = z.object(valores);
export type IValoresConfigTramoLinepack = z.infer<
  typeof ValoresConfigTramoLinepackSchema
>;

export const ConfigTramoLinepackSchema = z.object({
  _id: z.string().optional(),
  idCliente: z.string(),
  /** `codigo` del `TramoLinepack` (`088-001-A`): la clave con `idCliente`. */
  codigo: z.string().min(1),
  ...valores,
  /** Quién cargó el último cambio. */
  idUsuario: z.string().optional(),
  fechaActualizacion: z.string().optional(),
});
export type IConfigTramoLinepack = z.infer<typeof ConfigTramoLinepackSchema>;

export const CreateConfigTramoLinepackSchema = ConfigTramoLinepackSchema.omit({
  _id: true,
});
export type ICreateConfigTramoLinepack = z.infer<
  typeof CreateConfigTramoLinepackSchema
>;

export const UpdateConfigTramoLinepackSchema = ConfigTramoLinepackSchema.omit({
  _id: true,
  idCliente: true,
}).partial();
export type IUpdateConfigTramoLinepack = z.infer<
  typeof UpdateConfigTramoLinepackSchema
>;
