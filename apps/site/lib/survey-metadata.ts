import type { Metadata } from "next";

/** Título y descripción también para la vista previa del link (ADR 0107). La imagen la pone `opengraph-image.tsx`. */
export function surveyMetadata(title: string, description: string, path: string): Metadata {
  return {
    title,
    description,
    openGraph: { title, description, url: path, siteName: "Voyya", locale: "es_AR", type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}
