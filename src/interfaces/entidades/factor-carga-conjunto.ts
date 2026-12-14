import { z } from "zod";

/**
 * Factor de carga de un CONJUNTO de puntos Residencial (P85, §5 del plan). El FC del
 * conjunto usa el pico coincidente: m(d) = consumo medio por medidor del panel en el
 * día gas d (sólo días completos), FC = promedio de m(d) ÷ máx m(d).
 */

/** Niveles por los que se arma un conjunto, y el campo del punto que los dice. */
export const NivelAmbitoFcSchema = z.enum([
  "UnidadNegocio",
  "CentroOperativo",
  "SubzonaTarifaria",
  "Localidad",
  "Grupo",
  "Agrupacion",
  "Sistema",
  "Cuenca",
]);
export type NivelAmbitoFc = z.infer<typeof NivelAmbitoFcSchema>;

export const CAMPO_AMBITO_FC: Record<NivelAmbitoFc, string> = {
  UnidadNegocio: "idUnidadNegocio",
  CentroOperativo: "idCentroOperativo",
  SubzonaTarifaria: "idSubzonaTarifaria",
  Localidad: "idLocalidad",
  Grupo: "idsGrupos",
  Agrupacion: "idsAgrupaciones",
  Sistema: "idSistema",
  Cuenca: "idCuenca",
};

export const AmbitoFcSchema = z.object({
  nivel: NivelAmbitoFcSchema,
  id: z.string().min(1),
});
export type IAmbitoFc = z.infer<typeof AmbitoFcSchema>;

/** Tope de puntos de un conjunto (el cliente más grande hoy tiene ~1.500 residenciales). */
export const MAX_PUNTOS_FC_CONJUNTO = 10_000;

const DiaGasSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const CriteriosFcSchema = z.object({
  /** Días gas `YYYY-MM-DD`, inclusive. Default: los 365 días gas cerrados hasta ayer. */
  desde: DiaGasSchema.optional(),
  hasta: DiaGasSchema.optional(),
  /** Fracción mínima de días completos del período para que un punto entre al panel. */
  coberturaMinima: z.number().min(0).max(1).optional(),
  /** Base de los grados-día en °C (10 a 24). Default 18, la de ENARGAS. */
  baseGradosDia: z.number().int().min(10).max(24).optional(),
  /** Nivel hijo para el desglose por sub-ámbitos. */
  desglose: NivelAmbitoFcSchema.optional(),
});

/** Pedido a gas-api-cliente: un ámbito o una selección de puntos. */
export const PedidoFactorCargaConjuntoSchema = CriteriosFcSchema.extend({
  ambito: AmbitoFcSchema.optional(),
  idsPuntos: z.array(z.string().min(1)).min(1).max(MAX_PUNTOS_FC_CONJUNTO).optional(),
}).refine((p) => !!p.ambito !== !!p.idsPuntos, {
  message: "Un ámbito o idsPuntos, uno de los dos",
});
export type IPedidoFactorCargaConjunto = z.infer<typeof PedidoFactorCargaConjuntoSchema>;

/** Pedido interno a gas-datos: los puntos ya resueltos con el alcance del usuario. */
export const PedidoFactorCargaConjuntoDatosSchema = CriteriosFcSchema.extend({
  idsPuntos: z.array(z.string().min(1)).max(MAX_PUNTOS_FC_CONJUNTO),
});
export type IPedidoFactorCargaConjuntoDatos = z.infer<
  typeof PedidoFactorCargaConjuntoDatosSchema
>;

export interface IDiaFcConjunto {
  dia: string;
  /** Consumo medio por medidor del panel con día completo (m³). */
  m3PorMedidor: number;
  medidores: number;
  consumoTotal: number;
  /** Ponderados por medidores del panel de cada Localidad. null = sin dato de clima. */
  gradosDia: number | null;
  gradosDiaNormal: number | null;
  temperaturaMedia: number | null;
}

export interface IMesFcConjunto {
  mes: string; // 'YYYY-MM'
  m3PorMedidor: number;
  picoMes: number;
  fcMes: number | null;
}

/** Indicadores de un conjunto, sin las series (lo que lleva cada sub-ámbito). */
export interface IResumenFcConjunto {
  /** null: sin panel o con menos de 2 días. */
  fc: number | null;
  pico: IDiaFcConjunto | null;
  consumoMedioDiarioPorMedidor: number | null;
  panel: { incluidos: number; total: number; excluidosPorCobertura: number };
  /** Σ picos individuales ÷ pico del conjunto (≥ 1). */
  diversidad: number | null;
  fcIndividual: {
    p10: number | null;
    p50: number | null;
    p90: number | null;
    /** 10 tramos de 0,1 (el último incluye el 1). */
    histograma: number[];
  };
  coberturaEstacional: { incluyeInvierno: boolean; mesesConDatos: string[] };
  clima: {
    gradosDiaPeriodo: number | null;
    /** Normal 1991-2020 de los mismos días. */
    gradosDiaNormal: number | null;
    desvioPct: number | null;
    /** m(d) = base + pendiente · HDD(d). */
    firmaTermica: { base: number; pendiente: number; r2: number } | null;
  };
}

export interface IFactorCargaConjunto extends IResumenFcConjunto {
  desde: string;
  hasta: string;
  coberturaMinima: number;
  baseGradosDia: number;
  serie: IDiaFcConjunto[];
  mensual: IMesFcConjunto[];
  hijos?: (IResumenFcConjunto & { ambito: IAmbitoFc })[];
}
