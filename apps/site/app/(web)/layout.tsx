import type { ReactNode } from "react";

import { Footer } from "@/components/footer";
import { Logo } from "@/components/logo";
import { SiteNav } from "@/components/site-nav";

export default function WebLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="wrap header">
        <Logo />
        <SiteNav />
      </header>
      <main id="contenido">{children}</main>
      <Footer />
    </>
  );
}
