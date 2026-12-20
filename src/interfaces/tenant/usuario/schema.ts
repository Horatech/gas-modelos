import { z } from "zod";
import { RecorridoVistoSchema } from "../../entidades/recorrido-asistente";
import { ClienteSchema } from "../cliente.model";
import { DatosPersonalesSchema } from "./create";
import { ModulosUsuarioSchema } from "./modulos";
import { NotificacionesSchema } from "./notificacion";
import { PermisoSchema } from "./permiso";
import { TokenPushSchema } from "./token-push";

/** Cómo entra el usuario. Ausente = `password` (usuario y clave). Con `entra`, `gas-auth` rechaza el login con clave. */
export const MetodoLoginSchema = z.enum(["password", "entra"]);
export type IMetodoLogin = z.infer<typeof MetodoLoginSchema>;

/** Identidad del usuario en el proveedor externo (Entra ID): `iss` y `sub` del ID token. */
export const IdentidadExternaSchema = z.object({
  issuer: z.string(),
  sub: z.string(),
});
export type IIdentidadExterna = z.infer<typeof IdentidadExternaSchema>;

export const UsuarioSchema = z.object({
  _id: z.string().optional(),
  username: z.string().optional(),
  hash: z.string().optional(),
  idCliente: z.string().optional(),
  activo: z.boolean().optional(),
  metodoLogin: MetodoLoginSchema.optional(),
  identidadExterna: IdentidadExternaSchema.optional(),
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
  recorridoAsistente: RecorridoVistoSchema.optional(),
  /** Módulos habilitados para el usuario, además del flag del cliente. */
  modulos: ModulosUsuarioSchema.optional(),
  fechaCreacion: z.string().optional(),
  permisos: z.array(PermisoSchema).optional(),
  datosPersonales: DatosPersonalesSchema.optional(),
  notificaciones: z.array(NotificacionesSchema).optional(),
  tokensPush: z.array(TokenPushSchema).optional(),
  /** Token único legado (web vieja). Se lee siempre junto a `tokensPush`; no se migra. */
  tokenPush: z.string().optional(),
  fecha_activacion_whatsapp: z.string().optional(),
  // Virtuals
  cliente: ClienteSchema.optional(),
});
export type IUsuario = z.infer<typeof UsuarioSchema>;
