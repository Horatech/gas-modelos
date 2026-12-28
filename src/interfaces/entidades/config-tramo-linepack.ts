/**
 * Lo que un administrador configura sobre un tramo de linepack: el sentido de
 * flujo, si es una derivación, sus límites de presión y sus alertas. El proveedor (7P) no
 * publica el sentido ni los límites; la derivación sale del `cano` de su
 * segmentación y acá se puede corregir.
 *
 * Un documento por cliente y `codigo` de tramo. Va **aparte de
 * `TramoLinepack`**, que se pisa en cada importación.
 *
 * Un dato ausente o `null` es "sin configurar": en el sentido rige
 * `origen → destino`; en derivación rige 7P (`cano` que empieza con `TGS-` es
 * troncal; cualquier otro, derivación); sin límites propios, rigen los de sus
 * nodos (`UmbralLinepack`), como heredados; en alertas, la inversión queda
 * activa, a los 15 minutos. Una derivación cargada manda sobre
 * 7P, incluido `sin-identificar`. Sin `cano` ni valor cargado queda "sin
 * identificar", **nunca "no"**.
 */

import { z } from "zod";
import { umbralesEnOrden } from "./umbral-linepack";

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

const minimo = z.number().nonnegative();
const maximo = minimo.nullable().optional();

/**
 * El juego de límites de un tramo, sin distinguir extremos: LO y LOLO se
 * comparan con su linepack; HI y HIHI, con la presión de cualquiera de los dos
 * extremos. Vale completo: no se mezcla con los límites de los nodos.
 */
export const LimitesTramoLinepackSchema = z
  .object({
    /** Presión mínima operativa, en `unidad`. */
    lo: minimo,
    /** Presión mínima crítica, en `unidad`. */
    lolo: minimo,
    /** Presión máxima operativa, en `unidad`. */
    hi: maximo,
    /** Presión máxima crítica, en `unidad`. */
    hihi: maximo,
    /** `bar` o `kg/cm2`. */
    unidad: z.string().min(1),
  })
  .refine(umbralesEnOrden, {
    message: "Límites fuera de orden: LOLO ≤ LO < HI ≤ HIHI",
  });
export type ILimitesTramoLinepack = z.infer<typeof LimitesTramoLinepackSchema>;

/** Aviso de inversión del sentido de flujo (y de su vuelta) de un tramo. */
export const AlertaInversionTramoLinepackSchema = z.object({
  activa: z.boolean(),
  /** Minutos que se tiene que sostener el cambio para avisar, ida y vuelta. */
  duracionMin: z.number().int().positive(),
});
export type IAlertaInversionTramoLinepack = z.infer<
  typeof AlertaInversionTramoLinepackSchema
>;

/** Lo que rige en un tramo sin `alertas.inversion` cargada. */
export const ALERTA_INVERSION_LINEPACK_DEFECTO: Readonly<IAlertaInversionTramoLinepack> =
  Object.freeze({ activa: true, duracionMin: 15 });

export const AlertasTramoLinepackSchema = z.object({
  inversion: AlertaInversionTramoLinepackSchema.nullable().optional(),
});
export type IAlertasTramoLinepack = z.infer<typeof AlertasTramoLinepackSchema>;

const valores = {
  /** Sin valor, rige `origen → destino`. */
  sentidoConfigurado: SentidoTramoLinepackSchema.nullable().optional(),
  /**
   * Sin valor o `null`, rige 7P (`cano` `TGS-`: "no"; otro: "si"). Con valor,
   * manda ese, incluido `sin-identificar`.
   */
  esDerivacion: DerivacionTramoLinepackSchema.nullable().optional(),
  /** De dónde sale `esDerivacion` (documento y fila, por ejemplo). */
  fuenteDerivacion: z.string().nullable().optional(),
  /** El juego propio del tramo; sin valor, rigen los de sus nodos. */
  limites: LimitesTramoLinepackSchema.nullable().optional(),
  /** Qué alertas genera el tramo; sin valor, `ALERTA_INVERSION_LINEPACK_DEFECTO`. */
  alertas: AlertasTramoLinepackSchema.nullable().optional(),
};

/** Lo que se carga para un tramo: el body del `PUT`. */
export const ValoresConfigTramoLinepackSchema = z.object(valores);
export type IValoresConfigTramoLinepack = z.infer<
  typeof ValoresConfigTramoLinepackSchema
>;

export const ConfigTramoLinepackSchema = z
  .object({
    _id: z.string().optional(),
    idCliente: z
      .string()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    /** `codigo` del `TramoLinepack` (`088-001-A`): la clave con `idCliente`. */
    codigo: z.string().min(1),
    ...valores,
    /** Quién cargó el último cambio. */
    idUsuario: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "UsuarioSchema" }),
    fechaActualizacion: z.string().optional(),
  })
  .meta({ "x-collection": "configtramolinepacks" });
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
