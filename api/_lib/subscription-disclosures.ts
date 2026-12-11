export const CHECKOUT_TERMS_VERSION = "customer-agreement-1.0-2026-11-19"
export const CHECKOUT_AGREEMENT = "I agree to the NextGenAvatar Customer Agreement, including the binding individual arbitration in Section 23.3 (which I may opt out of within 30 days by emailing info@2301pictures.com) and the separate class-action waiver in Section 23.4, and I acknowledge the Privacy Policy. I understand that I am the person shown in the videos and must personally sign the Likeness, Voice & Biometric Authorization and record a consent video before any photos or voice recordings are collected."
export const CHECKOUT_SCRIPTS = "I write and approve all scripts (including AI-generated script text), and NextGenAvatar does not review them. I am solely responsible for my content and for everything I publish, including compliance with laws, platform rules, and my profession's rules, and for any AI or other disclosure or label required, including inside the video where required."
export const CHECKOUT_RENEWAL_CONSENT = "I agree that my plan will renew automatically as stated above until I cancel, and I authorize the recurring charges."

export function renewalDisclosure(months: number, amountCents: number): string {
  return `Your plan renews automatically every ${months} months at $${(amountCents / 100).toFixed(2)} plus taxes until you cancel. Cancel any time online in your Account under Billing before the renewal date; you keep access and can use your credits through the end of the paid term. Unused credits carry over to later billing terms but expire 3 months after the end of the billing term in which they were allocated, while your subscription is active. If you cancel, all unused credits are forfeited when the paid term ends, with no refund. Revisions are not included.`
}

export function trialDisclosure(amountCents: number): string {
  return `One-time $${(amountCents / 100).toFixed(2)} for one complete cinematic-style trial video of about one minute. Limit one per account. Does not renew. Not credited toward a plan. Fully refundable on request at any time before Submission; non-refundable after Submission, except as stated in Section 10.4 or where required by law.`
}
