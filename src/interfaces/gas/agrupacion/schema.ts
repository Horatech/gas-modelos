import { z } from "zod";

export const AgrupacionSchema = z
  .object({
    _id: z.string().optional(),
    nombre: z.string().optional(),
    idCliente: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
  })
  .meta({ "x-collection": "agrupacions" });
export type IAgrupacion = z.infer<typeof AgrupacionSchema>;
