import { z } from "zod";
import { AgrupacionSchema as GasAgrupacionSchema } from "../gas/agrupacion/schema";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { UsuarioSchema } from "../tenant/usuario/schema";
import { GrupoSchema } from "./grupo";
import { LocalidadSchema } from "./localidad";

// Nombre distinto de TipoAlertaSchema (alerta.ts): categorías de alerta que
// disparan un envío de notificación, no el tipo de la entidad IAlerta.
export const TipoAlertaEnvioSchema = z.enum([
  "Unidades Presión - Fuera de límite",
  "Unidades Presión - Error en reporte de alarma",
  "Unidades Presión - Sensor desconectado",
  "SCADA - Fuera de límite",
  "SCADA - Cambio de límite",
  "NUC - Batería baja",
  "VERIBOX - Batería baja",
  "NSP - Batería baja",
  "SCADA - Error de comunicación con servidor",
  // Medición residencial de agua (módulo ML107A). Las cuatro las dispara
  // gas-api-ml107a al ABRIR la alerta correspondiente sobre el punto.
  "Medidor de agua - Fuga",
  "Medidor de agua - Flujo inverso",
  "Medidor de agua - Ataque magnético",
  "Medidor de agua - Batería baja",
  // Antes vivían en `usuario.notificaciones[].habilitados` (ICodigoNotificacion) y
  // los despachaba sólo gas-cron/creacion.service a la campanita. Desde 2026-09
  // son alertas como las demás.
  "Correctora sin Reportar",
  "Error de Comunicación con la Correctora",
  "Cromatografía Próxima a Vencer",
  "Fallo en Aplicación de Cromatografía",
  "Medidores Residenciales - Sensor desconectado",
  // Integración on-premise. Los estados del adaptador OPC-UA salen por
  // "SCADA - Error de comunicación con servidor" (arriba); éste es el del enlace.
  "Enlace con la plataforma",
  // Estaciones de bombeo (saneamiento). Las dispara gas-api-rtu al ABRIR la alerta.
  "Estación de bombeo - Falla de variador",
  "Estación de bombeo - Nivel alto",
  "Estación de bombeo - Error de comunicación",
  // Linepack. Los destinatarios salen de `DestinatariosLinepack`.
  "Linepack - Inversión de flujo",
  "Linepack - Vuelta al sentido configurado",
]);
// El nombre del TIPO se mantiene igual al original (TipoAlerta, sin prefijo I
// porque nunca fue una interface) — solo la constante *Schema se renombró
// para no chocar con TipoAlertaSchema de alerta.ts. Consumidores existentes
// importan `TipoAlerta` por este nombre.
export type TipoAlerta = z.infer<typeof TipoAlertaEnvioSchema>;

export const TipoEnvioSchema = z.enum([
  "SMS",
  "WhatsApp",
  "Llamada",
  "Notificacion Push",
  "Email",
]);
export type TipoEnvio = z.infer<typeof TipoEnvioSchema>;

// Agrupacion de destinatarios del envío (distinta de IAgrupacion, la entidad de "../gas")
export const AgrupacionEnvioSchema = z.enum([
  "Global",
  "Unidad de Negocio",
  "Centro Operativo",
  "Grupo",
  "Agrupacion",
  "Localidad",
]);
// Ídem: el tipo se mantiene como `Agrupacion` (nombre original, consumido
// así por servicios existentes); solo el *Schema se renombró.
export type Agrupacion = z.infer<typeof AgrupacionEnvioSchema>;

export const EnvioSmsSchema = z
  .object({
    _id: z.string().optional(),
    idCliente: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),

    agrupacion: AgrupacionEnvioSchema.optional(),
    tipoEnvio: TipoEnvioSchema.optional(),

    // Condiciones de envio
    tiposAlerta: z.array(TipoAlertaEnvioSchema).optional(),

    // Mensaje
    mensaje: z.string().optional().meta({ "x-computed": true }),

    // Fechas
    fechaCreacion: z.date().optional().meta({ "x-computed": true }),
    fechaEnvio: z.date().nullable().optional().meta({ "x-computed": true }),

    // Referencias

    idUnidadNegocio: z
      .string()
      .nullable()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
    idCentroOperativo: z
      .string()
      .nullable()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "CentroOperativoSchema" }),
    idGrupo: z
      .string()
      .nullable()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "GrupoSchema" }),
    idAgrupacion: z
      .string()
      .nullable()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "AgrupacionSchema" }),
    idLocalidad: z
      .string()
      .nullable()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "LocalidadSchema" }),

    idsUsuarios: z
      .array(z.string())
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "UsuarioSchema" }),

    // Virtual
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
    grupo: GrupoSchema.optional().meta({
      "x-populate": {
        ref: "GrupoSchema",
        localField: "idGrupo",
        foreignField: "_id",
        justOne: true,
      },
    }),
    agrupacion2: GasAgrupacionSchema.optional().meta({
      "x-populate": {
        ref: "AgrupacionSchema",
        localField: "idAgrupacion",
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
    usuarios: z
      .array(UsuarioSchema)
      .optional()
      .meta({
        "x-populate": {
          ref: "UsuarioSchema",
          localField: "idsUsuarios",
          foreignField: "_id",
          justOne: false,
        },
      }),
  })
  .meta({ "x-collection": "enviosms" });
export type IEnvioSms = z.infer<typeof EnvioSmsSchema>;

const omitir = {
  _id: true,
  unidadNegocio: true,
  centroOperativo: true,
  grupo: true,
  agrupacion2: true,
  localidad: true,
  usuarios: true,
} as const;

export const CreateEnvioSmsSchema = EnvioSmsSchema.omit(omitir);
export type ICreateEnvioSms = z.infer<typeof CreateEnvioSmsSchema>;

export const UpdateEnvioSmsSchema = EnvioSmsSchema.omit(omitir);
export type IUpdateEnvioSms = z.infer<typeof UpdateEnvioSmsSchema>;
