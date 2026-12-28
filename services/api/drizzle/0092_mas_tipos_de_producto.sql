-- Más tipos de producto (ADR 0121): el comercio elige uno al cargar cada producto. Solo donde ya
-- están las categorías; en una base nueva las crea el seed.
INSERT INTO "categories" ("kind", "name", "slug", "parent_id", "sort_order")
SELECT 'PRODUCT', v.name, v.slug, g."id", v.pos
FROM (VALUES
  ('comidas', 'Vegetariano y vegano', 'vegetariano-y-vegano', 160),
  ('comidas', 'Sin TACC', 'sin-tacc', 170),
  ('comidas', 'Pollo', 'pollo', 180),
  ('comidas', 'Tartas y tortillas', 'tartas-y-tortillas', 190),
  ('comidas', 'Guisos y locro', 'guisos-y-locro', 200),
  ('comidas', 'Pescados y mariscos', 'pescados-y-mariscos', 210),
  ('comidas', 'Comida mexicana', 'comida-mexicana', 220),
  ('comidas', 'Picadas', 'picadas', 230),
  ('dulces-y-cafeteria', 'Desayunos y meriendas', 'desayunos-y-meriendas', 90)
) AS v(parent, name, slug, pos)
JOIN "categories" g ON g."kind" = 'PRODUCT' AND g."slug" = v.parent
ON CONFLICT ("kind", "slug") DO NOTHING;
