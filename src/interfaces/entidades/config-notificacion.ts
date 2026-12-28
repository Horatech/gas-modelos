import { z } from "zod";
import { AgrupacionSchema } from "../gas/agrupacion/schema";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { ClienteSchema } from "../tenant/cliente.model";
import { UsuarioSchema } from "../tenant/usuario/schema";
import { TipoAlertaEnvioSchema, TipoEnvioSchema } from "./envio-sms";
import { GrupoSchema } from "./grupo";
import { LocalidadSchema } from "./localidad";
import { PuntoMedicionSchema } from "./punto-medicion";
import { ScadaSchema } from "./scada";

export const ConfigNotificacionSchema = z
  .object({
    _id: z.string().optional(),
    //
    fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
    tipoEnvio: TipoEnvioSchema.optional(),
    tipoAlerta: TipoAlertaEnvioSchema.optional(),
    idsUsuarios: z.array(z.string()).optional().meta({ "x-bson": "objectId" }),
    tag: z.string().optional(),
    //
    idCliente: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    idUnidadNegocio: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
    idCentroOperativo: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "CentroOperativoSchema" }),
    idGrupo: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "GrupoSchema" }),
    idAgrupacion: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "AgrupacionSchema" }),
    idLocalidad: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "LocalidadSchema" }),
    idScada: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "ScadaSchema" }),
    idPuntoMedicion: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "PuntoMedicionSchema" }),
    // Virtuals
    cliente: ClienteSchema.optional().meta({
      "x-populate": { ref: "ClienteSchema", localField: "idCliente", foreignField: "_id", justOne: true },
    }),
    unidadNegocio: UnidadNegocioSchema.optional().meta({
      "x-populate": { ref: "UsuarioSchema", localField: "idsUnidadNegocio", foreignField: "_id", justOne: false },
    }),
    centroOperativo: CentroOperativoSchema.optional().meta({
      "x-populate": {
        ref: "CentroOperativoSchema",
        localField: "idCentroOperativo",
        foreignField: "_id",
        justOne: true,
      },
    }),
    grupo: GrupoSchema.optional().meta({
      "x-populate": { ref: "GrupoSchema", localField: "idGrupo", foreignField: "_id", justOne: true },
    }),
    agrupacion: AgrupacionSchema.optional().meta({
      "x-populate": { ref: "AgrupacionSchema", localField: "idAgrupacion", foreignField: "_id", justOne: true },
    }),
    localidad: LocalidadSchema.optional().meta({
      "x-populate": { ref: "LocalidadSchema", localField: "idLocalidad", foreignField: "_id", justOne: true },
    }),
    scada: ScadaSchema.optional().meta({
      "x-populate": { ref: "ScadaSchema", localField: "idScada", foreignField: "_id", justOne: true },
    }),
    puntoMedicion: PuntoMedicionSchema.optional().meta({
      "x-populate": { ref: "PuntoMedicionSchema", localField: "idPuntoMedicion", foreignField: "_id", justOne: true },
    }),
    usuarios: z
      .array(UsuarioSchema)
      .optional()
      .meta({ "x-populate": { ref: "UsuarioSchema", localField: "idsUsuarios", foreignField: "_id", justOne: false } }),
  })
  .meta({ "x-collection": "confignotificacions" });
export type IConfigNotificacion = z.infer<typeof ConfigNotificacionSchema>;

////// CREATE/UPDATE
const omitir = { _id: true, cliente: true, scada: true, usuarios: true } as const;

export const CreateConfigNotificacionSchema = ConfigNotificacionSchema.omit(omitir);
export type ICreateConfigNotificacion = z.infer<typeof CreateConfigNotificacionSchema>;

export const UpdateConfigNotificacionSchema = ConfigNotificacionSchema.omit(omitir);
export type IUpdateConfigNotificacion = z.infer<typeof UpdateConfigNotificacionSchema>;
