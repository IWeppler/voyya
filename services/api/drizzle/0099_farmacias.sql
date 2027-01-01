-- Farmacias vuelve al inicio (ADR 0142). Solo donde ya están las categorías; en una base nueva las crea el seed.
INSERT INTO "categories" ("kind", "name", "slug", "commission_category", "sort_order", "featured_order")
SELECT 'MERCHANT', 'Farmacias', 'farmacias', 'SUPERMARKET', 70, 70
WHERE EXISTS (SELECT 1 FROM "categories" WHERE "kind" = 'MERCHANT' AND "slug" = 'gastronomia')
ON CONFLICT ("kind", "slug") DO UPDATE SET "active" = true, "featured_order" = 70, "sort_order" = 70;
--> statement-breakpoint
INSERT INTO "categories" ("kind", "name", "slug", "sort_order")
SELECT 'PRODUCT', 'Farmacia', 'farmacia', 60
WHERE EXISTS (SELECT 1 FROM "categories" WHERE "kind" = 'PRODUCT' AND "slug" = 'comidas')
ON CONFLICT ("kind", "slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "categories" ("kind", "name", "slug", "parent_id", "sort_order")
SELECT 'PRODUCT', v.name, v.slug, g."id", v.pos
FROM (VALUES
  ('Higiene y cuidado personal', 'cuidado-personal', 10),
  ('Cremas y belleza', 'cremas-y-belleza', 20),
  ('Primeros auxilios', 'primeros-auxilios', 30),
  ('Vitaminas y suplementos', 'vitaminas-y-suplementos', 40),
  ('Bebés y maternidad', 'bebes-y-maternidad', 50)
) AS v(name, slug, pos)
JOIN "categories" g ON g."kind" = 'PRODUCT' AND g."slug" = 'farmacia'
ON CONFLICT ("kind", "slug") DO NOTHING;
