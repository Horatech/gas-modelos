import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const m = require("../dist/index.js");

test("el consumo residencial por ámbito está en el catálogo como una acumulación diaria", () => {
  assert.equal(m.CANAL_CONSUMO_RESIDENCIAL, "resumendiariolocalidads/Ambito#consumoResidencial");
  const d = m.descriptorDe(m.CANAL_CONSUMO_RESIDENCIAL);
  assert.deepEqual(
    [d.quantityKind, d.accumulation, d.unidadCanonica, d.measuringPeriod, d.dominio, d.commodity, d.divisionRequerida, d.emitido],
    ["volumen", "delta", "m3", "diario", "proceso", "gas", "Residencial", true],
  );
  // Una acumulación se suma en el tiempo: nunca se promedia.
  assert.equal(m.aggDe(d), "sum");
  assert.equal(m.grupoDePromedio(d).clave, null);
  assert.equal(m.perfilDe(m.CANAL_CONSUMO_RESIDENCIAL), m.PERFIL_AMBITO);
});

test("los medidores del día son un canal de ámbito, pero el gráfico no los ofrece", () => {
  assert.deepEqual(m.CANALES_AMBITO.slice(0, 2), [m.CANAL_CONSUMO_RESIDENCIAL, m.CANAL_MEDIDORES_RESIDENCIALES]);
  assert.deepEqual(m.CANALES_AMBITO_GRAFICABLES, [m.CANAL_CONSUMO_RESIDENCIAL]);
  assert.equal(m.esCanalAmbito(m.CANAL_MEDIDORES_RESIDENCIALES), true);
  assert.equal(m.esCanalAmbito(m.CANALES_CLIMA[0]), false);
  assert.equal(m.esCanalClima(m.CANAL_CONSUMO_RESIDENCIAL), false);
  assert.equal(m.descriptorDe(m.CANAL_MEDIDORES_RESIDENCIALES).quantityKind, "conteo");
});

test("pedido de series por ámbito: Localidad, Centro Operativo o Unidad de Negocio, sólo con canales de ámbito", () => {
  const pedido = (items) => m.PedidoSeriesAmbitoSchema.safeParse({ items, desde: "2026-10-01T10:00:00.000Z", hasta: "2026-11-01T10:00:00.000Z" });
  for (const nivel of ["Localidad", "CentroOperativo", "UnidadNegocio"]) {
    assert.equal(pedido([{ canal: m.CANAL_CONSUMO_RESIDENCIAL, ambito: { nivel, id: "a" } }]).success, true, nivel);
  }
  assert.equal(pedido([{ canal: m.CANAL_CONSUMO_RESIDENCIAL, ambito: { nivel: "Cliente", id: "a" } }]).success, false);
  assert.equal(pedido([{ canal: m.CANALES_CLIMA[0], ambito: { nivel: "Localidad", id: "a" } }]).success, false);
  assert.equal(pedido([]).success, false);
  const muchos = Array.from({ length: m.MAX_ITEMS_SERIES_AMBITO + 1 }, (_, i) => ({ canal: m.CANAL_CONSUMO_RESIDENCIAL, ambito: { nivel: "Localidad", id: String(i) } }));
  assert.equal(pedido(muchos).success, false);
});

test("preset: el consumo va por Unidad de Negocio; el clima, no", () => {
  const serie = (canal, nivel) => m.SeriePresetSchema.safeParse({ canal, ambito: { nivel, id: "a" }, visible: true });
  assert.equal(serie(m.CANAL_CONSUMO_RESIDENCIAL, "UnidadNegocio").success, true);
  assert.equal(serie(m.CANAL_CONSUMO_RESIDENCIAL, "Localidad").success, true);
  assert.equal(serie(m.CANALES_CLIMA[0], "CentroOperativo").success, true);
  assert.equal(serie(m.CANALES_CLIMA[0], "UnidadNegocio").success, false);
});

test("conjunto de agua y de electricidad: canales de ámbito, por división, sin ofrecerlos a gas", () => {
  for (const c of [m.CANAL_CONSUMO_AGUA_AMBITO, m.CANAL_MEDIDORES_AGUA_AMBITO, m.CANAL_KWH_IMPORTADA_AMBITO, m.CANAL_KWH_EXPORTADA_AMBITO, m.CANAL_MEDIDORES_ELECTRICOS_AMBITO]) {
    assert.ok(m.esCanalAmbito(c), c);
    assert.ok(m.descriptorDe(c), c);
  }
  // El gráfico de gas no cambia; agua y electricidad se ofrecen por división.
  assert.deepEqual(m.CANALES_AMBITO_GRAFICABLES, [m.CANAL_CONSUMO_RESIDENCIAL]);
  assert.deepEqual(m.CANALES_AMBITO_POR_DIVISION.Residencial, [m.CANAL_CONSUMO_RESIDENCIAL]);
  assert.deepEqual(m.CANALES_AMBITO_POR_DIVISION["Residencial Agua"], [m.CANAL_CONSUMO_AGUA_AMBITO]);
  assert.deepEqual(m.CANALES_AMBITO_POR_DIVISION["Medidores Eléctricos"], [m.CANAL_KWH_IMPORTADA_AMBITO, m.CANAL_KWH_EXPORTADA_AMBITO]);
  for (const [division, canales] of Object.entries(m.CANALES_AMBITO_POR_DIVISION)) {
    for (const c of canales) {
      const d = m.descriptorDe(c);
      assert.equal(d.divisionRequerida, division, c);
      assert.equal(d.dominio, "proceso", c);
      assert.equal(m.aggDe(d), "sum", c);
    }
  }
  const agua = m.descriptorDe(m.CANAL_CONSUMO_AGUA_AMBITO);
  assert.equal(agua.unidadCanonica, "m3");
  assert.equal(agua.commodity, "agua");
  const imp = m.descriptorDe(m.CANAL_KWH_IMPORTADA_AMBITO);
  const exp = m.descriptorDe(m.CANAL_KWH_EXPORTADA_AMBITO);
  assert.equal(imp.unidadCanonica, "kW.h");
  // Importada y exportada no se netean.
  assert.equal(m.neteable(imp, exp), false);
  assert.equal(m.descriptorDe(m.CANAL_MEDIDORES_AGUA_AMBITO).quantityKind, "conteo");
  assert.equal(m.perfilDe(m.CANAL_CONSUMO_AGUA_AMBITO), m.PERFIL_AMBITO_AGUA);
  assert.equal(m.perfilDe(m.CANAL_KWH_IMPORTADA_AMBITO), m.PERFIL_AMBITO_ELECTRICO);
});

test("pedido por ámbito: corte del día y período de facturación opcionales; estimados en la respuesta", () => {
  const base = { items: [{ canal: m.CANAL_CONSUMO_AGUA_AMBITO, ambito: { nivel: "UnidadNegocio", id: "u" } }], desde: "2026-10-01T03:00:00.000Z", hasta: "2026-11-01T03:00:00.000Z" };
  assert.equal(m.PedidoSeriesAmbitoSchema.safeParse(base).success, true);
  assert.equal(m.PedidoSeriesAmbitoSchema.safeParse({ ...base, desfaseMin: 180, agrupacion: "periodo-facturacion" }).success, true);
  assert.equal(m.PedidoSeriesAmbitoSchema.safeParse({ ...base, agrupacion: "semana" }).success, false);
  assert.equal(m.PedidoSeriesAmbitoSchema.safeParse({ ...base, desfaseMin: 5000 }).success, false);
  const serie = { puntos: [["2026-10-01T03:00:00.000Z", 1.5]], tramos: [], truncado: false };
  const r = { series: [{ canal: m.CANAL_CONSUMO_AGUA_AMBITO, ambito: { nivel: "Localidad", id: "l" }, serie, estimados: ["2026-10-01T03:00:00.000Z"] }] };
  assert.deepEqual(m.SeriesAmbitoSchema.parse(r).series[0].estimados, ["2026-10-01T03:00:00.000Z"]);
  const sin = { series: [{ canal: m.CANAL_CONSUMO_RESIDENCIAL, ambito: { nivel: "Localidad", id: "l" }, serie }] };
  assert.equal(m.SeriesAmbitoSchema.parse(sin).series[0].estimados, undefined);
});
