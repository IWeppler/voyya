import { Phone } from "reicon-react";

import { ContactButton } from "@/components/contacts/contact-button";
import { buttonVariants } from "@/components/ui/button";
import { telHref, whatsappHref } from "@/lib/orders";
import { cn } from "@/lib/utils";

/** Llamar (lo urgente, en negro) y WhatsApp, uno al lado del otro y del tamaño del dedo. */
export function CallButtons({ name, phone, urgent }: { name: string; phone: string; urgent?: boolean }) {
  return (
    <div data-call className="grid grid-cols-2 gap-2">
      <a href={telHref(phone)} aria-label={`Llamar a ${name}`} className={cn(buttonVariants({ variant: urgent ? "default" : "outline" }), "h-11")}>
        <Phone aria-hidden /> Llamar
      </a>
      <ContactButton name={name} phone={`+${whatsappHref(phone).split("/").at(-1)}`} email={null} className="h-11" />
    </div>
  );
}
