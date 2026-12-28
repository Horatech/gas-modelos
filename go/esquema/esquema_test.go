package esquema

import (
	"slices"
	"testing"
)

func entidad(t *testing.T, coleccion string) *Metadata {
	t.Helper()
	r, err := Cargar()
	if err != nil {
		t.Fatalf("Cargar: %v", err)
	}
	m, ok := r.PorColeccion(coleccion)
	if !ok {
		t.Fatalf("no existe la colección %q", coleccion)
	}
	return m
}

func TestCargarIndexaPorColeccionYPorSchema(t *testing.T) {
	r, err := Cargar()
	if err != nil {
		t.Fatal(err)
	}
	if n := len(r.Todas()); n < 93 {
		t.Errorf("Todas() devolvió %d entidades; esperaba al menos 93", n)
	}
	m := entidad(t, "correctoras")
	if s, ok := r.PorSchema("CorrectoraSchema"); !ok || s != m {
		t.Error("PorSchema y PorColeccion no devuelven la misma entidad")
	}
}

func TestFieldsSinIDNiVirtualsNiComputed(t *testing.T) {
	m := entidad(t, "alertas")
	if !slices.Contains(m.Fields, "idCliente") {
		t.Error("Fields no tiene idCliente")
	}
	// medidorElectrico está en el tipo pero no en el schema de Mongoose.
	for _, no := range []string{"_id", "cliente", "medidorElectrico"} {
		if slices.Contains(m.Fields, no) {
			t.Errorf("Fields incluye %q", no)
		}
	}
	// Una z.union: los campos viven en las variantes, que salen como $ref.
	if m := entidad(t, "logs"); !slices.Contains(m.Fields, "fechaRecepcion") {
		t.Error("logs: Fields no trae los campos de las variantes de la unión")
	}
}

func TestFieldTypes(t *testing.T) {
	for _, c := range []struct {
		coleccion, path string
		tipo            FieldType
	}{
		{"correctoras", "idCliente", ObjectID},
		{"correctoras", "fechaCreacion", Date},
		{"correctoras", "bateria", Number},
		{"medidorresidencials", "deveui", Lowercase},
		{"puntomedicions", "idsScada", ObjectIDArray},  // array anulable
		{"comandoscadas", "statusCode", Number},        // z.number().int()
		{"configtramolinepacks", "limites.lo", Number}, // sub-documento anulable
		{"recuperacionnmes", "historialIntentos.fecha", Date},
	} {
		if got := entidad(t, c.coleccion).FieldTypes[c.path]; got != c.tipo {
			t.Errorf("%s.%s = %q; esperaba %q", c.coleccion, c.path, got, c.tipo)
		}
	}
	// `valores` es un @Prop({type: Object}): Mongoose no castea adentro, y
	// valores.timestamp está guardado como string.
	if got, hay := entidad(t, "reportes").FieldTypes["valores.timestamp"]; hay {
		t.Errorf("reportes.valores.timestamp se castea como %q y no debería", got)
	}
}

func TestArraysYSubSchemas(t *testing.T) {
	m := entidad(t, "puntomedicions")
	if !slices.Contains(m.ArrayFields, "idsScada") {
		t.Error("puntomedicions: ArrayFields no tiene idsScada")
	}
	m = entidad(t, "configtramolinepacks")
	if !slices.Contains(m.SubSchemas, "limites") {
		t.Error("configtramolinepacks: SubSchemas no tiene limites")
	}
}

func TestVirtuals(t *testing.T) {
	for _, c := range []struct {
		coleccion, nombre string
		v                 Virtual
	}{
		{"correctoras", "dispositivo", Virtual{"dispositivos", "deveui", "deveui", true}},
		{"correctoras", "idCliente", Virtual{"clientes", "idCliente", "_id", true}},
		{"puntomedicions", "idsScada", Virtual{"scadas", "idsScada", "_id", false}},
		{"usuarios", "permisos.localidades", Virtual{"localidads", "permisos.idsLocalidades", "_id", false}},
		{"reportes", "device.dispositivo", Virtual{"dispositivos", "device.deveui", "deveui", true}},
	} {
		if got := entidad(t, c.coleccion).Virtuals[c.nombre]; got != c.v {
			t.Errorf("%s: Virtuals[%s] = %+v; esperaba %+v", c.coleccion, c.nombre, got, c.v)
		}
	}
}
