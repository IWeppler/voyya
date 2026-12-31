"use client";

import {
  discountLabel,
  type DiscountType,
  evaluatePromotion,
  formatARS,
  formatARSWhole,
  MAX_PERCENT_OFF,
  normalizeCouponCode,
  NXM_MAX_BUY,
  offerConditions,
  offerScope,
  type PromotionRule,
} from "@pedilo/domain";
import { type FormState, initialFormState, minorToPesosInput, parsePesosToMinor } from "@pedilo/web-utils";
import { BadgePercent, Banknote, Gift, Truck } from "reicon-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { posthog } from "@/lib/posthog";
import { type ComponentProps, type ReactNode, useActionState, useState, useTransition } from "react";

import { choiceCard } from "@/components/ad-subject-picker";
import { DateTimePicker } from "@/components/date-time-picker";
import { FormField, fieldA11y } from "@/components/form-field";
import { type PickerProduct, ProductPicker } from "@/components/product-picker";
import { OfferPreview } from "@/components/promotion-image-card";
import { SubmitButton } from "@/components/submit-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { isoToLocalInput, localInputToIso } from "@/lib/datetime";
import { cn } from "@/lib/utils";

export interface PromotionValues {
  kind: "OFFER" | "COUPON";
  code: string | null;
  title: string;
  discountType: DiscountType;
  value: number;
  payQuantity: number | null;
  productIds: string[] | null;
  minSubtotalMinor: number;
  maxDiscountMinor: number | null;
  startsAt: string;
  endsAt: string | null;
  maxRedemptions: number | null;
  perCustomerLimit: number | null;
  active: boolean;
}

/** El máximo de productos por promoción que acepta la API. */
const MAX_PRODUCTS = 200;
const DAY_MS = 24 * 60 * 60 * 1000;

const TYPES = [
  { type: "PERCENT", icon: BadgePercent, label: "Porcentaje", example: "20% off" },
  { type: "FIXED", icon: Banknote, label: "Monto fijo", example: "$ 2.000 off" },
  { type: "NXM", icon: Gift, label: "2x1, 3x2…", example: "Llevan más, pagan menos" },
  { type: "FREE_DELIVERY", icon: Truck, label: "Envío gratis", example: "El envío lo pagás vos" },
] as const;
const PERCENTS = [10, 15, 20, 30, 50];
const AMOUNTS = [100_000, 200_000, 300_000, 500_000];
const COMBOS = [
  [2, 1],
  [3, 2],
  [4, 3],
] as const;
const ENDS = [7, 15, 30];

/** Next conserva las pantallas visitadas con lo que tenían escrito: cada visita arranca de cero. */
export function PromotionForm(props: ComponentProps<typeof Form>) {
  const { bfcacheId } = useRouter();
  return <Form key={bfcacheId} {...props} />;
}

const whenFormat = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const whenOf = (local: string) => whenFormat.format(new Date(localInputToIso(local)!));
const digits = (s: string) => s.replace(/\D/g, "");

/**
 * Oferta automática o cupón con código (ADR 0030), con la vista previa y un ejemplo en plata al lado
 * (ADR 0132). Lo paga el comercio. Todo vive en el estado y los nombres de los campos son los que
 * lee `savePromotion`: los que no son un campo de texto viajan ocultos.
 */
function Form({
  action,
  kind,
  promotion,
  products,
  merchantName,
  merchantImageUrl,
  cancelHref,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  kind: "OFFER" | "COUPON";
  promotion?: PromotionValues & { image?: { url: string } | null };
  products: PickerProduct[];
  merchantName: string;
  merchantImageUrl: string | null;
  cancelHref: string;
}) {
  const router = useRouter();
  const [leaving, startLeaving] = useTransition();
  const [state, formAction] = useActionState(async (prev: FormState, formData: FormData) => {
    // Ya se guardó y está volviendo a la lista: otro toque no la crea dos veces.
    if (leaving) return prev;
    const result = await action(prev, formData);
    if (result.saved) {
      posthog.capture("promotion_saved", {
        operation: promotion ? "updated" : "created",
        promotion_kind: kind.toLowerCase(),
        discount_type: String(formData.get("discountType")).toLowerCase(),
        scope: String(formData.get("scope")).toLowerCase(),
        active: formData.has("active"),
      });
      startLeaving(() => router.push(cancelHref));
    }
    return result;
  }, initialFormState);
  const err = state.fieldErrors ?? {};
  const coupon = kind === "COUPON";
  const noun = coupon ? "cupón" : "oferta";
  const p = promotion;

  // Descuento
  const [type, setType] = useState<DiscountType>(p?.discountType ?? "PERCENT");
  const [percent, setPercent] = useState(p?.discountType === "PERCENT" ? String(p.value) : "20");
  const [maxDiscount, setMaxDiscount] = useState(p?.maxDiscountMinor ? minorToPesosInput(p.maxDiscountMinor) : "");
  const [amount, setAmount] = useState(p?.discountType === "FIXED" ? minorToPesosInput(p.value) : "");
  const [buy, setBuy] = useState(p?.discountType === "NXM" ? String(p.value) : "2");
  const [pay, setPay] = useState(p?.payQuantity ? String(p.payQuantity) : "1");
  const [minSubtotal, setMinSubtotal] = useState(p?.minSubtotalMinor ? minorToPesosInput(p.minSubtotalMinor) : "");
  // Productos
  const [scope, setScope] = useState<"ALL" | "PRODUCTS">(p?.productIds ? "PRODUCTS" : "ALL");
  const [picked, setPicked] = useState<Set<string>>(() => new Set(p?.productIds ?? []));
  // Fechas
  const [now] = useState(() => Date.now());
  const started = p !== undefined && new Date(p.startsAt).getTime() <= now;
  const [later, setLater] = useState(p !== undefined && !started);
  const [startsAt, setStartsAt] = useState(() => (p && !started ? isoToLocalInput(p.startsAt) : `${isoToLocalInput(new Date(now + DAY_MS).toISOString()).slice(0, 10)}T10:00`));
  const [ends, setEnds] = useState(Boolean(p?.endsAt));
  const inDays = (days: number) => `${isoToLocalInput(new Date((later ? new Date(localInputToIso(startsAt)!).getTime() : now) + days * DAY_MS).toISOString()).slice(0, 10)}T23:59`;
  const [endsAt, setEndsAt] = useState(() => (p?.endsAt ? isoToLocalInput(p.endsAt) : inDays(7)));
  // Límites
  const [maxRedemptions, setMaxRedemptions] = useState(p?.maxRedemptions != null ? String(p.maxRedemptions) : "");
  const [perCustomer, setPerCustomer] = useState(p ? (p.perCustomerLimit != null ? String(p.perCustomerLimit) : "") : coupon ? "1" : "");
  // Nombre: se propone solo hasta que lo escriben.
  const [typedTitle, setTypedTitle] = useState<string | null>(p?.title ?? null);
  const [code, setCode] = useState(p?.code ?? "");
  const [active, setActive] = useState(p?.active ?? true);

  const freeDelivery = type === "FREE_DELIVERY";
  const money = (s: string) => parsePesosToMinor(s) || 0;
  const byProduct = !freeDelivery && scope === "PRODUCTS";
  const chosen = byProduct ? products.filter((x) => picked.has(x.id)) : [];
  const rule: PromotionRule = {
    discountType: type,
    value: type === "PERCENT" ? Number(percent) || 0 : type === "FIXED" ? money(amount) : type === "NXM" ? Number(buy) || 0 : 0,
    payQuantity: type === "NXM" ? Number(pay) || 0 : null,
    productIds: byProduct ? chosen.map((x) => x.id) : null,
    minSubtotalMinor: money(minSubtotal),
    maxDiscountMinor: type === "PERCENT" ? money(maxDiscount) || null : null,
  };
  const ready = freeDelivery || (type === "NXM" ? rule.value >= 2 && rule.payQuantity! >= 1 && rule.payQuantity! < rule.value : rule.value > 0);
  const label = ready ? discountLabel(rule) : "Tu descuento";
  const productNames = byProduct ? chosen.map((x) => x.name) : null;
  const conditions = freeDelivery ? offerConditions({ minSubtotalMinor: rule.minSubtotalMinor }).replace("En todo el menú", "En todos los pedidos con envío") : offerConditions({ ...rule, productNames });
  const suggested = ready ? `${label}${freeDelivery ? "" : ` ${offerScope(productNames).replace(/^E/, "e")}`}`.slice(0, 60) : "";
  const title = typedTitle ?? suggested;
  // Un monto fijo sin un mínimo mayor deja gratis los pedidos chicos: se avisa mientras lo carga (ADR 0128).
  const givesAway = type === "FIXED" && rule.value > 0 && rule.minSubtotalMinor <= rule.value;
  const [moreOpen] = useState(Boolean(p && (p.maxRedemptions !== null || p.perCustomerLimit !== (coupon ? 1 : null))));

  return (
    <form action={formAction} className="grid max-w-6xl items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="discountType" value={type} />
      <input type="hidden" name="scope" value={scope} />
      {chosen.map((x) => (
        <input key={x.id} type="hidden" name="productIds" value={x.id} />
      ))}
      <input type="hidden" name="startsAt" value={later ? startsAt : started ? isoToLocalInput(p!.startsAt) : ""} />
      <input type="hidden" name="endsAt" value={ends ? endsAt : ""} />
      {active && <input type="hidden" name="active" value="on" />}

      <div className="grid min-w-0 gap-10">
        {state.message && (
          <Alert variant="destructive">
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        )}

        {p && (
          <label className="flex items-center justify-between gap-4 rounded-xl border px-4 py-3">
            <span className="grid gap-0.5">
              <span className="font-medium">{active ? "Activa" : "Pausada"}</span>
              <span className="text-sm text-muted-foreground">{active ? "Se aplica a los pedidos entre sus fechas." : "No se aplica ni aparece en la app hasta que la actives."}</span>
            </span>
            <Switch checked={active} onCheckedChange={setActive} aria-label="Activa" />
          </label>
        )}

        {coupon && (
          <Section title="El código" hint="Lo escribe el cliente al pedir. Corto y fácil de recordar.">
            <FormField id="code" label="Código" error={err.code} hint="De 3 a 20 letras o números.">
              <Input
                {...fieldA11y("code", err.code, true)}
                value={code}
                onChange={(e) => setCode(normalizeCouponCode(e.target.value))}
                required
                minLength={3}
                maxLength={20}
                placeholder="BIENVENIDA"
                autoCapitalize="characters"
                autoComplete="off"
                className="h-11 max-w-72 font-semibold tracking-wider uppercase placeholder:font-normal"
              />
            </FormField>
          </Section>
        )}

        <Section title="¿Qué descuento das?">
          <div role="group" aria-label="Tipo de descuento" className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {TYPES.map(({ type: id, icon: Icon, label: name, example }) => (
              <button key={id} type="button" aria-pressed={type === id} onClick={() => setType(id)} className={cn(choiceCard(type === id), "grid content-start gap-2")}>
                <Icon className={cn("size-5", type === id ? "text-primary" : "text-muted-foreground")} aria-hidden />
                <span className="grid gap-0.5">
                  <span className="font-medium">{name}</span>
                  <span className="text-xs text-pretty text-muted-foreground">{example}</span>
                </span>
              </button>
            ))}
          </div>

          {type === "PERCENT" && (
            <>
              <Chips label="Porcentajes frecuentes" options={PERCENTS.map((n) => ({ key: String(n), text: `${n}%`, on: percent === String(n), pick: () => setPercent(String(n)) }))} />
              <Pair>
                <FormField id="percent" label="Porcentaje" error={err.percent ?? err.value} hint={`Del 1 al ${MAX_PERCENT_OFF}.`}>
                  <Adorned after="%">
                    <Input {...fieldA11y("percent", err.percent ?? err.value, true)} inputMode="numeric" value={percent} onChange={(e) => setPercent(digits(e.target.value).slice(0, 2))} className="pr-8 tabular-nums" />
                  </Adorned>
                </FormField>
                <MoneyField id="maxDiscount" label="Tope del descuento" optional error={err.maxDiscount} hint="Lo máximo que descuenta por pedido." value={maxDiscount} onChange={setMaxDiscount} />
              </Pair>
            </>
          )}
          {type === "FIXED" && (
            <>
              <Chips label="Montos frecuentes" options={AMOUNTS.map((n) => ({ key: String(n), text: formatARSWhole(n), on: money(amount) === n, pick: () => setAmount(minorToPesosInput(n)) }))} />
              <Pair>
                <MoneyField id="amount" label="Cuánto descuenta" error={err.amount ?? err.value} hint="Se descuenta una vez por pedido." value={amount} onChange={setAmount} />
                <MinField error={err.minSubtotal ?? err.minSubtotalMinor} value={minSubtotal} onChange={setMinSubtotal} />
              </Pair>
            </>
          )}
          {type === "NXM" && (
            <>
              <Chips
                label="Combinaciones frecuentes"
                options={COMBOS.map(([b, m]) => ({
                  key: `${b}x${m}`,
                  text: `${b}x${m}`,
                  on: buy === String(b) && pay === String(m),
                  pick: () => {
                    setBuy(String(b));
                    setPay(String(m));
                  },
                }))}
              />
              <Pair>
                <FormField id="buyQuantity" label="Lleva" error={err.buyQuantity ?? err.value} hint={`Entre 2 y ${NXM_MAX_BUY} unidades.`}>
                  <Input {...fieldA11y("buyQuantity", err.buyQuantity ?? err.value, true)} inputMode="numeric" value={buy} onChange={(e) => setBuy(digits(e.target.value).slice(0, 2))} className="tabular-nums" />
                </FormField>
                <FormField id="payQuantity" label="Paga" error={err.payQuantity} hint="Menos de las que lleva.">
                  <Input {...fieldA11y("payQuantity", err.payQuantity, true)} inputMode="numeric" value={pay} onChange={(e) => setPay(digits(e.target.value).slice(0, 1))} className="tabular-nums" />
                </FormField>
              </Pair>
              <p className="text-sm text-pretty text-muted-foreground">Se pueden mezclar productos (por ejemplo, empanadas de distintos gustos). Sale gratis el más barato de cada grupo.</p>
            </>
          )}
          {type !== "FIXED" && (
            <Pair>
              <MinField error={err.minSubtotal ?? err.minSubtotalMinor} value={minSubtotal} onChange={setMinSubtotal} />
            </Pair>
          )}
          {givesAway && (
            <Alert role="status">
              <AlertDescription>
                Así, un pedido de hasta {formatARSWhole(rule.value)} sale gratis. Si no es lo que querés, poné un pedido mínimo más alto que el descuento.
              </AlertDescription>
            </Alert>
          )}
        </Section>

        {!freeDelivery && (
          <Section title="¿En qué productos?">
            <div role="group" aria-label="Productos alcanzados" className="grid gap-2 sm:grid-cols-2">
              <Choice on={scope === "ALL"} onClick={() => setScope("ALL")} title="Todo el menú" text="Vale para cualquier producto." />
              <Choice on={scope === "PRODUCTS"} onClick={() => setScope("PRODUCTS")} title="Los que elija" text="Para mover algunos productos en particular." />
            </div>
            {byProduct && <ProductPicker products={products} value={picked} onChange={setPicked} max={MAX_PRODUCTS} />}
            {err.productIds && (
              <p role="alert" className="text-sm text-destructive">
                {err.productIds}
              </p>
            )}
          </Section>
        )}

        <Section title="¿Cuándo?">
          <div className="grid gap-3">
            <Label>Empieza</Label>
            {started ? (
              <p className="text-sm text-muted-foreground">Empezó el {whenFormat.format(new Date(p!.startsAt))}.</p>
            ) : (
              <>
                <Toggle label="Cuándo empieza" options={[["Ahora", !later, () => setLater(false)], ["Otro día", later, () => setLater(true)]]} />
                {later && <DateTimePicker id="startsAt" value={startsAt} onChange={setStartsAt} min={isoToLocalInput(new Date(now).toISOString())} aria-invalid={err.startsAt ? true : undefined} />}
              </>
            )}
            <FieldError>{err.startsAt}</FieldError>
          </div>
          <div className="grid gap-3">
            <Label>Termina</Label>
            <Toggle label="Cuándo termina" options={[["Cuando yo la pause", !ends, () => setEnds(false)], ["En una fecha", ends, () => setEnds(true)]]} />
            {ends ? (
              <>
                <DateTimePicker id="endsAt" value={endsAt} onChange={setEndsAt} min={later ? startsAt : isoToLocalInput(new Date(now).toISOString())} aria-invalid={err.endsAt ? true : undefined} />
                <Chips label="Duraciones frecuentes" options={ENDS.map((d) => ({ key: String(d), text: `${d} días`, on: endsAt === inDays(d), pick: () => setEndsAt(inDays(d)) }))} />
              </>
            ) : (
              <p className="text-sm text-pretty text-muted-foreground">Sigue activa sin fecha de fin. La pausás y la volvés a activar cuando quieras desde la lista de promociones.</p>
            )}
            <FieldError>{err.endsAt}</FieldError>
          </div>
        </Section>

        <Section title="Nombre">
          <FormField id="title" label={coupon ? "Cómo se llama" : "Nombre que ve el cliente"} error={err.title} hint="Lo proponemos nosotros; cambialo si querés algo tuyo, como «Martes de empanadas».">
            <Input {...fieldA11y("title", err.title, true)} value={title} onChange={(e) => setTypedTitle(e.target.value)} required minLength={3} maxLength={60} />
          </FormField>
        </Section>

        <details open={moreOpen || Boolean(err.maxRedemptions ?? err.perCustomerLimit)} className="group rounded-xl border">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
            <span className="grid gap-0.5">
              <span className="font-medium">Límites de uso</span>
              <span className="text-sm text-muted-foreground">
                {[maxRedemptions ? `${maxRedemptions} pedidos en total` : "Sin límite de pedidos", perCustomer ? `${perCustomer} por cliente` : "sin límite por cliente"].join(" · ")}
              </span>
            </span>
            <span className="text-sm font-medium text-primary group-open:hidden">Cambiar</span>
          </summary>
          <div className="border-t p-4">
            <Pair>
              <FormField id="maxRedemptions" label={<Optional>Pedidos en total</Optional>} error={err.maxRedemptions} hint="Al llegar, deja de aplicarse. Vacío: sin límite.">
                <Input {...fieldA11y("maxRedemptions", err.maxRedemptions, true)} inputMode="numeric" value={maxRedemptions} onChange={(e) => setMaxRedemptions(digits(e.target.value).slice(0, 7))} className="tabular-nums" />
              </FormField>
              <FormField id="perCustomerLimit" label={<Optional>Usos por cliente</Optional>} error={err.perCustomerLimit} hint={coupon ? "Lo normal es 1. Vacío: sin límite." : "Vacío: sin límite."}>
                <Input {...fieldA11y("perCustomerLimit", err.perCustomerLimit, true)} inputMode="numeric" value={perCustomer} onChange={(e) => setPerCustomer(digits(e.target.value).slice(0, 3))} className="tabular-nums" />
              </FormField>
            </Pair>
          </div>
        </details>
      </div>

      <aside aria-label="Vista previa" className="grid gap-4 lg:sticky lg:top-[calc(5rem+var(--strip,0px))] lg:row-span-2">
        {coupon ? (
          <CouponPreview code={code || "TUCODIGO"} label={label} conditions={conditions} merchantName={merchantName} />
        ) : (
          <OfferPreview
            imageUrl={p?.image?.url ?? merchantImageUrl}
            focus={null}
            label={label}
            conditions={conditions}
            merchantName={merchantName}
            guide={false}
            caption="Así queda en la app. Después de crearla le podés poner tu propia imagen."
          />
        )}
        <Example rule={rule} ready={ready} products={byProduct ? chosen : products} />
      </aside>

      <div className="grid gap-4 border-t pt-6">
        <p className="text-sm text-pretty" suppressHydrationWarning>
          <span className="font-medium">{label}</span>
          {": "}
          {later ? `empieza el ${whenOf(startsAt)}` : started ? "ya empezó" : "empieza apenas la publiques"}
          {ends ? ` y termina el ${whenOf(endsAt)}.` : " y sigue hasta que la pauses."}
        </p>
        <div className="flex flex-wrap gap-2">
          <SubmitButton size="lg" pendingText={p ? "Guardando…" : "Publicando…"}>
            {p ? "Guardar cambios" : `Publicar ${noun}`}
          </SubmitButton>
          <Link href={cancelHref} className={buttonVariants({ variant: "ghost", size: "lg" })}>
            Cancelar
          </Link>
        </div>
      </div>
    </form>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-5">
      <div className="grid gap-1">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

const Label = ({ children }: { children: ReactNode }) => <span className="text-sm font-medium">{children}</span>;
const FieldError = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

/** Dos campos parejos: etiqueta, campo y ayuda en la misma línea aunque uno sea opcional. */
const Pair = ({ children }: { children: ReactNode }) => <div className="grid max-w-xl items-start gap-4 sm:grid-cols-2">{children}</div>;

const Optional = ({ children }: { children: ReactNode }) => (
  <span>
    {children} <span className="font-normal text-muted-foreground">(opcional)</span>
  </span>
);

function Adorned({ before, after, children }: { before?: string; after?: string; children: ReactNode }) {
  return (
    <div className="relative">
      {before && <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">{before}</span>}
      {children}
      {after && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">{after}</span>}
    </div>
  );
}

function MoneyField({ id, label, optional, error, hint, value, onChange }: { id: string; label: string; optional?: boolean; error?: string | undefined; hint: string; value: string; onChange: (v: string) => void }) {
  return (
    <FormField id={id} label={optional ? <Optional>{label}</Optional> : label} error={error} hint={hint}>
      <Adorned before="$">
        <Input {...fieldA11y(id, error, true)} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className="pl-7 tabular-nums" />
      </Adorned>
    </FormField>
  );
}

const MinField = (props: { error: string | undefined; value: string; onChange: (v: string) => void }) => (
  <MoneyField id="minSubtotal" label="Pedido mínimo" optional hint="En productos, sin contar el envío." {...props} />
);

function Choice({ on, onClick, title, text }: { on: boolean; onClick: () => void; title: string; text: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn(choiceCard(on), "grid content-start gap-0.5")}>
      <span className="font-medium">{title}</span>
      <span className="text-sm text-pretty text-muted-foreground">{text}</span>
    </button>
  );
}

function Toggle({ label, options }: { label: string; options: Array<[text: string, on: boolean, pick: () => void]> }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit flex-wrap gap-1 rounded-lg bg-muted p-1">
      {options.map(([text, on, pick]) => (
        <button
          key={text}
          type="button"
          aria-pressed={on}
          onClick={pick}
          className={cn(
            "h-8 rounded-md px-3 text-sm font-medium transition-colors duration-150 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:h-10",
            on ? "bg-background shadow-sm" : "text-muted-foreground [@media(hover:hover)]:hover:text-foreground",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function Chips({ label, options }: { label: string; options: Array<{ key: string; text: string; on: boolean; pick: () => void }> }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <Button key={o.key} type="button" size="sm" variant="outline" aria-pressed={o.on} onClick={o.pick} className={cn("rounded-full tabular-nums", o.on && "border-primary bg-primary/5 ring-1 ring-primary")}>
          {o.text}
        </Button>
      ))}
    </div>
  );
}

function CouponPreview({ code, label, conditions, merchantName }: { code: string; label: string; conditions: string; merchantName: string }) {
  return (
    <figure className="grid gap-2">
      <div className="grid gap-3 rounded-2xl border border-dashed border-primary/50 bg-primary/5 p-5">
        <div className="grid gap-0.5">
          <p className="truncate text-sm font-medium text-muted-foreground">{merchantName}</p>
          <p className="font-heading text-[26px] leading-tight font-extrabold tracking-tight">{label}</p>
          <p className="text-sm text-pretty">{conditions}</p>
        </div>
        <p className="w-fit max-w-full truncate rounded-lg bg-background px-3 py-2 font-semibold tracking-wider ring-1 ring-foreground/10">{code}</p>
      </div>
      <figcaption className="text-center text-xs text-pretty text-muted-foreground">Los cupones no se muestran en la app: compartí el código por WhatsApp, Instagram o en el local.</figcaption>
    </figure>
  );
}

/** Cuánto paga el cliente y cuánto pone el comercio en un pedido con uno de sus productos, con la misma cuenta que hace la app. */
function Example({ rule, ready, products }: { rule: PromotionRule; ready: boolean; products: PickerProduct[] }) {
  // Con foto primero: suele ser un plato y no una bebida suelta.
  const priced = products.filter((x) => x.priceMinor > 0);
  const product = priced.find((x) => x.imageUrl) ?? priced[0];
  if (!ready || !product) return null;
  if (rule.discountType === "FREE_DELIVERY") {
    return <p className="rounded-xl bg-muted px-4 py-3 text-sm text-pretty">El cliente no paga el envío; lo ponés vos. En los pedidos para retirar no cambia nada.</p>;
  }
  const quantity = Math.max(rule.discountType === "NXM" ? rule.value : 1, Math.ceil(rule.minSubtotalMinor / product.priceMinor));
  // Llegar al mínimo con un solo producto barato daría un ejemplo ridículo.
  if (quantity > 12) return null;
  const totalMinor = product.priceMinor * quantity;
  const result = evaluatePromotion(rule, [{ productId: product.id, totalMinor, quantity }]);
  if (!result.ok) return null;
  return (
    <div className="grid gap-3 rounded-xl bg-muted px-4 py-3 text-sm">
      <p className="font-medium">Por ejemplo</p>
      <dl className="grid gap-1.5 tabular-nums">
        <Line label={`${quantity} × ${product.name}`} value={formatARS(totalMinor)} />
        <Line label="Descuento, lo ponés vos" value={`− ${formatARS(result.discountMinor)}`} />
        <div className="mt-1 border-t border-foreground/10 pt-2 font-semibold">
          <Line label="El cliente paga" value={formatARS(totalMinor - result.discountMinor)} strong />
        </div>
      </dl>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={cn("min-w-0 truncate", !strong && "text-muted-foreground")}>{label}</dt>
      <dd className="shrink-0">{value}</dd>
    </div>
  );
}
