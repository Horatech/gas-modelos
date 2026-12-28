import { z } from "zod";
import { UnidadNegocioSchema } from "../unidadNegocio/schema";

export const CentroOperativoSchema = z
  .object({
    _id: z.string().optional(),
    nombre: z.string().optional(),
    idCliente: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    idUnidadNegocio: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
    // Populate
    unidadNegocio: UnidadNegocioSchema.optional().meta({
      "x-populate": {
        ref: "UnidadNegocioSchema",
        localField: "idUnidadNegocio",
        foreignField: "_id",
        justOne: true,
      },
    }),
  })
  .meta({ "x-collection": "centrooperativos" });
export type ICentroOperativo = z.infer<typeof CentroOperativoSchema>;
