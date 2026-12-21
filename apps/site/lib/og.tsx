/* eslint-disable @next/next/no-img-element -- next/og dibuja con <img>; next/image no existe ahí. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";
import sharp from "sharp";

import { API_URL } from "./config";

/**
 * Las imágenes que se ven al compartir un link de la encuesta (ADR 0107). Mismo estilo que la del inicio: blanco, tinta
 * petróleo, la flecha del logo y las ilustraciones abajo. Se generan al compilar.
 */
export const OG_SIZE = { width: 1200, height: 630 };

const dir = join(process.cwd(), "assets/og");
const asset = (name: string) => readFile(join(dir, name));
const dataUrl = async (name: string, type: string) => `data:${type};base64,${(await asset(name)).toString("base64")}`;

const PETROL = "#003c3b";
const PETROL_SOFT = "#4b6664";

export async function surveyImage({ title, text, illustrations }: { title: string; text: string; illustrations: string[] }) {
  const [display, body, arrow, ...pictures] = await Promise.all([
    asset("bricolage-700.woff"),
    asset("hanken-400.woff"),
    dataUrl("voyya-flecha.svg", "image/svg+xml"),
    ...illustrations.map((name) => dataUrl(`${name}.png`, "image/png")),
  ]);
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "48px 56px", background: "#ffffff", color: PETROL }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: "Bricolage", fontSize: 34 }}>
          <img src={arrow} width={36} height={37} alt="" />
          Voyya
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 64, gap: 18 }}>
          <div style={{ fontFamily: "Bricolage", fontSize: 84, lineHeight: 1.02, letterSpacing: "-0.03em", maxWidth: 1000 }}>{title}</div>
          <div style={{ fontFamily: "Hanken", fontSize: 36, color: PETROL_SOFT }}>{text}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "flex-end", gap: 36, marginTop: "auto" }}>
          {pictures.map((src, i) => (
            <img key={i} src={src} width={170} height={160} alt="" style={{ objectFit: "contain" }} />
          ))}
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Bricolage", data: display, weight: 700, style: "normal" },
        { name: "Hanken", data: body, weight: 400, style: "normal" },
      ],
    },
  );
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
