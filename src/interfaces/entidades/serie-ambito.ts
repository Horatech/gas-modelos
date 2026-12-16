import { z } from "zod";
import { DesfaseMinSchema, SerieScadaSchema } from "./historian";
import { esCanalAmbito } from "./perfil-lectura";
import { AgrupacionSerieSchema, EstimadosSerieSchema } from "./serie-punto";

/**
 * Series por ámbito para el gráfico personalizado y el asistente: el consumo de una Localidad, de un Centro Operativo
 * o de una Unidad de Negocio (la suma de sus Localidades), un valor por día. Gas: el consumo residencial del resumen
 * diario, por día gas. Agua y electricidad: la suma de los puntos del ámbito, por día calendario (`desfaseMin`).
 * La respuesta tiene la forma de la serie SCADA: `[inicio del día, valor]`.
 */

export const MAX_ITEMS_SERIES_AMBITO = 20;

/** Dónde se pide. A diferencia del clima, la Unidad de Negocio sí: un consumo se suma entre regiones. */
export const NivelAmbitoSerieSchema = z.enum(["Localidad", "CentroOperativo", "UnidadNegocio"]);
export type NivelAmbitoSerie = z.infer<typeof NivelAmbitoSerieSchema>;

export const AmbitoSerieSchema = z.object({
  nivel: NivelAmbitoSerieSchema,
  id: z.string().min(1),
});
export type IAmbitoSerie = z.infer<typeof AmbitoSerieSchema>;

export const ItemSerieAmbitoSchema = z.object({
  canal: z.string().refine(esCanalAmbito, { message: "canal de ámbito inválido" }),
  ambito: AmbitoSerieSchema,
});
export type IItemSerieAmbito = z.infer<typeof ItemSerieAmbitoSchema>;

/**
 * `POST /ambitos/series`. La resolución es siempre diaria. `desfaseMin` (`desfaseCorteDiario`) corta el día de agua y
 * electricidad; sin él, día gas. El resumen diario de gas ya está por día gas y no lo usa. `agrupacion`, como en
 * `POST /puntos/series`.
 */
export const PedidoSeriesAmbitoSchema = z.object({
  items: z.array(ItemSerieAmbitoSchema).min(1).max(MAX_ITEMS_SERIES_AMBITO),
  desde: z.string(),
  hasta: z.string(),
  desfaseMin: DesfaseMinSchema.optional(),
  agrupacion: AgrupacionSerieSchema.optional(),
});
export type IPedidoSeriesAmbito = z.infer<typeof PedidoSeriesAmbitoSchema>;

export const SeriesAmbitoSchema = z.object({
  /** En el orden de `items`. */
  series: z.array(
    z.object({
      canal: z.string(),
      ambito: AmbitoSerieSchema,
      serie: SerieScadaSchema,
      estimados: EstimadosSerieSchema.optional(),
    }),
  ),
});
export type ISeriesAmbito = z.infer<typeof SeriesAmbitoSchema>;
