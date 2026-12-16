import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const m = require("../dist/index.js");

const H = 3600_000;

test("canales graficables: presión por división y NUC de correctoras, todos en el catálogo", () => {
  assert.deepEqual(m.CANALES_GRAFICABLES["Presión"], ["reportes/Presion#valores.presion"]);
  for (const canales of Object.values(m.CANALES_GRAFICABLES)) {
    for (const c of canales) {
      const d = m.descriptorDe(c);
      assert.ok(d, `sin descriptor: ${c}`);
      assert.equal(d.emitido, true);
      assert.equal(d.dominio, "proceso");
      assert.ok(m.perfilDe(c));
    }
  }
  assert.equal(m.descriptorDe("reportes/Presion#valores.presion").divisionRequerida, "Presión");
  assert.equal(m.descriptorDe("reportes/Presion#valores.presion").rangoPlausible.min, 0);
  // El consumo diario de un residencial: delta (se suma), de la división del punto.
  assert.deepEqual(m.CANALES_GRAFICABLES.Residencial, [m.CANAL_CONSUMO_DIARIO_PUNTO]);
  const consumo = m.descriptorDe(m.CANAL_CONSUMO_DIARIO_PUNTO);
  assert.equal(consumo.accumulation, "delta");
  assert.equal(consumo.divisionRequerida, "Residencial");
});

test("desfase del corte diario: día gas 10:00 UTC; calendario según el navegador", () => {
  assert.equal(m.desfaseCorteDiario("dia-gas"), 600);
  assert.equal(m.desfaseCorteDiario("dia-gas", 180), 600);
  assert.equal(m.desfaseCorteDiario("dia-calendario", 180), 180);
});

test("balde diario con desfase: día gas arranca 10:00 UTC; calendario AR a las 03:00 UTC", () => {
  const t = Date.parse("2026-10-15T08:30:00.000Z"); // 05:30 ARG: día gas del 14, calendario del 15
  assert.equal(new Date(m.inicioBaldeConDesfase(t, "1d", 600)).toISOString(), "2026-10-14T10:00:00.000Z");
  assert.equal(new Date(m.inicioBaldeConDesfase(t, "1d", 180)).toISOString(), "2026-10-15T03:00:00.000Z");
  assert.equal(m.inicioBaldeConDesfase(t, "1d", 0), Date.parse("2026-10-15T00:00:00.000Z"));
  assert.equal(m.inicioBaldeConDesfase(t, "1h", 600), Date.parse("2026-10-15T08:00:00.000Z"));
  assert.equal(m.inicioBaldeConDesfase(Date.parse("2026-10-15T10:00:00.000Z"), "1d", 600), Date.parse("2026-10-15T10:00:00.000Z"));
  assert.ok(H > 0);
});

test("pedido de series por punto: 1 a 20 items con canal válido", () => {
  const s = m.PedidoSeriesPuntoSchema;
  const base = { desde: "2026-10-01T00:00:00.000Z", hasta: "2026-10-02T00:00:00.000Z" };
  const item = { idPunto: "p1", canal: "reportes/Presion#valores.presion" };
  assert.equal(s.safeParse({ ...base, items: [item], desfaseMin: 600 }).success, true);
  assert.equal(s.safeParse({ ...base, items: [] }).success, false);
  assert.equal(s.safeParse({ ...base, items: Array(21).fill(item) }).success, false);
  assert.equal(s.safeParse({ ...base, items: [{ idPunto: "p1", canal: "x" }] }).success, false);
});

test("el preset acepta corte diario y lo rechaza si no es uno de los dos", () => {
  const p = {
    idUsuario: "u1", idCliente: "c1", nombre: "Presión", modo: "historico", duracion: "1A",
    vista: "unico", nombreMostrado: "descripcion", escala: "auto",
    series: [{ canal: "reportes/Presion#valores.presion", idPunto: "p1", visible: true }],
  };
  const s = m.CreateGraficoPersonalizadoSchema;
  assert.equal(s.safeParse({ ...p, corteDiario: "dia-calendario" }).success, true);
  assert.equal(s.safeParse(p).success, true);
  assert.equal(s.safeParse({ ...p, corteDiario: "utc" }).success, false);
});

test("la serie SCADA acepta el corte diario (desfaseMin) y lo valida", () => {
  const base = { desde: "2026-10-01T00:00:00.000Z", hasta: "2026-10-02T00:00:00.000Z" };
  assert.equal(m.PedidoSerieScadaSchema.safeParse({ ...base, desfaseMin: "600" }).data.desfaseMin, 600);
  assert.equal(m.PedidoSeriesScadaSchema.safeParse({ ...base, ids: "a,b", desfaseMin: 180 }).success, true);
  assert.equal(m.PedidoSerieScadaSchema.safeParse({ ...base, desfaseMin: 2000 }).success, false);
  assert.equal(m.PedidoSerieScadaSchema.safeParse(base).data.desfaseMin, undefined);
});

test("Residencial Agua graficable: consumo diario en m³, de su división; el acumulado es el último valor", () => {
  assert.deepEqual(m.CANALES_GRAFICABLES["Residencial Agua"], [m.CANAL_CONSUMO_DIARIO_AGUA]);
  const diario = m.descriptorDe(m.CANAL_CONSUMO_DIARIO_AGUA);
  assert.equal(diario.commodity, "agua");
  assert.equal(diario.unidadCanonica, "m3");
  assert.equal(diario.measuringPeriod, "diario");
  assert.equal(diario.divisionRequerida, "Residencial Agua");
  assert.equal(m.aggDe(diario), "sum");
  assert.equal(m.perfilDe(m.CANAL_CONSUMO_DIARIO_AGUA), m.PERFIL_RESIDENCIAL_AGUA);
  // No es el mismo canal que el de gas, aunque el selector se llame igual.
  assert.notEqual(m.CANAL_CONSUMO_DIARIO_AGUA, m.CANAL_CONSUMO_DIARIO_PUNTO);
  assert.equal(m.sumable(diario, m.descriptorDe(m.CANAL_CONSUMO_DIARIO_PUNTO)), false);
  const acum = m.descriptorDe(m.CANAL_CONSUMO_ACUMULADO_AGUA);
  assert.equal(acum.unidadCanonica, "m3");
  assert.equal(m.aggDe(acum), "last");
  assert.deepEqual(m.CANALES_ULTIMO_VALOR["Residencial Agua"], [m.CANAL_CONSUMO_ACUMULADO_AGUA]);
  assert.ok(!m.CANALES_GRAFICABLES["Residencial Agua"].includes(m.CANAL_CONSUMO_ACUMULADO_AGUA));
});

test("Medidores Eléctricos graficables: energía en kWh/kvarh (suma) y demanda en kW (máximo)", () => {
  const canales = m.CANALES_GRAFICABLES["Medidores Eléctricos"];
  assert.deepEqual(canales.map((c) => m.parseCanalRef(c).selector), [
    "kwhImportada", "kwhExportada", "kvarhImportada", "demandaMaxImportadaKW", "demandaMaxExportadaKW",
  ]);
  const d = Object.fromEntries(canales.map((c) => [m.parseCanalRef(c).selector, m.descriptorDe(c)]));
  for (const x of Object.values(d)) {
    assert.equal(x.divisionRequerida, "Medidores Eléctricos");
    assert.equal(x.commodity, "electricidad");
    // Cada uno con nombre propio: es el de la serie en el portal y en el asistente.
    assert.ok(x.descripcion && !x.descripcion.startsWith("OBIS") && !x.descripcion.startsWith("Alias"), x.descripcion);
  }
  assert.equal(d.kwhImportada.unidadCanonica, "kW.h");
  assert.equal(d.kvarhImportada.unidadCanonica, "kvar.h");
  assert.equal(d.demandaMaxImportadaKW.unidadCanonica, "kW");
  assert.equal(m.aggDe(d.kwhImportada), "sum");
  assert.equal(m.aggDe(d.demandaMaxImportadaKW), "max");
  assert.equal(m.aggDe(d.demandaMaxExportadaKW), "max");
  assert.equal(m.neteable(d.kwhImportada, d.kwhExportada), false);
  assert.equal(m.sumable(d.kwhImportada, d.kvarhImportada), false);
  // El nombre corto del link a Gráficos (último tramo del selector) no se repite dentro de la división.
  const enlaces = canales.map((c) => m.parseCanalRef(c).selector.split(".").pop());
  assert.equal(new Set(enlaces).size, enlaces.length);
});

test("último valor de un medidor eléctrico: la energía importada del mes en curso", () => {
  assert.deepEqual(m.CANALES_ULTIMO_VALOR["Medidores Eléctricos"], [m.CANAL_KWH_IMPORTADA_MES]);
  const d = m.descriptorDe(m.CANAL_KWH_IMPORTADA_MES);
  assert.equal(d.unidadCanonica, "kW.h");
  assert.equal(d.measuringPeriod, "mensual");
  assert.equal(m.aggDe(d), "last");
  for (const canales of Object.values(m.CANALES_ULTIMO_VALOR)) for (const c of canales) assert.ok(m.descriptorDe(c)?.emitido, c);
  // Las divisiones de gas no cambian: siguen con sus canales graficables.
  assert.equal(m.CANALES_ULTIMO_VALOR.Correctoras, undefined);
  assert.equal(m.CANALES_ULTIMO_VALOR.Residencial, undefined);
});

test("pedido de series por punto: agrupación por período de facturación; estimados en la respuesta", () => {
  const base = { desde: "2026-10-01T03:00:00.000Z", hasta: "2026-12-01T03:00:00.000Z", items: [{ idPunto: "p1", canal: m.CANAL_CONSUMO_DIARIO_AGUA }] };
  assert.equal(m.PedidoSeriesPuntoSchema.safeParse({ ...base, desfaseMin: 180, agrupacion: "periodo-facturacion" }).success, true);
  assert.equal(m.PedidoSeriesPuntoSchema.safeParse({ ...base, agrupacion: "mes" }).success, false);
  assert.equal(m.PedidoSeriesPuntoSchema.parse(base).agrupacion, undefined);
  const serie = { puntos: [["2026-10-01T03:00:00.000Z", 0.4], ["2026-10-02T03:00:00.000Z", 0.4]], tramos: [], truncado: false };
  const r = m.SeriesPuntoSchema.parse({ series: [{ idPunto: "p1", canal: m.CANAL_CONSUMO_DIARIO_AGUA, serie, estimados: ["2026-10-02T03:00:00.000Z"] }] });
  assert.deepEqual(r.series[0].estimados, ["2026-10-02T03:00:00.000Z"]);
  assert.equal(m.SeriesPuntoSchema.parse({ series: [{ idPunto: "p1", canal: m.CANAL_CONSUMO_DIARIO_AGUA, serie }] }).series[0].estimados, undefined);
});
