import { z } from "zod";
import { ReglaAvisoSchema } from "../../entidades/aviso-enviado";

export const NotificacionSchema = z
  .object({
    _id: z.string().optional(),
    idUsuario: z.string().optional().meta({ "x-bson": "objectId" }),
    fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
    titulo: z.string().optional(),
    mensaje: z.string().optional(),
    leido: z.boolean().optional(),
    fechaLeido: z.string().optional().meta({ "x-bson": "date" }),
    // Deep link. Presentes cuando la notificación la creó gas-notificaciones
    // a partir de una alerta; ausentes en las viejas.
    tipoAlerta: z.string().optional(),
    idPuntoMedicion: z.string().optional().meta({ "x-bson": "objectId" }),
    codigoTramoLinepack: z.string().optional().meta({ "x-computed": true }),
    idAlerta: z.string().optional().meta({ "x-bson": "objectId" }),
    idCliente: z.string().optional().meta({ "x-bson": "objectId" }),
    origen: z.string().optional(),
    reglas: z.array(ReglaAvisoSchema).optional(),
    idTarea: z.string().optional().meta({ "x-bson": "objectId" }),
    eliminada: z.boolean().optional(),
    fechaEliminada: z.string().optional().meta({ "x-bson": "date" }),
  })
  .meta({ "x-collection": "notificacions" });
export type INotificacion = z.infer<typeof NotificacionSchema>;
