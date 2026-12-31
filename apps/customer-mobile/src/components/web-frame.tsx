import type { ReactNode } from "react";

/** En el celular no agrega nada; en la web, `web-frame.web.tsx`. */
export function WebFrame({ children }: { children: ReactNode }) {
  return children;
}
