import { Redirect, useLocalSearchParams } from "expo-router";

/** Links `voyya.ar/tostado/{comercio}` (ADR 0139) en la web. En la app instalada los resuelve `+native-intent`. */
export default function TostadoLink() {
  const { path } = useLocalSearchParams<{ path: string[] }>();
  const slug = path?.[0];
  if (!slug || slug === "rubro") return <Redirect href="/" />;
  return <Redirect href={{ pathname: "/merchant/[slug]", params: { slug } }} />;
}
