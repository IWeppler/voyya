import type { ReactNode } from "react";

import { Logo } from "./logo";
import { StoreButton } from "./store-button";

export function CatalogHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="wrap catalog-header">
      <Logo />
      <p className="place">Tostado</p>
      {children}
      <StoreButton label="Bajar la app" />
    </header>
  );
}
