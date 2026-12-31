import type { Metadata } from "next";

import { HomeOpen } from "@/components/home-open";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Vista previa", robots: { index: false, follow: false } };

/** Cómo se ve el inicio abierto, para revisarlo antes de abrir desde el admin (ADR 0136). */
export default function PreviewPage() {
  return <HomeOpen />;
}
