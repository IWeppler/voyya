import { Image } from "expo-image";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppleLogo, GooglePlayLogo, SocialLogo } from "@/components/brand-logos";
import { Icon, type IconName } from "@/components/icon";
import { Text } from "@/components/text";
import { CITY } from "@/lib/city";
import { androidAppUrl, iosAppUrl, privacyPageUrl, SITE_URL, socialLinks, SUPPORT_EMAIL, termsUrl } from "@/lib/config";
import { useDesktop } from "@/lib/screen-width";
import { font, radius, space, useTheme } from "@/lib/theme";

/** Enlaces de verdad, para poder abrirlos en otra pestaña o copiarlos. */
const link = (url: string) => ({ accessibilityRole: "link" as const, href: url, ...(url.startsWith("http") && { hrefAttrs: { target: "_blank", rel: "noreferrer" } }) });

/**
 * Pie de la web (ADR 0137): una tarjeta redondeada dentro del contenido, al lado de la columna fija.
 * Las redes aparecen solas al cargarlas; una tienda sin app todavía dice «Muy pronto» y no se toca.
 */
export function WebFooter() {
  const t = useTheme();
  const desktop = useDesktop();
  const ink = { color: t.brandDeepText };
  return (
    <View style={styles.wrap}>
      <View role="contentinfo" style={[styles.card, { backgroundColor: t.brandDeep }]}>
        <View style={[styles.ctas, desktop && styles.row]}>
          <Cta icon="store" title="¿Tenés un comercio?" text="Vendé en Voyya y recibí pedidos de toda la ciudad." action="Sumar mi comercio" url={`${SITE_URL}/comercios`} />
          <Cta icon="delivery" title="¿Querés repartir?" text="Hacé entregas en Tostado con tu moto o tu bici." action="Quiero repartir" url={`${SITE_URL}/repartidores`} />
        </View>

        <View style={[styles.columns, desktop && styles.row]}>
          <View style={[styles.brandColumn, desktop && { flex: 2 }]}>
            <View style={styles.brand}>
              <Image source={require("../../assets/images/icon-small.webp")} style={styles.logo} aria-hidden />
              <Text style={[styles.name, ink]}>Voyya</Text>
            </View>
            <View style={styles.stores}>
              <Store name="Google Play" url={androidAppUrl} logo={<GooglePlayLogo size={22} />} />
              <Store name="App Store" url={iosAppUrl} logo={<AppleLogo size={22} color="#ffffff" />} />
            </View>
          </View>
          <Column title="Ayuda">
            <FooterLink label={SUPPORT_EMAIL} url={`mailto:${SUPPORT_EMAIL}`} />
          </Column>
          <Column title="Legales">
            <FooterLink label="Términos y condiciones" url={termsUrl} />
            <FooterLink label="Política de privacidad" url={privacyPageUrl} />
          </Column>
        </View>

        <View style={styles.bottom}>
          <Text style={[styles.small, ink]}>© {new Date().getFullYear()} Voyya, {CITY.name}, Santa Fe</Text>
          {socialLinks.length > 0 && (
            <View style={styles.socials}>
              {socialLinks.map((s) => (
                <Pressable key={s.id} {...link(s.url)} accessibilityLabel={`Voyya en ${s.name}`} style={({ pressed }) => [styles.social, { opacity: pressed ? 0.7 : 1 }]}>
                  <SocialLogo id={s.id} color={t.brandDeepText} />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

function Cta({ icon, title, text, action, url }: { icon: IconName; title: string; text: string; action: string; url: string }) {
  const t = useTheme();
  return (
    <View style={styles.cta}>
      <Icon name={icon} size={26} color={t.brand} />
      <Text style={[styles.ctaTitle, { color: t.brandDeepText }]}>{title}</Text>
      <Text style={[styles.text, { color: t.brandDeepText }]}>{text}</Text>
      <Pressable {...link(url)} style={({ pressed }) => [styles.ctaButton, { backgroundColor: t.brand, opacity: pressed ? 0.8 : 1 }]}>
        <Text style={styles.ctaButtonText}>{action}</Text>
      </Pressable>
    </View>
  );
}

function Store({ name, url, logo }: { name: string; url: string | null; logo: ReactNode }) {
  const body = (
    <>
      {logo}
      <View>
        <Text style={styles.storeHint}>{url ? "Bajala en" : "Muy pronto en"}</Text>
        <Text style={styles.storeName}>{name}</Text>
      </View>
    </>
  );
  if (!url) return <View style={styles.store}>{body}</View>;
  return (
    <Pressable {...link(url)} accessibilityLabel={`Bajar Voyya en ${name}`} style={({ pressed }) => [styles.store, { opacity: pressed ? 0.8 : 1 }]}>
      {body}
    </Pressable>
  );
}

function Column({ title, children }: { title: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.column}>
      <Text style={[styles.columnTitle, { color: t.brandDeepText }]}>{title}</Text>
      {children}
    </View>
  );
}

function FooterLink({ label, url }: { label: string; url: string }) {
  const t = useTheme();
  return (
    <Pressable {...link(url)} style={({ pressed }) => [styles.link, { opacity: pressed ? 0.7 : 1 }]}>
      <Text style={[styles.linkText, { color: t.brandDeepText }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Con poco contenido, queda igual al pie de la pantalla.
  wrap: { marginTop: "auto", paddingTop: space.xl * 1.5, paddingHorizontal: space.lg },
  card: { borderRadius: radius.lg, padding: space.xl, gap: space.xl },
  row: { flexDirection: "row" },
  ctas: { gap: space.md },
  cta: { flex: 1, borderRadius: radius.md, padding: space.lg, gap: 6, backgroundColor: "rgba(255,255,255,0.08)" },
  ctaTitle: { fontFamily: font.display, fontSize: 21, fontWeight: "800", letterSpacing: -0.3 },
  text: { fontSize: 14, lineHeight: 20 },
  ctaButton: { alignSelf: "flex-start", minHeight: 44, marginTop: space.sm, borderRadius: radius.pill, paddingHorizontal: space.lg, justifyContent: "center" },
  ctaButtonText: { color: "#0b2b2f", fontSize: 14, fontWeight: "700" },
  columns: { gap: space.xl },
  brandColumn: { gap: space.lg },
  brand: { flexDirection: "row", alignItems: "center", gap: space.sm },
  logo: { width: 40, height: 40, borderRadius: 11 },
  name: { fontFamily: font.display, fontSize: 28, fontWeight: "800", letterSpacing: -0.8 },
  stores: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  store: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 52, borderRadius: radius.md, paddingHorizontal: space.lg, backgroundColor: "#0b1213" },
  storeHint: { color: "#ffffff", fontSize: 11 },
  storeName: { color: "#ffffff", fontFamily: font.display, fontSize: 16, lineHeight: 19, fontWeight: "700" },
  column: { flexGrow: 1, flexShrink: 1, flexBasis: "auto", gap: 2 },
  columnTitle: { fontFamily: font.display, fontSize: 16, fontWeight: "700", marginBottom: 2 },
  link: { minHeight: 36, justifyContent: "center", alignSelf: "flex-start" },
  linkText: { fontSize: 14 },
  bottom: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: space.md, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.16)", paddingTop: space.lg },
  small: { fontSize: 13 },
  socials: { flexDirection: "row", gap: space.sm },
  social: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.1)" },
});
