/**
 * Lo que un administrador configura sobre un tramo de linepack: el sentido de
 * flujo, si es una derivación, sus límites de presión y sus alertas. El proveedor (7P) no
 * publica el sentido; la derivación sale del `cano` de su segmentación y acá se
 * puede corregir.
 *
 * Un documento por cliente y `codigo` de tramo. Va **aparte de
 * `TramoLinepack`**, que se pisa en cada importación.
 *
 * Un dato ausente o `null` es "sin configurar": en el sentido rige
 * `origen → destino`; en derivación rige 7P (`cano` que empieza con `TGS-` es
 * troncal; cualquier otro, derivación); en alertas, la inversión queda activa, a
 * los 15 minutos. Una derivación cargada manda sobre
 * 7P, incluido `sin-identificar`. Sin `cano` ni valor cargado queda "sin
 * identificar", **nunca "no"**.
 *
 * **Límites por extremo** (GPE-693): un juego para el extremo **inicial** y otro
 * para el **final**. Son posiciones según el flujo, no puntas fijas del tramo:
 * inicial es la punta de la que sale el gas. Si el sentido se invierte de forma
 * sostenida (`EstadoInversionLinepack`), cada juego pasa a regir en la otra
 * punta; si falta la presión de una punta, rige el sentido configurado.
 *
 * Cada extremo tiene un juego **propio** (`limitesInicial` / `limitesFinal`, lo
 * carga el administrador y vale entero) y uno **por defecto**
 * (`limitesDefectoInicial` / `limitesDefectoFinal`). Rige el propio; sin él, el
 * por defecto; sin ninguno cargado acá, el del nodo (`UmbralLinepack`) de la
 * punta que es inicial o final según el sentido configurado. Al cambiar el
 * sentido configurado, gas-api-cliente intercambia los dos por defecto.
 */

import { z } from "zod";
import {
  DefectoUmbralLinepackSchema,
  umbralesEnOrden,
} from "./umbral-linepack";

/** Respecto de `origen → destino` del tramo. */
export const SentidoTramoLinepackSchema = z.enum(["a-favor", "en-contra"]);
export type SentidoTramoLinepack = z.infer<typeof SentidoTramoLinepackSchema>;

/** El extremo según el flujo: `inicial` es la punta de la que sale el gas. */
export const ExtremoTramoLinepackSchema = z.enum(["inicial", "final"]);
export type ExtremoTramoLinepack = z.infer<typeof ExtremoTramoLinepackSchema>;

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
 * El juego de límites propio de un extremo (y el de `limites`, obsoleto, por
 * tramo entero). El linepack mínimo y el crítico salen de los LO y LOLO de los
 * dos extremos; HI y HIHI se comparan con la presión de la punta en la que rige.
 * Vale entero: no se mezcla con el juego por defecto.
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
  /**
   * @deprecated GPE-693: juego por tramo entero. Ya no se carga ni rige; queda
   * hasta que ningún consumidor lo lea.
   */
  limites: LimitesTramoLinepackSchema.nullable().optional(),
  /** El juego propio del extremo inicial; sin valor, rige el por defecto. */
  limitesInicial: LimitesTramoLinepackSchema.nullable().optional(),
  /** El juego propio del extremo final; sin valor, rige el por defecto. */
  limitesFinal: LimitesTramoLinepackSchema.nullable().optional(),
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
    /**
     * El juego por defecto del extremo inicial, en bar (lo que publique el
     * proveedor); sin valor, sale del nodo. No entra por el `PUT` del usuario.
     */
    limitesDefectoInicial: DefectoUmbralLinepackSchema.nullable().optional(),
    /** Como `limitesDefectoInicial`, del extremo final. */
    limitesDefectoFinal: DefectoUmbralLinepackSchema.nullable().optional(),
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
