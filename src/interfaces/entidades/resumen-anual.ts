import { z } from "zod";

/**
 * Resumen anual del usuario en el asistente: lo que hizo en el año en la plataforma, en tarjetas. Lo arma
 * gas-api-cliente (`GET /asistente/resumen-anual`); el chat lo muestra con el bloque `resumen-anual` y lo sugiere dentro
 * de la ventana del cliente. Diseño: gas-insideht-doc docs/superpowers/plans/2026-12-11-resumen-anual-usuario.md.
 *
 * Este archivo sólo importa zod: la web lo importa por ruta (`modelos/src/interfaces/entidades/resumen-anual`).
 */

/** Un día de Argentina, 'AAAA-MM-DD', que exista en el calendario. */
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const diaValido = (d: string) => DIA.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
export const DiaArgentinaSchema = z.string().refine(diaValido, { message: "día inválido (AAAA-MM-DD)" });

/**
 * La ventana del resumen en un cliente (`cliente.config.resumenAnual`), en días de Argentina, los dos inclusive. Entre
 * `desde` y `hasta` el chat vacío sugiere «¿Cómo fue mi <anio>?»; de `desde` en adelante el resumen sale si el usuario
 * lo pide. Sin ventana, ni una cosa ni la otra. Se carga desde gas-web-admin.
 */
export const VentanaResumenAnualSchema = z
  .object({
    anio: z.number().int(),
    desde: DiaArgentinaSchema,
    hasta: DiaArgentinaSchema,
  })
  .refine((v) => v.desde <= v.hasta, { message: "desde es posterior a hasta", path: ["hasta"] });
export type IVentanaResumenAnual = z.infer<typeof VentanaResumenAnualSchema>;

// Argentina en UTC−3 fijo desde 2009, como `proximaEjecucionConsultaTareaAsistente`.
const OFFSET_AR_MS = -3 * 3_600_000;

/** El día de Argentina de un instante, 'AAAA-MM-DD'. */
export function diaArgentina(ahora: Date): string {
  return new Date(ahora.getTime() + OFFSET_AR_MS).toISOString().slice(0, 10);
}

/** `sin`: el cliente no tiene ventana (o no valida). `abierta`: se sugiere. `despues`: ya no se sugiere, sale si se pide. */
export type EstadoVentanaResumenAnual = "sin" | "antes" | "abierta" | "despues";

/** Dónde cae hoy (Argentina) respecto de la ventana del cliente. */
export function estadoVentanaResumenAnual(ventana: unknown, ahora: Date = new Date()): EstadoVentanaResumenAnual {
  const v = VentanaResumenAnualSchema.safeParse(ventana);
  if (!v.success) return "sin";
  const hoy = diaArgentina(ahora);
  if (hoy < v.data.desde) return "antes";
  return hoy <= v.data.hasta ? "abierta" : "despues";
}

/** La sugerencia del chat vacío, como pregunta del usuario. */
export const preguntaResumenAnual = (anio: number) => `¿Cómo fue mi ${anio}?`;

/**
 * Los textos del resumen no llevan el nombre del asistente, que es de cada cliente: llevan esta marca y la reemplaza el
 * front con el nombre que ya muestra (`conNombreAsistente`).
 */
export const MARCA_ASISTENTE = "{asistente}";

/**
 * Reemplaza `{asistente}` por el nombre del asistente en el cliente. Un nombre genérico («Asistente») o vacío se
 * escribe «el asistente», en mayúscula al empezar una oración: «Vos y el asistente», «El asistente en la app».
 */
export function conNombreAsistente(texto: string, nombre?: string | null): string {
  const n = (nombre ?? "").trim();
  const generico = !n || n.toLowerCase() === "asistente";
  return texto.replace(/(^|[.!?]\s+|[¡¿])\{asistente\}|\{asistente\}/g, (_, inicio: string | undefined) => {
    if (!generico) return `${inicio ?? ""}${n}`;
    return inicio !== undefined ? `${inicio}El asistente` : "el asistente";
  });
}

/**
 * `personal`: 3 o más tarjetas propias. `mixta`: 1 o 2, completa con novedades. `novedades` («Contando lo nuevo»): sin
 * tarjetas propias, sólo lo nuevo del año que el usuario tiene habilitado.
 */
export const VarianteResumenAnualSchema = z.enum(["personal", "mixta", "novedades"]);
export type VarianteResumenAnual = z.infer<typeof VarianteResumenAnualSchema>;

export const IdTarjetaResumenAnualSchema = z.enum([
  "portada",
  "cambios",
  "diaIntenso",
  "campo",
  "exportaciones",
  "volumen",
  "asistente",
  "graficos",
  "devoluciones",
  "noProbaste",
  "novedades",
]);
export type IdTarjetaResumenAnual = z.infer<typeof IdTarjetaResumenAnualSchema>;

/**
 * Una tarjeta, con la misma forma para todas: la web, Android e iOS dibujan cifra, frase, lista, ranking y chips. Los
 * textos pueden llevar `{asistente}` y nunca nombran la plataforma (cada cliente la ve con su marca).
 */
export const TarjetaResumenAnualSchema = z.object({
  id: IdTarjetaResumenAnualSchema,
  titulo: z.string().trim().min(1),
  /** La cifra grande de la tarjeta. */
  cifra: z.object({ valor: z.number(), unidad: z.string().trim().min(1).optional() }).optional(),
  frase: z.string().trim().min(1),
  /** Categorías de cambios, mejoras, novedades. */
  items: z.array(z.string().trim().min(1)).optional(),
  /** Sólo si la posición pasó la regla de relevancia de gas-api-cliente; nunca una posición baja. */
  ranking: z.string().trim().min(1).optional(),
  /** Preguntas para el asistente: volver a hacer la que se marcó con 👎, probar una novedad. */
  chips: z.array(z.string().trim().min(1)).max(3).optional(),
});
export type ITarjetaResumenAnual = z.infer<typeof TarjetaResumenAnualSchema>;

const TarjetasResumenAnualSchema = z
  .array(TarjetaResumenAnualSchema)
  .min(1)
  .refine((ts) => ts[0]?.id === "portada", { message: "la primera tarjeta es la portada" })
  .refine((ts) => new Set(ts.map((t) => t.id)).size === ts.length, { message: "tarjeta repetida" });

/**
 * La respuesta de `GET /asistente/resumen-anual`. `disponible: false` fuera de la ventana (sin ella o antes de
 * `desde`). Las cifras van hasta `hasta`: hoy, o el 31-dic si el año ya cerró.
 */
export const ResumenAnualSchema = z.discriminatedUnion("disponible", [
  z.object({ disponible: z.literal(false) }),
  z.object({
    disponible: z.literal(true),
    anio: z.number().int(),
    variante: VarianteResumenAnualSchema,
    /** Desde cuándo cuenta: la fuente más vieja con un dato del usuario en el año. Ausente en `novedades`. */
    cuentaDesde: DiaArgentinaSchema.optional(),
    hasta: DiaArgentinaSchema,
    tarjetas: TarjetasResumenAnualSchema,
  }),
]);
export type IResumenAnual = z.infer<typeof ResumenAnualSchema>;
