import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import logo from "@/app/icon.png";
import { buttonVariants } from "@/components/ui/button";

/** Marco del alta: sin menú ni avisos del panel, solo los pasos y lo que hay que hacer ahora. */
export function SetupFrame({ exit, progress, children }: { exit: ReactNode; progress: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-1 flex-col">
      <header className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        <span className="flex items-center gap-2 font-semibold">
          <Image src={logo} alt="" width={28} height={28} />
          Voyya <span className="-ml-1 font-normal text-muted-foreground">Comercios</span>
        </span>
        {exit}
      </header>
      <div className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-x-16 gap-y-6 px-4 pt-2 sm:px-6 lg:grid-cols-[13rem_minmax(0,36rem)] lg:pt-10">
        <div className="min-w-0">{progress}</div>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}

export function ExitLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={buttonVariants({ variant: "ghost" })}>
      {children}
    </Link>
  );
}

/** Una pantalla del alta: qué hacer, en una frase, y el contenido. */
export function SetupScreen({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-6 duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] animate-in fade-in slide-in-from-bottom-2 motion-reduce:slide-in-from-bottom-0">
      <div className="grid gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{title}</h1>
        <p className="text-pretty text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}
