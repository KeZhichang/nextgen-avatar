import customerAgreementRaw from "./documents/01-customer-agreement.md?raw"
import privacyPolicyRaw from "./documents/02-privacy-policy.md?raw"
import biometricPrivacyRaw from "./documents/03-biometric-information-privacy-notice.md?raw"
import noticeAtCollectionRaw from "./documents/04-notice-at-collection.md?raw"
import refundPolicyRaw from "./documents/05-billing-cancellation-refund-policy.md?raw"
import aiDisclosureRaw from "./documents/06-ai-disclosure-and-posting-guide.md?raw"
import regulatedProfessionsRaw from "./documents/07-regulated-professions-notice.md?raw"
import acceptableUseRaw from "./documents/08-acceptable-use-and-content-moderation-policy.md?raw"
import copyrightPolicyRaw from "./documents/09-copyright-and-ip-complaint-policy.md?raw"
import cookieNoticeRaw from "./documents/10-cookie-notice.md?raw"
import websiteTermsRaw from "./documents/11-website-terms-of-use.md?raw"
import accessibilityStatementRaw from "./documents/12-accessibility-statement.md?raw"

export const LEGAL_EFFECTIVE_DATE = "November 19, 2026"
export const LEGAL_VERSION = "2026-11-19-final"

export const ENGLISH_CONTROLS_NOTICE_ZH =
  "本文件以英文撰写，中文界面说明仅为方便阅读而提供。译文与英文版本如有不一致，以英文版本为准，适用法律另有规定的除外。"

export const LEGAL_CONTACT = {
  company: "2301 Pictures, Inc.",
  dba: "NextGenAvatar",
  address: "240 River Bend, Lake Forest, CA 92630",
  phone: "626-566-5114",
  supportEmail: "support@nextgenavatar.com",
  legalEmail: "info@2301pictures.com",
  website: "https://www.nextgenavatar.com",
} as const

export type LegalSlug =
  | "terms"
  | "privacy"
  | "biometric-privacy"
  | "refund-policy"
  | "consent"
  | "regulated-professions"
  | "acceptable-use"
  | "copyright"
  | "cookies"
  | "website-terms"
  | "accessibility"

export type LegalDocumentEntry = {
  slug: LegalSlug
  path: `/${LegalSlug}`
  docNumber: string
  title: string
  shortTitle: string
  shortTitleZh: string
  markdown: string
}

function extractAiDisclosurePart1(raw: string): string {
  const part2Marker = "## Part 2 — Posting Guide legal text (dashboard)"
  const languageMarker = "**Language.** This Policy and guide are written in English"
  const part2Idx = raw.indexOf(part2Marker)
  if (part2Idx === -1) return raw
  const langIdx = raw.indexOf(languageMarker, part2Idx)
  const beforePart2 = raw.slice(0, part2Idx).trimEnd()
  const trailingLanguage = langIdx !== -1 ? raw.slice(langIdx).trim() : ""
  return trailingLanguage
    ? `${beforePart2}\n\n---\n\n${trailingLanguage}\n`
    : `${beforePart2}\n`
}

function extractSchedule1(raw: string): string {
  const startMarker = "# SCHEDULE 1 — LIKENESS, VOICE & BIOMETRIC AUTHORIZATION"
  const endMarker = "# SCHEDULE 2 — DATA RETENTION AND SERVICE PROVIDERS"
  const startIdx = raw.indexOf(startMarker)
  if (startIdx === -1) return ""
  const endIdx = raw.indexOf(endMarker, startIdx)
  return (endIdx === -1 ? raw.slice(startIdx) : raw.slice(startIdx, endIdx))
    .replace(/\n---\s*$/, "")
    .trim()
}

function extractSchedule2(raw: string): string {
  const startMarker = "# SCHEDULE 2 — DATA RETENTION AND SERVICE PROVIDERS"
  const endMarker = "# SCHEDULE 3 — CHECKOUT DISCLOSURES AND ACCEPTANCE"
  const startIdx = raw.indexOf(startMarker)
  if (startIdx === -1) return ""
  const endIdx = raw.indexOf(endMarker, startIdx)
  return (endIdx === -1 ? raw.slice(startIdx) : raw.slice(startIdx, endIdx))
    .replace(/\n---\s*$/, "")
    .trim()
}

export const AI_DISCLOSURE_PART1_MARKDOWN = extractAiDisclosurePart1(aiDisclosureRaw)
export const SCHEDULE_1_MARKDOWN = extractSchedule1(customerAgreementRaw)
export const SCHEDULE_2_MARKDOWN = extractSchedule2(customerAgreementRaw)
export const NOTICE_AT_COLLECTION_MARKDOWN = noticeAtCollectionRaw
export const REGULATED_PROFESSIONS_MARKDOWN = regulatedProfessionsRaw

export const LEGAL_DOCUMENTS: ReadonlyArray<LegalDocumentEntry> = [
  {
    slug: "terms",
    path: "/terms",
    docNumber: "01",
    title: "NextGenAvatar Customer Agreement",
    shortTitle: "Customer Agreement",
    shortTitleZh: "客户协议",
    markdown: customerAgreementRaw,
  },
  {
    slug: "privacy",
    path: "/privacy",
    docNumber: "02",
    title: "NextGenAvatar Privacy Policy",
    shortTitle: "Privacy Policy",
    shortTitleZh: "隐私政策",
    markdown: privacyPolicyRaw,
  },
  {
    slug: "biometric-privacy",
    path: "/biometric-privacy",
    docNumber: "03",
    title: "Biometric Information Privacy Notice and Retention Policy",
    shortTitle: "Biometric Privacy Notice",
    shortTitleZh: "生物识别隐私告知",
    markdown: biometricPrivacyRaw,
  },
  {
    slug: "refund-policy",
    path: "/refund-policy",
    docNumber: "05",
    title: "Billing, Automatic Renewal, Cancellation and Refund Policy",
    shortTitle: "Billing & Refunds",
    shortTitleZh: "账单与退款政策",
    markdown: refundPolicyRaw,
  },
  {
    slug: "consent",
    path: "/consent",
    docNumber: "06",
    title: "AI Content Disclosure Policy",
    shortTitle: "AI Disclosure Policy",
    shortTitleZh: "AI 内容披露政策",
    markdown: AI_DISCLOSURE_PART1_MARKDOWN,
  },
  {
    slug: "regulated-professions",
    path: "/regulated-professions",
    docNumber: "07",
    title: "Notice to Clients in Regulated and Licensed Professions",
    shortTitle: "Regulated Professions",
    shortTitleZh: "受监管行业告知",
    markdown: regulatedProfessionsRaw,
  },
  {
    slug: "acceptable-use",
    path: "/acceptable-use",
    docNumber: "08",
    title: "Acceptable Use and Content Moderation Policy",
    shortTitle: "Acceptable Use",
    shortTitleZh: "可接受使用政策",
    markdown: acceptableUseRaw,
  },
  {
    slug: "copyright",
    path: "/copyright",
    docNumber: "09",
    title: "Copyright and Intellectual Property Complaint Policy",
    shortTitle: "Copyright",
    shortTitleZh: "版权投诉政策",
    markdown: copyrightPolicyRaw,
  },
  {
    slug: "cookies",
    path: "/cookies",
    docNumber: "10",
    title: "Cookie and Browser Storage Notice",
    shortTitle: "Cookies",
    shortTitleZh: "Cookie 告知",
    markdown: cookieNoticeRaw,
  },
  {
    slug: "website-terms",
    path: "/website-terms",
    docNumber: "11",
    title: "Website Terms of Use",
    shortTitle: "Website Terms",
    shortTitleZh: "网站使用条款",
    markdown: websiteTermsRaw,
  },
  {
    slug: "accessibility",
    path: "/accessibility",
    docNumber: "12",
    title: "Accessibility Statement",
    shortTitle: "Accessibility",
    shortTitleZh: "无障碍声明",
    markdown: accessibilityStatementRaw,
  },
]

export const LEGAL_DOC_BY_SLUG: Record<LegalSlug, LegalDocumentEntry> =
  Object.fromEntries(LEGAL_DOCUMENTS.map((doc) => [doc.slug, doc])) as Record<
    LegalSlug,
    LegalDocumentEntry
  >

export type NoticeAtCollectionItem = {
  headingZh: string
  headingEn: string
  summaryZh: string
  summaryEn: string
  bodyZh: string
  bodyEn: string
  links: ReadonlyArray<{ labelZh: string; labelEn: string; to: string }>
}

/**
 * Concise 1-line summary + full verbatim Notice at Collection text (Doc 04), bilingual ZH / EN.
 */
export const NOTICE_AT_COLLECTION: Record<
  | "registration"
  | "checkout"
  | "photoAndVoiceUpload"
  | "likenessAuthorization"
  | "writeWithAi",
  NoticeAtCollectionItem
> = {
  registration: {
    headingZh: "信息收集告知（账号注册）",
    headingEn: "Notice at Collection — Registration",
    summaryZh: "收集姓名、邮箱与登录凭证用于账号管理与服务通知，不出售或共享个人信息。",
    summaryEn:
      "We collect name, email, and credentials to manage your Account; we do not sell or share personal information.",
    bodyZh:
      "收集内容与用途：您的姓名、邮箱、业务信息及登录凭证，用于创建与保护账号、提供服务、处理付款以及发送服务与续订通知。我们不出售或共享您的个人信息。保留期限详见《隐私政策》。",
    bodyEn:
      "What we collect and why: Your name, email, business details, and login credentials, to create and secure your Account, provide the Services, process payments, and send service and renewal notices. We do not sell or share your personal information. Retention is described in our Privacy Policy.",
    links: [{ labelZh: "隐私政策", labelEn: "Privacy Policy", to: "/privacy" }],
  },
  checkout: {
    headingZh: "信息收集告知（结算付款）",
    headingEn: "Notice at Collection — Checkout",
    summaryZh: "收集账单与订单信息用于付款、自动续订与防欺诈，银行卡信息由支付处理商托管。",
    summaryEn:
      "We collect billing and order details to process purchases and renewals; card data is handled by our payment processor.",
    bodyZh:
      "收集内容与用途：账单详情与订单信息，用于处理您的购买与自动续订、防范欺诈并保存税务记录。银行卡详情由我们的支付处理商处理。我们不出售或共享您的个人信息。保留期限详见《隐私政策》。",
    bodyEn:
      "What we collect and why: Billing details and order information, to process your purchase and automatic renewals, prevent fraud, and keep tax records. Card details are handled by our payment processor. We do not sell or share your personal information. Retention is described in our Privacy Policy.",
    links: [{ labelZh: "隐私政策", labelEn: "Privacy Policy", to: "/privacy" }],
  },
  photoAndVoiceUpload: {
    headingZh: "信息收集告知（照片与声音上传）",
    headingEn: "Notice at Collection — Photo & Voice",
    summaryZh:
      "照片与声音及衍生数据可能包含生物识别信息，仅用于制作数字人，订阅结束或销号后 30 天内删除。",
    summaryEn:
      "Photos, voice, and derived biometric data are used only to build your Avatar and deleted within 30 days after subscription ends.",
    bodyZh:
      "收集内容与用途：出镜人的照片与声音录音及衍生数据（可能包含面部几何或声纹等生物识别标识或信息，属于敏感个人信息）。我们仅将其用于创建数字人、制作视频、核验授权与身份、防止滥用及遵守法律，绝不出售、共享、出租或以此牟利。素材会传输至代表我们处理的第三方 AI 模型与云服务商（可能在美国或其他国家处理）。在订阅有效期内保留，订阅结束或账号关闭后 30 天内删除。须先由出镜人本人签署 Schedule 1 并录制授权视频后方可上传。",
    bodyEn:
      "What we collect and why: Photographs and a voice recording of the Depicted Person, and data derived from them that may include biometric identifiers or information (such as face-geometry or voice-pattern data). This is sensitive personal information. We use it only to create the Avatar, produce your videos, verify consent and identity, prevent misuse, and comply with law. We do not sell, share, lease, trade, or otherwise profit from it. To create your Avatar, we send these materials to third-party AI model and cloud service providers acting on our behalf, which may process them in the United States or other countries. We keep it while your subscription is active and delete it within 30 days after your subscription ends (the end of the paid Billing Term) or your Account is closed, under the Retention Schedule in our Biometric Information Privacy Notice. Photos and voice recordings may be uploaded only after the Depicted Person has personally signed Schedule 1 of the Customer Agreement and recorded the consent video.",
    links: [
      {
        labelZh: "生物识别隐私告知",
        labelEn: "Biometric Privacy Notice",
        to: "/biometric-privacy",
      },
      { labelZh: "隐私政策", labelEn: "Privacy Policy", to: "/privacy" },
    ],
  },
  likenessAuthorization: {
    headingZh: "信息收集告知（肖像授权）",
    headingEn: "Notice at Collection — Authorization",
    summaryZh: "收集出镜人勾选记录、全名电子签名与授权视频，仅用于证明同意与防范冒用。",
    summaryEn:
      "We record the Depicted Person's ticked boxes, typed signature, and Consent Video solely to prove consent and prevent impersonation.",
    bodyZh:
      "收集内容与用途：出镜人在《肖像、声音与生物识别授权书》上的勾选记录、法定全名电子签名及相关记录（含协议版本、时间戳与关联订单/账号）、必需的授权短视频，以及仅在素材不一致、收到投诉或存在冒用迹象时请求的适度补充核验材料。以上信息仅用于证明同意、确认授权并防止滥用，可能包含生物识别数据，保留期详见《生物识别信息隐私告知》。",
    bodyEn:
      "What we collect and why: The Depicted Person's ticked consent boxes, full-name electronic signature, and related records on the Likeness, Voice & Biometric Authorization (including the document version, timestamp, and the linked order or account); the required short consent video; and, only if materials are inconsistent, a complaint is received, or there are other specific signs of impersonation, proportionate additional verification. These are used only to prove consent, confirm authorization, and prevent misuse. This may include biometric data. Retention is described in our Biometric Information Privacy Notice.",
    links: [
      {
        labelZh: "生物识别隐私告知",
        labelEn: "Biometric Privacy Notice",
        to: "/biometric-privacy",
      },
    ],
  },
  writeWithAi: {
    headingZh: "信息收集告知（AI 写稿工具）",
    headingEn: "Notice at Collection — Write with AI",
    summaryZh: "您输入的提示词将发送至第三方大模型生成草稿，请勿输入客户保密或他人隐私信息。",
    summaryEn:
      "Prompts are sent to a third-party LLM to draft scripts. Do not enter confidential client or personal information.",
    bodyZh:
      "收集内容与用途：您输入的提示词、文本及生成的草稿，用于提供脚本工具并制作视频。您输入的提示词和文本会发送给第三方大语言模型服务商以生成建议和草稿。请勿输入客户保密信息或他人个人信息。我们不出售或共享此信息，保留期限详见《隐私政策》。",
    bodyEn:
      "What we collect and why: The prompts and text you enter and the drafts generated, to provide the script tool and produce your videos. The prompts and text you enter are sent to a third-party large language model provider, to generate suggestions and drafts. Do not enter confidential client information or other people's personal information. We do not sell or share this information. Retention is described in our Privacy Policy.",
    links: [{ labelZh: "隐私政策", labelEn: "Privacy Policy", to: "/privacy" }],
  },
}

export const REGULATED_PROFESSIONS_ACK = {
  zh: "如从事受监管或持牌行业，我理解平台不审核内容合规性，广告、披露与留档由我自行负责。",
  en: "If I work in a regulated or licensed field, I understand NextGenAvatar does not review compliance and I am responsible for my profession's rules.",
} as const

export const REGULATED_PROFESSIONS_ACK_TEXT = REGULATED_PROFESSIONS_ACK.en

export const SCRIPT_APPROVAL_REMINDER = {
  zh: "定稿脚本由您负责（《客户协议》第 11 条）。",
  en: "Approved scripts are your responsibility (Agreement §11).",
} as const

export const SCRIPT_APPROVAL_REMINDER_TEXT = SCRIPT_APPROVAL_REMINDER.en

export const DOWNLOAD_DISCLOSURE_BANNER = {
  zh: "AI 视频不含平台水印，发布前请按平台规则自行披露。",
  en: "AI video has no built-in label. Add required disclosures before posting.",
} as const

export const DOWNLOAD_DISCLOSURE_BANNER_TEXT = DOWNLOAD_DISCLOSURE_BANNER.en

export const DOWNLOAD_DISCLOSURE_CHECKBOX = {
  zh: "我知悉视频无平台 AI 标签，发布合规由我负责。",
  en: "I understand this video has no AI label and I handle compliance.",
} as const

export const DOWNLOAD_DISCLOSURE_CHECKBOX_TEXT = DOWNLOAD_DISCLOSURE_CHECKBOX.en

export const SCHEDULE_1_PART_F_BOXES = [
  {
    key: "isDepictedPerson",
    zh: "本人即照片与录音中的出镜人，本授权由我本人亲自填写。",
    en: "I am the Depicted Person in the photos and voice recording, completing this myself.",
  },
  {
    key: "acceptSchedule1",
    zh: "我已阅读并同意《肖像、声音与生物识别授权书》（Schedule 1 及 Schedule 2）。",
    en: "I have read and accept the Likeness, Voice & Biometric Authorization (Schedule 1 & 2).",
  },
  {
    key: "biometricConsent",
    zh: "单独生物识别同意：同意收集及使用照片、录音、授权视频及衍生面部/声纹数据（订阅结束后 30 天内删除）。",
    en: "Biometric consent: I consent to collecting and using my photos, voice, Consent Video, and derived biometric data for Avatar creation.",
  },
  {
    key: "thirdPartyAiConsent",
    zh: "第三方 AI 处理同意：同意将素材传输至代表平台服务的第三方 AI 与云服务商（可能在美国或其他国家处理）。",
    en: "Third-party AI consent: I consent to transmitting my materials to third-party AI and cloud providers acting for NextGenAvatar.",
  },
  {
    key: "withdrawalRight",
    zh: "我理解可随时通过邮件撤回本授权。",
    en: "I understand I can withdraw this Authorization at any time.",
  },
  {
    key: "noAiLabel",
    zh: "我理解成片不会自动携带 AI 标签。",
    en: "I understand finished videos carry no AI label added by NextGenAvatar.",
  },
] as const

export const SCHEDULE_1_PART_E_SHOWCASE = {
  zh: "（可选）允许平台在撤回前将我的数字人与成片用于案例展示。",
  en: "(Optional) Allow NextGenAvatar to showcase my Avatar and videos until withdrawn.",
} as const

export const SCHEDULE_1_PART_E_SHOWCASE_TEXT = SCHEDULE_1_PART_E_SHOWCASE.en
