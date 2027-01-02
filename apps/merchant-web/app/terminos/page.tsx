import { privacyController } from "@pedilo/web-utils";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { List, Section } from "@/components/legal";

export const metadata: Metadata = {
  title: "Términos de uso · Voyya",
  description: "Las reglas para comprar, vender y repartir con Voyya.",
};

/** Cambiarla cada vez que cambie el texto. */
const UPDATED = "1 de enero de 2027";

/**
 * Términos de uso de las apps y los paneles (ADR 0123). Describen lo que hace el código: si cambia una
 * regla de pedidos, pagos o moderación, se actualiza acá. Sin el responsable cargado responde 404.
 */
export default function TermsPage() {
  const controller = privacyController(process.env);
  if (!controller) notFound();
  const contact = (
    <a className="font-medium underline underline-offset-4" href={`mailto:${controller.email}`}>
      {controller.email}
    </a>
  );
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-12 text-base leading-7">
      <h1 className="text-3xl font-bold tracking-tight">Términos de uso</h1>
      <p className="mt-2 text-muted-foreground">Voyya. Última actualización: {UPDATED}.</p>

      <Section title="Qué es Voyya">
        <p>
          Voyya conecta a personas, comercios y repartidores de la misma ciudad. La opera {controller.name}, con domicilio en{" "}
          {controller.address}. Al crear una cuenta o hacer un pedido aceptás estos términos y la{" "}
          <Link href="/privacidad" className="font-medium underline underline-offset-4">
            política de privacidad
          </Link>
          .
        </p>
        <p>Los productos los vende y los prepara cada comercio, que es responsable de lo que ofrece, de sus precios y de entregarte lo que pediste.</p>
      </Section>

      <Section title="Tu cuenta">
        <List>
          <li>Tenés que ser mayor de 18 años y dar datos reales.</li>
          <li>Cuidá tu acceso: lo que se haga con tu cuenta queda a tu nombre.</li>
          <li>Podés eliminarla cuando quieras desde la app.</li>
        </List>
      </Section>

      <Section title="Pedidos y pagos">
        <List>
          <li>Antes de confirmar ves el total, con el envío y los cargos que correspondan.</li>
          <li>El comercio puede aceptar o rechazar el pedido. Si no responde a tiempo, se cancela solo.</li>
          <li>Podés cancelarlo desde la app hasta que el comercio lo acepte. Después, hablalo con el comercio.</li>
          <li>Se paga en efectivo, por transferencia o con Mercado Pago, según lo que acepte cada comercio.</li>
          <li>Si pagaste con Mercado Pago y el pedido se rechaza, se cancela o vence, se devuelve el pago por el mismo medio. El plazo depende de Mercado Pago y de tu banco.</li>
          <li>Los horarios de entrega son estimados.</li>
        </List>
      </Section>

      <Section title="Si algo sale mal">
        <p>
          Hacé el reclamo desde el pedido, con fotos si hace falta. El comercio responde y, si no se ponen de acuerdo, el equipo de Voyya
          interviene. También podés escribir a {contact}.
        </p>
        <p>Nada de esto limita los derechos que te da la Ley 24.240 de Defensa del Consumidor.</p>
      </Section>

      <Section title="Productos para mayores de 18">
        <List>
          <li>Las bebidas con alcohol se venden solo a mayores de 18 años. Para verlas y pedirlas tenés que cargar tu fecha de nacimiento real.</li>
          <li>Quien recibe o retira el pedido, seas vos u otra persona, tiene que ser mayor de 18 y mostrar el DNI.</li>
          <li>Si es menor, no muestra el DNI o no hay un mayor, esos productos no se entregan y vuelven al comercio. El resto del pedido se entrega igual.</li>
          <li>Lo que no se entregó no se cobra. Si ya lo pagaste, el comercio te devuelve ese importe.</li>
          <li>Guardamos si se controló el DNI, quién lo hizo y cuándo. No guardamos el número ni una foto.</li>
        </List>
      </Section>

      <Section title="Qué no se puede vender" id="productos-prohibidos">
        <List>
          <li>Cigarrillos, tabaco, vapeadores y cualquier producto con nicotina.</li>
          <li>Medicamentos, drogas y armas.</li>
          <li>Productos robados, falsificados o vencidos, y todo lo que prohíba la ley.</li>
        </List>
        <p>Podemos quitar una publicación o suspender al comercio que no lo cumpla.</p>
      </Section>

      <Section title="Mensajes, fotos y comentarios">
        <p>No toleramos contenido ofensivo ni a quienes maltratan a otros. No se permite:</p>
        <List>
          <li>Insultar, amenazar, acosar o discriminar.</li>
          <li>Mandar contenido sexual, violento o ilegal.</li>
          <li>Hacerse pasar por otra persona, engañar o mandar publicidad no pedida.</li>
          <li>Publicar datos personales de otros.</li>
        </List>
        <p>
          Podés denunciar o bloquear a la otra persona desde el chat. Revisamos las denuncias y podemos borrar contenido y suspender o cerrar
          cuentas.
        </p>
      </Section>

      <Section title="Si tenés un comercio">
        <List>
          <li>Cargá información verdadera y mantené al día precios, horarios y disponibilidad.</li>
          <li>Tenés que contar con las habilitaciones que exija tu actividad y cumplir las normas de higiene y de defensa del consumidor.</li>
          <li>Los cargos se ven en tu panel. Si hay un pago atrasado, el comercio se puede pausar.</li>
          <li>Si vendés alcohol, marcalo como +18 y pedí el DNI cuando lo entregás vos. No se lo des a menores.</li>
          <li>Usá los datos de los clientes solo para cumplir sus pedidos.</li>
        </List>
      </Section>

      <Section title="Si repartís">
        <List>
          <li>Elegís cuándo estar disponible y qué envíos aceptar. Ves lo que cobrás antes de aceptar.</li>
          <li>Necesitás la documentación y el seguro que correspondan a tu vehículo.</li>
          <li>Usá los datos de la entrega solo para hacerla.</li>
          <li>Si el pedido tiene alcohol, pedí el DNI, contestá en la app si lo viste y no se lo entregues a menores.</li>
        </List>
        <p>
          Quién te paga, el efectivo, los pedidos sin entregar y los accidentes están en los{" "}
          <Link href="/terminos/repartidores" className="font-medium underline underline-offset-4">
            términos para repartidores
          </Link>
          .
        </p>
      </Section>

      <Section title="Cambios y contacto">
        <p>Si cambiamos estos términos, publicamos la versión nueva en esta página con su fecha. Se aplican las leyes de la República Argentina. Por cualquier duda, escribinos a {contact}.</p>
      </Section>
    </main>
  );
}
