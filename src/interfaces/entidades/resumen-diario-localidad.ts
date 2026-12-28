import { z } from "zod";
import { ClienteSchema } from "../tenant/cliente.model";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { LocalidadSchema } from "./localidad";

export const EstadoResumenDiarioSchema = z.enum([
  "Activo",
  "Recalcular",
  "Error",
]);
export type EstadoResumenDiario = z.infer<typeof EstadoResumenDiarioSchema>;

/**
 * Rollup DIARIO por Localidad (INSIDEht 2.0) para las vistas resumen.
 *
 * Materializado por gas-cron (patron de estadogeneralcorrectoras): agrega el
 * consumo/volumen de gas del dia (correctoras + residencial) y el clima del dia
 * por Localidad. Los niveles CO y UN se obtienen re-agrupando estas filas
 * (barato) — la geo/agregacion parte SIEMPRE de la jerarquia; puntos sin
 * UN/CO/Localidad quedan afuera.
 *
 * Coleccion propia, upsert idempotente por `queryHash` (dia + localidad).
 * PRESION queda FUERA: no se promedia entre niveles de presion de red
 * (mallada urbana vs anillos aguas arriba de estacion reguladora); requiere
 * categorizar por nivel/rol de red — investigacion pendiente.
 *
 * "Dia gas" arranca 07:00 AR (10:00 UTC), igual que el resto del dominio gas.
 */
export const ResumenDiarioLocalidadSchema = z
  .object({
    _id: z.string().optional(),

    fecha: z.string().optional().meta({ "x-bson": "date" }), // ISO UTC — inicio del dia gas

    // Jerarquia (denormalizada)
    idCliente: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    idUnidadNegocio: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
    idCentroOperativo: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "CentroOperativoSchema" }),
    idLocalidad: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "LocalidadSchema" }),

    // Consumo / volumen de gas del dia (m3)
    volumenBaseCorrectoras: z.number().optional(), // suma uncorrectedParcializado
    volumenCorregidoCorrectoras: z.number().optional(), // suma correctedParcializado
    consumoResidencial: z.number().optional(), // delta del acumulado valores.consumo de los medidores del dia
    volumenGasTotal: z.number().optional(), // corregido correctoras + residencial
    cantidadCorrectoras: z.number().optional(),
    cantidadMedidoresResidenciales: z.number().optional(),

    // Clima del dia (canonico). Se calcula sobre la serie HORARIA del dia
    // (granularidad "horaria", cualquier tipo), agrupando primero por hora para
    // que cada hora pese igual y no se cuente dos veces. La serie diaria de
    // pronostico (granularidad "diaria") NO entra: describe el dia entero, no un
    // instante, y duplicaria el peso de ese dia.
    temperaturaMedia: z.number().optional(), // °C — media de las horas del dia
    temperaturaMin: z.number().optional(), // °C — minima horaria del dia
    temperaturaMax: z.number().optional(), // °C — maxima horaria del dia
    sensacionTermicaMedia: z.number().optional(), // °C
    vientoVelocidadMedia: z.number().optional(), // m/s
    horasClima: z.number().optional(), // horas distintas con dato (calidad de la media: 24 = dia completo)

    // ── Grados-dia (ERA5-Land) ────────────────────────────────────────────
    // Los escribe gas-api-clima copiando el dia ya calculado de su store propio.
    // Se COPIAN y no se leen al vuelo para que el camino de servicio de las vistas
    // siga siendo una sola consulta a Mongo, sin cruzar a otra base.
    //
    // OJO: estos campos NO son la temperatura de arriba. Esa viene de la serie de
    // OpenWeatherMap, que en PROD tiene ~1 muestra por dia en la mayoria de las
    // filas; los grados-dia salen del reanalisis ERA5-Land, con las 24 horas.

    /** Celda de la grilla que abastece a esta Localidad. Trazabilidad del dato. */
    claveGridEra5: z.string().optional(),

    /**
     * Grados-dia de calefaccion del dia, indexados por temperatura BASE en °C:
     * `{ "18": 9.4, "20": 11.4 }`.
     *
     * Se guarda el VECTOR entero y no un escalar porque la base todavia no esta
     * decidida: se calibra con consenso de cada tenant (ver PLAN-GRADOS-DIA.md
     * §F5-bis). Con el vector, cambiar la base es una decision de LECTURA y no
     * obliga a recalcular el rollup de todas las Localidades.
     */
    gradosDia: z
      .record(z.string(), z.number())
      .optional()
      .meta({ "x-bson": "mixed" }),

    /** Idem sobre sensacion termica (wind chill). Relevante en Patagonia ventosa. */
    gradosDiaEfectivos: z
      .record(z.string(), z.number())
      .optional()
      .meta({ "x-bson": "mixed" }),

    /**
     * Grados-día de **refrigeración** (CDD) del día, mismo indexado por base:
     * `Σ max(0, T_h − base) / N`. Contraparte de `gradosDia`, que es de **calefacción**.
     *
     * Hace falta porque **la demanda eléctrica es bimodal en temperatura**: sube con el
     * frío y también con el calor. Con un solo sentido, el verano de una red eléctrica se
     * lee como si no pasara nada. En gas casi siempre es 0 y no molesta.
     *
     * Escribe la serie diaria de ERA5-Land, igual que `gradosDia`. Los días anteriores a
     * ago 2026 no lo tienen: hay que recalcular la serie para poblarlos, y ese recálculo
     * es una decisión aparte (76 años de histórico). Ausente ≠ cero.
     */
    gradosDiaRefrigeracion: z
      .record(z.string(), z.number())
      .optional()
      .meta({ "x-bson": "mixed" }),

    /**
     * Normal 1991-2020 de ESE dia del año, mismo indexado por base. Es contra esto
     * que se mide el desvio: sin la normal, un grado-dia suelto no dice nada.
     */
    gradosDiaNormal: z
      .record(z.string(), z.number())
      .optional()
      .meta({ "x-bson": "mixed" }),

    /**
     * Percentiles 10 y 90 de la MISMA normal (`gradosDiaNormal` es la mediana),
     * mismo indexado por base.
     *
     * Son la banda de lo habitual para ese dia del año: dicen si el desvio del dia
     * entra en la variabilidad normal o se sale de ella. Sin la banda, un +30%
     * sobre la mediana es indistinguible de un dia raro y de un dia frio de
     * verdad — en pleno invierno la dispersion interanual de un dia suelto es
     * enorme.
     *
     * ⚠️ **No son aditivos.** Sumar los p10 diarios NO da el p10 del acumulado:
     * los desvios diarios se cancelan entre si a lo largo de la temporada, asi que
     * la suma produce una banda mucho mas ancha que la real y nada cae nunca
     * afuera. La banda del ACUMULADO se percentila sobre acumulados de temporada,
     * y eso necesita primero una definicion de temporada (pendiente por cliente).
     * Estos dos campos son para el grafico DIARIO.
     */
    gradosDiaNormalP10: z
      .record(z.string(), z.number())
      .optional()
      .meta({ "x-bson": "mixed" }),
    gradosDiaNormalP90: z
      .record(z.string(), z.number())
      .optional()
      .meta({ "x-bson": "mixed" }),

    /**
     * Grados-dia calculados desde la serie horaria de **OpenWeatherMap**, mismo indexado
     * por base. Es el RELLENO de la punta, no un reemplazo de `gradosDia`.
     *
     * Existe porque ERA5-Land publica con ~5 dias de atraso y el ultimo tramo del rango
     * —el que se mira para saber como viene el invierno— queda vacio. La serie horaria de
     * OWM cubre las 24 h de cada Localidad desde el 27-jul-2026, asi que permite el MISMO
     * calculo por integracion horaria y encima con resolucion por Localidad, no por celda
     * de 9 km.
     *
     * **No cuesta requests**: el dato ya esta en `registroclimas`, lo trae la ingesta
     * horaria que corre igual. Se calcula en el pipeline del rollup, que ya agrupa por hora.
     *
     * ⚠️ **No es intercambiable con `gradosDia`.** Medido sobre 158 pares Localidad-dia con
     * ambas series completas: OWM corre **+0,48 °C de media** (mediana +0,25) mas calido que
     * ERA5, con p90 en +1,90 y un 31% de los dias por encima de 1 °C. En base 18 son
     * ~0,3-0,5 grados-dia por dia. Como la normal sale de ERA5, ese sesgo entra directo en
     * el desvio. Quien lo lea tiene que saber de donde viene: ver
     * `IPuntoSerieResumen.gradosDiaProvisorio`.
     *
     * Mismo gate de calidad que ERA5: solo se calcula con **>= 20 horas** del dia. Con menos
     * muestras el promedio no describe el dia y produciria un numero que parece un dato.
     */
    gradosDiaOwm: z
      .record(z.string(), z.number())
      .optional()
      .meta({ "x-bson": "mixed" }),

    /**
     * Refrigeración (CDD) desde la serie horaria de OpenWeatherMap. Es a `gradosDiaOwm` lo
     * que `gradosDiaRefrigeracion` es a `gradosDia`: el relleno de la punta mientras ERA5
     * no publica, con el mismo gate de >= 20 horas y el mismo sesgo conocido.
     */
    gradosDiaOwmRefrigeracion: z
      .record(z.string(), z.number())
      .optional()
      .meta({ "x-bson": "mixed" }),

    /** Temperatura efectiva: `0,5·T(d) + 0,5·T_ef(d−1)`. Inercia termica del parque. */
    temperaturaEfectiva: z.number().optional(), // °C

    /** Dias consecutivos de helada hasta este dia. Insumo de integridad de cañeria. */
    heladaConsecutivos: z.number().optional(),

    /**
     * `false` mientras el dia provenga de ERA5-Land-T (near-real-time, sin control
     * de calidad). El consolidado sale 2-3 meses despues y los valores CAMBIAN.
     */
    climaConsolidado: z.boolean().optional(),

    // Idempotencia / control (patron estadogeneralcorrectoras)
    queryHash: z.string().optional(),
    estado: EstadoResumenDiarioSchema.optional(),
    fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),

    // Virtuals
    cliente: ClienteSchema.optional().meta({
      "x-populate": {
        ref: "ClienteSchema",
        localField: "idCliente",
        foreignField: "_id",
        justOne: true,
      },
    }),
    unidadNegocio: UnidadNegocioSchema.optional().meta({
      "x-populate": {
        ref: "UnidadNegocioSchema",
        localField: "idUnidadNegocio",
        foreignField: "_id",
        justOne: true,
      },
    }),
    centroOperativo: CentroOperativoSchema.optional().meta({
      "x-populate": {
        ref: "CentroOperativoSchema",
        localField: "idCentroOperativo",
        foreignField: "_id",
        justOne: true,
      },
    }),
    localidad: LocalidadSchema.optional().meta({
      "x-populate": {
        ref: "LocalidadSchema",
        localField: "idLocalidad",
        foreignField: "_id",
        justOne: true,
      },
    }),
  })
  .meta({ "x-collection": "resumendiariolocalidads" });
export type IResumenDiarioLocalidad = z.infer<
  typeof ResumenDiarioLocalidadSchema
>;

////// CREATE
export const CreateResumenDiarioLocalidadSchema =
  ResumenDiarioLocalidadSchema.omit({
    _id: true,
    cliente: true,
    unidadNegocio: true,
    centroOperativo: true,
    localidad: true,
  });
export type ICreateResumenDiarioLocalidad = z.infer<
  typeof CreateResumenDiarioLocalidadSchema
>;

////// UPDATE
export const UpdateResumenDiarioLocalidadSchema =
  ResumenDiarioLocalidadSchema.omit({
    _id: true,
    cliente: true,
    unidadNegocio: true,
    centroOperativo: true,
    localidad: true,
  });
export type IUpdateResumenDiarioLocalidad = z.infer<
  typeof UpdateResumenDiarioLocalidadSchema
>;
