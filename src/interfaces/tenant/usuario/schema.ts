import { z } from "zod";
import { RecorridoVistoSchema } from "../../entidades/recorrido-asistente";
import { ClienteSchema } from "../cliente.model";
import { DatosPersonalesSchema } from "./create";
import { ModulosUsuarioSchema } from "./modulos";
import { NotificacionesSchema } from "./notificacion";
import { PermisoSchema } from "./permiso";
import { TokenPushSchema } from "./token-push";

/** Identidad del usuario en el proveedor externo (Entra ID): `tid` (tenant) y `oid` (objeto) del ID token. */
export const IdentidadExternaSchema = z.object({
  tid: z.string(),
  oid: z.string(),
});
export type IIdentidadExterna = z.infer<typeof IdentidadExternaSchema>;

export const UsuarioSchema = z
  .object({
    _id: z.string().optional(),
    username: z.string().optional().meta({ "x-setter": "lowercase" }),
    hash: z.string().optional(),
    idCliente: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    activo: z.boolean().optional(),
    identidadExterna: IdentidadExternaSchema.optional().meta({
      "x-bson": "mixed",
    }),
    /** Usa el asistente de ayuda. Hace falta además `config.usaLlm` del cliente. */
    usaLlm: z.boolean().optional(),
    /** Intervalo mínimo de sus tareas `consulta`, en minutos; reemplaza al del cliente (`config.asistente`). */
    intervaloConsultaMin: z.number().int().min(1).optional(),
    /** Ve, pausa y cancela las tareas programadas de todos los usuarios de su cliente. */
    verTareasCliente: z.boolean().optional(),
    /** Edita los unifilares de su cliente (editor de Operación). Hace falta además el módulo `navegacion`. Sin excepción para el administrador global. */
    editaUnifilares: z.boolean().optional(),
    /** Opera válvulas desde el unifilar (mando de la Valtek: abrir y cerrar de a 10 %). Sin excepción para el administrador global. */
    operaValvulas: z.boolean().optional(),
    /** Cuándo vio el recorrido del asistente, por canal. Sin el campo, no lo vio. */
    recorridoAsistente: RecorridoVistoSchema.optional().meta({
      "x-bson": "mixed",
    }),
    /** Módulos habilitados para el usuario, además del flag del cliente. */
    modulos: ModulosUsuarioSchema.optional().meta({ "x-bson": "mixed" }),
    fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
    permisos: z.array(PermisoSchema).optional().meta({ "x-bson": "mixed" }),
    datosPersonales: DatosPersonalesSchema.optional().meta({
      "x-bson": "mixed",
    }),
    notificaciones: z
      .array(NotificacionesSchema)
      .optional()
      .meta({ "x-bson": "mixed" }),
    tokensPush: z.array(TokenPushSchema).optional().meta({ "x-bson": "mixed" }),
    /** Token único legado (web vieja). Se lee siempre junto a `tokensPush`; no se migra. */
    tokenPush: z.string().optional(),
    fecha_activacion_whatsapp: z
      .string()
      .optional()
      .meta({ "x-computed": true }),
    // Virtuals
    cliente: ClienteSchema.optional().meta({
      "x-populate": {
        ref: "ClienteSchema",
        localField: "idCliente",
        foreignField: "_id",
        justOne: true,
      },
    }),
  })
  .meta({ "x-collection": "usuarios" });
export type IUsuario = z.infer<typeof UsuarioSchema>;
