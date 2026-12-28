import { z } from "zod";
import type { ICliente } from "../../tenant/cliente.model";
import type { IUsuario } from "../../tenant/usuario/schema";

export const AuditoriaSchema = z
  .object({
    _id: z.string().optional(),
    entidad: z.string().optional(),
    metodo: z.string().optional(),
    dato: z.record(z.string(), z.any()).optional().meta({ "x-bson": "mixed" }),
    // Body del request en POST/PUT: las claves que el usuario mandó. Con la
    // auditoría anterior del mismo `dato._id` alcanza para mostrar antes/después.
    cambios: z
      .record(z.string(), z.any())
      .optional()
      .meta({ "x-bson": "mixed" }),
    idUsuario: z.string().optional().meta({ "x-bson": "objectId" }),
    idCliente: z.string().optional().meta({ "x-bson": "objectId" }),
    fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
    // Populate
    usuario: z
      .custom<IUsuario>()
      .optional()
      .meta({
        "x-populate": {
          ref: "UsuarioSchema",
          localField: "idUsuario",
          foreignField: "_id",
          justOne: true,
        },
      }),
    cliente: z
      .custom<ICliente>()
      .optional()
      .meta({
        "x-populate": {
          ref: "ClienteSchema",
          localField: "idCliente",
          foreignField: "id",
          justOne: true,
        },
      }),
  })
  .meta({ "x-collection": "auditorias" });
export type IAuditoria = z.infer<typeof AuditoriaSchema>;
