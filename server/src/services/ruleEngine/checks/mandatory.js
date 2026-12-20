// Rules 1.5 – 1.10 and 1.12: the mandatory declarations that aren't about price, quantity or ingredients.
import { finding } from '../catalog.js';

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** "11/2026", "11-2026", "Nov 2026", "NOV/26" -> { month: 11, year: 2026 } or null */
export function parseMonthYear(text) {
  const s = String(text ?? '').trim().toLowerCase();
  let m = s.match(/\b(\d{1,2})\s*[/\-.\s]\s*(\d{4}|\d{2})\b/);
  if (m) {
    const month = Number(m[1]);
    const year = m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
    return month >= 1 && month <= 12 ? { month, year } : null;
  }
  m = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*[/\-\s]?\s*(\d{4}|\d{2})\b/);
  if (m) return { month: MONTHS[m[1]], year: m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]) };
  return null;
}

const PIN = /\b\d{6}\b/; // Indian PIN codes are 6 digits

/** A company name alone ("Sunline Cosmetics Pvt. Ltd.") has no address: an address has a number or several comma-separated parts. */
export function looksLikeAddress(text) {
  return /\d/.test(text) || String(text).split(',').filter((p) => p.trim()).length >= 3;
}

export function checkMandatory({ x }) {
  const out = [];

  // 1.5 Batch number
  if (!x.batch.present || !x.batch.value) {
    out.push(finding('1.5', 'MISSING_BATCH_NUMBER', 'No batch number ("Batch No.") is printed.'));
  } else if (x.batch.label && !/batch\s*no/i.test(x.batch.label)) {
    out.push(finding('1.5', 'BATCH_LABEL_INCORRECT', `Batch number is labelled "${x.batch.label}"; it must be labelled "Batch No.".`, { evidence: x.batch.label }));
  }

  // 1.6 Manufacturing date
  const mfg = x.mfgDate.present ? parseMonthYear(x.mfgDate.text) : null;
  if (!x.mfgDate.present) {
    out.push(finding('1.6', 'MISSING_MFG_DATE', 'No manufacturing date is printed.'));
  } else if (!mfg) {
    out.push(finding('1.6', 'MFG_DATE_FORMAT', `Manufacturing date "${x.mfgDate.text}" doesn't show a month and year.`, { evidence: x.mfgDate.text }));
  }

  // 1.7 Expiry
  const exp = x.expiry.present ? parseMonthYear(x.expiry.text) : null;
  if (!x.expiry.present) {
    out.push(finding('1.7', 'MISSING_EXPIRY', 'No expiry or "Use before" date is printed.'));
  } else {
    if (x.expiry.label && !/use\s*before|expiry|exp\b|expires/i.test(x.expiry.label)) {
      out.push(finding('1.7', 'EXPIRY_LABEL_INCORRECT', `Expiry is labelled "${x.expiry.label}"; it must say "Use before" or "Expiry".`, { evidence: x.expiry.label }));
    }
    if (!exp) {
      out.push(finding('1.7', 'EXPIRY_DATE_FORMAT', `Expiry "${x.expiry.text}" doesn't show a month and year.`, { evidence: x.expiry.text }));
    } else if (mfg && exp.year * 12 + exp.month <= mfg.year * 12 + mfg.month) {
      // Not in the rule sheet, but an expiry on or before the manufacturing date is clearly a misprint.
      out.push(finding('1.7', 'EXPIRY_BEFORE_MFG_DATE', `Expiry ${x.expiry.text} is not after the manufacturing date ${x.mfgDate.text}.`, { evidence: x.expiry.text }));
    }
  }

  // 1.8 Manufacturer name and full address with PIN.
  // We check one verbatim block rather than trusting the AI to split name and address (it doesn't do that consistently).
  const man = x.manufacturer;
  if (!man.present || !man.text) {
    const note = x.marketedBy ? ' Only a "Marketed by" address is printed, which does not replace the manufacturer.' : '';
    out.push(finding('1.8', 'MISSING_MANUFACTURER_DETAILS', `Manufacturer name and address are not printed.${note}`));
  } else if (!looksLikeAddress(man.text)) {
    out.push(finding('1.8', 'MISSING_MANUFACTURER_ADDRESS', `Manufacturer "${man.text}" is named but no address is printed.`, { evidence: man.text }));
  } else if (!PIN.test(man.text)) {
    out.push(finding('1.8', 'MANUFACTURER_PIN_MISSING', `Manufacturer address has no 6-digit PIN code: "${man.text}".`, { evidence: man.text }));
  }

  // 1.9 Licence number
  if (!x.licenceNumber.present || !x.licenceNumber.value) {
    out.push(finding('1.9', 'MISSING_LICENCE_NUMBER', 'No manufacturing licence number (Mfg. Lic. No.) is printed.'));
  }

  // 1.10 Customer care
  const { email, phone } = x.customerCare;
  if (!email && !phone) {
    out.push(finding('1.10', 'MISSING_CUSTOMER_CARE', 'No customer care email or phone number is printed.'));
  } else if (!email || !phone) {
    out.push(
      finding('1.10', 'CUSTOMER_CARE_INCOMPLETE', `Only ${email ? 'an email' : 'a phone number'} is given for customer care; both are preferred.`, { severity: 'warning' }),
    );
  }

  // 1.12 Directions and cautions
  if (!x.directions.present) out.push(finding('1.12', 'MISSING_DIRECTIONS', 'Directions for use are not printed.'));
  if (!x.cautions.present) out.push(finding('1.12', 'MISSING_CAUTIONS', 'Cautions are not printed.'));

  return out;
}
