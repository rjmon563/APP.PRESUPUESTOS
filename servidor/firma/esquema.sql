-- Una fila por enlace. foto y respuesta van cifradas: aquí no hay nombres, importes ni firmas que se puedan leer
CREATE TABLE IF NOT EXISTS enlaces (
  id TEXT PRIMARY KEY,
  prueba_h TEXT NOT NULL,
  dueno_h TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('pendiente', 'firmado', 'rechazado', 'anulado')),
  creado INTEGER NOT NULL,
  caduca INTEGER NOT NULL,
  borrar INTEGER NOT NULL,
  foto TEXT NOT NULL,
  respuesta TEXT,
  intento TEXT,
  respondido INTEGER
);
CREATE INDEX IF NOT EXISTS por_borrar ON enlaces (borrar);
CREATE INDEX IF NOT EXISTS por_creado ON enlaces (creado);
