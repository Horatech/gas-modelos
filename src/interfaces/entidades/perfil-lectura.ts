/**
 * Perfiles de lectura y `CanalRef`: el enlace programático entre un valor
 * reportado y su descriptor.
 *
 * Plan: `/PLAN-MODELO-CANONICO-MULTIVERTICAL.md` (F1) · diseño del enlace:
 * `/PLAN-CAPA-SEMANTICA-CANALES.md` §5.7.
 *
 * ## El problema que resuelve
 *
 * Un mismo documento trae muchos canales: un `IRegistro` de correctora son 11, un
 * `IRegistroMedidorElectrico` son 42. La firma `(tipoDispositivo, campo)` **no
 * alcanza** como clave, por cinco motivos verificados en el sistema:
 *
 * 1. La unidad viaja en el propio documento: `IReporteNSP.unidad` es un código de
 *    presión entre seis (`KPA/MPA/BAR/KGCM2/PSI/MMH20`).
 * 2. Mismo nombre de campo, otro tipo y otro significado: `unidad` es `string`
 *    (código de presión) en NSP y `number` (código de escala de caudal del
 *    medidor) en SML.
 * 3. La marca cambia la escala: la batería de correctora es passthrough crudo de 2
 *    bytes en todas las marcas y **float** en American Meter, y la API hace
 *    `parseInt(hex, 16)` igual para todas.
 * 4. SCADA se resuelve por instancia: `IScada.booleano` + `booleanoValorAlarma`
 *    definen **por tag** cuál valor es alarma.
 * 5. Alias en el mismo documento: `whImportada` y `kwhImportada` conviven —
 *    elegir mal es un factor 1000.
 *
 * ## Dos formas de documento
 *
 * - **Ancho** (N canales por documento): `registros` de correctora,
 *   `reportes.valores` de NSP/SML/EUW300/WRC/BOVE, `registrohorarioaguas`,
 *   `registromedidorelectricos`. La identidad del canal es el **nombre del campo**.
 * - **Angosto** (1 canal por documento): SCADA. `IReporteScada.valorActual` **no
 *   identifica nada** — el mismo nombre lleva presión en bar, presión en mbar,
 *   temperatura, porcentaje, concentración de odorante o un booleano. La identidad
 *   es el **tag** (`IDeviceInfo.tag`, "Solo SCADA") y el descriptor se arma desde
 *   la instancia de `IScada`.
 *
 * ## Alcance de este incremento (slice deliberado)
 *
 * El catálogo empezó con **NUC (correctora) y NME (medidor eléctrico)**. Son las dos familias que hacen falta para fijar en tests los seis errores
 * que este trabajo existe para impedir, y las dos que cubren las dos verticales
 * con productor en producción. El resto de las 15 familias se suma perfil por
 * perfil, sin tocar nada de lo ya publicado.
 *
 * El primer consumidor es el gráfico personalizado (P56 § 6): `CANALES_GRAFICABLES` y
 * `perfilDe` resuelven qué se grafica de cada punto que no es SCADA.
 */

import type { ICanalDescriptor } from "./canal-descriptor";
import type { TipoDispositivoGas } from "../auxiliares/tipoDispositivo";
import type { ModeloCorrectora } from "./mensajes-nuc/mensajes-nuc";
import type { Division } from "../tenant/usuario/permiso";
import type { VersionHardware } from "./firmware";

/** Colección de lecturas. Son cinco paralelas, no un único bag `valores.*`. */
export type OrigenLectura =
  | "registros"
  | "reportes"
  | "registrohorarioaguas"
  | "registromedidorelectricos"
  | "registroclimas"
  /** El resumen diario por Localidad: lo que la plataforma ya sumó por día gas (ver `PERFIL_AMBITO`). */
  | "resumendiariolocalidads"
  /**
   * No es una colección: el linepack de la red de Aquiom, reconstruido por gas-api-cliente con nuestras series
   * SCADA de los extremos de cada tramo (ver `PERFIL_LINEPACK`).
   */
  | "linepack"
  /** Colección `valoresVirtuales`: presión que el proveedor calcula de un PM virtual (ver `PERFIL_NODO_VIRTUAL`). */
  | "valoresVirtuales";

export type FormaDocumento = "ancho" | "angosto";

/**
 * Cómo se reconoce un documento de este perfil. **No se puede indexar sólo por
 * `tipoDispositivo`**: `NUC`-correctora y `NUC-2`/InputsNuc comparten
 * `tipoDispositivo: 'NUC'`. Un NUC v2.0 puede reportar las dos cosas (según
 * `deviceMode`), así que se distinguen por `origen`, no por `versionHardware`.
 */
export interface IDiscriminantePerfil {
  deviceTipo?: TipoDispositivoGas;
  /** NUC: sólo el hardware v2.0 tiene I/O digital (InputsNuc / GPIO). */
  versionHardware?: VersionHardware;
  /** La marca de correctora cambia la escala de varios canales. */
  modelo?: ModeloCorrectora;
  /** `IReporteSML.tipo`: 'SindCon' | 'Hac' — mismo device, decode distinto. */
  valoresTipo?: string;
}

/** Perfil de forma angosta: la identidad del canal está en la instancia. */
export interface ICanalUnico {
  /** Path del valor dentro del documento. */
  campoValor: string;
  identidad: "device.tag" | "idScada";
  /** El descriptor se arma desde `IScada` (tipo, unidad, booleano*). */
  descriptorDesdeInstancia: true;
}

export interface IPerfilLectura {
  /** Clave del perfil dentro del origen. Es el segmento `<perfil>` del `CanalRef`. */
  clave: string;
  origen: OrigenLectura;
  discriminante: IDiscriminantePerfil;
  forma: FormaDocumento;
  /** Forma `ancho`: mapa campo → descriptor. */
  campos?: Record<string, ICanalDescriptor>;
  /** Forma `angosto`: cómo resolver el canal único. */
  canalUnico?: ICanalUnico;
  descripcion?: string;
}

/**
 * Clave estable de un canal: `<origen>/<perfil>#<selector>`.
 *
 * Es lo único que se pasa entre servicios y lo único que se persiste en configs,
 * vistas personalizadas y mapeos de integración. Ejemplos:
 *
 *     registros/NUC#presion
 *     registros/NUC:Corus#bateria
 *     reportes/SML:Hac#valores.consumoParcial
 *     reportes/SCADA#tag:AND_ESQ_ERP_BOLSON_UC_PE
 *     registromedidorelectricos/NME#whImportada
 */
export function canalRef(
  origen: OrigenLectura,
  perfil: string,
  selector: string,
): string {
  return `${origen}/${perfil}#${selector}`;
}

export interface ICanalRefPartes {
  origen: OrigenLectura;
  perfil: string;
  selector: string;
}

/** Inverso de `canalRef`. Devuelve `null` si la cadena no tiene el formato. */
export function parseCanalRef(ref: string): ICanalRefPartes | null {
  const hash = ref.indexOf("#");
  const slash = ref.indexOf("/");
  if (slash <= 0 || hash <= slash + 1 || hash === ref.length - 1) return null;
  return {
    origen: ref.slice(0, slash) as OrigenLectura,
    perfil: ref.slice(slash + 1, hash),
    selector: ref.slice(hash + 1),
  };
}

// ───────────────────────────────────────────────────────────────────────────
// Catálogo — slice NUC + NME
// ───────────────────────────────────────────────────────────────────────────

/**
 * Correctora de gas por NUC. Colección `registros`, forma ancha.
 *
 * Once canales en un documento, tres dominios y cuatro formas de agregación
 * distintas. `bateria` y `bateriaNUC` son `dominio: 'dispositivo'` y por lo tanto
 * **nunca** entran a un rollup de vertical.
 *
 * `bateria` queda con `emitido: false` a propósito: es passthrough crudo de 2
 * bytes, la escala depende de la marca (float en American Meter) y la API hace
 * `parseInt(hex, 16)` igual para todas. Hasta tener la tabla marca × escala, no se
 * publica.
 */
const PERFIL_NUC_CORRECTORA: IPerfilLectura = {
  clave: "NUC",
  origen: "registros",
  discriminante: { deviceTipo: "NUC" },
  forma: "ancho",
  descripcion: "Correctora de gas vía NUC (colección registros)",
  campos: {
    presion: {
      dominio: "proceso",
      commodity: "gas",
      quantityKind: "presion",
      accumulation: "instantaneous",
      unidadCanonica: "bar",
      flowDirection: "na",
      measuringPeriod: "periodoReporte",
      tou: "na",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "medido",
      // No se promedia presión entre equipos hasta que el punto declare su nivel
      // de red: en un mismo cliente conviven umbrales de 4,4 bar y de 70 bar.
      agregableEntreDispositivos: false,
      // La correctora informa presión ABSOLUTA (la que usa para corregir el volumen);
      // SCADA, NSP y Veribox informan relativa. Medido en producción el 4-nov-2026: del
      // lado regulado de las ERP del GIS, la medida de la correctora menos la regulada
      // da una mediana de +1,1 bar (Proser, Corus, Dresser2) y la de NSP/Veribox, 0.
      // Hay equipos con mínimos por debajo de 1 bar, así que no es universal: no se
      // compara con un umbral de presión relativa sin restar la atmosférica.
      referencia: "absoluta",
      rangoPlausible: { min: 0, max: 100 },
      emitido: true,
      origen: "medido-por-equipo",
      divisionRequerida: "Correctoras",
      estado: "prod",
    },
    temperatura: {
      dominio: "proceso",
      commodity: "gas",
      quantityKind: "temperatura",
      accumulation: "instantaneous",
      unidadCanonica: "Cel",
      flowDirection: "na",
      measuringPeriod: "periodoReporte",
      tou: "na",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "medido",
      // La temperatura del gas se promedia entre equipos (ver `grupoDePromedio`).
      agregableEntreDispositivos: true,
      rangoPlausible: { min: -40, max: 80 },
      emitido: true,
      origen: "medido-por-equipo",
      divisionRequerida: "Correctoras",
      estado: "prod",
    },
    correctedParcializado: {
      dominio: "proceso",
      commodity: "gas",
      quantityKind: "volumen",
      accumulation: "delta",
      unidadCanonica: "m3",
      flowDirection: "entrante",
      measuringPeriod: "periodoReporte",
      tou: "na",
      // Vb: corrección metrológica por presión, temperatura y compresibilidad.
      condicionMedicion: "corregidaPTZ",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "medido",
      // Se levanta cuando el punto declara su rol de red (F3).
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "medido-por-equipo",
      divisionRequerida: "Correctoras",
      estado: "prod",
      descripcion: "Volumen corregido del período (Vb)",
      // Un volumen no es negativo: el -1 es el "no vino" con que gas-nuc4g crea el registro (`existeValor`).
      rangoPlausible: { min: 0 },
    },
    uncorrectedParcializado: {
      dominio: "proceso",
      commodity: "gas",
      quantityKind: "volumen",
      accumulation: "delta",
      unidadCanonica: "m3",
      flowDirection: "entrante",
      measuringPeriod: "periodoReporte",
      tou: "na",
      // Vm: NO es sumable con Vb, aunque comparta magnitud y unidad.
      condicionMedicion: "medida",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "medido",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "medido-por-equipo",
      divisionRequerida: "Correctoras",
      estado: "prod",
      descripcion: "Volumen sin corregir del período (Vm)",
      // Un volumen no es negativo: el -1 es el "no vino" con que gas-nuc4g crea el registro (`existeValor`).
      rangoPlausible: { min: 0 },
    },
    correctedTotalizado: {
      dominio: "proceso",
      commodity: "gas",
      quantityKind: "volumen",
      accumulation: "cumulative",
      unidadCanonica: "m3",
      flowDirection: "entrante",
      measuringPeriod: "na",
      tou: "na",
      condicionMedicion: "corregidaPTZ",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "medido",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "medido-por-equipo",
      divisionRequerida: "Correctoras",
      estado: "prod",
      descripcion: "Odómetro de volumen corregido. Se agrega con last, nunca sum",
      // Un volumen no es negativo: el -1 es el "no vino" con que gas-nuc4g crea el registro (`existeValor`).
      rangoPlausible: { min: 0 },
    },
    caudalPromedio: {
      dominio: "proceso",
      commodity: "gas",
      quantityKind: "caudal",
      accumulation: "instantaneous",
      unidadCanonica: "m3/h",
      flowDirection: "entrante",
      measuringPeriod: "periodoReporte",
      tou: "na",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "medido",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "medido-por-equipo",
      // Caudal entrante: un valor negativo es un centinela, no una medición.
      rangoPlausible: { min: 0 },
      divisionRequerida: "Correctoras",
      estado: "prod",
    },
    fpv: {
      dominio: "proceso",
      commodity: "gas",
      quantityKind: "compresibilidad",
      accumulation: "instantaneous",
      unidadCanonica: "1",
      flowDirection: "na",
      measuringPeriod: "periodoReporte",
      tou: "na",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "diagnostico",
      naturaleza: "medido",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "medido-por-equipo",
      divisionRequerida: "Correctoras",
      estado: "prod",
      descripcion: "Factor de compresibilidad. Sólo firmware >= v37",
    },
    bateria: {
      dominio: "dispositivo",
      commodity: "na",
      quantityKind: "tension",
      accumulation: "instantaneous",
      // Sin unidad: la escala depende de la marca y todavía no está tabulada.
      unidadCanonica: "na",
      flowDirection: "na",
      measuringPeriod: "periodoReporte",
      tou: "na",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "diagnostico",
      naturaleza: "medido",
      agregableEntreDispositivos: false,
      emitido: false,
      origen: "desconocido",
      estado: "prod",
      descripcion:
        "Passthrough crudo de 2 bytes; float en American Meter. No se publica hasta tener la tabla marca x escala",
    },
    bateriaNUC: {
      dominio: "dispositivo",
      commodity: "na",
      quantityKind: "tension",
      accumulation: "instantaneous",
      unidadCanonica: "V",
      flowDirection: "na",
      measuringPeriod: "periodoReporte",
      tou: "na",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "diagnostico",
      naturaleza: "medido",
      agregableEntreDispositivos: false,
      emitido: true,
      // El NUC copia el valor de su config al reporte: no es una medición fresca.
      origen: "copiado-de-config",
      estado: "prod",
    },
    horaTruncada: {
      dominio: "dispositivo",
      commodity: "na",
      quantityKind: "na",
      accumulation: "none",
      unidadCanonica: "na",
      flowDirection: "na",
      measuringPeriod: "na",
      tou: "na",
      condicionMedicion: "na",
      tipoValor: "booleano",
      rol: "estado",
      naturaleza: "calculado",
      agregableEntreDispositivos: false,
      emitido: true,
      estado: "prod",
    },
  },
};

/**
 * Medidor eléctrico NME. Colección `registromedidorelectricos`, forma ancha.
 *
 * 42 campos numéricos estructurados como `dirección × banda × magnitud`, con OBIS
 * citado en el schema. Este slice declara los ocho que el firmware conocido
 * reporta, más los canales que se grafican (GPE-201): energía en kWh/kvarh,
 * demanda en kW y la energía importada del mes en curso (el último valor del
 * punto). Los que no son un campo del registro los calcula gas-datos.
 *
 * Los tres puntos que hacen falta acá y en ningún otro perfil:
 * - `whImportada` y `whExportada` **no son neteables**: mismo todo, distinto
 *   sentido. Sumarlas es legítimo (energía que cruzó el medidor); restarlas borra
 *   cuánto se inyectó, que es el dato operativo.
 * - `demandaMax*W` es `extremoIntervalo`: se agrega con `max`, nunca con `sum`.
 *   Es el pico de carga del intervalo, y contra el límite del activo es lo que
 *   define si hay margen.
 * - `kwh*` son alias de `wh*`: elegir mal es un factor 1000.
 */
const PERFIL_NME: IPerfilLectura = {
  clave: "NME",
  origen: "registromedidorelectricos",
  discriminante: { deviceTipo: "NME" },
  forma: "ancho",
  descripcion: "Medidor eléctrico NME (registro horario)",
  campos: {
    whImportada: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "energia",
      accumulation: "delta",
      unidadCanonica: "W.h",
      flowDirection: "entrante",
      measuringPeriod: "horario",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "calculado-en-backend",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      descripcion: "OBIS 1.8.0 — delta de la hora",
    },
    whExportada: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "energia",
      accumulation: "delta",
      unidadCanonica: "W.h",
      // Mismo todo que la importada salvo esto: por eso son dos canales.
      flowDirection: "saliente",
      measuringPeriod: "horario",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "calculado-en-backend",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      descripcion:
        "OBIS 2.8.0 — inyección del usuario-generador. NO netear con la importada: cuánto se inyectó determina el alivio de carga del transformador de la zona",
    },
    whImportadaAcum: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "energia",
      accumulation: "cumulative",
      unidadCanonica: "W.h",
      flowDirection: "entrante",
      measuringPeriod: "na",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "medido",
      agregableEntreDispositivos: false,
      // -1 = REGISTRO_AUSENTE: el equipo NO tiene el registro (0xFFFFFFFF) y no
      // se puede recuperar. Filtrar ANTES de cualquier suma.
      valorAusente: [-1],
      emitido: true,
      origen: "medido-por-equipo",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
    },
    kwhImportada: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "energia",
      accumulation: "delta",
      unidadCanonica: "kW.h",
      flowDirection: "entrante",
      measuringPeriod: "horario",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "calculado-en-backend",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      // Alias en kWh del canal canónico en Wh (factor 1000). Es el que se grafica: la descripción es el nombre de la
      // serie que ven el portal y el asistente.
      aliasDe: "registromedidorelectricos/NME#whImportada",
      descripcion: "Energía activa importada",
    },
    kwhExportada: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "energia",
      accumulation: "delta",
      unidadCanonica: "kW.h",
      flowDirection: "saliente",
      measuringPeriod: "horario",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "calculado-en-backend",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      // Alias en kWh de `whExportada` (factor 1000), campo del registro.
      aliasDe: "registromedidorelectricos/NME#whExportada",
      descripcion: "Energía activa exportada",
    },
    kvarhImportada: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "energia",
      accumulation: "delta",
      unidadCanonica: "kvar.h",
      flowDirection: "entrante",
      measuringPeriod: "horario",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "calculado-en-backend",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      // Alias en kvarh de `varhImportada` (factor 1000), campo del registro.
      aliasDe: "registromedidorelectricos/NME#varhImportada",
      descripcion: "Energía reactiva",
    },
    varhImportada: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "energia",
      // Reactiva: NO se suma con activa ni comparte su ecuación de conservación.
      // Se distingue por unidad, que es lo que hace `sumable` devolver false.
      accumulation: "delta",
      unidadCanonica: "var.h",
      flowDirection: "entrante",
      measuringPeriod: "horario",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "calculado-en-backend",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      descripcion: "OBIS 3.8.0 — energía reactiva",
    },
    demandaMaxImportadaW: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "potencia",
      // El extremo alcanzado DENTRO de la hora. No es acumulado ni instantáneo.
      accumulation: "extremoIntervalo",
      unidadCanonica: "W",
      flowDirection: "entrante",
      measuringPeriod: "horario",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "medido",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "medido-por-equipo",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      descripcion:
        "OBIS 1.6.0 — snapshot al cierre de la hora. Extremo del intervalo: se agrega con max, nunca sum",
    },
    demandaMaxExportadaW: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "potencia",
      accumulation: "extremoIntervalo",
      unidadCanonica: "W",
      flowDirection: "saliente",
      measuringPeriod: "horario",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "medido",
      agregableEntreDispositivos: false,
      emitido: true,
      origen: "medido-por-equipo",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      descripcion:
        "OBIS 2.6.0 — pico de inyección. Con generación distribuida el límite del activo es bidireccional",
    },
    demandaMaxImportadaKW: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "potencia",
      accumulation: "extremoIntervalo",
      unidadCanonica: "kW",
      flowDirection: "entrante",
      measuringPeriod: "horario",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: false,
      emitido: true,
      // No es un campo del registro: gas-datos divide `demandaMaxImportadaW` por 1000. La demanda se muestra en kW.
      origen: "calculado-en-backend",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      aliasDe: "registromedidorelectricos/NME#demandaMaxImportadaW",
      descripcion: "Demanda máxima importada",
    },
    demandaMaxExportadaKW: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "potencia",
      accumulation: "extremoIntervalo",
      unidadCanonica: "kW",
      flowDirection: "saliente",
      measuringPeriod: "horario",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: false,
      emitido: true,
      // No es un campo del registro: gas-datos divide `demandaMaxExportadaW` por 1000.
      origen: "calculado-en-backend",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      aliasDe: "registromedidorelectricos/NME#demandaMaxExportadaW",
      descripcion: "Demanda máxima exportada",
    },
    kwhImportadaMes: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "energia",
      // Acumulado que vuelve a cero al empezar cada mes calendario: se agrega con last, nunca sum.
      accumulation: "cumulative",
      unidadCanonica: "kW.h",
      flowDirection: "entrante",
      measuringPeriod: "mensual",
      tou: "total",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: false,
      rangoPlausible: { min: 0 },
      emitido: true,
      // No es un campo del registro: gas-datos suma la energía importada desde el inicio del mes calendario.
      origen: "calculado-en-backend",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      descripcion: "Energía importada del mes",
    },
    whImportadaT1: {
      dominio: "proceso",
      commodity: "electricidad",
      quantityKind: "energia",
      accumulation: "delta",
      unidadCanonica: "W.h",
      flowDirection: "entrante",
      measuringPeriod: "horario",
      tou: "T1",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: false,
      // Las bandas suman al total, así que mezclar una banda CON el total es
      // doble conteo. Sirven para perfilar demanda por franja horaria.
      particion: {
        esParteDe: "registromedidorelectricos/NME#whImportada",
        sumanAlTotal: true,
      },
      emitido: true,
      origen: "calculado-en-backend",
      divisionRequerida: "Medidores Eléctricos",
      estado: "prod",
      descripcion: "OBIS 1.8.0.1 — banda horaria 1",
    },
  },
};

/**
 * Catálogo de perfiles. **Slice deliberado**: NUC y NME.
 *
 * Agregar una familia es agregar una entrada acá; no toca nada de lo publicado.
 */
/**
 * Variable SCADA: un reporte por muestra, forma angosta. Unidad, tipo y si es booleana salen del `IScada`. El tag
 * es único por cliente (también con varias fuentes: `FIX02.TAG`), por eso la identidad es `device.tag`.
 * Sin discriminante por `deviceTipo`: el reporte SCADA se reconoce por `device.tag`.
 */
export const PERFIL_SCADA: IPerfilLectura = {
  clave: "SCADA",
  origen: "reportes",
  discriminante: {},
  forma: "angosto",
  canalUnico: { campoValor: "valores.valorActual", identidad: "device.tag", descriptorDesdeInstancia: true },
  descripcion: "Variable SCADA (iFIX por OPC-UA)",
};

/** `reportes/SCADA#tag:<tag>`: cómo se guarda una variable SCADA en un preset o una vista. */
export function canalScada(tag: string): string {
  return canalRef("reportes", "SCADA", `tag:${tag}`);
}

/** Inverso de `canalScada`; `null` si el canal no es de una variable SCADA. */
export function tagDeCanalScada(ref: string): string | null {
  const p = parseCanalRef(ref);
  if (!p || p.origen !== "reportes" || p.perfil !== "SCADA" || !p.selector.startsWith("tag:")) return null;
  return p.selector.slice(4) || null;
}

/**
 * Presión de una unidad de presión (NSP o Veribox), por **división** y no por familia: los dos guardan en
 * `reportes` con `valores.presion` e `idsAsignados` con el punto, así que un preset sigue andando si el punto
 * cambia de equipo. `rangoPlausible.min = 0` deja afuera el `-1` de sensor en falla y las presiones negativas,
 * como ya hace gas-cron con NSP y Veribox. La temperatura del NSP no se publica: el firmware la manda en 0.
 */
export const PERFIL_PRESION: IPerfilLectura = {
  clave: "Presion",
  origen: "reportes",
  discriminante: {},
  forma: "ancho",
  descripcion: "Presión de la unidad de presión del punto (NSP o Veribox)",
  campos: {
    "valores.presion": {
      dominio: "proceso",
      commodity: "gas",
      quantityKind: "presion",
      accumulation: "instantaneous",
      unidadCanonica: "bar",
      flowDirection: "na",
      measuringPeriod: "periodoReporte",
      tou: "na",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "medido",
      agregableEntreDispositivos: false,
      referencia: "manometrica",
      rangoPlausible: { min: 0, max: 100 },
      emitido: true,
      origen: "medido-por-equipo",
      divisionRequerida: "Presión",
      estado: "prod",
    },
  },
};

/**
 * Consumo de un punto Residencial por día gas. El SML/WRC reporta el odómetro (`reportes.valores.consumo`, con
 * `idsAsignados` del punto): el consumo de un día es su última lectura menos la última del día anterior (para el
 * primero, la última antes del período, o sin ella la primera del día). Es el cálculo de
 * `GET /reportes/consumo/puntoDeMedicion/:id` de gas-api-cliente, por día. **No es un campo del documento**: el
 * selector es el nombre del canal y la diferencia la hace gas-datos (`series-punto`). Ya es diario: al agruparlo en
 * un período más largo los días se suman.
 */
export const PERFIL_RESIDENCIAL: IPerfilLectura = {
  clave: "Residencial",
  origen: "reportes",
  discriminante: {},
  forma: "ancho",
  descripcion: "Consumo del medidor residencial del punto (SML o WRC)",
  campos: {
    consumoDiario: {
      dominio: "proceso",
      commodity: "gas",
      quantityKind: "volumen",
      accumulation: "delta",
      unidadCanonica: "m3",
      flowDirection: "entrante",
      measuringPeriod: "diario",
      tou: "na",
      condicionMedicion: "medida",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: true,
      rangoPlausible: { min: 0 },
      emitido: true,
      origen: "calculado-en-backend",
      divisionRequerida: "Residencial",
      estado: "prod",
      descripcion: "Consumo",
    },
  },
};

/** El consumo diario de un punto Residencial (ver `PERFIL_RESIDENCIAL`). */
export const CANAL_CONSUMO_DIARIO_PUNTO = canalRef("reportes", PERFIL_RESIDENCIAL.clave, "consumoDiario");

/**
 * Consumo de un punto Residencial Agua (ML107A, ML107GH, EUW300, BOVE, MRA, UWM-NB). Los reportes se asignan al
 * **medidor** de agua, no al punto: gas-datos lee por el medidor asignado al punto en cada momento. **Todo en m³**: el
 * odómetro puede venir en litros (`unidadFlujoAcumulado`) y gas-datos lo convierte. Ningún selector es un campo del
 * documento: el campo del odómetro depende del equipo.
 *
 * - `consumoDiario`: consumo por **día calendario** (el corte lo manda el navegador en `desfaseMin`), el mismo número
 *   que la vista "Por día" del detalle del medidor: un parcial que cubre varios días se reparte entre ellos y esos días
 *   van en `estimados` de la respuesta. Ya es diario: al agruparlo en un período más largo los días se suman; por
 *   período de facturación, `agrupacion: "periodo-facturacion"` en el pedido.
 * - `consumoAcumulado`: el odómetro del medidor en m³. Es el último valor del punto (`CANALES_ULTIMO_VALOR`), no se
 *   grafica.
 */
export const PERFIL_RESIDENCIAL_AGUA: IPerfilLectura = {
  clave: "ResidencialAgua",
  origen: "reportes",
  discriminante: {},
  forma: "ancho",
  descripcion: "Consumo del medidor de agua asignado al punto",
  campos: {
    consumoDiario: {
      dominio: "proceso",
      commodity: "agua",
      quantityKind: "volumen",
      accumulation: "delta",
      unidadCanonica: "m3",
      flowDirection: "entrante",
      measuringPeriod: "diario",
      tou: "na",
      condicionMedicion: "medida",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: true,
      rangoPlausible: { min: 0 },
      emitido: true,
      origen: "calculado-en-backend",
      divisionRequerida: "Residencial Agua",
      estado: "prod",
      descripcion: "Consumo",
    },
    consumoAcumulado: {
      dominio: "proceso",
      commodity: "agua",
      quantityKind: "volumen",
      accumulation: "cumulative",
      unidadCanonica: "m3",
      flowDirection: "entrante",
      measuringPeriod: "na",
      tou: "na",
      condicionMedicion: "medida",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "medido",
      agregableEntreDispositivos: false,
      rangoPlausible: { min: 0 },
      emitido: true,
      // Lo mide el equipo; gas-datos sólo lo pasa a m³.
      origen: "medido-por-equipo",
      divisionRequerida: "Residencial Agua",
      estado: "prod",
      descripcion: "Consumo acumulado",
    },
  },
};

/** El consumo diario de un punto Residencial Agua, en m³ (ver `PERFIL_RESIDENCIAL_AGUA`). */
export const CANAL_CONSUMO_DIARIO_AGUA = canalRef("reportes", PERFIL_RESIDENCIAL_AGUA.clave, "consumoDiario");

/** El odómetro del medidor de agua del punto, en m³ (ver `PERFIL_RESIDENCIAL_AGUA`). */
export const CANAL_CONSUMO_ACUMULADO_AGUA = canalRef("reportes", PERFIL_RESIDENCIAL_AGUA.clave, "consumoAcumulado");

/** Ejes comunes de los canales de clima: modelados por el proveedor en el centroide de la Localidad. */
const AMBIENTE = {
  dominio: "ambiente",
  commodity: "na",
  accumulation: "instantaneous",
  flowDirection: "na",
  measuringPeriod: "horario",
  tou: "na",
  condicionMedicion: "na",
  tipoValor: "numerico",
  rol: "medida",
  naturaleza: "estimado",
  agregableEntreDispositivos: false,
  emitido: true,
  estado: "prod",
} as const;

/**
 * Clima de una Localidad (`registroclimas`, gas-api-clima): **no lo mide un equipo**, lo modela el proveedor en el
 * centroide de la Localidad (`naturaleza: "estimado"`). Se identifica por Localidad o Centro Operativo, no por punto.
 * Sin `divisionRequerida`: lo habilita el módulo clima del cliente y del usuario.
 *
 * Serie horaria: una muestra por hora con la observación y el pronóstico horario de la última corrida para esa
 * hora, promediados — la misma regla que el resumen diario por Localidad. La dirección del viento no se publica:
 * es un ángulo y no admite promedio, mínimo ni máximo. La humedad no se publica para gráficos.
 */
export const PERFIL_CLIMA: IPerfilLectura = {
  clave: "Clima",
  origen: "registroclimas",
  discriminante: {},
  forma: "ancho",
  descripcion: "Clima de la Localidad (modelado en su centroide)",
  campos: {
    temperatura: {
      ...AMBIENTE,
      quantityKind: "temperatura",
      unidadCanonica: "Cel",
      rangoPlausible: { min: -60, max: 60 },
      descripcion: "Temperatura ambiente",
    },
    sensacionTermica: {
      ...AMBIENTE,
      quantityKind: "temperatura",
      unidadCanonica: "Cel",
      rangoPlausible: { min: -80, max: 70 },
      descripcion: "Sensación térmica",
    },
    "viento.velocidad": {
      ...AMBIENTE,
      quantityKind: "velocidad",
      unidadCanonica: "m/s",
      rangoPlausible: { min: 0, max: 120 },
      descripcion: "Velocidad del viento",
    },
    presionAtmosferica: {
      ...AMBIENTE,
      quantityKind: "presion",
      unidadCanonica: "hPa",
      referencia: "absoluta",
      rangoPlausible: { min: 800, max: 1100 },
      descripcion: "Presión atmosférica",
    },
  },
};

/**
 * Lo que el resumen diario por Localidad (`resumendiariolocalidads`, gas-datos) ya sumó por día gas. **No es de un
 * punto**: se pide por Localidad, Centro Operativo o Unidad de Negocio, y el de un ámbito mayor es la suma de sus
 * Localidades.
 *
 * El consumo es una acumulación: al agruparlo en un período más largo (semana, mes) los días **se suman**; no se
 * promedia nunca. `medidores` dice cuántos medidores entraron en la suma de cada día, para no leer un día con medio
 * parque como una caída del consumo: acompaña al consumo en una tabla, no se grafica.
 */
export const PERFIL_AMBITO: IPerfilLectura = {
  clave: "Ambito",
  origen: "resumendiariolocalidads",
  discriminante: {},
  forma: "ancho",
  descripcion: "Resumen diario por Localidad, sumado por ámbito",
  campos: {
    consumoResidencial: {
      dominio: "proceso",
      commodity: "gas",
      quantityKind: "volumen",
      accumulation: "delta",
      unidadCanonica: "m3",
      flowDirection: "entrante",
      measuringPeriod: "diario",
      tou: "na",
      condicionMedicion: "medida",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      // Ya es una suma de medidores, y la de un ámbito mayor es la suma de sus Localidades.
      agregableEntreDispositivos: true,
      rangoPlausible: { min: 0 },
      emitido: true,
      origen: "calculado-en-backend",
      divisionRequerida: "Residencial",
      estado: "prod",
      descripcion: "Consumo residencial",
    },
    cantidadMedidoresResidenciales: {
      dominio: "dispositivo",
      commodity: "na",
      quantityKind: "conteo",
      accumulation: "instantaneous",
      unidadCanonica: "1",
      flowDirection: "na",
      measuringPeriod: "diario",
      tou: "na",
      condicionMedicion: "na",
      tipoValor: "numerico",
      rol: "medida",
      naturaleza: "calculado",
      agregableEntreDispositivos: true,
      rangoPlausible: { min: 0 },
      emitido: true,
      origen: "calculado-en-backend",
      divisionRequerida: "Residencial",
      estado: "prod",
      descripcion: "Medidores residenciales que entraron en el consumo del día",
    },
  },
};

/** Ejes comunes del consumo de un conjunto de agua o electricidad: la suma diaria de los puntos del ámbito. */
const CONSUMO_AMBITO = {
  dominio: "proceso",
  accumulation: "delta",
  flowDirection: "entrante",
  measuringPeriod: "diario",
  tou: "na",
  condicionMedicion: "medida",
  tipoValor: "numerico",
  rol: "medida",
  naturaleza: "calculado",
  // Ya es una suma de medidores, y la de un ámbito mayor es la suma de sus Localidades.
  agregableEntreDispositivos: true,
  rangoPlausible: { min: 0 },
  emitido: true,
  origen: "calculado-en-backend",
  estado: "prod",
} as const;

/** Cuántos medidores entraron en la suma de cada día: acompaña al consumo en una tabla, no se grafica. */
const MEDIDORES_AMBITO = {
  dominio: "dispositivo",
  commodity: "na",
  quantityKind: "conteo",
  accumulation: "instantaneous",
  unidadCanonica: "1",
  flowDirection: "na",
  measuringPeriod: "diario",
  tou: "na",
  condicionMedicion: "na",
  tipoValor: "numerico",
  rol: "medida",
  naturaleza: "calculado",
  agregableEntreDispositivos: true,
  rangoPlausible: { min: 0 },
  emitido: true,
  origen: "calculado-en-backend",
  estado: "prod",
} as const;

/**
 * Consumo de agua de un conjunto (Localidad, Centro Operativo o Unidad de Negocio): la suma, por día calendario, del
 * `consumoDiario` de los puntos Residencial Agua del ámbito que el usuario ve, en m³. Mismo cálculo que el de un punto
 * (`PERFIL_RESIDENCIAL_AGUA`): un día con un parcial repartido va en `estimados`. No sale del resumen diario: lo arma
 * gas-datos con los reportes. Se pide por `POST /ambitos/series`.
 */
export const PERFIL_AMBITO_AGUA: IPerfilLectura = {
  clave: "AmbitoAgua",
  origen: "reportes",
  discriminante: {},
  forma: "ancho",
  descripcion: "Consumo de agua de un ámbito, suma de sus puntos",
  campos: {
    consumoAgua: {
      ...CONSUMO_AMBITO,
      commodity: "agua",
      quantityKind: "volumen",
      unidadCanonica: "m3",
      divisionRequerida: "Residencial Agua",
      descripcion: "Consumo de agua",
    },
    cantidadMedidoresAgua: {
      ...MEDIDORES_AMBITO,
      divisionRequerida: "Residencial Agua",
      descripcion: "Medidores de agua que entraron en el consumo del día",
    },
  },
};

/**
 * Energía de un conjunto (Localidad, Centro Operativo o Unidad de Negocio): la suma, por día calendario, de la energía
 * activa de los puntos Medidores Eléctricos del ámbito que el usuario ve, en kWh. La importada y la exportada van por
 * separado: no se netean. La energía de un hueco se reparte entre los días que cubre y esos días van en `estimados`.
 * La demanda máxima no está: el pico de un conjunto no es la suma de los picos de sus medidores.
 */
export const PERFIL_AMBITO_ELECTRICO: IPerfilLectura = {
  clave: "AmbitoElectrico",
  origen: "registromedidorelectricos",
  discriminante: {},
  forma: "ancho",
  descripcion: "Energía de un ámbito, suma de sus medidores eléctricos",
  campos: {
    kwhImportada: {
      ...CONSUMO_AMBITO,
      commodity: "electricidad",
      quantityKind: "energia",
      unidadCanonica: "kW.h",
      tou: "total",
      condicionMedicion: "na",
      divisionRequerida: "Medidores Eléctricos",
      descripcion: "Energía activa importada",
    },
    kwhExportada: {
      ...CONSUMO_AMBITO,
      commodity: "electricidad",
      quantityKind: "energia",
      unidadCanonica: "kW.h",
      flowDirection: "saliente",
      tou: "total",
      condicionMedicion: "na",
      divisionRequerida: "Medidores Eléctricos",
      descripcion: "Energía activa exportada",
    },
    cantidadMedidoresElectricos: {
      ...MEDIDORES_AMBITO,
      divisionRequerida: "Medidores Eléctricos",
      descripcion: "Medidores eléctricos que entraron en la energía del día",
    },
  },
};

/** Ejes comunes de las señales de la red de linepack: horarias, calculadas en el backend. */
const RED_LINEPACK = {
  dominio: "proceso",
  commodity: "gas",
  accumulation: "instantaneous",
  flowDirection: "na",
  measuringPeriod: "horario",
  tou: "na",
  tipoValor: "numerico",
  rol: "medida",
  naturaleza: "calculado",
  emitido: true,
  origen: "calculado-en-backend",
  estado: "prod",
} as const;

const PRESION_LINEPACK = {
  ...RED_LINEPACK,
  quantityKind: "presion",
  unidadCanonica: "bar",
  condicionMedicion: "na",
  referencia: "manometrica",
  agregableEntreDispositivos: false,
} as const;

const PRESION_NODO_VIRTUAL = {
  ...PRESION_LINEPACK,
  naturaleza: "estimado",
  origen: "calculado-por-tercero",
  dominio: "proceso",
  divisionRequerida: "Nodos Virtuales",
  emitido: true,
  estado: "prod",
} as const;

/**
 * Red de linepack de Aquiom (sistema → subsistema → tramo). El selector es la señal del tramo en Aquiom. Aquiom no
 * publica su histórico: gas-api-cliente lo reconstruye por hora con nuestras series SCADA de los extremos (tag o
 * fórmula del nodo virtual), la presión media del caño y `LINEPACK = k × (P. promedio + P atm)` con el `k` del tramo
 * que publica Aquiom. La presión promedio es sólo ese paso intermedio: no es un canal. El linepack de un subsistema o de un sistema es la suma de sus tramos. Sin `divisionRequerida`:
 * lo habilitan los módulos Operación y linepack del cliente y del usuario.
 */
export const PERFIL_LINEPACK: IPerfilLectura = {
  clave: "Linepack",
  origen: "linepack",
  discriminante: {},
  forma: "ancho",
  descripcion: "Red de linepack de Aquiom, reconstruida con las series SCADA",
  campos: {
    LINEPACK: {
      ...RED_LINEPACK,
      quantityKind: "volumen",
      unidadCanonica: "Sm3",
      condicionMedicion: "base",
      agregableEntreDispositivos: true,
      rangoPlausible: { min: 0 },
      descripcion: "Linepack",
    },
    P_INICIO: { ...PRESION_LINEPACK, descripcion: "Presión de inicio" },
    P_FIN: { ...PRESION_LINEPACK, descripcion: "Presión de fin" },
  },
};

/**
 * Nodo virtual de la red (PM sin equipo): la presión de entrada y de salida la calcula el proveedor y gas-datos la
 * guarda en `valoresVirtuales`. Es una estimación de un tercero, no una medición nuestra.
 */
export const PERFIL_NODO_VIRTUAL: IPerfilLectura = {
  clave: "NodoVirtual",
  origen: "valoresVirtuales",
  discriminante: {},
  forma: "angosto",
  descripcion: "Nodo virtual de la red, presión calculada por el proveedor",
  campos: {
    P_ENTRADA: { ...PRESION_NODO_VIRTUAL, descripcion: "Presión de entrada" },
    P_SALIDA: { ...PRESION_NODO_VIRTUAL, descripcion: "Presión de salida" },
  },
};

export const CATALOGO_CANALES: IPerfilLectura[] = [
  PERFIL_NUC_CORRECTORA,
  PERFIL_NME,
  PERFIL_SCADA,
  PERFIL_PRESION,
  PERFIL_RESIDENCIAL,
  PERFIL_RESIDENCIAL_AGUA,
  PERFIL_CLIMA,
  PERFIL_AMBITO,
  PERFIL_AMBITO_AGUA,
  PERFIL_AMBITO_ELECTRICO,
  PERFIL_LINEPACK,
  PERFIL_NODO_VIRTUAL,
];

/** Canales de un tramo de la red de linepack, en el orden del selector. */
export const CANALES_LINEPACK: string[] = Object.keys(PERFIL_LINEPACK.campos!).map((c) =>
  canalRef("linepack", PERFIL_LINEPACK.clave, c),
);

/** El linepack: el único canal de un subsistema o de un sistema (la suma de sus tramos). */
export const CANAL_LINEPACK = canalRef("linepack", PERFIL_LINEPACK.clave, "LINEPACK");

/** Si el `CanalRef` es de la red de linepack (se pide por sistema, subsistema o tramo, no por punto). */
export function esCanalLinepack(ref: string): boolean {
  return CANALES_LINEPACK.includes(ref);
}

/** Canales de clima que ofrece el gráfico personalizado, en el orden del selector. */
export const CANALES_CLIMA: string[] = Object.keys(PERFIL_CLIMA.campos!).map((c) =>
  canalRef("registroclimas", PERFIL_CLIMA.clave, c),
);

/** Si el `CanalRef` es de clima (se pide por Localidad o Centro Operativo, no por punto). */
export function esCanalClima(ref: string): boolean {
  return CANALES_CLIMA.includes(ref);
}

/** El consumo residencial de un ámbito: el canal que el gráfico personalizado ofrece junto al clima. */
export const CANAL_CONSUMO_RESIDENCIAL = canalRef("resumendiariolocalidads", PERFIL_AMBITO.clave, "consumoResidencial");

/** Cuántos medidores entraron en el consumo de cada día: va con el consumo en una tabla, no en el gráfico. */
export const CANAL_MEDIDORES_RESIDENCIALES = canalRef(
  "resumendiariolocalidads",
  PERFIL_AMBITO.clave,
  "cantidadMedidoresResidenciales",
);

/** El consumo de agua de un ámbito, en m³ (ver `PERFIL_AMBITO_AGUA`). */
export const CANAL_CONSUMO_AGUA_AMBITO = canalRef("reportes", PERFIL_AMBITO_AGUA.clave, "consumoAgua");

/** Cuántos medidores de agua entraron en el consumo de cada día del ámbito. */
export const CANAL_MEDIDORES_AGUA_AMBITO = canalRef("reportes", PERFIL_AMBITO_AGUA.clave, "cantidadMedidoresAgua");

/** La energía activa importada de un ámbito, en kWh (ver `PERFIL_AMBITO_ELECTRICO`). */
export const CANAL_KWH_IMPORTADA_AMBITO = canalRef("registromedidorelectricos", PERFIL_AMBITO_ELECTRICO.clave, "kwhImportada");

/** La energía activa exportada de un ámbito, en kWh. */
export const CANAL_KWH_EXPORTADA_AMBITO = canalRef("registromedidorelectricos", PERFIL_AMBITO_ELECTRICO.clave, "kwhExportada");

/** Cuántos medidores eléctricos entraron en la energía de cada día del ámbito. */
export const CANAL_MEDIDORES_ELECTRICOS_AMBITO = canalRef(
  "registromedidorelectricos",
  PERFIL_AMBITO_ELECTRICO.clave,
  "cantidadMedidoresElectricos",
);

/**
 * Canales que se piden por ámbito (`POST /ambitos/series`). Los de gas salen del resumen diario por Localidad; los de
 * agua y electricidad los arma gas-datos con los reportes y los registros (ver `PERFIL_AMBITO_AGUA` y
 * `PERFIL_AMBITO_ELECTRICO`).
 */
export const CANALES_AMBITO: string[] = [
  CANAL_CONSUMO_RESIDENCIAL,
  CANAL_MEDIDORES_RESIDENCIALES,
  CANAL_CONSUMO_AGUA_AMBITO,
  CANAL_MEDIDORES_AGUA_AMBITO,
  CANAL_KWH_IMPORTADA_AMBITO,
  CANAL_KWH_EXPORTADA_AMBITO,
  CANAL_MEDIDORES_ELECTRICOS_AMBITO,
];

/**
 * Los de gas que ofrece el gráfico personalizado, en el orden del selector. Queda sólo con el consumo residencial para
 * no ofrecerle agua ni electricidad a un cliente que no las tiene: por división, `CANALES_AMBITO_POR_DIVISION`.
 */
export const CANALES_AMBITO_GRAFICABLES: string[] = [CANAL_CONSUMO_RESIDENCIAL];

/**
 * Canales graficables de un ámbito, por la división de los puntos que suma. El árbol los ofrece según las divisiones
 * que el cliente tiene y el usuario ve. Los medidores no están: acompañan al consumo en una tabla.
 */
export const CANALES_AMBITO_POR_DIVISION: Partial<Record<Division, string[]>> = {
  Residencial: [CANAL_CONSUMO_RESIDENCIAL],
  "Residencial Agua": [CANAL_CONSUMO_AGUA_AMBITO],
  "Medidores Eléctricos": [CANAL_KWH_IMPORTADA_AMBITO, CANAL_KWH_EXPORTADA_AMBITO],
};

/** Si el `CanalRef` se pide por ámbito: Localidad, Centro Operativo o Unidad de Negocio. */
export function esCanalAmbito(ref: string): boolean {
  return CANALES_AMBITO.includes(ref);
}

/** Perfil de un `CanalRef`, o `undefined` si el catálogo no lo cubre. */
export function perfilDe(ref: string): IPerfilLectura | undefined {
  const partes = parseCanalRef(ref);
  if (!partes) return undefined;
  return CATALOGO_CANALES.find((p) => p.origen === partes.origen && p.clave === partes.perfil);
}

/**
 * Canales que el gráfico personalizado ofrece por punto, según la división del punto (P56 § 6). SCADA no está:
 * sus canales son las variables del punto (`canalScada(tag)`).
 */
export const CANALES_GRAFICABLES: Partial<Record<Division, string[]>> = {
  "Presión": [canalRef("reportes", "Presion", "valores.presion")],
  Correctoras: [
    canalRef("registros", "NUC", "presion"),
    canalRef("registros", "NUC", "temperatura"),
    canalRef("registros", "NUC", "caudalPromedio"),
  ],
  Residencial: [CANAL_CONSUMO_DIARIO_PUNTO],
  "Residencial Agua": [CANAL_CONSUMO_DIARIO_AGUA],
  "Medidores Eléctricos": [
    canalRef("registromedidorelectricos", "NME", "kwhImportada"),
    canalRef("registromedidorelectricos", "NME", "kwhExportada"),
    canalRef("registromedidorelectricos", "NME", "kvarhImportada"),
    canalRef("registromedidorelectricos", "NME", "demandaMaxImportadaKW"),
    canalRef("registromedidorelectricos", "NME", "demandaMaxExportadaKW"),
  ],
  "Nodos Virtuales": [
    canalRef("valoresVirtuales", "NodoVirtual", "P_ENTRADA"),
    canalRef("valoresVirtuales", "NodoVirtual", "P_SALIDA"),
  ],
};

/** La energía importada del mes en curso de un medidor eléctrico, en kWh (último valor del punto). */
export const CANAL_KWH_IMPORTADA_MES = canalRef("registromedidorelectricos", PERFIL_NME.clave, "kwhImportadaMes");

/**
 * El último valor de un punto, para las divisiones donde no es el último dato de sus canales graficables: en agua, el
 * acumulado del medidor en m³; en electricidad, la energía importada del mes en curso. Una división que no está acá
 * sigue con sus canales graficables (y Residencial de gas, sin último valor: su consumo va por día).
 */
export const CANALES_ULTIMO_VALOR: Partial<Record<Division, string[]>> = {
  "Residencial Agua": [CANAL_CONSUMO_ACUMULADO_AGUA],
  "Medidores Eléctricos": [CANAL_KWH_IMPORTADA_MES],
};

/** Descriptor de un `CanalRef`, o `undefined` si el catálogo no lo cubre. */
export function descriptorDe(ref: string): ICanalDescriptor | undefined {
  const partes = parseCanalRef(ref);
  if (!partes) return undefined;
  const perfil = CATALOGO_CANALES.find(
    (p) => p.origen === partes.origen && p.clave === partes.perfil,
  );
  return perfil?.campos?.[partes.selector];
}
