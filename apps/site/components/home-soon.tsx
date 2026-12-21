import Image from "next/image";
import Link from "next/link";

import heroEntrega from "@/images/hero-entrega.webp";
import { getCategories, getComingMerchants } from "@/lib/catalog";
import { PRIVACY_URL } from "@/lib/config";
import { getSiteInfo } from "@/lib/site-info";

import { Logo } from "./logo";
import { Photo } from "./merchant-row";
import { OrderDemo } from "./order-demo";
import { QuickNotice } from "./quick-notice";
import styles from "./home-soon.module.css";

const categories = ["Pizzerías", "Heladerías", "Panaderías", "Hamburgueserías"];

export async function HomeSoon() {
  const [merchants, rubros, contact] = await Promise.all([getComingMerchants(), getCategories(), getSiteInfo()]);
  const categoryById = new Map(rubros?.map((category) => [category.id, category]));
  const coming = merchants ?? [];

  return (
    <div className={styles.landing}>
      <header>
        <Logo />
        <nav aria-label="Principal">
          <a href="#comercios">Comercios</a>
          <a href="#app">Cómo funciona</a>
          <a href="#sumate">Sumate a Voyya ↗</a>
        </nav>
      </header>
      <main id="contenido">
        <section className={styles.hero} id="avisame">
          <div>
            <p className={styles.status}>Muy pronto en Tostado</p>
            <h1>Tostado,<br />a un pedido.</h1>
            <p className={styles.lead}>Comida, helado y las compras de todos los días, directo a tu casa.</p>
            <QuickNotice id="contacto" label="Tu celular o email para avisarte cuando abramos" />
            <small>Solo te escribimos el día del lanzamiento.</small>
          </div>
          <Image src={heroEntrega} alt="" loading="eager" sizes="(max-width: 800px) 88vw, (max-width: 1364px) 46vw, 624px" />
        </section>

        <section className={styles.shops} id="comercios">
          <h2>Los de siempre,<br />ahora en Voyya.</h2>
          <div className={styles.grid}>
            {coming.length ? coming.map((merchant) => {
              const category = categoryById.get(merchant.categoryId);
              return (
                <figure key={merchant.slug}>
                  <div className={styles.photo}>
                    <Photo url={merchant.logoUrl} rubro={category?.slug} />
                  </div>
                  <figcaption>{merchant.displayName}</figcaption>
                  <p>{category?.name}</p>
                </figure>
              );
            }) : categories.map((name) => (
              <figure key={name}>
                <div className={styles.food} />
                <figcaption>{name}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        <OrderDemo />

        <section className={styles.join} id="sumate">
          <h2>Sé parte de Voyya.</h2>
          <div className={styles.pair}>
            <section>
              <div className={styles.scene} />
              <h3>Tu comercio, en más casas.</h3>
              <p>Publicá tu menú y recibí pedidos de toda la ciudad.</p>
              <Link href="/comercios">Sumá tu comercio <span aria-hidden>↗</span></Link>
            </section>
            <section id="repartir">
              <div className={styles.scene} />
              <h3>Repartí a tu ritmo.</h3>
              <p>En bici o en moto, en los horarios que elijas.</p>
              <Link href="/repartidores">Quiero repartir <span aria-hidden>↗</span></Link>
            </section>
          </div>
        </section>
      </main>

      <footer>
        <div className={styles.inner}>
          <div className={styles.between}>
            <h2>¿Te avisamos<br />cuando abramos?</h2>
            <QuickNotice label="Tu celular o email para recibir el aviso" />
          </div>
          <div className={styles.links}>
            <div><b>Voyya</b>Tostado, Santa Fe</div>
            <div>
              <b>Sumate</b>
              <Link href="/comercios">Comercios</Link>
              <Link href="/repartidores">Repartidores</Link>
            </div>
            <div>
              <b>Contacto</b>
              {contact.contactEmail && <a href={`mailto:${contact.contactEmail}`}>Escribinos ↗</a>}
              {contact.contactPhone && <a href={`tel:${contact.contactPhone.replace(/[^+0-9]/g, "")}`}>{contact.contactPhone}</a>}
              <Link href="/encuesta/clientes">Contanos cómo pedís ↗</Link>
            </div>
          </div>
          <div aria-hidden className={styles.word}>Voyya</div>
          <div className={styles.legal}>© Voyya {new Date().getFullYear()}<a href={PRIVACY_URL}>Política de privacidad</a></div>
        </div>
      </footer>
    </div>
  );
}
