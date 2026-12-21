import { OG_SIZE, surveyImage } from "@/lib/og";

export const alt = "Voyya: contanos cómo pedís o vendés en Tostado.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return surveyImage({
    title: "Contanos cómo pedís o vendés",
    text: "Unas preguntas cortas para armar Voyya en Tostado.",
    illustrations: ["comida-hamburguesa", "heladeria", "almacen", "cafeteria", "bebidas-vaso"],
  });
}
