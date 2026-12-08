export interface PiiMaskResult {
  maskedText: string;
  tokenCount: number;
  tokensFound: { type: 'ID' | 'PHONE' | 'MPESA' | 'EMAIL'; original: string; token: string }[];
}

export function maskKenyanPii(input: string): PiiMaskResult {
  if (!input) {
    return { maskedText: '', tokenCount: 0, tokensFound: [] };
  }

  const tokensFound: { type: 'ID' | 'PHONE' | 'MPESA' | 'EMAIL'; original: string; token: string }[] = [];
  let masked = input;
  let idCounter = 1;
  let phoneCounter = 1;
  let mpesaCounter = 1;
  let emailCounter = 1;

  // Mask Kenyan mobile numbers (+2547xx..., 07xx..., 01xx...)
  masked = masked.replace(/(?:\+?254|0)(?:7\d{2}|1\d{2})[\s-]?\d{3}[\s-]?\d{3}\b/g, (match) => {
    const token = `[PHONE_${phoneCounter++}]`;
    tokensFound.push({ type: 'PHONE', original: match, token });
    return token;
  });

  // Mask emails
  masked = masked.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, (match) => {
    const token = `[EMAIL_${emailCounter++}]`;
    tokensFound.push({ type: 'EMAIL', original: match, token });
    return token;
  });

  // Mask M-Pesa 10-char transaction codes (e.g. UJH89K2L10, QBC45RT910)
  masked = masked.replace(/\b[QRSUVWXYZ][A-Z0-9]{9}\b/g, (match) => {
    const token = `[MPESA_REF_${mpesaCounter++}]`;
    tokensFound.push({ type: 'MPESA', original: match, token });
    return token;
  });

  // Mask 7-8 digit Kenyan National IDs (when near ID/Kitambulisho or standalone 8-digit)
  masked = masked.replace(/\b(?:ID\s*(?:No\.?|Number)?\s*[:#]?\s*)?(\d{8})\b/gi, (full, digits) => {
    const token = `[NATIONAL_ID_${idCounter++}]`;
    tokensFound.push({ type: 'ID', original: digits, token });
    return full.replace(digits, token);
  });

  return {
    maskedText: masked,
    tokenCount: tokensFound.length,
    tokensFound,
  };
}

export function maskPhoneDisplay(phone: string): string {
  const cleaned = phone.replace(/\s+/g, '');
  if (cleaned.length < 6) return '***';
  return `${cleaned.slice(0, 6)} *** ${cleaned.slice(-3)}`;
}
