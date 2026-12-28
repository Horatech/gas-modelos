/**
 * Espejo de la API de Aquiom (spec doc `2026-12-04-aquiom-espejo-design.md`).
 *
 * - `aquiomRespuestas`: cada respuesta distinta de un recurso de Aquiom (`red`, `red-geometria`, `tramos`,
 *   `nodos-virtuales`, `opc`, `segmentacion/<sistema>`, `troncales`), tal cual, con gzip. Es lo que sirve
 *   gas-api-cliente y el registro de lo que publicó el proveedor.
 * - `aquiomValores`: una fila por cada valor distinto que Aquiom publicó para una señal de tramo y una hora,
 *   sacada de `/api/tramos`. `ts` es el `ts_actual` **tal cual lo rotula Aquiom** (comienzo de la hora), no el
 *   fin de la hora como en `valoresVirtuales`: al cruzar con nuestras series hay que correrla.
 */

import { z } from "zod";

export const AquiomRespuestaSchema = z
  .object({
    _id: z.string().optional(),
    idCliente: z.string().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    recurso: z.string(),
    /** Cuándo la leímos (ISO). */
    leidoAt: z.string().meta({ "x-bson": "date" }),
    /** `generado_at` del proveedor, si lo trae (ISO). */
    generadoAt: z.string().nullable().optional().meta({ "x-bson": "date" }),
    /** sha256 del cuerpo sin `leido_at`. */
    huella: z.string(),
    etag: z.string().nullable().optional(),
    /** Tamaño del JSON sin comprimir. */
    bytes: z.number(),
    /** Base64 del JSON con gzip (en Mongo, binario). */
    cuerpo: z.string(),
  })
  .meta({ "x-collection": "aquiomRespuestas" });
export type IAquiomRespuesta = z.infer<typeof AquiomRespuestaSchema>;

export const CreateAquiomRespuestaSchema = AquiomRespuestaSchema.omit({ _id: true });
export type ICreateAquiomRespuesta = z.infer<typeof CreateAquiomRespuestaSchema>;

export const AquiomValorSchema = z
  .object({
    _id: z.string().optional(),
    idCliente: z.string().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    /** `asset_id` del tramo. */
    tramo: z.string(),
    /** `asset_id` de la señal (el punto o el tramo). */
    assetId: z.string(),
    senal: z.string(),
    signalId: z.string(),
    /** `medida` | `calculada`. */
    fuente: z.string(),
    /** `ts_actual` tal cual (comienzo de la hora, ISO). */
    ts: z.string().meta({ "x-bson": "date" }),
    valor: z.number().nullable().optional(),
    calidad: z.string().nullable().optional(),
    motivoCalidad: z.string().nullable().optional(),
    t0: z.string().nullable().optional().meta({ "x-bson": "date" }),
    supuesto: z.boolean().nullable().optional(),
    error: z.number().nullable().optional(),
    /** `leidoAt` de la respuesta de `/api/tramos` donde apareció (ISO). */
    primeraVez: z.string().meta({ "x-bson": "date" }),
  })
  .meta({ "x-collection": "aquiomValores" });
export type IAquiomValor = z.infer<typeof AquiomValorSchema>;

export const CreateAquiomValorSchema = AquiomValorSchema.omit({ _id: true });
export type ICreateAquiomValor = z.infer<typeof CreateAquiomValorSchema>;
