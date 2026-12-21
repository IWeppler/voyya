import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CatalogHeader } from "@/components/catalog-header";
import { Footer } from "@/components/footer";
import { MerchantList } from "@/components/merchant-list";
import { getCategories, getMerchants } from "@/lib/catalog";
import { SHORT_RUBRO } from "@/lib/format";
import { surveyMetadata } from "@/lib/survey-metadata";

export const dynamic = "force-dynamic";

async function find(slug: string) {
  const categories = await getCategories();
  const found = categories?.filter((c) => c.slug === slug) ?? [];
  // Un mismo nombre puede ser rubro y tipo de comida: manda el que se ve en el inicio.
  const category = found.find((c) => c.featuredOrder !== null) ?? found[0];
  if (categories && !category) notFound();
  return { categories: categories ?? [], category, name: category ? (category.kind === "MERCHANT" && SHORT_RUBRO[category.slug]) || category.name : "Comercios" };
}

export async function generateMetadata({ params }: PageProps<"/tostado/rubro/[rubro]">): Promise<Metadata> {
  const { rubro } = await params;
  const { name } = await find(rubro);
  return surveyMetadata(`${name} en Tostado`, `Comercios de ${name.toLowerCase()} en Tostado: si están abiertos, el menú y el envío.`, `/tostado/rubro/${rubro}`);
}

export default async function RubroPage({ params }: PageProps<"/tostado/rubro/[rubro]">) {
  const { categories, category, name } = await find((await params).rubro);
  const merchants = category
    ? await getMerchants(
        // Como en la app: «Postres» junta heladerías y quienes venden postres.
        category.slug === "heladerias" ? { collection: "postres" } : category.kind === "MERCHANT" ? { categoryId: category.id } : { productCategoryId: category.id },
      )
    : null;
  const rubros = Object.fromEntries(categories.map((c) => [c.id, { slug: c.slug, name: c.name }]));

  return (
    <>
      <CatalogHeader />
      <main id="contenido" className="wrap catalog">
        <p className="crumbs">
          <Link href="/">Tostado</Link> / {name}
        </p>
        {merchants ? (
          <MerchantList title={name} merchants={merchants} rubros={rubros} sponsored />
        ) : (
          <p className="problem">No pudimos cargar los comercios. Probá de nuevo en un rato.</p>
        )}
      </main>
      <Footer />
    </>
  );
}
