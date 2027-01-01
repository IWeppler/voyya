import { redirect } from "next/navigation";

/** Sin portada: la raíz abre la elección de encuestas y el alta de comercios (ADR 0139). */
export default function HomePage() {
  redirect("/encuesta");
}
