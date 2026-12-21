import { CUSTOMER_COUNT_FROM, FREE_MERCHANT_SPOTS } from "@pedilo/domain";
import Image from "next/image";
import Link from "next/link";

import { Footer } from "@/components/footer";
import { Logo } from "@/components/logo";
import { Photo } from "@/components/merchant-row";
import { QuickNotice } from "@/components/quick-notice";
import { HERO_ART } from "@/lib/art";
import { getCategories, getComingMerchants, getFreeSpots, getVecinos } from "@/lib/catalog";

const STEPS = [
  ["Ves quién está abierto", "Con el menú, los precios y lo que sale el envío."],
  ["Armás el pedido", "Sin mensajes ni esperar que te contesten."],
  ["Pagás desde el celular", "O en efectivo, si el comercio lo acepta."],
  ["Lo seguís hasta tu puerta", "Sabés cuánto falta sin preguntar."],
];

/** Inicio antes de abrir (ADR 0108, boceto 1). */
export async function HomeSoon() {
  const [merchants, categories, vecinos, spots] = await Promise.all([getComingMerchants(), getCategories(), getVecinos(), getFreeSpots()]);
  const rubros = new Map((categories ?? []).map((c) => [c.id, c]));
  const coming = merchants ?? [];

  return (
    <>
      <header className="wrap header">
        <Logo />
        <nav aria-label="Principal">
          {coming.length >= 3 && <a href="#comercios">Comercios</a>}
          <a href="#repartir">Repartir</a>
          <a className="pill" href="#avisame">
            Avisame
          </a>
        </nav>
      </header>
      <main id="contenido">
        <section className="wrap soon" id="avisame">
          <div>
            <p className="badge">Abrimos pronto en Tostado</p>
            <h1>Tostado, en tu puerta</h1>
            <p className="lead">Pedí a los comercios de la ciudad desde el celular: ves quién está abierto, el menú con precios y cuánto sale el envío.</p>
            <QuickNotice label="Te avisamos el día que abramos" />
            {vecinos !== null && vecinos >= CUSTOMER_COUNT_FROM && (
              <p className="count">
                <strong>{vecinos} vecinos</strong> ya se anotaron
              </p>
            )}
          </div>
          <div className="tiles" aria-hidden>
            {HERO_ART.map((src) => (
              <span key={src.src}>
                <Image src={src} alt="" loading="eager" sizes="180px" />
              </span>
            ))}
          </div>
        </section>

        {coming.length >= 3 && (
          <section className="wrap section" id="comercios">
            <div className="head">
              <div>
                <h2>Comercios que se suman</h2>
                <p className="meta">Ya cargaron su menú y van a estar el día que abramos.</p>
              </div>
              <p>
                <strong>{coming.length} comercios</strong>
              </p>
            </div>
            <ul className="coming">
              {coming.map((m) => {
                const rubro = rubros.get(m.categoryId);
                return (
                  <li key={m.slug}>
                    <span className="thumb">
                      <Photo url={m.logoUrl} rubro={rubro?.slug} />
                    </span>
                    <span className="row-text">
                      <strong>{m.displayName}</strong>
                      {rubro && <span className="meta">{rubro.name}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="band">
          <div className="wrap section">
            <h2>Así va a ser un pedido</h2>
            <ol className="cards">
              {STEPS.map(([title, body], i) => (
                <li key={title}>
                  <span aria-hidden>{i + 1}</span>
                  <strong>{title}</strong>
                  <p>{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="wrap section pair">
          <div className="card dark">
            <h2>¿Tenés un comercio?</h2>
            <p>Los primeros {FREE_MERCHANT_SPOTS} comercios no pagan la cuota por 3 meses.</p>
            {spots !== null && spots > 0 && <p className="spots-left">{spots === 1 ? "Queda 1 lugar" : `Quedan ${spots} lugares`}</p>}
            <Link className="button" href="/encuesta/comercios">
              Contanos de tu comercio
            </Link>
          </div>
          <div className="card" id="repartir">
            <h2>¿Querés repartir?</h2>
            <p>En moto o en bici, en los horarios que elijas.</p>
            <Link className="button quiet" href="/repartidores">
              Anotarme para repartir
            </Link>
            <p className="small">
              ¿Pedís seguido? <Link href="/encuesta/clientes">Contanos cómo pedís hoy</Link>, son dos minutos.
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
