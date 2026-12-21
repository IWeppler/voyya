import { OG_SIZE, surveyImage } from "@/lib/og";

export const alt = "Voyya: ¿cómo pedís en Tostado? Contestá en dos minutos.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return surveyImage({
    title: "¿Cómo pedís en Tostado?",
    text: "Ayudanos a armar Voyya. Son dos minutos.",
    illustrations: ["comida-hamburguesa", "heladeria", "panaderia", "cafeteria", "bebidas-vaso"],
  });
}
