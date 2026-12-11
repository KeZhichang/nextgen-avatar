#!/usr/bin/env node
// 默认只打印计划；明确传入 --apply 才会调用 Stripe 写入接口。
// 生产环境还需 --allow-live。不会修改已有订阅的价格。
import { readFile } from "node:fs/promises"
import Stripe from "stripe"

const args = new Set(process.argv.slice(2))
const modeArgs = ["--test", "--live"].filter((arg) => args.has(arg))
if (modeArgs.length !== 1 || [...args].some((arg) => !["--test", "--live", "--apply", "--allow-live"].includes(arg))) {
  console.error("用法: node scripts/sync-stripe-pricing.mjs --test|--live [--apply] [--allow-live]")
  process.exit(1)
}
const live = modeArgs[0] === "--live"
const apply = args.has("--apply")
if (live && apply && !args.has("--allow-live")) {
  console.error("写入生产 Stripe 需要同时指定 --live --apply --allow-live。")
  process.exit(1)
}

const catalog = JSON.parse(await readFile(new URL("../config/stripe-pricing-20261210.json", import.meta.url), "utf8"))
const terms = [
  { id: "monthly", months: 1 },
  { id: "quarterly", months: 3 },
  { id: "yearly", months: 12 },
]
const products = catalog.plans.map((plan) => ({
  key: `${plan.style}-${plan.videos_per_month}`,
  name: `${plan.style === "presenter" ? "Standard" : "Cinematic"} · ${plan.videos_per_month} videos/month`,
  style: plan.style,
  monthlyVideos: plan.videos_per_month,
  prices: terms.map((term) => ({
    lookupKey: `nextgen_${plan.style}_${plan.videos_per_month}_${term.id}`,
    amount: plan[term.id],
    months: term.months,
  })),
}))
products.push({
  key: "trial", name: "Cinematic Trial · 1 video", style: "cinematic", monthlyVideos: 1,
  prices: [{ lookupKey: "nextgen_trial_once", amount: catalog.trial.amount_cents, months: 0 }],
})

console.log(`${live ? "生产" : "测试"} Stripe · ${apply ? "执行同步" : "预览（不会写入）"} · ${catalog.version}`)
for (const product of products) {
  console.log(`${product.name}: ${product.prices.map((price) => `${price.lookupKey}=$${(price.amount / 100).toFixed(2)}`).join("; ")}`)
}
if (!apply) process.exit(0)

const secret = process.env[live ? "STRIPE_SECRET_KEY_PROD" : "STRIPE_SECRET_KEY_TEST"]?.trim()
const expectedPrefix = live ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/
if (!secret || !expectedPrefix.test(secret)) {
  console.error(`请在环境变量中配置正确的 ${live ? "STRIPE_SECRET_KEY_PROD" : "STRIPE_SECRET_KEY_TEST"}。`)
  process.exit(1)
}
const stripe = new Stripe(secret, { timeout: 15000, maxNetworkRetries: 2 })

async function run() {
  const existingProducts = []
  for await (const product of stripe.products.list({ limit: 100 })) {
    if (product.metadata?.nextgen_catalog === "1") existingProducts.push(product)
  }
  for (const spec of products) {
    const matches = existingProducts.filter((product) => product.metadata?.nextgen_product_key === spec.key)
    if (matches.length > 1) throw new Error(`商品标识 ${spec.key} 不唯一，请先在 Stripe 检查。`)
    const product = matches[0] ?? await stripe.products.create({
      name: spec.name,
      metadata: { nextgen_catalog: "1", nextgen_product_key: spec.key, style: spec.style, videos_per_month: String(spec.monthlyVideos) },
    })
    if (!product.active) throw new Error(`商品 ${spec.key} 已停用，请先检查。`)
    for (const priceSpec of spec.prices) {
      const result = await stripe.prices.list({ lookup_keys: [priceSpec.lookupKey], limit: 10 })
      const existingKeyOwner = result.data[0]
      const current = result.data.find((price) => price.active)
      if (existingKeyOwner && (typeof existingKeyOwner.product === "string" ? existingKeyOwner.product : existingKeyOwner.product.id) !== product.id) {
        throw new Error(`价格标识 ${priceSpec.lookupKey} 已关联其他商品，请先检查。`)
      }
      const intervalMatches = priceSpec.months === 0
        ? current?.type === "one_time"
        : current?.type === "recurring" && current.recurring?.interval === "month" && current.recurring.interval_count === priceSpec.months
      if (current && current.currency === catalog.currency && current.unit_amount === priceSpec.amount && intervalMatches) {
        if (current.metadata.nextgen_catalog !== "1" || current.metadata.nextgen_product_key !== spec.key ||
            current.metadata.style !== spec.style || current.metadata.videos_per_month !== String(spec.monthlyVideos) ||
            current.metadata.billing_months !== String(priceSpec.months)) {
          throw new Error(`价格 ${priceSpec.lookupKey} 元数据不一致，请先在 Stripe 检查。`)
        }
        console.log(`未变化: ${priceSpec.lookupKey}`)
        continue
      }
      await stripe.prices.create({
        product: product.id,
        currency: catalog.currency,
        unit_amount: priceSpec.amount,
        lookup_key: priceSpec.lookupKey,
        transfer_lookup_key: Boolean(existingKeyOwner),
        ...(priceSpec.months ? { recurring: { interval: "month", interval_count: priceSpec.months } } : {}),
        metadata: {
          nextgen_catalog: "1", nextgen_product_key: spec.key, style: spec.style,
          videos_per_month: String(spec.monthlyVideos), billing_months: String(priceSpec.months),
          catalog_version: catalog.version,
        },
      })
      console.log(`${current ? "创建新价格并更新标识（旧订阅不变）" : "已创建价格"}: ${priceSpec.lookupKey}`)
    }
  }
}
try { await run() } catch (error) {
  console.error("同步失败:", error instanceof Error ? error.message : "未知错误")
  process.exitCode = 1
}
