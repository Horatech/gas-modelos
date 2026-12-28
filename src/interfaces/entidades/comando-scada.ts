import { z } from "zod";
import {
  EstadoAceptacionScadaSchema,
  ResultadoComandoScadaSchema,
  UsuarioMandoScadaSchema,
} from "./canal-scada";

/**
 * Comando de mando sobre una válvula SCADA (hoy, la Valtek del PM 469): un documento por comando, en
 * colección propia. Es la auditoría del mando: la API de usuario no lo edita ni lo borra; sólo lo
 * avanzan la plataforma (aceptación y resultado del adaptador) y la confirmación por la apertura.
 *
 * Flujo de estados:
 *
 * - `PENDIENTE`: publicado al adaptador, sin respuesta todavía.
 * - `RECHAZADO`: la aceptación no fue `ENCOLADO`, o el adaptador no escribió (`MANDO_EN_CURSO`).
 * - `ERROR`: iFIX no aplicó la escritura (`statusCode`).
 * - `APLICADO`: iFIX aplicó la escritura; se espera la apertura.
 * - `CONFIRMADO`: la apertura llegó a `aperturaEsperada` dentro del margen y el plazo.
 * - `DESVIO`: llegó una apertura fuera del margen.
 * - `SIN_CONFIRMAR`: no llegó apertura dentro del plazo.
 *
 * Margen y plazo de la confirmación son configuración del servicio que confirma, no del comando.
 *
 * Archivo hoja: no lo importa ningún otro schema.
 */

/** Paso de apertura de un mando, en puntos porcentuales. */
export const PASO_MANDO_VALVULA = 10;

export const AccionMandoValvulaSchema = z.enum(["ABRIR_10", "CERRAR_10"]);
export type AccionMandoValvula = z.infer<typeof AccionMandoValvulaSchema>;

export const EstadoComandoScadaSchema = z.enum([
  "PENDIENTE",
  "RECHAZADO",
  "ERROR",
  "APLICADO",
  "CONFIRMADO",
  "DESVIO",
  "SIN_CONFIRMAR",
]);
export type EstadoComandoScada = z.infer<typeof EstadoComandoScadaSchema>;

/** Estados en que el comando sigue abierto: mientras haya uno, la válvula no acepta otro mando. */
export const ESTADOS_ABIERTOS_COMANDO_SCADA = ["PENDIENTE", "APLICADO"] as const satisfies readonly EstadoComandoScada[];

export function comandoScadaAbierto(estado: EstadoComandoScada): boolean {
  return (ESTADOS_ABIERTOS_COMANDO_SCADA as readonly string[]).includes(estado);
}

/** Apertura esperada después del mando: la previa ± 10, acotada entre 0 y 100. */
export function aperturaEsperadaMando(aperturaPrevia: number, accion: AccionMandoValvula): number {
  const delta = accion === "ABRIR_10" ? PASO_MANDO_VALVULA : -PASO_MANDO_VALVULA;
  return Math.min(100, Math.max(0, aperturaPrevia + delta));
}

export const ComandoScadaSchema = z.object({
  _id: z.string().optional(),
  /** Mismo `comandoId` que viaja en `ComandoMandoScada` y vuelve en la aceptación y el resultado. */
  comandoId: z.string(),
  idCliente: z.string().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
  /** Tag de mando escrito en iFIX (`…_SW_ABRIR` o `…_SW_CERRAR`). */
  tag: z.string(),
  /** `IScada` del tag de mando, si está cargado en la plataforma. */
  idScadaMando: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "ScadaSchema" }),
  /** `IScada` de la apertura de la válvula (`…_UC_PA`, %), con el que se confirma. */
  idScadaApertura: z.string().meta({ "x-bson": "objectId", "x-ref": "ScadaSchema" }),
  accion: AccionMandoValvulaSchema,
  usuario: UsuarioMandoScadaSchema.meta({ "x-bson": "mixed" }),
  /** Apertura (%) leída al emitir el comando. */
  aperturaPrevia: z.number(),
  /** `aperturaEsperadaMando(aperturaPrevia, accion)`. */
  aperturaEsperada: z.number().min(0).max(100),
  estado: EstadoComandoScadaSchema,
  /** Respuesta inmediata del adaptador. */
  aceptacion: EstadoAceptacionScadaSchema.optional(),
  /** Resultado final del adaptador (`evt.<inst>.comando`). */
  resultado: ResultadoComandoScadaSchema.shape.resultado.optional(),
  /** StatusCode OPC-UA de la escritura, si la hubo. */
  statusCode: z.number().int().optional(),
  /** Apertura (%) con la que se cerró la confirmación (`CONFIRMADO` o `DESVIO`). */
  aperturaFinal: z.number().optional(),
  /** ISO 8601. Emisión del comando (`emitidoTs`). */
  fechaCreacion: z.string().meta({ "x-bson": "date" }),
  /** ISO 8601. Vencimiento enviado al adaptador (`venceTs`). */
  venceTs: z.string().meta({ "x-bson": "date" }),
  /** ISO 8601. Llegada de la aceptación. */
  fechaAceptacion: z.string().optional().meta({ "x-bson": "date" }),
  /** ISO 8601. Llegada del resultado del adaptador. */
  fechaResultado: z.string().optional().meta({ "x-bson": "date" }),
  /** ISO 8601. Paso a un estado cerrado (cualquiera fuera de `PENDIENTE` y `APLICADO`). */
  fechaCierre: z.string().optional().meta({ "x-bson": "date" }),
}).meta({ "x-collection": "comandoscadas" });
export type IComandoScada = z.infer<typeof ComandoScadaSchema>;

export const CreateComandoScadaSchema = ComandoScadaSchema.omit({ _id: true });
export type ICreateComandoScada = z.infer<typeof CreateComandoScadaSchema>;
