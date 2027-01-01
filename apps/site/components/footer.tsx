import Link from "next/link";

import { PRIVACY_URL, TERMS_URL } from "@/lib/config";
import { getSiteInfo } from "@/lib/site-info";

export async function Footer() {
  const { contactEmail, contactPhone } = await getSiteInfo();
  return (
    <footer className="wrap footer">
      <p>Voyya, Tostado, Santa Fe</p>
      <ul>
        <li>
          <Link href="/encuesta/comercios">Sumá tu comercio</Link>
        </li>
        <li>
          <Link href="/repartidores">Quiero repartir</Link>
        </li>
        {contactEmail && (
          <li>
            <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
          </li>
        )}
        {contactPhone && (
          <li>
            <a href={`tel:${contactPhone.replace(/[^+0-9]/g, "")}`}>{contactPhone}</a>
          </li>
        )}
        <li>
          <a href={TERMS_URL}>Términos de uso</a>
        </li>
        <li>
          <a href={PRIVACY_URL}>Política de privacidad</a>
        </li>
      </ul>
    </footer>
  );
}
