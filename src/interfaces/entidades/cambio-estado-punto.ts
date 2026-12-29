import { z } from "zod";
import { DivisionSchema } from "../tenant/usuario/permiso";
import { EstadoCorrectoraSchema } from "./estado";

/**
 * Quién escribió el cambio. `desconocido`: gas-datos no pudo saberlo (quien
 * llama no se identifica). `otro`: se sabe quién fue y no entra en los demás.
 */
export const OrigenCambioEstadoSchema = z.enum([
  "ingesta",
  "cron",
  "usuario",
  "otro",
  "desconocido",
]);
export type OrigenCambioEstado = z.infer<typeof OrigenCambioEstadoSchema>;

/**
 * Un cambio de estado de un punto de medición (colección `cambioestadopuntos`).
 * Lo escribe gas-datos; con la serie de un punto se calcula cuánto tiempo estuvo
 * en cada estado. No hay registros anteriores al despliegue del historial.
 */
export const CambioEstadoPuntoSchema = z
  .object({
    _id: z.string().optional(),
    idPuntoMedicion: z
      .string()
      .meta({ "x-bson": "objectId", "x-ref": "PuntoMedicionSchema" }),
    // Tenancy y división del punto al momento del cambio.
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
    division: DivisionSchema.optional(),
    /** `null`: el punto no tenía estado (p. ej. recién creado). */
    estadoAnterior: EstadoCorrectoraSchema.nullable(),
    /** `null`: al punto se le quitó el estado. */
    estadoNuevo: EstadoCorrectoraSchema.nullable(),
    fecha: z.string().meta({ "x-bson": "date" }),
    origen: OrigenCambioEstadoSchema,
  })
  .meta({ "x-collection": "cambioestadopuntos" });
export type ICambioEstadoPunto = z.infer<typeof CambioEstadoPuntoSchema>;

export const CreateCambioEstadoPuntoSchema = CambioEstadoPuntoSchema.omit({
  _id: true,
});
export type ICreateCambioEstadoPunto = z.infer<
  typeof CreateCambioEstadoPuntoSchema
>;
