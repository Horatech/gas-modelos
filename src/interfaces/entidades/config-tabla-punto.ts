import { z } from "zod";

/**
 * Columnas de las tablas de Navegación, con las claves de `Columna` de
 * gas-web-cliente (`modulos/navegacion/destino.ts`). No está `proy`: se calcula
 * con la variable de `vhoy`.
 */
export const ColumnaTablaSchema = z.enum([
  // Comunes y GNC
  "pe",
  "ps",
  "ps2",
  "pd",
  "qi",
  "vha",
  "vhoy",
  "vayer",
  "pcal",
  "temp",
  "temp2",
  "ptk",
  "bat",
  // Protección catódica
  "volt",
  "corr",
  "pon",
  "poff",
  "alim",
  "modo",
  "falla",
  "est",
  // Cromatografía
  "cr_n2",
  "cr_co2",
  "cr_ch4",
  "cr_c2h6",
  "cr_c3h8",
  "cr_nc4",
  "cr_ic4",
  "cr_nc5",
  "cr_ic5",
  "cr_nc6",
  "cr_c7",
  "cr_c8",
  "cr_c9",
  "cr_h2s",
  "cr_nn",
  "cr_roc",
  "cr_dens",
  "cr_pcal",
]);
export type ColumnaTabla = z.infer<typeof ColumnaTablaSchema>;

/**
 * Qué variable SCADA del punto va en cada celda de las tablas, cuando la regla
 * general no alcanza (p. ej. dos candidatas para la misma columna). Mismos
 * nombres que `destino.estaciones` de un nodo de navegación: `tags` y `estado`.
 *
 * Cada valor es el `tag` exacto de una de las scadas del punto (`idsScada`), o
 * `null` para mostrar "S/D". Sin la clave, vale la regla general.
 */
export const ConfigTablaPuntoSchema = z.object({
  tags: z.partialRecord(ColumnaTablaSchema, z.string().nullable()).optional(),
  /** La variable del círculo de la fila. */
  estado: z.string().nullable().optional(),
});
export type IConfigTablaPunto = z.infer<typeof ConfigTablaPuntoSchema>;
