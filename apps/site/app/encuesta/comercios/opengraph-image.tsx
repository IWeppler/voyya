import { OG_SIZE, surveyImage } from "@/lib/og";

export const alt = "Voyya para comercios de Tostado: contanos de tu comercio en dos minutos.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return surveyImage({
    title: "Contanos de tu comercio",
    text: "Calculá cuánto dejás de vender por mes. Son dos minutos.",
    illustrations: ["almacen", "panaderia", "pasteleria", "cafeteria", "heladeria"],
  });
}
