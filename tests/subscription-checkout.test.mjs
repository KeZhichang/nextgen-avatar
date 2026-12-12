import test from "node:test"
import assert from "node:assert/strict"
import { handleSubscriptionCheckout } from "../api/_lib/subscription-checkout.ts"
import {
  checkoutCopy, confirmedConsents, EMPTY_CONSENTS, FORFEITURE,
} from "../api/_lib/subscription-disclosures.ts"

function response() {
  return { headers: {}, setHeader(k,v) { this.headers[k]=v }, end(body) { this.body=JSON.parse(body) } }
}
const runtime = {
  stripeSecretKey: "sk_test_placeholder", stripeSecretKeyError: undefined,
  supabaseUrl: "https://example.invalid", supabaseAnonKey: "anonymous-placeholder",
  supabaseServiceRoleKey: "service-placeholder", stripeWebhookSecret: "whsec_placeholder",
}
test("each required checkbox is independent and trial orders never authorize renewal", () => {
  assert.deepEqual(EMPTY_CONSENTS, { agreement: false, autoRenewal: false, scripts: false })
  for (let bits = 0; bits < 8; bits++) {
    const value = { agreement: !!(bits & 1), autoRenewal: !!(bits & 2), scripts: !!(bits & 4) }
    assert.deepEqual(confirmedConsents(value, false), bits === 7 ? value : null)
    assert.deepEqual(confirmedConsents(value, true), bits === 5 ? value : null)
  }
  assert.deepEqual(confirmedConsents({ agreement: true, scripts: true }, true),
    { agreement: true, scripts: true, autoRenewal: false })
  assert.equal(confirmedConsents({ agreement: true, scripts: "true", autoRenewal: true }, false), null)
})

test("checkout renders and records the selected language, full term and one-time trial", () => {
  for (const lang of ["en", "zh"]) {
    const recurring = checkoutCopy(lang, 3, 50700)
    assert.match(recurring.agreementText, /23\.3.*30.*info@2301pictures\.com.*23\.4/)
    assert.match(recurring.scriptsText, /AI/)
    assert.ok(recurring.renewalConsentText)
    assert.match(recurring.renewalSummary, /\$507\.00/)
    assert.match(recurring.renewalSummary, /3 (months|个月)/)
    assert.ok(recurring.labels.autoRenewal)
    assert.ok(recurring.labels.agreement.length < recurring.agreementText.length)
    assert.ok(recurring.labels.scripts.length < recurring.scriptsText.length)
    assert.match(recurring.purchaseDisclosure, /3.*\$507\.00/)
    assert.ok(recurring.purchaseDisclosure.includes(FORFEITURE[lang]))
    const trial = checkoutCopy(lang, 0, 3900)
    assert.equal(trial.renewalConsentText, null)
    assert.equal(trial.renewalSummary, null)
    assert.equal(trial.labels.autoRenewal, null)
    assert.equal(trial.agreementText, recurring.agreementText)
    assert.equal(trial.scriptsText, recurring.scriptsText)
    assert.match(trial.purchaseDisclosure, /\$39\.00/)
  }
})

test("payment and upgrade endpoints reject each missing consent before any external call", async () => {
  for (const action of ["accept", "upgrade_confirm"]) {
    for (const field of ["agreement", "autoRenewal", "scripts"]) {
      const res = response()
      await handleSubscriptionCheckout({ method: "POST", headers: { authorization: "Bearer fake" }, body: {
        uiMode: "elements", action, sessionId: "cs_test_123", paymentMethodId: "pm_test_123",
        lookupKey: "nextgen_presenter_4_quarterly", priceId: "price_123", amountCents: 50700,
        consents: { agreement: true, autoRenewal: true, scripts: true, [field]: false },
      } }, res, { ...runtime, subscriptionsEnabled: true })
      assert.equal(res.statusCode, 400)
      assert.equal(res.body.error, "invalid_selection_or_consents")
    }
  }
})
test("subscription checkout is disabled by default", async () => {
  const res = response()
  await handleSubscriptionCheckout({method:"POST",headers:{}}, res, runtime)
  assert.equal(res.statusCode, 503)
  assert.equal(res.body.error, "subscription_checkout_unavailable")
})
test("subscription checkout requires three confirmations before contacting payment services", async () => {
  const res = response()
  await handleSubscriptionCheckout({method:"POST",headers:{authorization:"Bearer fake"},body:{
    lookupKey:"nextgen_presenter_4_monthly", priceId:"price_123", amountCents:17900,
    consents:{agreement:true,scripts:true,autoRenewal:false},
  }},res,{...runtime,subscriptionsEnabled:true})
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error, "invalid_selection_or_consents")
})
test("subscription checkout requires the specific displayed price", async () => {
  const res = response()
  await handleSubscriptionCheckout({method:"POST",headers:{authorization:"Bearer fake"},body:{
    lookupKey:"nextgen_presenter_4_monthly", amountCents:17900,
    consents:{agreement:true,scripts:true,autoRenewal:true},
  }},res,{...runtime,subscriptionsEnabled:true})
  assert.equal(res.statusCode, 400)
})
import { readFile } from "node:fs/promises"
import subscriptionRouter from "../api/stripe/subscription.ts"

test("public subscription endpoints share one Vercel function", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"))
  for (const action of ["checkout", "portal", "status"]) {
    assert.ok(config.rewrites.some((item) => item.source === `/api/stripe/subscription-${action}` && item.destination === `/api/stripe/subscription?action=${action}`))
  }
  const res = response()
  await subscriptionRouter({ method: "POST", url: "/api/stripe/subscription?action=unknown", headers: {} }, res)
  assert.equal(res.statusCode, 404)
})
test("elements accept action still requires all legal consents and a valid session id", async () => {
  const resMissingConsents = response()
  await handleSubscriptionCheckout({method:"POST",headers:{authorization:"Bearer fake"},body:{
    uiMode:"elements", action:"accept", sessionId:"cs_test_123456",
    lookupKey:"nextgen_presenter_4_monthly", priceId:"price_123", amountCents:17900,
    consents:{agreement:true,scripts:true,autoRenewal:false},
  }},resMissingConsents,{...runtime,subscriptionsEnabled:true})
  assert.equal(resMissingConsents.statusCode, 400)
  assert.equal(resMissingConsents.body.error, "invalid_selection_or_consents")

  const resBadSession = response()
  await handleSubscriptionCheckout({method:"POST",headers:{authorization:"Bearer fake"},body:{
    uiMode:"elements", action:"accept", sessionId:"bad_id",
    lookupKey:"nextgen_presenter_4_monthly", priceId:"price_123", amountCents:17900,
    consents:{agreement:true,scripts:true,autoRenewal:true},
  }},resBadSession,{...runtime,subscriptionsEnabled:true})
  assert.equal(resBadSession.statusCode, 400)
  assert.equal(resBadSession.body.error, "invalid_selection_or_consents")
})
test("elements prepare action rejects invalid catalog keys before touching Stripe", async () => {
  const res = response()
  await handleSubscriptionCheckout({method:"POST",headers:{authorization:"Bearer fake"},body:{
    uiMode:"elements", action:"prepare",
    lookupKey:"invalid_key", priceId:"price_123", amountCents:17900,
  }},res,{...runtime,subscriptionsEnabled:true})
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error, "invalid_selection_or_consents")
})
test("elements upgrade_confirm requires legal consents and a paymentMethodId", async () => {
  const resMissingConsents = response()
  await handleSubscriptionCheckout({method:"POST",headers:{authorization:"Bearer fake"},body:{
    uiMode:"elements", action:"upgrade_confirm",
    lookupKey:"nextgen_presenter_8_quarterly", priceId:"price_123", amountCents:80700,
    paymentMethodId:"pm_test_123",
    consents:{agreement:true,scripts:true,autoRenewal:false},
  }},resMissingConsents,{...runtime,subscriptionsEnabled:true})
  assert.equal(resMissingConsents.statusCode, 400)
  assert.equal(resMissingConsents.body.error, "invalid_selection_or_consents")

  const resBadPm = response()
  await handleSubscriptionCheckout({method:"POST",headers:{authorization:"Bearer fake"},body:{
    uiMode:"elements", action:"upgrade_confirm",
    lookupKey:"nextgen_presenter_8_quarterly", priceId:"price_123", amountCents:80700,
    paymentMethodId:"invalid_pm",
    consents:{agreement:true,scripts:true,autoRenewal:true},
  }},resBadPm,{...runtime,subscriptionsEnabled:true})
  assert.equal(resBadPm.statusCode, 400)
  assert.equal(resBadPm.body.error, "invalid_selection_or_consents")
})
test("elements upgrade_preview rejects trial plans before touching Stripe", async () => {
  const res = response()
  await handleSubscriptionCheckout({method:"POST",headers:{authorization:"Bearer fake"},body:{
    uiMode:"elements", action:"upgrade_preview",
    lookupKey:"nextgen_trial_once", priceId:"price_123", amountCents:3900,
  }},res,{...runtime,subscriptionsEnabled:true})
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error, "invalid_selection_or_consents")
})
