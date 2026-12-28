package esquema

import "encoding/json"

// nodoJSON es el subconjunto de JSON Schema que emite `z.toJSONSchema` y que
// este paquete necesita leer. No pretende ser un parser de JSON Schema
// completo: es la forma concreta de NUESTRO bundle.
type nodoJSON struct {
	Tipo       tipoJSON             `json:"type"`
	Ref        string               `json:"$ref"`
	Items      *nodoJSON            `json:"items"`
	Properties map[string]*nodoJSON `json:"properties"`
	AnyOf      []*nodoJSON          `json:"anyOf"`
	OneOf      []*nodoJSON          `json:"oneOf"`

	// Anotaciones de persistencia (.meta() de zod). La convención está
	// documentada en el CLAUDE.md de este repo (la misma de gestion-modelos).
	Collection string        `json:"x-collection"`
	Bson       string        `json:"x-bson"`
	Setter     string        `json:"x-setter"`
	RefEntidad string        `json:"x-ref"`
	Populate   *populateJSON `json:"x-populate"`
	Computed   bool          `json:"x-computed"`
}

type populateJSON struct {
	Ref          string `json:"ref"`
	LocalField   string `json:"localField"`
	ForeignField string `json:"foreignField"`
	JustOne      bool   `json:"justOne"`
}

type bundleJSON struct {
	Defs map[string]*nodoJSON `json:"$defs"`
}

// resolver sigue un $ref y desenvuelve un array. Devuelve el nodo destino y si
// ese destino es una ENTIDAD (tiene x-collection): cruzar a una entidad es
// seguir un populate, no bajar a un sub-documento, y sus campos pertenecen al
// inventario de la otra entidad.
func (b *bundleJSON) resolver(n *nodoJSON) (destino *nodoJSON, esEntidad bool) {
	if n == nil {
		return nil, false
	}
	if n.Tipo == "array" && n.Items != nil {
		return b.resolver(n.Items)
	}
	if n.Ref == "" {
		return n, false
	}
	d := b.Defs[nombreDeRef(n.Ref)]
	if d == nil {
		return nil, false
	}
	return d, d.Collection != ""
}

// nombreDeRef saca el prefijo "#/$defs/" de una referencia.
func nombreDeRef(ref string) string {
	const prefijo = "#/$defs/"
	if len(ref) > len(prefijo) && ref[:len(prefijo)] == prefijo {
		return ref[len(prefijo):]
	}
	return ""
}

// propiedades devuelve las properties de un nodo, aplanando un anyOf/oneOf de
// nivel superior (z.union / z.discriminatedUnion): una unión no tiene
// properties propias, viven adentro de cada variante.
//
// Se hace la UNIÓN de todas las variantes, nunca la intersección: un campo que
// existe en una sola variante igual se persiste en esa variante. Que dos
// variantes DISCREPEN en la anotación no se contempla acá porque no puede
// pasar: lo prohíbe el chequeo de drift de gestion-datos-go, que falla la
// cosecha si encuentra una discrepancia.
func (b *bundleJSON) propiedades(n *nodoJSON) map[string]*nodoJSON {
	variantes := n.AnyOf
	if len(variantes) == 0 {
		variantes = n.OneOf
	}
	if len(variantes) == 0 {
		return n.Properties
	}
	out := map[string]*nodoJSON{}
	for _, v := range variantes {
		if d, _ := b.resolver(v); d != nil {
			v = d // z.union([ASchema, BSchema]) emite las variantes como $ref
		}
		for k, hijo := range v.Properties {
			if _, ya := out[k]; !ya {
				out[k] = hijo
			}
		}
	}
	return out
}

// esArray dice si el nodo es un array en el documento.
func (n *nodoJSON) esArray() bool { return n.Tipo == "array" && n.Items != nil }

// anotado devuelve el nodo que lleva las anotaciones: para un array, el de los
// items (`z.array(X).meta()` cuelga del array, pero `z.array(X.meta())` cuelga
// de los items, y las dos formas se usan en el repo).
func (n *nodoJSON) anotado() *nodoJSON {
	if n.esArray() {
		return n.Items
	}
	return n
}

// anotacion busca una clave en el nodo y en sus items, en ese orden.
func (n *nodoJSON) anotacion(de func(*nodoJSON) string) string {
	if v := de(n); v != "" {
		return v
	}
	if n.esArray() {
		return de(n.Items)
	}
	return ""
}

// esPopulate dice si la prop es un virtual (x-populate) o un @Prop({ref})
// (x-ref): en los dos casos no es un campo de datos común.
func (n *nodoJSON) esPopulate() bool {
	if n.Populate != nil || n.RefEntidad != "" {
		return true
	}
	return n.esArray() && (n.Items.Populate != nil || n.Items.RefEntidad != "")
}

// esVirtual dice si la prop es un virtual declarado (x-populate): un nombre que
// existe en el toJSON pero NO es un path del documento. Distinto de esPopulate,
// que además incluye los x-ref — esos SÍ son paths del documento (guardan los
// ObjectIds) y por eso van a Fields y se inicializan a [] si son array.
func (n *nodoJSON) esVirtual() bool {
	if n.Populate != nil {
		return true
	}
	return n.esArray() && n.Items.Populate != nil
}

// esComputed dice si la prop es un getter del toJSON (x-computed): no es un
// path del documento, no se persiste ni se inicializa.
func (n *nodoJSON) esComputed() bool {
	return n.Computed || (n.esArray() && n.Items.Computed)
}

// UnmarshalJSON acepta los "boolean schemas" de JSON Schema (`true` / `false`)
// donde se espera un nodo. zod los emite en las tuplas (`z.tuple`):
// `"prefixItems": [...], "items": false`. Seguridad los usa (coordenadas
// `[lng, lat]` de los geojson); gestion-modelos no tiene tuplas, por eso el
// paquete original no lo necesitaba. Un boolean schema no tiene tipo ni
// anotaciones: queda como nodo vacío, que no castea ni popula nada.
func (n *nodoJSON) UnmarshalJSON(data []byte) error {
	if len(data) > 0 && (data[0] == 't' || data[0] == 'f') {
		*n = nodoJSON{}
		return nil
	}
	type plano nodoJSON // sin el método, para no recursar
	return json.Unmarshal(data, (*plano)(n))
}

// tipoJSON es el `type` de un nodo. zod lo emite como string, salvo en las
// uniones de primitivos, donde emite un array: `z.union([z.string(),
// z.number()])` → `["string", "number"]`, y `boolean | null` → `["boolean",
// "null"]` (Seguridad tiene 17; gestion-modelos ninguna).
//
// Del array se queda con el único tipo que no sea "null" (`boolean | null` se
// castea como boolean, igual que Mongoose con un @Prop Boolean). Si hay dos o
// más tipos reales no hay un casteo que elegir: queda "".
type tipoJSON string

func (t *tipoJSON) UnmarshalJSON(data []byte) error {
	var s string
	if err := json.Unmarshal(data, &s); err == nil {
		*t = tipoJSON(s)
		return nil
	}
	var varios []string
	if err := json.Unmarshal(data, &varios); err != nil {
		return err
	}
	*t = ""
	for _, v := range varios {
		if v == "null" {
			continue
		}
		if *t != "" {
			*t = ""
			return nil
		}
		*t = tipoJSON(v)
	}
	return nil
}

// normalizar deja cada nodo como lo espera el resto del paquete. Agregado para
// gas-modelos: los bundles de gestión y Seguridad no tenían estos casos.
//
//   - `X.nullable()` sale como `anyOf: [X, null]`, con las anotaciones afuera:
//     se reemplaza por X. Sin esto un array o un sub-documento anulable no se
//     reconoce como tal.
//   - Un `$ref` a un array o a un primitivo con nombre toma el tipo del destino.
//   - `z.number().int()` sale como `integer`: para Mongoose es un Number.
func (b *bundleJSON) normalizar() {
	for _, d := range b.Defs {
		b.normalizarNodo(d)
	}
}

func (b *bundleJSON) normalizarNodo(n *nodoJSON) {
	if n == nil {
		return
	}
	if x := unicaNoNula(n.AnyOf); x != nil {
		n.AnyOf = nil
		n.Tipo, n.Ref, n.Items, n.Properties = x.Tipo, x.Ref, x.Items, x.Properties
		if len(x.AnyOf) > 0 || len(x.OneOf) > 0 {
			n.AnyOf, n.OneOf = x.AnyOf, x.OneOf
		}
	}
	// El tope corta un ciclo de refs, que en un bundle sano no existe.
	for d, i := n, 0; n.Tipo == "" && d != nil && d.Ref != "" && i < 10; i++ {
		d = b.Defs[nombreDeRef(d.Ref)]
		if d == nil || d.Collection != "" || len(d.Properties) > 0 {
			break
		}
		n.Tipo, n.Items = d.Tipo, d.Items
	}
	if n.Tipo == "integer" {
		n.Tipo = "number"
	}
	b.normalizarNodo(n.Items)
	for _, h := range n.Properties {
		b.normalizarNodo(h)
	}
	for _, h := range n.AnyOf {
		b.normalizarNodo(h)
	}
	for _, h := range n.OneOf {
		b.normalizarNodo(h)
	}
}

// unicaNoNula devuelve la variante de `anyOf: [X, null]`, o nil si no es un
// anulable (no hay "null", o hay más de una variante real).
func unicaNoNula(variantes []*nodoJSON) *nodoJSON {
	var x *nodoJSON
	hayNull := false
	for _, v := range variantes {
		switch {
		case v == nil:
			return nil
		case v.Tipo == "null":
			hayNull = true
		case x != nil:
			return nil
		default:
			x = v
		}
	}
	if !hayNull {
		return nil
	}
	return x
}
