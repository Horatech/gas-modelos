/**
 * Estado de la detección de inversión de flujo de un tramo de linepack. Se
 * guarda para no repetir avisos al reiniciar. Un documento por cliente y
 * `codigo` de tramo; lo escribe sólo el detector.
 *
 * Es además el **sentido sostenido** con el que los límites por extremo cambian
 * de punta (GPE-693): `sin-invertir` es el configurado; las otras dos, el
 * contrario. Por eso se calcula en todos los tramos, también con el aviso
 * desactivado.
 *
 * Sin documento, el tramo nunca se evaluó: si en la primera lectura con dato ya
 * está invertido queda `invertido-al-activar`, sin aviso.
 */

import { z } from "zod";
import { SentidoTramoLinepackSchema } from "./config-tramo-linepack";

/**
 * La situación confirmada:
 * - `sin-invertir`: al pasar a `invertido` se avisa la inversión.
 * - `invertido`: ya se avisó; no se repite, y al volver se avisa la vuelta.
 * - `invertido-al-activar`: invertido sin haber avisado (ya lo estaba en la
 *   primera evaluación, o se invirtió con el aviso apagado); no se avisa ni la
 *   inversión ni la vuelta. Al volver pasa a `sin-invertir` en silencio.
 *
 * Un tramo invertido vuelve cuando el real coincide con el configurado, no
 * cuando la diferencia entra en el margen.
 */
export const SituacionInversionLinepackSchema = z.enum([
  "sin-invertir",
  "invertido",
  "invertido-al-activar",
]);
export type SituacionInversionLinepack = z.infer<
  typeof SituacionInversionLinepackSchema
>;

export const EstadoInversionLinepackSchema = z
  .object({
    _id: z.string().optional(),
    idCliente: z
      .string()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    /** `codigo` del `TramoLinepack`: la clave con `idCliente`. */
    codigo: z.string().min(1),
    situacion: SituacionInversionLinepackSchema,
    /**
     * El configurado con el que se evaluó. Si cambió, el estado no vale: el
     * detector vuelve a empezar sin avisar.
     */
    sentidoConfigurado: SentidoTramoLinepackSchema,
    /** Desde cuándo está en esa situación (ISO). */
    desde: z.string(),
    /**
     * Desde cuándo las lecturas contradicen la situación, todavía sin cumplir el
     * tiempo configurado (ISO). `null`: no hay un cambio en curso.
     */
    cambioPendienteDesde: z.string().nullable().optional(),
    /** La alerta abierta de la inversión, para cerrarla al volver. */
    idAlerta: z
      .string()
      .nullable()
      .optional()
      .meta({ "x-bson": "objectId" }),
    /**
     * Última evaluación con dato. Con un cambio en curso se escribe en cada
     * vuelta: si quedó vieja (reinicio), el tiempo se cuenta de nuevo.
     */
    fechaActualizacion: z.string().optional(),
  })
  .meta({ "x-collection": "estadoinversionlinepacks" });
export type IEstadoInversionLinepack = z.infer<
  typeof EstadoInversionLinepackSchema
>;

export const CreateEstadoInversionLinepackSchema =
  EstadoInversionLinepackSchema.omit({ _id: true });
export type ICreateEstadoInversionLinepack = z.infer<
  typeof CreateEstadoInversionLinepackSchema
>;

export const UpdateEstadoInversionLinepackSchema =
  EstadoInversionLinepackSchema.omit({ _id: true, idCliente: true }).partial();
export type IUpdateEstadoInversionLinepack = z.infer<
  typeof UpdateEstadoInversionLinepackSchema
>;
