import { z } from "zod";
import type { IListado } from "../auxiliares/listado";
import type { IDispositivo } from "./dispositivo";
import { TenantInfoGasSchema } from "../auxiliares/tenentInfo";
import { MotivoAsignacionSchema } from "./asignacion";
import { MedidorAnteriorInputSchema, MedidorAnteriorSchema } from "./medidor-anterior";
import { TIPOS_ENTIDAD_VINCULABLE } from "./metadata-vinculacion";

/**
 * Contratos de los endpoints del proceso de asignación (gas-api-cliente,
 * `/vinculacion/*`). Reemplazan la escritura directa de `entidad.deveui` y de
 * `punto.idXxx` desde los ABM.
 *
 * Plan: `/PLAN-ASIGNACION-VINCULACION.md`.
 */

/**
 * Las 8 entidades intermedias que se pueden vincular a un punto de medición.
 * Subconjunto de `IEntidades` (que además incluye Dispositivo, UN, CO, Localidad
 * y el propio Punto de Medición, que no son vinculables en este sentido).
 *
 * `Scada` es la única que NO acepta un dispositivo: se vincula por `tag`. Sólo
 * participa de los endpoints entidad→punto.
 */
export const TipoEntidadVinculableSchema = z.enum(
  TIPOS_ENTIDAD_VINCULABLE,
);

////// Dispositivo -> Entidad intermedia

export const AsignarDispositivoSchema = z.object({
  tipoEntidad: TipoEntidadVinculableSchema,
  idEntidad: z.string(),
  deveui: z.string(),
  /**
   * Fecha real de instalación del equipo en la entidad. No puede ser futura.
   *
   * Sí puede ser retroactiva sin límite cuando el equipo nunca tuvo dispositivo:
   * el alta normal es cargar hoy una instalación de días atrás. Si ya tuvo uno,
   * el piso es el retiro del anterior: los dos tramos no se superponen.
   */
  fechaAsignacion: z.string(),
  motivo: MotivoAsignacionSchema,
  observaciones: z.string().optional(),
  /**
   * Lectura del dial del medidor mecánico al instalar, en m³. **Sólo medidores
   * residenciales** (gas y agua): es el ancla del acumulado del tramo que se abre.
   *
   * Ausente = nadie leyó el dial. El vínculo se abre con `dialPendiente` y el
   * acumulado del medidor queda relativo al equipo hasta que se cargue. Es el caso
   * del alta automática de la ingesta, y también el de un operador que instala sin
   * anotar la lectura.
   *
   * Acá se declara la lectura y NO en el ABM del medidor: una lectura sin la fecha
   * en que se tomó no se puede proyectar al instante de instalación.
   */
  dialLectura: z.number().optional(),
  /**
   * Cuándo se tomó `dialLectura`. Ausente = se asume `fechaAsignacion`.
   *
   * Puede ser posterior a `fechaAsignacion` (el operador carga el dial días
   * después): el ancla se proyecta hacia atrás con lo que midió el equipo en el
   * medio. Futura, no.
   */
  dialLecturaFecha: z.string().optional(),
});
export type IAsignarDispositivo = z.infer<typeof AsignarDispositivoSchema>;

export const DesasignarDispositivoSchema = z.object({
  tipoEntidad: TipoEntidadVinculableSchema,
  idEntidad: z.string(),
  /** Fecha real de retiro del equipo. No puede ser futura. */
  fechaDesasignacion: z.string(),
  motivo: MotivoAsignacionSchema,
  observaciones: z.string().optional(),
  /**
   * Lectura del dial del medidor mecánico al retirar el equipo, en m³. Opcional.
   *
   * Cierra el tramo con un dial conocido, y es lo único que permite acotar el
   * **hueco sin medición** que empieza acá: sin equipo el medidor sigue contando y
   * nadie lo mide, así que la diferencia contra la lectura de la próxima
   * instalación es consumo real que no tiene serie.
   */
  dialLectura: z.number().optional(),
  /** Cuándo se tomó `dialLectura`. Ausente = se asume `fechaDesasignacion`. */
  dialLecturaFecha: z.string().optional(),
});
export type IDesasignarDispositivo = z.infer<
  typeof DesasignarDispositivoSchema
>;

/**
 * Corrección de la lectura del dial de un vínculo dispositivo→medidor ya abierto.
 *
 * Va como operación propia y deja un evento `cambio-lectura` en `asignaciones`, en
 * vez de editar el medidor: la colección es un log append-only y al resolver el
 * tramo gana la corrección más reciente. La auditoría muestra que la lectura se
 * corrige de rutina —hay medidores con seis ediciones de `consumoInicial` en tres
 * semanas— y con la fecha de cada lectura eso deja de ser una reescritura ciega.
 *
 * Según la fecha de la lectura respecto del inicio del ancla vigente (la
 * instalación, o la última lectura que re-ancló):
 * - **en el inicio**: reemplaza esa ancla (corrige una lectura mal tipeada);
 * - **posterior, sin inicial cargada**: se proyecta hacia atrás a la instalación;
 * - **posterior, con inicial**: **re-ancla** desde su fecha. Desde ahí el acumulado
 *   es la lectura más lo que mida el equipo (equipo mal instalado que perdió pulsos).
 *   Antes de esa fecha no cambia nada.
 *
 * Una lectura anterior al ancla vigente se rechaza: ese período ya tiene su ancla.
 *
 * ⚠️ **Re-ancla también los reportes ya escritos desde esa fecha** (decisión del
 * 18-nov-2026, excepción explícita a la regla de 2026-09-08 de no reescribir el
 * histórico): es una operación explícita, con su evento, y lo que se recalcula es
 * sólo `consumoCorregido` del medidor desde la fecha de la lectura. Ver
 * `RecalcularAcumuladoMedidorSchema`.
 */
export const CambiarLecturaDialSchema = z.object({
  tipoEntidad: TipoEntidadVinculableSchema,
  idEntidad: z.string(),
  /** Lectura del dial, en m³. */
  dialLectura: z.number(),
  /** Cuándo se tomó. No puede ser futura ni anterior a la apertura del vínculo. */
  dialLecturaFecha: z.string(),
  motivo: MotivoAsignacionSchema,
  observaciones: z.string().optional(),
});
export type ICambiarLecturaDial = z.infer<typeof CambiarLecturaDialSchema>;

/**
 * Recalcula `valores.consumoCorregido` de los reportes de un medidor con un ancla
 * nueva, desde un instante (gas-datos, `POST /reportes/recalcular-acumulado-medidor`).
 * Lo usa el re-anclaje por lectura del dial.
 *
 * Sólo toca reportes del medidor Y del dispositivo (`idsAsignados` con los dos),
 * con odómetro (`valores.consumo`) y cuyo instante sea `>= desde`. El instante de un
 * WRC en convención de cierre (`tsCierre`) es el inicio del intervalo, el mismo
 * criterio de atribución que la ingesta. Misma fórmula que la ingesta:
 * `dialInicial + (consumo - lecturaInicialDispositivo)`, y con el odómetro por
 * debajo del baseline el acumulado queda ausente y marcado `baselineIncoherente`.
 */
export const RecalcularAcumuladoMedidorSchema = z.object({
  idMedidor: z.string(),
  idDispositivo: z.string(),
  desde: z.string(),
  dialInicial: z.number(),
  lecturaInicialDispositivo: z.number(),
});
export type IRecalcularAcumuladoMedidor = z.infer<
  typeof RecalcularAcumuladoMedidorSchema
>;

////// Dispositivos que un equipo no puede recibir

/**
 * Por qué un dispositivo de un tipo compatible no se puede asignar a un equipo
 * (`GET /vinculacion/dispositivos-disponibles`). Puede haber más de uno a la vez.
 */
export const MotivoDispositivoNoDisponibleSchema = z.enum([
  "Otra unidad de negocio",
  "Otro centro operativo",
  "Otra localidad",
  /** Ya lo tiene otro equipo de la misma clase. */
  "Asignado a otro equipo",
  /** NUC sin I/O digital, para un Dispositivo Externo NUC. */
  "Hardware incompatible",
]);
export type IMotivoDispositivoNoDisponible = z.infer<
  typeof MotivoDispositivoNoDisponibleSchema
>;

/**
 * Sólo se informan dispositivos que el usuario puede ver: uno fuera de su alcance
 * no aparece ni acá ni entre los disponibles.
 */
export const DispositivoNoDisponibleSchema = z.object({
  _id: z.string().optional(),
  deveui: z.string(),
  deviceName: z.string().optional(),
  motivos: z.array(MotivoDispositivoNoDisponibleSchema).min(1),
  /** Tenancy del dispositivo, para mostrar dónde figura. */
  idUnidadNegocio: z.string().optional(),
  idCentroOperativo: z.string().optional(),
  idLocalidad: z.string().optional(),
  /**
   * El equipo que lo tiene, con "Asignado a otro equipo". Ausente si el usuario
   * no puede ver ese equipo.
   */
  equipo: z.object({ idEntidad: z.string(), nombre: z.string() }).optional(),
});
export type IDispositivoNoDisponible = z.infer<
  typeof DispositivoNoDisponibleSchema
>;

/**
 * Respuesta de `GET /vinculacion/dispositivos-disponibles`. `datos` y
 * `totalCount` siguen siendo sólo los que se pueden asignar.
 */
export interface IDispositivosDisponibles extends IListado<IDispositivo> {
  noDisponibles?: IDispositivoNoDisponible[];
}

////// Entidad intermedia -> Punto de medición

export const VincularEntidadPuntoSchema = z.object({
  idPuntoMedicion: z.string(),
  tipoEntidad: TipoEntidadVinculableSchema,
  idEntidad: z.string(),
  /**
   * Desde cuándo el equipo está instalado en el punto. Puede ser retroactiva: es
   * la fecha de corte que decide qué reportes, registros y alertas pasan a
   * contabilizarse en este punto.
   *
   * Sin límite hacia atrás si el equipo nunca estuvo en un punto; si estuvo, el
   * piso es su desvinculación del anterior. Futura, no.
   */
  fechaAsignacion: z.string(),
  motivo: MotivoAsignacionSchema,
  observaciones: z.string().optional(),
  /**
   * El equipo reemplaza un medidor físico que nunca estuvo en la plataforma. Sólo
   * `Medidor Residencial Agua`. Las lecturas son opcionales: lo que falte deja el
   * recambio pendiente y se completa con `/vinculacion/punto/medidor-anterior`.
   */
  medidorAnterior: MedidorAnteriorInputSchema.optional(),
});
export type IVincularEntidadPunto = z.infer<
  typeof VincularEntidadPuntoSchema
>;

/**
 * Carga tardía o corrección de los datos del medidor retirado de un recambio ya
 * registrado. Deja un evento `cambio-medidor-anterior` apuntando a
 * `idAsignacion`; no edita el original.
 *
 * Los campos que no vengan se toman del estado vigente: completar la lectura
 * facturada no obliga a repetir la de retiro.
 */
export const CambiarMedidorAnteriorSchema = z.object({
  /** El evento `asignar` del medidor al punto que declaró el recambio. */
  idAsignacion: z.string(),
  medidorAnterior: MedidorAnteriorInputSchema,
  observaciones: z.string().optional(),
});
export type ICambiarMedidorAnterior = z.infer<
  typeof CambiarMedidorAnteriorSchema
>;

/**
 * Declara el medidor retirado sin telemetría de un punto que YA tiene su medidor
 * de agua vinculado (vinculado antes de que existiera el dato, o sin cargarlo).
 *
 * No toca la vinculación: deja un evento `cambio-medidor-anterior` sin
 * `idAsignacionCorregida`, que pasa a ser el original de ese recambio. La
 * instalación es la vinculación vigente (`fechaAsignacionMedidorResidencialAgua`
 * del punto). Si el punto ya tiene un recambio declarado para ese vínculo, se
 * rechaza: corregirlo es `CambiarMedidorAnterior`.
 */
export const DeclararMedidorAnteriorSchema = z.object({
  idPuntoMedicion: z.string(),
  medidorAnterior: MedidorAnteriorInputSchema,
  observaciones: z.string().optional(),
});
export type IDeclararMedidorAnterior = z.infer<
  typeof DeclararMedidorAnteriorSchema
>;

/**
 * Un recambio con medidor retirado sin telemetría, ya resuelto (gana la corrección
 * más reciente). Lo devuelve `GET /vinculacion/punto/medidor-anterior`.
 */
export const RecambioMedidorAnteriorSchema = z.object({
  /** El evento original del recambio: es la clave para completarlo o corregirlo. */
  idAsignacion: z.string(),
  idPuntoMedicion: z.string(),
  nombrePunto: z.string().optional(),
  idMedidor: z.string().optional(),
  nombreMedidor: z.string().optional(),
  /** Instalación del equipo nuevo. */
  fechaVigencia: z.string().nullable().optional(),
  medidorAnterior: MedidorAnteriorSchema,
  /** Cuándo se cargó o corrigió por última vez. */
  fechaActualizacion: z.string().optional(),
});
export type IRecambioMedidorAnterior = z.infer<
  typeof RecambioMedidorAnteriorSchema
>;

export const DesvincularEntidadPuntoSchema = z.object({
  idPuntoMedicion: z.string(),
  tipoEntidad: TipoEntidadVinculableSchema,
  idEntidad: z.string(),
  /**
   * Desde cuándo el equipo dejó de estar en el punto. El histórico anterior
   * queda en el punto; el posterior se desvincula.
   */
  fechaDesasignacion: z.string(),
  motivo: MotivoAsignacionSchema,
  observaciones: z.string().optional(),
});
export type IDesvincularEntidadPunto = z.infer<
  typeof DesvincularEntidadPuntoSchema
>;

////// Re-vinculación del histórico (gas-datos)

/**
 * Cuerpo de `PUT /reportes/revincular?filter=...`.
 *
 * Existe como operación propia porque `idsAsignados` es un array y no se puede
 * reasignar con un `$set` plano sin perder los ids que no participan del cambio
 * (el ingest escribe `[idDispositivo, idEntidad, idPunto]`). Además hay que
 * recalcular `idsAsignadosHash`, que los hooks del schema no calculan en
 * `updateMany`, y corregir el snapshot `tenant.*` cuando el punto nuevo está en
 * otra UN/CO/Localidad.
 */
export const RevincularReportesSchema = z.object({
  /** Ids a agregar a `idsAsignados` (idempotente). */
  agregar: z.array(z.string()).optional(),
  /** Ids a quitar de `idsAsignados`. */
  quitar: z.array(z.string()).optional(),
  /** Campos del snapshot de tenancy a corregir. Sólo los presentes se tocan. */
  tenant: TenantInfoGasSchema.partial().optional(),
});
export type IRevincularReportes = z.infer<typeof RevincularReportesSchema>;

export const RevincularReportesResultadoSchema = z.object({
  matched: z.number(),
  modified: z.number(),
});
export type IRevincularReportesResultado = z.infer<
  typeof RevincularReportesResultadoSchema
>;
