#!/usr/bin/env node
// 只读检查：按当前 Node 环境里的密钥获取已配置的新版价格数量。
import Stripe from "stripe"
import { readSubscriptionCatalog } from "../api/_lib/stripe-catalog.ts"

const flag = process.argv[2]
if (flag !== "--test" && flag !== "--live") {
  console.error("用法: node --experimental-strip-types scripts/check-stripe-subscription-catalog.mjs --test|--live")
  process.exit(1)
}
const live = flag === "--live"
const secret = process.env[live ? "STRIPE_SECRET_KEY_PROD" : "STRIPE_SECRET_KEY_TEST"]?.trim()
if (!secret || !(live ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/).test(secret)) {
  console.error("请在环境变量中配置对应环境的 Stripe 服务端密钥。")
  process.exit(1)
}
try {
  const stripe = new Stripe(secret, { timeout: 15000, maxNetworkRetries: 1 })
  const prices = await readSubscriptionCatalog(stripe)
  console.log(`${live ? "生产" : "测试"} Stripe：已识别 ${prices.length} 个新版价格（只读）。`)
} catch {
  console.error("无法读取 Stripe 商品目录，请检查网络和密钥权限。")
  process.exitCode = 1
}
