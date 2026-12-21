import Link from "next/link";

import { Footer } from "@/components/footer";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <>
      <header className="wrap header">
        <Logo />
      </header>
      <main id="contenido" className="wrap section">
        <h1>No encontramos esa página</h1>
        <p className="lead">Puede que el comercio ya no esté en Voyya.</p>
        <Link className="button" href="/">
          Ir al inicio
        </Link>
      </main>
      <Footer />
    </>
  );
}
