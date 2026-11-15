const CALLMEBOT_URL = 'https://api.callmebot.com/whatsapp.php';

// Accepts what people type ("(11) 99735-6148", "5511997356148", "+55 11 ...") and answers
// the international form CallMeBot expects, assuming Brazil when no country code is given.
export function normalizePhone(raw) {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return digits.length >= 12 && digits.length <= 15 ? `+${digits}` : null;
}

export async function sendWhatsApp({ phone, apikey }, text) {
  const query = new URLSearchParams({ phone, text, apikey });
  const response = await fetch(`${CALLMEBOT_URL}?${query}`, { signal: AbortSignal.timeout(20_000) });
  const body = (await response.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  // CallMeBot answers 200 for a bad key too; only the page text tells the two apart.
  if (!response.ok || /invalid|not valid|error|blocked/i.test(body)) {
    throw new Error(body.slice(0, 200) || `HTTP ${response.status}`);
  }
  return body;
}
