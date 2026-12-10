/** A basic speech screen only; a person must still review the authorization. */
export function matchesAuthorizationStatement(transcript: string): boolean {
  const text = transcript.toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

  // Reject refusals conservatively rather than accepting isolated keywords.
  if (/\b(?:no|not|never|without|cannot|cant|dont|wont|shouldnt|wouldnt|couldnt|isnt|arent|deny|denies|denied|denying|denial|refus(?:e|es|ed|ing|al)|declin(?:e|es|ed|ing)|revok(?:e|es|ed|ing)|revocation|withdraw(?:s|n|al|ing)?|withh(?:old(?:s|ing)?|eld))\b/.test(text)) return false

  // Exact wording, names, company numbers and sentence order are unreliable in
  // speech recognition. Require an affirmative first-person grant and a subject.
  const affirmative = /\bi\s+(?:hereby\s+)?(?:authori[sz]e|consent|agree|allow)\b|\bi\s+(?:am\s+)?authori[sz]ing\b|\bi\s+(?:hereby\s+)?(?:give|am giving)\s+(?:you\s+)?(?:my\s+)?(?:permission|consent)\b/.test(text)
  const subject = /\b(?:avatar|voice|likeness|image|face|portrait)\b/.test(text)
  return affirmative && subject
}
