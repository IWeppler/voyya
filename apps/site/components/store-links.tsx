"use client";

import { createContext, type ReactNode, useContext } from "react";

export interface StoreLinksValue {
  playStoreUrl: string | null;
  appStoreUrl: string | null;
}

const StoreLinksContext = createContext<StoreLinksValue>({ playStoreUrl: null, appStoreUrl: null });

/** Los links de las tiendas salen del admin; así los botones del navegador también los tienen. */
export function StoreLinks({ children, ...value }: StoreLinksValue & { children: ReactNode }) {
  return <StoreLinksContext value={value}>{children}</StoreLinksContext>;
}

export const useStoreLinks = () => useContext(StoreLinksContext);
