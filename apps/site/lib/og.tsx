/* eslint-disable @next/next/no-img-element -- next/og dibuja con <img>; next/image no existe ahí. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";
import sharp from "sharp";

import { API_URL } from "./config";

/** Las imágenes que se ven al compartir un link (ADR 0107 y 0108). Se generan al compilar. */
export const OG_SIZE = { width: 1200, height: 630 };

const dir = join(process.cwd(), "assets/og");
const asset = (name: string) => readFile(join(dir, name));
const dataUrl = async (name: string, type: string) => `data:${type};base64,${(await asset(name)).toString("base64")}`;

const PETROL = "#003c3b";
const PETROL_SOFT = "#4b6664";

export const HOME_ALT = "Voyya: Tostado, a un pedido. Un repartidor entrega una bolsa de compras en la puerta de una casa.";

/** La encuesta y sus cuestionarios se comparten con la misma imagen que el inicio. */
export async function homeImage() {
  const png = await readFile(join(process.cwd(), "app/opengraph-image.png"));
  return new Response(new Uint8Array(png), { headers: { "content-type": "image/png" } });
}

/** next/og no lee `.webp`: la foto del comercio se pasa a PNG. Sin foto (o si falla) va una ilustración. */
async function photoData(url: string | null): Promise<string> {
  if (url) {
    try {
      const res = await fetch(url.startsWith("/") ? `${API_URL}${url}` : url);
      if (res.ok) {
        const png = await sharp(Buffer.from(await res.arrayBuffer()))
          .resize(520, 630, { fit: "cover" })
          .png()
          .toBuffer();
        return `data:image/png;base64,${png.toString("base64")}`;
      }
    } catch {
      // Sin foto: la vista previa sale igual.
    }
  }
  return dataUrl("comida-hamburguesa.png", "image/png");
}

/** La vista previa del link de un comercio (ADR 0108). */
export async function merchantImage({ name, rubro, photoUrl }: { name: string; rubro: string; photoUrl: string | null }) {
  const [display, body, arrow, photo] = await Promise.all([
    asset("bricolage-700.woff"),
    asset("hanken-400.woff"),
    dataUrl("voyya-flecha.svg", "image/svg+xml"),
    photoData(photoUrl),
  ]);
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#ffffff", color: PETROL }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 680, padding: "48px 56px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: "Bricolage", fontSize: 34 }}>
            <img src={arrow} width={36} height={37} alt="" />
            Voyya
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ fontFamily: "Bricolage", fontSize: 68, lineHeight: 1.04, letterSpacing: "-0.03em" }}>{name}</div>
            <div style={{ fontFamily: "Hanken", fontSize: 32, color: PETROL_SOFT }}>{rubro}</div>
          </div>
          <div style={{ fontFamily: "Hanken", fontSize: 30 }}>Menú y precios en Tostado</div>
        </div>
        <img src={photo} width={520} height={630} alt="" style={{ objectFit: photoUrl ? "cover" : "contain" }} />
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Bricolage", data: display, weight: 700, style: "normal" }, { name: "Hanken", data: body, weight: 400, style: "normal" }] },
  );
}
