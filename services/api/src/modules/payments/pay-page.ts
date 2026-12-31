import type { FastifyPluginAsync } from "fastify";

/**
 * Pantalla de pago (ADR 0021, etapa 2): Payment Brick de Mercado Pago, con tarjeta o con el saldo de
 * la cuenta. El Card Payment Brick no sirve: solo acepta tarjetas.
 *
 * La sirve la API en `/pay/{orderId}#t={token de seguimiento}`: el token va en el fragmento (no
 * llega a logs ni a proxies). La app la abre con expo-web-browser y, al terminar, la página vuelve
 * a `pedilo://order/{id}`. Desde la app en el navegador (ADR 0137) se abre con `web={origen}` y vuelve ahí,
 * solo a los orígenes permitidos por CORS. La public key se pide sin caché a `/v1/payments/config`; el monto lo
 * muestra el Brick pero el cobro lo calcula el servidor desde el pedido.
 */
const PAGE = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Pagar pedido · Voyya</title>
<style>
  :root { color-scheme: light; --ink: #1d1a16; --muted: #6b645a; --accent: #e4572e; --bg: #faf7f2; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--ink); }
  main { max-width: 480px; margin: 0 auto; padding: 24px 16px 48px; }
  h1 { font-size: 1.25rem; margin: 0 0 4px; }
  .muted { color: var(--muted); margin: 0 0 20px; }
  .total { font-size: 1.75rem; font-weight: 700; margin: 0 0 20px; }
  .box { background: #fff; border-radius: 14px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
  .state { text-align: center; padding: 32px 8px; }
  .state h2 { margin: 8px 0; font-size: 1.2rem; }
  .btn { display: inline-block; margin-top: 16px; padding: 12px 20px; border-radius: 10px; background: var(--accent); color: #fff; text-decoration: none; font-weight: 600; border: 0; font-size: 1rem; }
  .error { color: #b42318; }
  /* Dentro de la app: el título y el total ya están en el encabezado de la hoja. */
  .app #title, .app #subtitle, .app #total { display: none !important; }
  .app body { background: #fff; }
  .app main { padding: 8px 8px 24px; }
  .app .box { background: transparent; box-shadow: none; }
  .leave { display: block; margin-top: 20px; padding: 12px; text-align: center; color: var(--ink); }
  .web { --ink: #003d3b; --muted: #476a68; --accent: #003d3b; --bg: #ffffff; }
  .app { --accent: #151515; }
  .app.dark { color-scheme: dark; --ink: #f5f4f1; --muted: #a3a09a; --accent: #f5f4f1; }
  .app.dark body { background: #131211; }
  .app.dark .btn { color: #151515; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<main>
  <h1 id="title">Pagar pedido</h1>
  <p class="muted" id="subtitle">Pagá con tarjeta o con el saldo de tu cuenta Mercado Pago.</p>
  <p class="total" id="total" hidden></p>
  <div id="brick"></div>
  <a class="leave" id="leave" href="#" hidden>Volver al pedido sin pagar</a>
  <div class="box state" id="state" hidden>
    <h2 id="stateTitle"></h2>
    <p class="muted" id="stateText"></p>
    <a class="btn" id="back" href="#">Volver a Voyya</a>
    <button class="btn" id="retry" type="button" hidden>Probar con otra tarjeta</button>
    <button class="btn" id="reload" type="button" hidden>Reintentar</button>
  </div>
</main>
<script src="https://sdk.mercadopago.com/js/v2"></script>
<script>
(function () {
  var WEB_ORIGINS = __WEB_ORIGINS__;
  var orderId = location.pathname.split("/").filter(Boolean).pop();
  var token = new URLSearchParams(location.hash.slice(1)).get("t") || "";
  var params = new URLSearchParams(location.search);
  // La app dice qué eligió en el checkout (m=wallet|card) y en qué tema está.
  var mode = params.get("m") || "";
  var dark = params.get("theme") === "dark";
  // Abierta desde el navegador: vuelve a esa página. Se recuerda porque Mercado Pago vuelve sin web.
  var web = params.get("web") || "";
  try { web = web || sessionStorage.getItem("voyya.web") || ""; } catch (e) {}
  if (WEB_ORIGINS.indexOf(web) < 0) web = "";
  try { if (web) sessionStorage.setItem("voyya.web", web); } catch (e) {}
  if (web) document.documentElement.classList.add("web");
  var embedded = !web && (Boolean(mode) || params.get("app") === "1");
  if (embedded) document.documentElement.classList.add("app");
  if (dark) document.documentElement.classList.add("dark");
  var attemptId = params.get("attempt_id") || "";
  var returnedPaymentId = params.get("payment_id") || params.get("collection_id") || "";
  var appUrl = (web || "pedilo:/") + "/order/" + encodeURIComponent(orderId);
  var brickController = null;
  var $ = function (id) { return document.getElementById(id); };
  $("back").href = appUrl;
  if (web) { $("leave").href = appUrl; $("leave").hidden = false; }

  function show(title, text, opts) {
    opts = opts || {};
    $("state").hidden = false;
    $("stateTitle").textContent = title;
    $("stateTitle").className = opts.error ? "error" : "";
    $("stateText").textContent = text || "";
    $("retry").hidden = !opts.retry;
    $("reload").hidden = !opts.reload;
    $("brick").hidden = true;
    $("leave").hidden = true;
  }
  function loadFailed() {
    show("No pudimos abrir el pago", "Revisá tu conexión y probá de nuevo. No se cobró nada.", { error: true, reload: true });
  }
  function goBack(delayMs) { setTimeout(function () { location.href = appUrl; }, delayMs); }
  function money(minor) {
    return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(minor / 100);
  }
  function api(path, init) {
    init = init || {};
    init.headers = Object.assign({ "x-order-token": token, accept: "application/json" }, init.headers || {});
    init.cache = "no-store";
    return fetch(path, init).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) { return { ok: res.ok, body: body }; });
    });
  }
  function newKey() {
    return (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  }
  function createWalletPreference() {
    if (mode === "card") return Promise.resolve("");
    return api("/v1/public/orders/" + orderId + "/wallet-preference", {
      method: "POST",
      headers: { "idempotency-key": newKey() }
    }).then(function (response) {
      return response.ok ? response.body.preferenceId : "";
    }).catch(function () { return ""; });
  }

  function handleResult(result, allowRetry) {
    if (result.status === "APPROVED") {
      show("¡Pago aprobado!", "Le avisamos al comercio. Volvé a la app para seguir tu pedido.");
      goBack(1500);
    } else if (result.status === "PENDING") {
      show("Pago en revisión", "Mercado Pago está procesando el pago. Te avisamos en la app cuando se confirme.");
      goBack(2500);
    } else {
      show("El pago no se aprobó", "No se confirmó el pago. Volvé a Voyya para probar otra vez.", { error: true, retry: allowRetry !== false });
    }
  }

  function mountBrick(publicKey, amountMinor, preferenceId) {
    var ready = false;
    var mp = new MercadoPago(publicKey, { locale: "es-AR" });
    return mp.bricks().create("payment", "brick", {
      initialization: {
        amount: amountMinor / 100,
        ...(preferenceId && { preferenceId: preferenceId, marketplace: true })
      },
      customization: {
        // Solo el saldo de la cuenta: las cuotas sin tarjeta no van con un pedido de comida.
        // Si eligió su cuenta y Mercado Pago no la ofrece, quedan las tarjetas.
        paymentMethods: Object.assign(
          { maxInstallments: 1 },
          mode === "wallet" && preferenceId ? {} : { creditCard: "all", debitCard: "all", prepaidCard: "all" },
          preferenceId ? { mercadoPago: ["wallet_purchase"] } : {}
        ),
        visual: embedded
          ? {
              hideFormTitle: true,
              style: {
                theme: dark ? "dark" : "default",
                customVariables: {
                  baseColor: dark ? "#f5f4f1" : "#151515",
                  buttonTextColor: dark ? "#151515" : "#ffffff",
                  formBackgroundColor: dark ? "#131211" : "#ffffff",
                  formPadding: "8px"
                }
              }
            }
          : { style: { theme: "default" } }
      },
      callbacks: {
        onReady: function () { ready = true; },
        onError: function (error) {
          console.error("brick", error);
          // Sin formulario quedaría la pantalla en blanco. Un dato mal cargado lo marca el propio Brick.
          if (!ready && error && error.type === "critical") loadFailed();
        },
        onSubmit: function (submitted) {
          // Con saldo no hay nada que cobrar acá: el Brick lleva a Mercado Pago con la preferencia.
          if (submitted.selectedPaymentMethod === "wallet_purchase") return Promise.resolve();
          var formData = submitted.formData;
          // Una clave por intento: un doble toque o un reintento de red no cobra dos veces.
          return api("/v1/public/orders/" + orderId + "/payments", {
            method: "POST",
            headers: { "content-type": "application/json", "idempotency-key": newKey() },
            body: JSON.stringify({
              token: formData.token,
              paymentMethodId: formData.payment_method_id,
              issuerId: formData.issuer_id ? String(formData.issuer_id) : null,
              payer: {
                email: formData.payer.email,
                identification: { type: formData.payer.identification.type, number: String(formData.payer.identification.number) }
              }
            })
          }).then(function (r) {
            if (r.ok) return handleResult(r.body);
            var reason = r.body && r.body.error && r.body.error.details && r.body.error.details.reason;
            if (reason === "NOT_PAYABLE") { show("Este pedido ya no está esperando el pago", "", {}); return; }
            show("No pudimos procesar el pago", (r.body.error && r.body.error.message) || "Probá de nuevo en unos minutos.", { error: true, retry: true });
          });
        }
      }
    }).then(function (controller) { brickController = controller; });
  }

  var amount = 0, publicKey = "", walletPreferenceId = "";
  $("reload").addEventListener("click", function () { location.reload(); });
  $("retry").addEventListener("click", function () {
    $("state").hidden = true;
    $("brick").hidden = false;
    $("leave").hidden = !web;
    if (brickController) brickController.unmount();
    createWalletPreference().then(function (preferenceId) {
      walletPreferenceId = preferenceId;
      return mountBrick(publicKey, amount, walletPreferenceId);
    }).catch(loadFailed);
  });

  if (!orderId || (!token && !(attemptId && returnedPaymentId))) { show("Link de pago inválido", "Abrí el pago desde la app.", { error: true }); return; }
  if (!token) {
    api("/v1/payments/wallet-return/" + encodeURIComponent(attemptId) + "/" + encodeURIComponent(returnedPaymentId))
      .then(function (r) {
        if (!r.ok) return show("No pudimos confirmar el pago", "Volvé a abrir el pedido para consultar su estado.", { error: true });
        handleResult(r.body, false);
      })
      .catch(function () { show("No pudimos confirmar el pago", "Volvé a abrir el pedido para consultar su estado.", { error: true }); });
    return;
  }

  Promise.all([
    fetch("/v1/payments/config", { cache: "no-store" }).then(function (r) { return r.json(); }),
    api("/v1/public/orders/" + orderId),
    api("/v1/public/orders/" + orderId + "/payment")
  ]).then(function (all) {
    var config = all[0], order = all[1], payment = all[2];
    if (!config.enabled || !config.publicKey) return show("Pago con tarjeta no disponible", "", { error: true });
    if (!order.ok) return show("No encontramos el pedido", "Abrí el pago desde la app.", { error: true });
    var o = order.body;
    if (o.status !== "PENDING_PAYMENT") {
      if (payment.ok && payment.body.payment && payment.body.payment.status === "APPROVED") return handleResult(payment.body.payment);
      return show("Este pedido ya no está esperando el pago", "", {});
    }
    if (payment.ok && payment.body.payment && payment.body.payment.status === "PENDING" && payment.body.payment.providerStatus) return handleResult(payment.body.payment);
    $("title").textContent = "Pagar pedido " + (o.code || "");
    $("subtitle").textContent = o.merchant && o.merchant.name ? o.merchant.name : $("subtitle").textContent;
    amount = o.totalMinor;
    publicKey = config.publicKey;
    $("total").textContent = money(amount);
    $("total").hidden = false;
    return createWalletPreference().then(function (preferenceId) {
      walletPreferenceId = preferenceId;
      return mountBrick(publicKey, amount, walletPreferenceId);
    });
  }).catch(loadFailed);
})();
</script>
</body>
</html>`;

/**
 * Solo lee la tarjeta (ADR 0071): en el checkout se carga antes de «Pagar». El Card Payment Brick
 * devuelve un token de un solo uso y la página se lo pasa a la app; acá no se crea ni se cobra nada.
 * El cobro lo hace la app con `POST /v1/public/orders/{id}/payments`.
 * `?amount=` en centavos (lo pide el Brick, el cobro lo calcula el servidor) y `#email=`.
 */
const CARD_FORM_PAGE = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Tu tarjeta · Voyya</title>
<style>
  body { margin: 0; padding: 8px 8px 24px; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #fff; color: #151515; }
  .dark { color-scheme: dark; }
  .dark body { background: #131211; color: #f5f4f1; }
  #brick { max-width: 480px; margin: 0 auto; }
  #error { text-align: center; padding: 32px 8px 16px; }
  #reload { display: block; margin: 0 auto; min-height: 44px; padding: 12px 20px; border: 0; border-radius: 10px; background: #151515; color: #fff; font: inherit; font-weight: 600; }
  .dark #reload { background: #f5f4f1; color: #151515; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<div id="brick"></div>
<p id="error" role="alert" hidden></p>
<button id="reload" type="button" hidden>Reintentar</button>
<script src="https://sdk.mercadopago.com/js/v2"></script>
<script>
(function () {
  var WEB_ORIGINS = __WEB_ORIGINS__;
  var params = new URLSearchParams(location.search);
  var dark = params.get("theme") === "dark";
  if (dark) document.documentElement.classList.add("dark");
  var amountMinor = Number(params.get("amount")) || 0;
  var email = new URLSearchParams(location.hash.slice(1)).get("email") || "";

  function fail(text, reload) {
    document.getElementById("reload").hidden = !reload;
    document.getElementById("brick").hidden = true;
    document.getElementById("error").hidden = false;
    document.getElementById("error").textContent = text;
  }
  // En el teléfono escucha el WebView; en la web, la pantalla que la tiene adentro, si es de Voyya.
  function send(message) {
    var data = JSON.stringify(message);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(data);
    else if (window.parent !== window) window.parent.postMessage(data, WEB_ORIGINS.indexOf(params.get("web")) < 0 ? location.origin : params.get("web"));
  }

  function loadFailed() { fail("No pudimos abrir el formulario. Revisá tu conexión y probá de nuevo.", true); }
  document.getElementById("reload").addEventListener("click", function () { location.reload(); });

  if (amountMinor <= 0) return fail("Abrí este formulario desde la app.");
  fetch("/v1/payments/config", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (config) {
    if (!config.enabled || !config.publicKey) return fail("El pago con tarjeta no está disponible.");
    var ready = false;
    var mp = new MercadoPago(config.publicKey, { locale: "es-AR" });
    return mp.bricks().create("cardPayment", "brick", {
      initialization: { amount: amountMinor / 100, ...(email && { payer: { email: email } }) },
      customization: {
        paymentMethods: { maxInstallments: 1 },
        visual: {
          hideFormTitle: true,
          texts: { formSubmit: "Usar esta tarjeta" },
          style: {
            theme: dark ? "dark" : "default",
            customVariables: {
              baseColor: dark ? "#f5f4f1" : "#151515",
              buttonTextColor: dark ? "#151515" : "#ffffff",
              formBackgroundColor: dark ? "#131211" : "#ffffff",
              formPadding: "8px"
            }
          }
        }
      },
      callbacks: {
        onReady: function () { ready = true; },
        onError: function (error) {
          console.error("brick", error);
          if (!ready && error && error.type === "critical") loadFailed();
        },
        onSubmit: function (formData, additionalData) {
          send({
            type: "card",
            token: formData.token,
            paymentMethodId: formData.payment_method_id,
            issuerId: formData.issuer_id ? String(formData.issuer_id) : null,
            lastFour: (additionalData && additionalData.lastFourDigits) || null,
            payer: {
              email: formData.payer.email,
              identification: { type: formData.payer.identification.type, number: String(formData.payer.identification.number) }
            }
          });
          return Promise.resolve();
        }
      }
    });
  }).catch(loadFailed);
})();
</script>
</body>
</html>`;

/** `webOrigins`: desde dónde se usa la app en el navegador (los de CORS). */
export const payPageRoutes: FastifyPluginAsync<{ webOrigins: string[] }> = async (app, { webOrigins }) => {
  const origins = JSON.stringify(webOrigins).replaceAll("<", "\\u003c");
  const page = PAGE.replace("__WEB_ORIGINS__", () => origins);
  const cardFormPage = CARD_FORM_PAGE.replace("__WEB_ORIGINS__", () => origins);

  // La app web la muestra adentro de su pantalla: la pueden incluir solo esos orígenes.
  app.get("/pay/card-form", { schema: { hide: true }, helmet: { contentSecurityPolicy: false, frameguard: false } }, async (_request, reply) =>
    reply
      .header("content-security-policy", ["frame-ancestors 'self'", ...webOrigins].join(" "))
      .header("content-type", "text/html; charset=utf-8")
      .header("cache-control", "no-store, max-age=0")
      .header("referrer-policy", "no-referrer")
      .send(cardFormPage),
  );

  app.get("/pay/:orderId", { schema: { hide: true } }, async (_request, reply) =>
    reply
      .header("content-type", "text/html; charset=utf-8")
      .header("cache-control", "no-store, max-age=0")
      .header("referrer-policy", "no-referrer")
      .send(page),
  );
};
