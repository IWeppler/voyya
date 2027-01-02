import { COURIER_IDLE_HOURS, COURIER_RELEASE_MINUTES, MAX_ACTIVE_DELIVERIES } from "@pedilo/domain";
import { privacyController } from "@pedilo/web-utils";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { List, Section } from "@/components/legal";

export const metadata: Metadata = {
  title: "Términos para repartidores · Voyya",
  description: "Las reglas para repartir con Voyya.",
};

/** Cambiarla cada vez que cambie el texto. */
const UPDATED = "1 de enero de 2027";

/**
 * Términos de la app de repartidores (ADR 0126), que se aceptan al registrarse. Describen lo que hace el
 * código: si cambia una regla de envíos, de cuentas o de moderación, se actualiza acá. Sin el
 * responsable cargado responde 404.
 */
export default function CourierTermsPage() {
  const controller = privacyController(process.env);
  if (!controller) notFound();
  const contact = (
    <a className="font-medium underline underline-offset-4" href={`mailto:${controller.email}`}>
      {controller.email}
    </a>
  );
  const link = "font-medium underline underline-offset-4";
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-12 text-base leading-7">
      <h1 className="text-3xl font-bold tracking-tight">Términos para repartidores</h1>
      <p className="mt-2 text-muted-foreground">Voyya Repartidor. Última actualización: {UPDATED}.</p>

      <Section title="Qué aceptás">
        <p>
          Voyya conecta a comercios, clientes y repartidores de la misma ciudad. La opera {controller.name}, con domicilio en{" "}
          {controller.address}. Al registrarte como repartidor aceptás estas reglas, los{" "}
          <Link href="/terminos" className={link}>
            términos de uso
          </Link>{" "}
          y la{" "}
          <Link href="/privacidad" className={link}>
            política de privacidad
          </Link>
          .
        </p>
      </Section>

      <Section title="Para empezar">
        <List>
          <li>Tenés que ser mayor de 18 años y dar tu nombre y tu celular reales.</li>
          <li>Voyya revisa tus datos antes de habilitarte.</li>
          <li>Tu cuenta es personal: no la prestes ni dejes que otra persona reparta con ella.</li>
          <li>Si cambia tu celular o tu vehículo, actualizalo en la app.</li>
        </List>
      </Section>

      <Section title="Cómo trabajás">
        <List>
          <li>Elegís cuándo estar disponible y qué envíos aceptar. No hay horarios ni un mínimo de envíos.</li>
          <li>Rechazar una oferta no tiene penalidad.</li>
          <li>Podés repartir también para otros comercios o aplicaciones.</li>
          <li>Podés llevar hasta {MAX_ACTIVE_DELIVERIES} envíos a la vez.</li>
          <li>Si pasás {COURIER_IDLE_HOURS} horas sin abrir la app y no tenés un envío en curso, dejás de figurar disponible.</li>
        </List>
      </Section>

      <Section title="Cuánto cobrás y quién te paga">
        <List>
          <li>Antes de aceptar ves cuánto cobrás por el envío y si hay propina.</li>
          <li>Te paga el comercio, no Voyya. El día y la forma los arreglás con cada uno.</li>
          <li>La app anota lo que te deben por cada envío entregado. Los pagos los registra el comercio.</li>
          <li>Si algo no coincide, hablalo con el comercio. Si no se ponen de acuerdo, escribinos.</li>
        </List>
      </Section>

      <Section title="El efectivo que cobrás">
        <List>
          <li>Si el cliente paga en efectivo, la app te dice cuánto cobrar.</li>
          <li>Esa plata es del comercio. Tenés que rendírsela.</li>
          <li>La app lleva la cuenta: descuenta el efectivo que cobraste de lo que el comercio te debe.</li>
        </List>
      </Section>

      <Section title="Durante el envío">
        <List>
          <li>Si aceptaste y no podés ir, avisá con «No puedo hacerlo» antes de retirar el pedido.</li>
          <li>Si el pedido está listo y no lo retirás en {COURIER_RELEASE_MINUTES} minutos, el comercio puede buscar a otro repartidor.</li>
          <li>Cuidá el pedido desde que lo retirás y no lo abras.</li>
          <li>Cuando la app lo pida, confirmá la entrega con el PIN del cliente. No lo marques como entregado si no lo entregaste.</li>
          <li>Si el pedido tiene alcohol, pedí el DNI y contestá en la app si lo viste. No le saques fotos ni anotes el número.</li>
          <li>Si quien recibe es menor, no muestra el DNI o no hay un mayor, no entregues el alcohol. Dejá el resto, cobrá lo que indica la app y devolvé el alcohol al comercio.</li>
        </List>
      </Section>

      <Section title="Si no lo podés entregar" id="sin-entregar">
        <List>
          <li>Llamá o escribile al cliente. Si no hay respuesta, marcá «No se pudo entregar» y contá qué pasó.</li>
          <li>Devolvé el pedido al comercio. La app te muestra la dirección y el teléfono.</li>
          <li>La app no anota un pago por ese envío. Si corresponde pagarte el viaje, lo arreglás con el comercio.</li>
        </List>
      </Section>

      <Section title="Tu vehículo y tu seguridad" id="seguridad">
        <List>
          <li>Tenés que tener al día la licencia, los papeles y el seguro que exija la ley para tu vehículo.</li>
          <li>Respetá las normas de tránsito y usá casco si vas en moto o en bicicleta.</li>
          <li>No uses el celular mientras manejás.</li>
          <li>La app no incluye un seguro para vos, tu vehículo ni terceros.</li>
          <li>Si tenés un accidente, llamá al 107 o al 911. Cuando puedas, avisale al comercio y escribinos.</li>
        </List>
      </Section>

      <Section title="Tu ubicación y los datos de los clientes">
        <List>
          <li>Durante un envío, la app comparte tu ubicación con el comercio, también con la pantalla apagada. El cliente la ve desde que retirás el pedido. Al terminar deja de compartirla.</li>
          <li>Usá el nombre, el teléfono y la dirección del cliente solo para hacer la entrega. No los guardes ni los compartas.</li>
        </List>
      </Section>

      <Section title="Cuándo podemos suspender tu cuenta">
        <p>Podemos suspenderla, con el motivo a la vista en la app, si:</p>
        <List>
          <li>Diste datos falsos o prestaste tu cuenta.</li>
          <li>Te quedaste con un pedido o con efectivo, o marcaste entregas que no hiciste.</li>
          <li>Maltrataste a alguien o usaste mal los datos de un cliente.</li>
          <li>Repartiste sin la documentación que exige la ley.</li>
        </List>
        <p>Si tenés un envío en curso, lo podés terminar. También seguís viendo tus cuentas con los comercios. Si no estás de acuerdo, escribinos a {contact}.</p>
      </Section>

      <Section title="Si querés dejar de repartir">
        <p>
          Podés eliminar tu cuenta desde «Perfil» cuando quieras. Antes tenés que terminar los envíos en curso y rendir el efectivo que
          tengas. Si un comercio te debe plata, cobrala antes.
        </p>
      </Section>

      <Section title="Cambios y contacto">
        <p>
          Si cambiamos estas reglas, publicamos la versión nueva en esta página con su fecha. Se aplican las leyes de la República
          Argentina y nada de esto limita los derechos que te dan. Por cualquier duda, escribinos a {contact}.
        </p>
      </Section>
    </main>
  );
}
