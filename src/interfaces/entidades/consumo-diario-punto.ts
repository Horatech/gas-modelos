import { z } from "zod";

export const OrigenConsumoDiarioSchema = z.enum(["parcial", "odometro"]);
export type OrigenConsumoDiario = z.infer<typeof OrigenConsumoDiarioSchema>;

/**
 * Consumo de un punto Residencial en un día gas (colección `consumodiariopuntos`).
 *
 * Un documento por punto y día, escrito por el cron del factor de carga con las
 * mismas reglas que el FC por punto: día gas 07:00 AR, consumo sólo forward
 * (parcial negativo = 0) y fallback al odómetro sólo contra el día consecutivo.
 * Es la base del FC por conjuntos (P85): el conjunto se resuelve al consultar
 * con la pertenencia actual del punto, por eso no se denormaliza la jerarquía.
 */
export const ConsumoDiarioPuntoSchema = z
  .object({
    _id: z.string().optional(),
    idPunto: z
      .string()
      .meta({ "x-bson": "objectId", "x-ref": "PuntoMedicionSchema" }),
    dia: z.string(), // día gas 'YYYY-MM-DD'
    consumo: z.number(), // m³, ≥ 0
    registros: z.number(), // reportes del día
    completo: z.boolean(), // ≥ 24 registros
    origen: OrigenConsumoDiarioSchema,
    idDispositivo: z
      .string()
      .nullable()
      .optional()
      .meta({ "x-bson": "objectId" }),
    idMedidorResidencial: z
      .string()
      .nullable()
      .optional()
      .meta({ "x-bson": "objectId" }),
    fechaCalculo: z.string().optional().meta({ "x-bson": "date" }),
  })
  .meta({ "x-collection": "consumodiariopuntos" });
export type IConsumoDiarioPunto = z.infer<typeof ConsumoDiarioPuntoSchema>;
