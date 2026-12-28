/**
 * Quiénes reciben los avisos de linepack. Una sola lista por cliente, con
 * usuarios que elige el Administrador; vale para todos los tramos. Sin
 * documento o con la lista vacía no se le avisa a nadie.
 */

import { z } from "zod";

const valores = {
  idsUsuarios: z
    .array(z.string().min(1))
    .meta({ "x-bson": "objectId", "x-ref": "UsuarioSchema" }),
};

/** Lo que se carga: el body del `PUT`. */
export const ValoresDestinatariosLinepackSchema = z.object(valores);
export type IValoresDestinatariosLinepack = z.infer<
  typeof ValoresDestinatariosLinepackSchema
>;

export const DestinatariosLinepackSchema = z
  .object({
    _id: z.string().optional(),
    /** La clave: un documento por cliente. */
    idCliente: z
      .string()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    ...valores,
    /** Quién cargó el último cambio. */
    idUsuario: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "UsuarioSchema" }),
    fechaActualizacion: z.string().optional(),
  })
  .meta({ "x-collection": "destinatarioslinepacks" });
export type IDestinatariosLinepack = z.infer<
  typeof DestinatariosLinepackSchema
>;

export const CreateDestinatariosLinepackSchema =
  DestinatariosLinepackSchema.omit({ _id: true });
export type ICreateDestinatariosLinepack = z.infer<
  typeof CreateDestinatariosLinepackSchema
>;

export const UpdateDestinatariosLinepackSchema =
  DestinatariosLinepackSchema.omit({ _id: true, idCliente: true }).partial();
export type IUpdateDestinatariosLinepack = z.infer<
  typeof UpdateDestinatariosLinepackSchema
>;
