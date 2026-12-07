// Shared Country Registry, Multi-Currency, E.164 Phone Engine & 10-Language Localization Helpers
// Used by Frontend (web/src/*), Mock Backend (mockapi.js), and Cloudflare Worker (src/index.js).
import { ALL_COUNTRIES, ALL_COUNTRY_MAP, COUNTRIES_BY_DIAL_DESC, PINNED_COUNTRY_CODES, allCountryOf, orderedCountries } from './countries.js';

export { ALL_COUNTRIES, ALL_COUNTRY_MAP, COUNTRIES_BY_DIAL_DESC, PINNED_COUNTRY_CODES, allCountryOf, orderedCountries };

// Core KHI Branch / Regional Currencies & Ministry Hubs
export const COUNTRIES = [
 { code:'ZM', name:'Zambia', flag:'🇿🇲', dial:'+260', currency:'ZMW', symbol:'K', currencies:['ZMW'], rateToZmw:1, hq:true, sampleMomo:'+260971000001' },
 { code:'ZA', name:'South Africa', flag:'🇿🇦', dial:'+27', currency:'ZAR', symbol:'R', currencies:['ZAR'], rateToZmw:1.45, sampleMomo:'+27821000004' },
 { code:'CD', name:'Democratic Republic of Congo', flag:'🇨🇩', dial:'+243', currency:'CDF', symbol:'FC', currencies:['CDF','USD'], rateToZmw:0.0095, sampleMomo:'+243811000001' },
 { code:'MZ', name:'Mozambique', flag:'🇲🇿', dial:'+258', currency:'MZN', symbol:'MT', currencies:['MZN','USD'], rateToZmw:0.42, sampleMomo:'+258841000001' },
 { code:'MW', name:'Malawi', flag:'🇲🇼', dial:'+265', currency:'MWK', symbol:'MK', currencies:['MWK'], rateToZmw:0.0155, sampleMomo:'+265991000001' },
 { code:'TZ', name:'Tanzania', flag:'🇹🇿', dial:'+255', currency:'TZS', symbol:'TSh', currencies:['TZS'], rateToZmw:0.0102, sampleMomo:'+255711000001' },
 { code:'KE', name:'Kenya', flag:'🇰🇪', dial:'+254', currency:'KES', symbol:'KSh', currencies:['KES','USD'], rateToZmw:0.21, sampleMomo:'+254712000001' },
 { code:'ZW', name:'Zimbabwe', flag:'🇿🇼', dial:'+263', currency:'USD', symbol:'$', currencies:['USD'], rateToZmw:27.0, sampleMomo:'+263771000001' },
 { code:'BW', name:'Botswana', flag:'🇧🇼', dial:'+267', currency:'BWP', symbol:'P', currencies:['BWP'], rateToZmw:1.98, sampleMomo:'+26771100001' },
 { code:'NA', name:'Namibia', flag:'🇳🇦', dial:'+264', currency:'NAD', symbol:'N$',currencies:['NAD'], rateToZmw:1.45, sampleMomo:'+264811000001' },
 { code:'GB', name:'United Kingdom', flag:'🇬🇧', dial:'+44', currency:'GBP', symbol:'£', currencies:['GBP'], rateToZmw:34.2, sampleMomo:'+447700900001' },
 { code:'US', name:'United States', flag:'🇺🇸', dial:'+1', currency:'USD', symbol:'$', currencies:['USD'], rateToZmw:27.0, sampleMomo:'+12025550101' }
];

export const CURRENCIES = {
 ZMW: { code:'ZMW', symbol:'K',   name:'Zambian Kwacha',    decimals:2 },
 ZAR: { code:'ZAR', symbol:'R',   name:'South African Rand', decimals:2 },
 MWK: { code:'MWK', symbol:'MK',  name:'Malawian Kwacha',   decimals:2 },
 TZS: { code:'TZS', symbol:'TSh', name:'Tanzanian Shilling',decimals:2 },
 CDF: { code:'CDF', symbol:'FC',  name:'Congolese Franc',   decimals:2 },
 MZN: { code:'MZN', symbol:'MT',  name:'Mozambican Metical',decimals:2 },
 KES: { code:'KES', symbol:'KSh', name:'Kenyan Shilling',   decimals:2 },
 USD: { code:'USD', symbol:'$',   name:'US Dollar',         decimals:2 },
 BWP: { code:'BWP', symbol:'P',   name:'Botswana Pula',     decimals:2 },
 NAD: { code:'NAD', symbol:'N$',  name:'Namibian Dollar',   decimals:2 },
 GBP: { code:'GBP', symbol:'£',   name:'British Pound',     decimals:2 },
 EUR: { code:'EUR', symbol:'€',   name:'Euro',              decimals:2 },
 CNY: { code:'CNY', symbol:'¥',   name:'Chinese Yuan',      decimals:2 },
 INR: { code:'INR', symbol:'₹',   name:'Indian Rupee',      decimals:2 }
};

export const LANGUAGES = [
 { code:'en',  short:'EN',  name:'English',           native:'English',    rtl:false },
 { code:'bem', short:'BEM', name:'Bemba',             native:'Icibemba',   rtl:false },
 { code:'ny',  short:'NY',  name:'Nyanja / Chichewa', native:'Chinyanja',  rtl:false },
 { code:'fr',  short:'FR',  name:'French',            native:'Français',   rtl:false },
 { code:'pt',  short:'PT',  name:'Portuguese',        native:'Português',  rtl:false },
 { code:'sw',  short:'SW',  name:'Swahili',           native:'Kiswahili',  rtl:false },
 { code:'es',  short:'ES',  name:'Spanish',           native:'Español',    rtl:false },
 { code:'ar',  short:'AR',  name:'Arabic',            native:'العربية',     rtl:true  },
 { code:'zh',  short:'ZH',  name:'Chinese',           native:'中文',        rtl:false },
 { code:'hi',  short:'HI',  name:'Hindi',             native:'हिन्दी',       rtl:false }
];

export const DEFAULT_RATES_TO_ZMW = Object.freeze({
 ZMW: 1,
 ZAR: 1.45,
 MWK: 0.0155,
 TZS: 0.0102,
 CDF: 0.0095,
 MZN: 0.42,
 KES: 0.21,
 USD: 27.0,
 BWP: 1.98,
 NAD: 1.45,
 GBP: 34.2,
 EUR: 29.2,
 CNY: 3.75,
 INR: 0.32
});

export const DEFAULT_INTL = {
 hqCountry: 'ZM',
 consolidationCurrency: 'ZMW',
 defaultLang: 'en',
 enabledCountries: COUNTRIES.map(c => c.code),
 enabledLanguages: LANGUAGES.map(l => l.code),
 ratesToZmw: { ...DEFAULT_RATES_TO_ZMW }
};

export function countryOf(code) {
 const c = String(code || 'ZM').toUpperCase();
 const preset = COUNTRIES.find(x => x.code === c);
 if (preset) return preset;
 const globalC = ALL_COUNTRY_MAP[c];
 if (globalC) {
  const cur = CURRENCIES[globalC.currency] ? globalC.currency : 'USD';
  const curObj = CURRENCIES[cur] || CURRENCIES.USD;
  return { ...globalC, currency: cur, symbol: curObj.symbol, currencies: cur === 'USD' ? ['USD'] : [cur, 'USD'] };
 }
 return COUNTRIES[0];
}

export function currencyOf(code) {
 const c = String(code || 'ZMW').toUpperCase();
 return CURRENCIES[c] || CURRENCIES.ZMW;
}

export function languageOf(code) {
 const l = String(code || 'en').toLowerCase();
 return LANGUAGES.find(x => x.code === l) || LANGUAGES[0];
}

export function isRtlLang(code) {
 return !!languageOf(code).rtl;
}

export function sanitizeIntl(raw) {
 const r = raw && typeof raw === 'object' ? raw : {};
 const rates = { ...DEFAULT_RATES_TO_ZMW };
 if (r.ratesToZmw && typeof r.ratesToZmw === 'object') {
  for (const [k, v] of Object.entries(r.ratesToZmw)) {
   if (CURRENCIES[k] && Number(v) > 0) rates[k] = Number(v);
  }
 }
 rates.ZMW = 1;
 const hq = ALL_COUNTRY_MAP[String(r.hqCountry || '').toUpperCase()] ? String(r.hqCountry).toUpperCase() : 'ZM';
 const cons = ['ZMW', 'USD'].includes(r.consolidationCurrency) ? r.consolidationCurrency : 'ZMW';
 const defLang = LANGUAGES.some(l => l.code === r.defaultLang) ? r.defaultLang : 'en';
 const enabledCountries = Array.isArray(r.enabledCountries) && r.enabledCountries.length
  ? [...new Set([hq, ...r.enabledCountries.filter(c => !!ALL_COUNTRY_MAP[String(c || '').toUpperCase()])])]
  : [...DEFAULT_INTL.enabledCountries];
 const enabledLanguages = Array.isArray(r.enabledLanguages) && r.enabledLanguages.length
  ? [...new Set(['en', ...r.enabledLanguages.filter(l => LANGUAGES.some(x => x.code === l))])]
  : [...DEFAULT_INTL.enabledLanguages];
 return { hqCountry: hq, consolidationCurrency: cons, defaultLang: defLang, enabledCountries, enabledLanguages, ratesToZmw: rates };
}

export function fmtMoney(n, currencyCode = 'ZMW') {
 const cur = currencyOf(currencyCode);
 const num = Number(n || 0);
 return `${cur.symbol} ${num.toLocaleString('en-US', { minimumFractionDigits: cur.decimals, maximumFractionDigits: cur.decimals })}`;
}

export function convertAmount(amount, fromCur = 'ZMW', toCur = 'ZMW', ratesToZmw = DEFAULT_RATES_TO_ZMW) {
 const n = Number(amount || 0);
 const f = String(fromCur || 'ZMW').toUpperCase();
 const t = String(toCur || 'ZMW').toUpperCase();
 if (f === t) return Math.round(n * 100) / 100;
 const rf = Number(ratesToZmw?.[f] ?? DEFAULT_RATES_TO_ZMW[f] ?? 1);
 const rt = Number(ratesToZmw?.[t] ?? DEFAULT_RATES_TO_ZMW[t] ?? 1);
 if (!(rf > 0 && rt > 0)) return Math.round(n * 100) / 100;
 return Math.round(((n * rf) / rt) * 100) / 100;
}

/* ========================================================================
 * GLOBAL E.164 PHONE NORMALIZATION, VALIDATION, DETECTION & SEARCH ENGINE
 * ======================================================================== */

const KEEP_LEADING_ZERO_CODES = new Set(['IT', 'CI', 'CG', 'GA', 'VA']);

function matchDialCountry(plusDigits, fallbackCountry = 'ZM') {
 const fb = allCountryOf(fallbackCountry);
 if (!plusDigits) return fb;
 const fbDial = fb.dial.replace(/\D/g, '');
 // Prefer fallback country if its dial code matches and another country shares the same root (+1 US/CA, +7 RU/KZ)
 if (plusDigits.startsWith(fbDial)) {
  const longerMatch = COUNTRIES_BY_DIAL_DESC.find(c => {
   const d = c.dial.replace(/\D/g, '');
   return d.length > fbDial.length && plusDigits.startsWith(d);
  });
  if (!longerMatch) return fb;
 }
 return COUNTRIES_BY_DIAL_DESC.find(c => plusDigits.startsWith(c.dial.replace(/\D/g, ''))) || fb;
}

export function detectPhoneCountry(phone, fallbackCountry = 'ZM') {
 const s = String(phone || '').trim();
 const fb = allCountryOf(fallbackCountry);
 if (!s) return fb;
 if (s.startsWith('+') || s.startsWith('00')) {
  let d = s.replace(/\D/g, '');
  if (s.startsWith('00') && d.startsWith('00')) d = d.slice(2);
  if (d) return matchDialCountry(d, fallbackCountry);
 }
 const d = s.replace(/\D/g, '');
 if (d.startsWith('260') && (d.length === 12 || d.length === 13)) return allCountryOf('ZM');
 if (fb.code === 'ZM' && d.length === 10 && /^0(95|96|97|76|77|55|56|57)/.test(d)) return allCountryOf('ZM');
 return fb;
}

export function parseE164(raw, countryCode = 'ZM') {
 const s = String(raw || '').trim();
 if (!s) return { ok: false, e164: null, country: allCountryOf(countryCode), national: '', reason: 'empty' };
 let d = s.replace(/\D/g, '');
 if (!d) return { ok: false, e164: null, country: allCountryOf(countryCode), national: '', reason: 'digits' };

 const explicitIntl = s.startsWith('+') || s.startsWith('00');
 if (s.startsWith('00') && d.startsWith('00')) d = d.slice(2);

 let c = explicitIntl ? matchDialCountry(d, countryCode) : allCountryOf(countryCode);
 let dialDigits = c.dial.replace(/\D/g, '');
 let national = '';

 if (explicitIntl) {
  if (d.startsWith(dialDigits)) {
   national = d.slice(dialDigits.length);
  } else {
   // Unknown international prefix fallback (still check ITU E.164 bounds 7..15 digits)
   return /^\d{7,15}$/.test(d)
    ? { ok: true, e164: '+' + d, country: c, national: d, reason: null }
    : { ok: false, e164: null, country: c, national: d, reason: 'length' };
  }
 } else {
  // User did not type + or 00; check if they typed the selected country's dial digits (e.g. 260971234567 or 2600971234567)
  if (d.startsWith(dialDigits) && (d.length >= dialDigits.length + c.min)) {
   national = d.slice(dialDigits.length);
  } else {
   national = d;
  }
 }

 // Strip trunk '0' after country dial code (e.g. +260 0971234567 -> +260971234567; 07700900123 in GB -> +447700900123)
 if (!KEEP_LEADING_ZERO_CODES.has(c.code) && national.startsWith('0') && national.length > c.min) {
  national = national.slice(1);
 }

 const full = dialDigits + national;
 if (full.length < 7 || full.length > 15) {
  return { ok: false, e164: null, country: c, national, reason: 'length' };
 }
 if (national.length < c.min || national.length > c.max) {
  return { ok: false, e164: null, country: c, national, reason: 'country_length' };
 }
 return { ok: true, e164: '+' + full, country: c, national, reason: null };
}

export function toE164(raw, countryCode = 'ZM') {
 const res = parseE164(raw, countryCode);
 return res.ok ? res.e164 : null;
}

// Backwards-compatible alias
export function intlPhone(raw, countryCode = 'ZM') {
 return toE164(raw, countryCode);
}

export function validateE164(raw, countryCode = 'ZM') {
 const s = String(raw || '').trim();
 const c = allCountryOf(countryCode);
 if (!s) return { ok: false, e164: null, country: c, error: `Enter a valid phone number, e.g. ${c.sampleMomo}.` };
 const res = parseE164(s, countryCode);
 if (res.ok) return { ok: true, e164: res.e164, country: res.country, national: res.national, error: null };
 const rc = res.country || c;
 const lenMsg = rc.min === rc.max ? `${rc.min} digits` : `${rc.min}-${rc.max} digits`;
 return {
  ok: false,
  e164: null,
  country: rc,
  error: `Enter a valid phone number for ${rc.name} (${rc.dial}, ${lenMsg}, e.g. ${rc.sampleMomo}).`
 };
}

export function formatPhoneDisplay(raw, fallbackCountry = 'ZM') {
 const s = String(raw || '').trim();
 if (!s) return '';
 const e164 = toE164(s, fallbackCountry) || (s.startsWith('+') ? s : null);
 if (!e164) return s;
 const digits = e164.slice(1);
 const c = matchDialCountry(digits, fallbackCountry);
 const dialDigits = c.dial.replace(/\D/g, '');
 if (!digits.startsWith(dialDigits)) return e164;
 const nat = digits.slice(dialDigits.length);
 if (!nat) return c.dial;
 if (c.code === 'ZM' && nat.length === 9) return `${c.dial} ${nat.slice(0, 2)} ${nat.slice(2, 5)} ${nat.slice(5)}`;
 if ((c.code === 'ZA' || c.code === 'CD' || c.code === 'MZ' || c.code === 'MW' || c.code === 'TZ' || c.code === 'KE' || c.code === 'ZW') && nat.length === 9) {
  return `${c.dial} ${nat.slice(0, 2)} ${nat.slice(2, 5)} ${nat.slice(5)}`;
 }
 if (c.dial === '+1' && nat.length === 10) return `+1 ${nat.slice(0, 3)} ${nat.slice(3, 6)} ${nat.slice(6)}`;
 if (c.code === 'GB' && nat.length === 10) return `+44 ${nat.slice(0, 4)} ${nat.slice(4)}`;
 if (nat.length >= 8) return `${c.dial} ${nat.slice(0, 3)} ${nat.slice(3, 6)} ${nat.slice(6)}`;
 if (nat.length >= 5) return `${c.dial} ${nat.slice(0, 3)} ${nat.slice(3)}`;
 return `${c.dial} ${nat}`;
}

export function phoneSearchVariants(raw, fallbackCountry = 'ZM') {
 const s = String(raw || '').trim();
 if (!s) return [];
 const out = new Set([s]);
 const d = s.replace(/\D/g, '');
 const e = toE164(s, fallbackCountry);
 if (e) {
  out.add(e);
  out.add(e.slice(1));
  const c = detectPhoneCountry(e, fallbackCountry);
  const dialD = c.dial.replace(/\D/g, '');
  if (e.slice(1).startsWith(dialD)) {
   const nat = e.slice(1 + dialD.length);
   if (nat) {
    out.add(nat);
    out.add('0' + nat);
   }
  }
 }
 if (d) {
  out.add(d);
  if (d.length === 10 && d.startsWith('0')) out.add('+260' + d.slice(1));
  if (d.length === 12 && d.startsWith('260')) out.add('0' + d.slice(3));
 }
 return [...out].filter(Boolean);
}

export function phoneMatches(storedPhone, query, fallbackCountry = 'ZM') {
 const q = String(query || '').trim();
 if (!q) return true;
 const p = String(storedPhone || '').trim();
 if (!p) return false;
 if (p.toLowerCase().includes(q.toLowerCase())) return true;
 const qDigits = q.replace(/\D/g, '');
 if (!qDigits) return false;
 const pDigits = p.replace(/\D/g, '');
 const e = toE164(p, fallbackCountry);
 const eDigits = e ? e.slice(1) : pDigits;
 if (pDigits.includes(qDigits) || eDigits.includes(qDigits)) return true;
 if (qDigits.startsWith('0') && qDigits.length >= 3 && eDigits.includes(qDigits.slice(1))) return true;
 const qE164 = toE164(q, fallbackCountry);
 if (qE164 && e === qE164) return true;
 return false;
}

export function validateMomoForCountry(raw, countryCode = 'ZM') {
 const s = String(raw || '').trim();
 if (!s) return { ok: true, val: null };
 const c = countryOf(countryCode);
 const norm = toE164(s, c.code);
 if (!norm || !norm.startsWith(c.dial)) {
  return { ok: false, val: null, error: `Enter a valid ${c.name} mobile-money number starting with ${c.dial} (e.g. ${c.sampleMomo}).` };
 }
 return { ok: true, val: norm };
}

/* ========================================================================
 * LOCALIZED SMS, OTP & ANNOUNCEMENT TEMPLATES (10 LANGUAGES)
 * ======================================================================== */

export function formatOtpSms({ lang = 'en', code }) {
 const l = String(lang || 'en').toLowerCase();
 switch (l) {
  case 'bem': return `KHI: Namba yenu iya kushingilisha ni: ${code}. Ikapwa mu ma miniti 10.`;
  case 'ny':  return `KHI: Nambala yanu yotsimikizira ndi: ${code}. Itha m'mphindi 10.`;
  case 'fr':  return `Votre code de vérification Kingdom Heralds est : ${code}. Il expire dans 10 minutes.`;
  case 'pt':  return `O seu código de verificação Kingdom Heralds é: ${code}. Expira em 10 minutos.`;
  case 'sw':  return `Nambari yako ya uthibitisho ya Kingdom Heralds ni: ${code}. Itaisha muda baada ya dakika 10.`;
  case 'es':  return `Su código de verificación de Kingdom Heralds es: ${code}. Caduca en 10 minutos.`;
  case 'ar':  return `رمز التحقق الخاص بك من Kingdom Heralds هو: ${code}. تنتهي صلاحيته خلال 10 دقائق.`;
  case 'zh':  return `您的 Kingdom Heralds 验证码为：${code}，10 分钟内有效。`;
  case 'hi':  return `आपका Kingdom Heralds सत्यापन कोड है: ${code}। यह 10 मिनट में समाप्त होगा।`;
  default:    return `Your Kingdom Heralds verification code is: ${code}. It expires in 10 minutes.`;
 }
}

export function formatReceiptSms({ lang = 'en', kind = 'offering', receiptNo, category, amountStr, programTitle }) {
 const l = String(lang || 'en').toLowerCase();
 if (kind === 'pledge') {
  const prog = programTitle || '';
  switch (l) {
   case 'bem': return `Risiti ${receiptNo}: Ukufwikisha kwenu ukwa ${amountStr}${prog ? ' pa ' + prog : ''} kwapokelelwa. Lesa amupaale!`;
   case 'ny':  return `Risiti ${receiptNo}: Kulipira lonjezo kwanu kwa ${amountStr}${prog ? ' pa ' + prog : ''} kwalandiridwa. Mulungu akudalitseni!`;
   case 'fr':  return `Reçu ${receiptNo} : Paiement d'engagement de ${amountStr}${prog ? ' pour ' + prog : ''} reçu. Que Dieu vous bénisse !`;
   case 'pt':  return `Recibo ${receiptNo}: Pagamento de voto de ${amountStr}${prog ? ' para ' + prog : ''} recebido. Deus o abençoe!`;
   case 'sw':  return `Risiti ${receiptNo}: Malipo ya ahadi ya ${amountStr}${prog ? ' kwa ' + prog : ''} yamepokelewa. Mungu akubariki!`;
   case 'es':  return `Recibo ${receiptNo}: Pago de promesa de ${amountStr}${prog ? ' para ' + prog : ''} recibido. ¡Dios le bendiga!`;
   case 'ar':  return `إيصال ${receiptNo}: تم استلام دفعة تعهد بقيمة ${amountStr}${prog ? ' لـ ' + prog : ''}. بارككم الله!`;
   case 'zh':  return `收据 ${receiptNo}：已收到${prog ? '「' + prog + '」的' : ''}认捐付款 ${amountStr}。愿神赐福予您！`;
   case 'hi':  return `रसीद ${receiptNo}: ${prog ? prog + ' के लिए ' : ''}${amountStr} का संकल्प भुगतान प्राप्त हुआ। ईश्वर आपको आशीष दे!`;
   default:    return `Receipt ${receiptNo}: Pledge payment of ${amountStr}${prog ? ' for ' + prog : ''} received. God bless you!`;
  }
 }
 switch (l) {
  case 'bem': return `Risiti ${receiptNo}: Twatotela pa ${category} yenu iya ${amountStr}. Lesa amupaale!`;
  case 'ny':  return `Risiti ${receiptNo}: Zikomo chifukwa cha ${category} yanu ya ${amountStr}. Mulungu akudalitseni!`;
  case 'fr':  return `Reçu ${receiptNo} : Merci pour votre ${category} de ${amountStr}. Que Dieu vous bénisse !`;
  case 'pt':  return `Recibo ${receiptNo}: Obrigado pela sua ${category} de ${amountStr}. Deus o abençoe!`;
  case 'sw':  return `Risiti ${receiptNo}: Asante kwa ${category} yako ya ${amountStr}. Mungu akubariki!`;
  case 'es':  return `Recibo ${receiptNo}: Gracias por su ${category} de ${amountStr}. ¡Dios le bendiga!`;
  case 'ar':  return `إيصال ${receiptNo}: شكراً على ${category} بقيمة ${amountStr}. بارككم الله!`;
  case 'zh':  return `收据 ${receiptNo}：感谢您的 ${category} 奉献 ${amountStr}。愿神赐福予您！`;
  case 'hi':  return `रसीद ${receiptNo}: आपके ${amountStr} के ${category} के लिए धन्यवाद। ईश्वर आपको आशीष दे!`;
  default:    return `Receipt ${receiptNo}: Thank you for your ${category} of ${amountStr}. God bless you!`;
 }
}

export function formatPledgeNote({ lang = 'en', amountStr, programTitle = '' }) {
 const l = String(lang || 'en').toLowerCase();
 switch (l) {
  case 'bem': return `Ukufwikisha kwenu ukwa ${amountStr} pa ${programTitle} kwapokelelwa.`;
  case 'ny':  return `Kulipira kwanu kwa ${amountStr} pa ${programTitle} kwalandiridwa.`;
  case 'fr':  return `Paiement de ${amountStr} pour ${programTitle} enregistré.`;
  case 'pt':  return `Pagamento de ${amountStr} para ${programTitle} registado.`;
  case 'sw':  return `Malipo ya ${amountStr} kwa ${programTitle} yamepokelewa.`;
  case 'es':  return `Pago de ${amountStr} para ${programTitle} registrado.`;
  case 'ar':  return `تم تسجيل دفعة بقيمة ${amountStr} لصالح ${programTitle}.`;
  case 'zh':  return `已记录 ${programTitle} 的付款 ${amountStr}。`;
  case 'hi':  return `${programTitle} के लिए ${amountStr} का भुगतान दर्ज किया गया।`;
  default:    return `Payment of ${amountStr} received for ${programTitle}.`;
 }
}

export function countryTzOffset(countryCode = 'ZM') {
 const c = String(countryCode || 'ZM').toUpperCase();
 if (c === 'TZ' || c === 'KE' || c === 'UG' || c === 'ET' || c === 'SA') return { offsetStr: '+03:00', offsetMins: 180 };
 if (c === 'AE') return { offsetStr: '+04:00', offsetMins: 240 };
 if (c === 'IN') return { offsetStr: '+05:30', offsetMins: 330 };
 if (c === 'CN' || c === 'SG' || c === 'HK') return { offsetStr: '+08:00', offsetMins: 480 };
 if (c === 'FR' || c === 'ES' || c === 'DE' || c === 'NG' || c === 'CD' || c === 'AO') return { offsetStr: '+01:00', offsetMins: 60 };
 if (c === 'GB' || c === 'PT' || c === 'GH') return { offsetStr: '+00:00', offsetMins: 0 };
 if (c === 'BR') return { offsetStr: '-03:00', offsetMins: -180 };
 if (c === 'US' || c === 'CA') return { offsetStr: '-05:00', offsetMins: -300 };
 return { offsetStr: '+02:00', offsetMins: 120 };
}

export function formatDateDDMMYYYY(dateStr) {
 const m = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
 return m ? `${m[3]}/${m[2]}/${m[1]}` : String(dateStr || '');
}

export function formatShortDayDate(dateStr) {
 const d = String(dateStr || '').trim();
 if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return formatDateDDMMYYYY(d) || d;
 try {
  return new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
 } catch {
  return formatDateDDMMYYYY(d);
 }
}

export function parseEventStartMs(dateStr, timeStr = '09:00', countryCode = 'ZM') {
 const d = String(dateStr || '').trim();
 if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
 const tm = /^\d{2}:\d{2}/.test(String(timeStr || '')) ? String(timeStr).slice(0, 5) : '09:00';
 const { offsetStr } = countryTzOffset(countryCode);
 const ms = Date.parse(`${d}T${tm}:00${offsetStr}`);
 return Number.isFinite(ms) ? ms : null;
}

function localDayStartMs(ms, offsetMins) {
 const localMs = ms + offsetMins * 60000;
 const d = new Date(localMs);
 return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - offsetMins * 60000;
}

function formatLocalHHMM(ms, offsetMins) {
 const d = new Date(ms + offsetMins * 60000);
 return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
}

export function formatCountdown(diffMs) {
 const totalMins = Math.max(0, Math.round(diffMs / 60000));
 const days = Math.floor(totalMins / 1440);
 const hrs = Math.floor((totalMins % 1440) / 60);
 const mins = totalMins % 60;
 if (days > 0) return hrs > 0 ? `In ${days} day${days === 1 ? '' : 's'}, ${hrs} hr${hrs === 1 ? '' : 's'}` : `In ${days} day${days === 1 ? '' : 's'}`;
 if (hrs > 0) return mins > 0 ? `In ${hrs} hr${hrs === 1 ? '' : 's'}, ${mins} min${mins === 1 ? '' : 's'}` : `In ${hrs} hr${hrs === 1 ? '' : 's'}`;
 if (mins > 0) return `In ${mins} min${mins === 1 ? '' : 's'}`;
 return 'Due now';
}

export function computeDutySchedule(assignment, opts = {}) {
 const nowMs = opts.nowMs ?? Date.now();
 const dispatchTime = /^\d{2}:\d{2}/.test(String(opts.dispatchTime || '')) ? String(opts.dispatchTime).slice(0, 5) : '09:00';
 const globalDeptSmsOn = opts.globalDeptSmsOn !== false;
 const deptActive = opts.deptActive !== false;
 const countryCode = opts.countryCode || assignment?.country_code || 'ZM';
 const { offsetMins } = countryTzOffset(countryCode);
 const startDate = assignment?.start_date || assignment?.event_date || assignment?.service_date || '';
 const startTime = /^\d{2}:\d{2}/.test(String(assignment?.start_time || assignment?.event_time || assignment?.service_time || ''))
  ? String(assignment?.start_time || assignment?.event_time || assignment?.service_time).slice(0, 5)
  : '09:00';
 const startMs = parseEventStartMs(startDate, startTime, countryCode);
 const cadenceRule = 'Every 2 days + Final 30 mins prior';

 if (!startMs || assignment?.cancelled || assignment?.active === false || nowMs >= startMs) {
  return {
   status: 'Completed',
   statusCode: 'completed',
   cadenceRule,
   nextKind: null,
   dueNowKind: null,
   nextAtMs: null,
   nextAtIso: null,
   nextLabel: 'Completed',
   final30AtMs: startMs ? startMs - 1800000 : null,
   startMs,
   startTime
  };
 }

 const final30AtMs = startMs - 30 * 60 * 1000;
 if (!globalDeptSmsOn || !deptActive || assignment?.sms_enabled === false) {
  return {
   status: 'Paused',
   statusCode: 'paused',
   cadenceRule,
   nextKind: null,
   dueNowKind: null,
   nextAtMs: null,
   nextAtIso: null,
   nextLabel: 'Paused',
   final30AtMs,
   startMs,
   startTime
  };
 }

 if (assignment?.urgent_30m_sent) {
  return {
   status: '30-Min Alert Sent',
   statusCode: 'alert_30m_sent',
   cadenceRule,
   nextKind: null,
   dueNowKind: null,
   nextAtMs: null,
   nextAtIso: null,
   nextLabel: `Starts at ${startTime}`,
   final30AtMs,
   startMs,
   startTime
  };
 }

 const hoursLeft = (startMs - nowMs) / 3600000;
 const cutoffMs = startMs - 48 * 3600000;
 const [dh, dm] = dispatchTime.split(':').map(Number);
 const dispatchOffsetMs = ((dh || 9) * 60 + (dm || 0)) * 60000;

 if (hoursLeft <= 48) {
  const alertHHMM = formatLocalHHMM(final30AtMs, offsetMins);
  const due = nowMs >= final30AtMs;
  return {
   status: 'Scheduled',
   statusCode: 'scheduled',
   cadenceRule,
   nextKind: 'urgent_30m',
   dueNowKind: due ? 'urgent_30m' : null,
   nextAtMs: final30AtMs,
   nextAtIso: new Date(final30AtMs).toISOString(),
   nextLabel: due ? `Final 30-min alert at ${alertHHMM} (Due now)` : `Final 30-min alert at ${alertHHMM}`,
   final30AtMs,
   startMs,
   startTime
  };
 }

 let nextTwoDayMs;
 if (assignment?.last_two_day_sent_at) {
  const lastMs = Date.parse(assignment.last_two_day_sent_at);
  const targetDayStart = localDayStartMs(lastMs + 48 * 3600000, offsetMins);
  nextTwoDayMs = targetDayStart + dispatchOffsetMs;
  if (nextTwoDayMs < lastMs + 36 * 3600000) nextTwoDayMs += 24 * 3600000;
 } else {
  const todayStart = localDayStartMs(nowMs, offsetMins);
  const todaySlot = todayStart + dispatchOffsetMs;
  nextTwoDayMs = nowMs <= todaySlot ? todaySlot : todaySlot + 24 * 3600000;
 }

 if (nextTwoDayMs >= cutoffMs) {
  const alertHHMM = formatLocalHHMM(final30AtMs, offsetMins);
  return {
   status: 'Scheduled',
   statusCode: 'scheduled',
   cadenceRule,
   nextKind: 'urgent_30m',
   dueNowKind: nowMs >= final30AtMs ? 'urgent_30m' : null,
   nextAtMs: final30AtMs,
   nextAtIso: new Date(final30AtMs).toISOString(),
   nextLabel: `Final 30-min alert at ${alertHHMM}`,
   final30AtMs,
   startMs,
   startTime
  };
 }

 const dueNow = nowMs >= nextTwoDayMs;
 return {
  status: 'Scheduled',
  statusCode: 'scheduled',
  cadenceRule,
  nextKind: 'two_day',
  dueNowKind: dueNow ? 'two_day' : null,
  nextAtMs: nextTwoDayMs,
  nextAtIso: new Date(nextTwoDayMs).toISOString(),
  nextLabel: `${formatCountdown(nextTwoDayMs - nowMs)} (${formatLocalHHMM(nextTwoDayMs, offsetMins)})`,
  final30AtMs,
  startMs,
  startTime
 };
}

export function formatDutySms({
 lang = 'en',
 kind = 'two_day',
 memberName = 'Member',
 departmentName = 'Department',
 eventTitle = 'Church Service',
 dateStr = '',
 timeStr = '09:00',
 venue = 'Church Auditorium',
 customDuties = '',
 isLead = false,
 isDefaultFallback = false,
 defaultLeadRole = '',
 leadName = '',
 teamSummary = '',
 taskTitle = '',
 reportingTime = ''
}) {
 const l = String(lang || 'en').toLowerCase();
 const dt = formatDateDDMMYYYY(dateStr) || String(dateStr || '');
 const dayDt = formatShortDayDate(dateStr) || dt;
 const tm = String(timeStr || '09:00').slice(0, 5);
 const vn = String(venue || 'Main Sanctuary').trim();
 const duty = String(customDuties || 'Serve in your assigned department').trim().replace(/\.+$/, '');
 const mem = String(memberName || 'Member').trim();
 const dept = String(departmentName || 'Department').trim();
 const title = String(eventTitle || 'Church Event').trim();
 const lead = String(leadName || '').trim();
 const task = String(taskTitle || '').trim().replace(/\.+$/, '');
 const rep = /^\d{2}:\d{2}/.test(String(reportingTime || '').trim()) ? String(reportingTime).trim().slice(0, 5) : '';
 const team = String(teamSummary || '').trim();

 if (isLead) {
  const ownEn = task ? ` Your duty: ${task}.` : '';
  const teamEn = team ? ` Team: ${team}.` : '';
  if (isDefaultFallback) {
   const isAsst = defaultLeadRole === 'assistant';
   const roleByLang = {
    en: isAsst ? 'Assistant Department Head' : 'Department Head',
    bem: isAsst ? 'Umwina Wa Bubili Ku Ciputulwa' : 'Umukalamba Wa Ciputulwa',
    ny: isAsst ? 'Wachiwiri Wa Mtsogoleri Wa Dipatimenti' : 'Mtsogoleri Wa Dipatimenti',
    fr: isAsst ? 'Responsable Adjoint du Département' : 'Responsable du Département',
    pt: isAsst ? 'Líder Adjunto do Departamento' : 'Líder do Departamento',
    sw: isAsst ? 'Kiongozi Msaidizi wa Idara' : 'Kiongozi wa Idara',
    es: isAsst ? 'Subjefe de Departamento' : 'Jefe de Departamento',
    ar: isAsst ? 'نائب رئيس القسم' : 'رئيس القسم',
    zh: isAsst ? '部门副领袖' : '部门领袖',
    hi: isAsst ? 'सहायक विभाग प्रमुख' : 'विभाग प्रमुख'
   };
   const rTitle = roleByLang[l] || roleByLang.en;
   if (kind === 'urgent_30m') {
    switch (l) {
     case 'bem': return `[KHI URGENT - 30 MINS] Shalom ${mem} (DEFAULT DUTY LEAD — ${rTitle}), ${dept} pa "${title}" iletampa mu ma miniti 30 (${tm}) pa ${vn}.${task ? ` Umulimo wenu: ${task}.` : ''}${team ? ` Ibumba: ${team}.` : ''}`;
     case 'ny':  return `[KHI URGENT - 30 MINS] Shalom ${mem} (MTSOGOLERI WOYANG'ANIRA — ${rTitle}), ${dept} pa "${title}" ikuyamba m'mphindi 30 (${tm}) pa ${vn}.${task ? ` Ntchito yanu: ${task}.` : ''}${team ? ` Gulu: ${team}.` : ''}`;
     case 'fr':  return `[KHI URGENT - 30 MIN] Shalom ${mem} (RESPONSABLE PAR DÉFAUT — ${rTitle}), ${dept} pour "${title}" commence dans 30 min (${tm}) à ${vn}.${task ? ` Votre tâche : ${task}.` : ''}${team ? ` Équipe : ${team}.` : ''}`;
     case 'pt':  return `[KHI URGENTE - 30 MIN] Shalom ${mem} (LÍDER PADRÃO — ${rTitle}), ${dept} em "${title}" começa em 30 min (${tm}) em ${vn}.${task ? ` Sua tarefa: ${task}.` : ''}${team ? ` Equipa: ${team}.` : ''}`;
     case 'sw':  return `[KHI HARAKA - DAKIKA 30] Shalom ${mem} (KIONGOZI WA KAWAIDA — ${rTitle}), ${dept} kwa "${title}" inaanza baada ya dakika 30 (${tm}) katika ${vn}.${task ? ` Jukumu lako: ${task}.` : ''}${team ? ` Timu: ${team}.` : ''}`;
     case 'es':  return `[KHI URGENTE - 30 MIN] Shalom ${mem} (RESPONSABLE POR DEFECTO — ${rTitle}), ${dept} para "${title}" comienza en 30 min (${tm}) en ${vn}.${task ? ` Su tarea: ${task}.` : ''}${team ? ` Equipo: ${team}.` : ''}`;
     case 'ar':  return `[KHI عاجل - 30 دقيقة] شالوم ${mem} (المسؤول الافتراضي — ${rTitle})، ${dept} لفعالية "${title}" يبدأ خلال 30 دقيقة (${tm}) في ${vn}.${task ? ` مهمتك: ${task}.` : ''}${team ? ` الفريق: ${team}.` : ''}`;
     case 'zh':  return `[KHI 紧急 - 30分钟] 平安 ${mem}（默认负责人 — ${rTitle}），「${title}」的 ${dept} 将于30分钟后（${tm}）在 ${vn} 开始。${task ? `您的职责：${task}。` : ''}${team ? `团队：${team}。` : ''}`;
     case 'hi':  return `[KHI आवश्यक - 30 मिनट] शालोम ${mem} (डिफ़ॉल्ट प्रभारी — ${rTitle}), "${title}" के लिए ${dept} 30 मिनट में (${tm}) ${vn} पर शुरू होगा।${task ? ` आपका कार्य: ${task}।` : ''}${team ? ` टीम: ${team}।` : ''}`;
     default:    return `[KHI URGENT - 30 MINS] Shalom ${mem} (DEFAULT DUTY LEAD — ${rTitle}), ${dept} for "${title}" starts in 30 mins (${tm}) at ${vn}. Leading by default (Department Leadership).${ownEn}${teamEn}`;
    }
   }
   switch (l) {
    case 'bem': return `[KHI] Shalom ${mem}, ukukumbushako umulimo (${rTitle} — Default Duty Lead) ku ${dept} pa ${dayDt} pali ${tm} (${vn}) — "${title}".${task ? ` Umulimo wenu: ${task}.` : ''}${team ? ` Ibumba: ${team}.` : ''}`;
    case 'ny':  return `[KHI] Shalom ${mem}, monga ${rTitle} ndinu WOYANG'ANIRA (Default — Department Leadership) wa ${dept} pa ${dayDt} nthawi ya ${tm} (${vn}) — "${title}".${task ? ` Ntchito yanu: ${task}.` : ''}${team ? ` Gulu: ${team}.` : ''}`;
    case 'fr':  return `[KHI] Shalom ${mem}, en tant que ${rTitle} vous êtes RESPONSABLE PAR DÉFAUT pour ${dept} le ${dayDt} à ${tm} (${vn}) — "${title}".${task ? ` Votre tâche : ${task}.` : ''}${team ? ` Équipe : ${team}.` : ''}`;
    case 'pt':  return `[KHI] Shalom ${mem}, como ${rTitle} é o RESPONSÁVEL PADRÃO de ${dept} em ${dayDt} às ${tm} (${vn}) — "${title}".${task ? ` Sua tarefa: ${task}.` : ''}${team ? ` Equipa: ${team}.` : ''}`;
    case 'sw':  return `[KHI] Shalom ${mem}, kama ${rTitle} wewe ni KIONGOZI WA KAWAIDA wa ${dept} tarehe ${dayDt} saa ${tm} (${vn}) — "${title}".${task ? ` Jukumu lako: ${task}.` : ''}${team ? ` Timu: ${team}.` : ''}`;
    case 'es':  return `[KHI] Shalom ${mem}, como ${rTitle} usted es RESPONSABLE POR DEFECTO de ${dept} el ${dayDt} a las ${tm} (${vn}) — "${title}".${task ? ` Su tarea: ${task}.` : ''}${team ? ` Equipo: ${team}.` : ''}`;
    case 'ar':  return `[KHI] شالوم ${mem}، بصفتك ${rTitle} فأنت المسؤول الافتراضي لقسم ${dept} بتاريخ ${dayDt} الساعة ${tm} (${vn}) — "${title}".${task ? ` مهمتك: ${task}.` : ''}${team ? ` الفريق: ${team}.` : ''}`;
    case 'zh':  return `[KHI] 平安 ${mem}，作为${rTitle}，您是 ${dayDt} ${tm}（${vn}）「${title}」${dept} 的默认负责人（部门领袖默认带队）。${task ? `您的职责：${task}。` : ''}${team ? `团队：${team}。` : ''}`;
    case 'hi':  return `[KHI] शालोम ${mem}, ${rTitle} के रूप में आप ${dayDt} को ${tm} (${vn}) — "${title}" के लिए ${dept} के डिफ़ॉल्ट प्रभारी हैं।${task ? ` आपका कार्य: ${task}।` : ''}${team ? ` टीम: ${team}।` : ''}`;
    default:    return `[KHI] Shalom ${mem}, as ${rTitle} you are DUTY LEAD IN CHARGE (Default — Department Leadership) for ${dept} on ${dayDt} at ${tm} (${vn}) — "${title}".${ownEn}${teamEn}`;
   }
  }
  if (kind === 'urgent_30m') {
   switch (l) {
    case 'bem': return `[KHI URGENT - 30 MINS] Shalom ${mem} (UMUKALAMBA WA BUSHIKE), ${dept} pa "${title}" iletampa mu ma miniti 30 (${tm}) pa ${vn}.${task ? ` Umulimo wenu: ${task}.` : ''}${team ? ` Ibumba: ${team}.` : ''}`;
    case 'ny':  return `[KHI URGENT - 30 MINS] Shalom ${mem} (WOYANG'ANIRA TSIKU), ${dept} pa "${title}" ikuyamba m'mphindi 30 (${tm}) pa ${vn}.${task ? ` Ntchito yanu: ${task}.` : ''}${team ? ` Gulu: ${team}.` : ''}`;
    case 'fr':  return `[KHI URGENT - 30 MIN] Shalom ${mem} (RESPONSABLE DU JOUR), ${dept} pour "${title}" commence dans 30 min (${tm}) à ${vn}.${task ? ` Votre tâche : ${task}.` : ''}${team ? ` Équipe : ${team}.` : ''}`;
    case 'pt':  return `[KHI URGENTE - 30 MIN] Shalom ${mem} (RESPONSÁVEL DO DIA), ${dept} em "${title}" começa em 30 min (${tm}) em ${vn}.${task ? ` Sua tarefa: ${task}.` : ''}${team ? ` Equipa: ${team}.` : ''}`;
    case 'sw':  return `[KHI HARAKA - DAKIKA 30] Shalom ${mem} (KIONGOZI WA SIKU), ${dept} kwa "${title}" inaanza baada ya dakika 30 (${tm}) katika ${vn}.${task ? ` Jukumu lako: ${task}.` : ''}${team ? ` Timu: ${team}.` : ''}`;
    case 'es':  return `[KHI URGENTE - 30 MIN] Shalom ${mem} (RESPONSABLE DEL DÍA), ${dept} para "${title}" comienza en 30 min (${tm}) en ${vn}.${task ? ` Su tarea: ${task}.` : ''}${team ? ` Equipo: ${team}.` : ''}`;
    case 'ar':  return `[KHI عاجل - 30 دقيقة] شالوم ${mem} (مسؤول اليوم)، ${dept} لفعالية "${title}" يبدأ خلال 30 دقيقة (${tm}) في ${vn}.${task ? ` مهمتك: ${task}.` : ''}${team ? ` الفريق: ${team}.` : ''}`;
    case 'zh':  return `[KHI 紧急 - 30分钟] 平安 ${mem}（当日负责人），「${title}」的 ${dept} 将于30分钟后（${tm}）在 ${vn} 开始。${task ? `您的职责：${task}。` : ''}${team ? `团队：${team}。` : ''}`;
    case 'hi':  return `[KHI आवश्यक - 30 मिनट] शालोम ${mem} (आज के प्रभारी), "${title}" के लिए ${dept} 30 मिनट में (${tm}) ${vn} पर शुरू होगा।${task ? ` आपका कार्य: ${task}।` : ''}${team ? ` टीम: ${team}।` : ''}`;
    default:    return `[KHI URGENT - 30 MINS] Shalom ${mem} (DUTY LEAD IN CHARGE), ${dept} for "${title}" starts in 30 mins (${tm}) at ${vn}.${ownEn}${teamEn}`;
   }
  }
  switch (l) {
   case 'bem': return `[KHI] Shalom ${mem}, muli UMUKALAMBA WA MULIMO (Duty Lead) ku ${dept} pa ${dayDt} pali ${tm} (${vn}) — "${title}".${task ? ` Umulimo wenu: ${task}.` : ''}${team ? ` Ibumba: ${team}.` : ''}`;
   case 'ny':  return `[KHI] Shalom ${mem}, ndinu WOYANG'ANIRA TSIKU (Duty Lead) wa ${dept} pa ${dayDt} nthawi ya ${tm} (${vn}) — "${title}".${task ? ` Ntchito yanu: ${task}.` : ''}${team ? ` Gulu: ${team}.` : ''}`;
   case 'fr':  return `[KHI] Shalom ${mem}, vous êtes RESPONSABLE DU JOUR (Duty Lead) pour ${dept} le ${dayDt} à ${tm} (${vn}) — "${title}".${task ? ` Votre tâche : ${task}.` : ''}${team ? ` Équipe : ${team}.` : ''}`;
   case 'pt':  return `[KHI] Shalom ${mem}, é o RESPONSÁVEL DO DIA (Duty Lead) de ${dept} em ${dayDt} às ${tm} (${vn}) — "${title}".${task ? ` Sua tarefa: ${task}.` : ''}${team ? ` Equipa: ${team}.` : ''}`;
   case 'sw':  return `[KHI] Shalom ${mem}, wewe ni KIONGOZI WA SIKU (Duty Lead) wa ${dept} tarehe ${dayDt} saa ${tm} (${vn}) — "${title}".${task ? ` Jukumu lako: ${task}.` : ''}${team ? ` Timu: ${team}.` : ''}`;
   case 'es':  return `[KHI] Shalom ${mem}, usted es RESPONSABLE DEL DÍA (Duty Lead) de ${dept} el ${dayDt} a las ${tm} (${vn}) — "${title}".${task ? ` Su tarea: ${task}.` : ''}${team ? ` Equipo: ${team}.` : ''}`;
   case 'ar':  return `[KHI] شالوم ${mem}، أنت مسؤول اليوم (Duty Lead) لقسم ${dept} بتاريخ ${dayDt} الساعة ${tm} (${vn}) — "${title}".${task ? ` مهمتك: ${task}.` : ''}${team ? ` الفريق: ${team}.` : ''}`;
   case 'zh':  return `[KHI] 平安 ${mem}，您是 ${dayDt} ${tm}（${vn}）「${title}」${dept} 的当日负责人。${task ? `您的职责：${task}。` : ''}${team ? `团队：${team}。` : ''}`;
   case 'hi':  return `[KHI] शालोम ${mem}, आप ${dayDt} को ${tm} (${vn}) — "${title}" के लिए ${dept} के प्रभारी हैं।${task ? ` आपका कार्य: ${task}।` : ''}${team ? ` टीम: ${team}।` : ''}`;
   default:    return `[KHI] Shalom ${mem}, you are DUTY LEAD IN CHARGE for ${dept} on ${dayDt} at ${tm} (${vn}) — "${title}".${ownEn}${teamEn}`;
  }
 }

 const leadTag = isDefaultFallback ? 'Default: Led by Department Leaders' : '';
 if (task) {
  const leadEn = lead ? (isDefaultFallback ? ` Default Leads (Department Leadership): ${lead}.` : ` Lead in charge: ${lead}.`) : '';
  const leadBem = lead ? (isDefaultFallback ? ` Abakalamba (Default): ${lead}.` : ` Umukalamba: ${lead}.`) : '';
  const leadNy = lead ? (isDefaultFallback ? ` Atsogoleri (Default): ${lead}.` : ` Woyang'anira: ${lead}.`) : '';
  const leadFr = lead ? (isDefaultFallback ? ` Responsables par défaut : ${lead}.` : ` Responsable : ${lead}.`) : '';
  const leadPt = lead ? (isDefaultFallback ? ` Líderes padrão: ${lead}.` : ` Responsável: ${lead}.`) : '';
  const leadSw = lead ? (isDefaultFallback ? ` Viongozi wa kawaida: ${lead}.` : ` Kiongozi: ${lead}.`) : '';
  const leadEs = lead ? (isDefaultFallback ? ` Líderes por defecto: ${lead}.` : ` Responsable: ${lead}.`) : '';
  const leadAr = lead ? (isDefaultFallback ? ` القادة الافتراضيون: ${lead}.` : ` المسؤول: ${lead}.`) : '';
  const leadZh = lead ? (isDefaultFallback ? `默认负责人（部门领袖）：${lead}。` : `负责人：${lead}。`) : '';
  const leadHi = lead ? (isDefaultFallback ? `डिफ़ॉल्ट प्रभारी (विभाग नेतृत्व): ${lead}।` : `प्रभारी: ${lead}।`) : '';
  if (kind === 'urgent_30m') {
   switch (l) {
    case 'bem': return `[KHI URGENT - 30 MINS] Shalom ${mem}, "${title}" iletampa mu ma miniti 30 (${tm}) pa ${vn}.${leadBem} Umulimo wenu ku ${dept}: ${task}.`;
    case 'ny':  return `[KHI URGENT - 30 MINS] Shalom ${mem}, "${title}" ikuyamba m'mphindi 30 (${tm}) pa ${vn}.${leadNy} Ntchito yanu mu ${dept}: ${task}.`;
    case 'fr':  return `[KHI URGENT - 30 MIN] Shalom ${mem}, "${title}" commence dans 30 min (${tm}) à ${vn}.${leadFr} Votre tâche (${dept}) : ${task}.`;
    case 'pt':  return `[KHI URGENTE - 30 MIN] Shalom ${mem}, "${title}" começa em 30 min (${tm}) em ${vn}.${leadPt} Sua tarefa (${dept}): ${task}.`;
    case 'sw':  return `[KHI HARAKA - DAKIKA 30] Shalom ${mem}, "${title}" inaanza baada ya dakika 30 (${tm}) katika ${vn}.${leadSw} Jukumu lako (${dept}): ${task}.`;
    case 'es':  return `[KHI URGENTE - 30 MIN] Shalom ${mem}, "${title}" comienza en 30 min (${tm}) en ${vn}.${leadEs} Su tarea (${dept}): ${task}.`;
    case 'ar':  return `[KHI عاجل - 30 دقيقة] شالوم ${mem}، "${title}" يبدأ خلال 30 دقيقة (${tm}) في ${vn}.${leadAr} مهمتك (${dept}): ${task}.`;
    case 'zh':  return `[KHI 紧急 - 30分钟] 平安 ${mem}，「${title}」将于30分钟后（${tm}）在 ${vn} 开始。${leadZh}您的 ${dept} 职责：${task}。`;
    case 'hi':  return `[KHI आवश्यक - 30 मिनट] शालोम ${mem}, "${title}" 30 मिनट में (${tm}) ${vn} पर शुरू होगा।${leadHi} आपका ${dept} कार्य: ${task}।`;
    default:    return `[KHI URGENT - 30 MINS] Shalom ${mem}, "${title}" starts in 30 mins (${tm}) at ${vn}.${leadEn} Your ${dept} duty: ${task}.`;
   }
  }
  switch (l) {
   case 'bem': return `[KHI] Shalom ${mem}, ukukumbushako umulimo wa ${dept} pa ${dayDt} pali ${tm} (${vn}).${leadBem} Umulimo wenu: ${task}.${rep ? ` Fikeni pali ${rep}.` : ''}`;
   case 'ny':  return `[KHI] Shalom ${mem}, chikumbutso cha ntchito ya ${dept} pa ${dayDt} nthawi ya ${tm} (${vn}).${leadNy} Ntchito yanu: ${task}.${rep ? ` Fikani pa ${rep}.` : ''}`;
   case 'fr':  return `[KHI] Shalom ${mem}, rappel pour ${dept} le ${dayDt} à ${tm} (${vn}).${leadFr} Votre tâche : ${task}.${rep ? ` Arrivée à ${rep}.` : ''}`;
   case 'pt':  return `[KHI] Shalom ${mem}, lembrete de ${dept} em ${dayDt} às ${tm} (${vn}).${leadPt} Sua tarefa: ${task}.${rep ? ` Chegada às ${rep}.` : ''}`;
   case 'sw':  return `[KHI] Shalom ${mem}, ukumbusho wa ${dept} tarehe ${dayDt} saa ${tm} (${vn}).${leadSw} Jukumu lako: ${task}.${rep ? ` Fika saa ${rep}.` : ''}`;
   case 'es':  return `[KHI] Shalom ${mem}, recordatorio de ${dept} el ${dayDt} a las ${tm} (${vn}).${leadEs} Su tarea: ${task}.${rep ? ` Llegada ${rep}.` : ''}`;
   case 'ar':  return `[KHI] شالوم ${mem}، تذكير لقسم ${dept} بتاريخ ${dayDt} الساعة ${tm} (${vn}).${leadAr} مهمتك: ${task}.${rep ? ` الحضور الساعة ${rep}.` : ''}`;
   case 'zh':  return `[KHI] 平安 ${mem}，提醒您于 ${dayDt} ${rep || tm}（${vn}）参加 ${dept} 服事。${leadZh}您的职责：${task}。`;
   case 'hi':  return `[KHI] शालोम ${mem}, ${dayDt} को ${rep || tm} (${vn}) पर ${dept} सेवा अनुस्मारक।${leadHi} आपका कार्य: ${task}।`;
   default:    return `[KHI] Shalom ${mem}, reminder for ${dept} on ${dayDt} at ${rep || tm} (${vn}).${leadEn} Your duty: ${task}.${rep && rep !== tm ? ` Service starts ${tm}.` : ''}`;
  }
 }

 const leadSuffix = lead ? (isDefaultFallback ? ` Default Leads (Department Leadership): ${lead}.` : ` Lead in charge: ${lead}.`) : '';
 const genBem = lead ? (isDefaultFallback ? ` Abakalamba (Default): ${lead}.` : ` Umukalamba: ${lead}.`) : '';
 const genNy = lead ? (isDefaultFallback ? ` Atsogoleri (Default): ${lead}.` : ` Woyang'anira: ${lead}.`) : '';
 const genFr = lead ? (isDefaultFallback ? ` Responsables par défaut : ${lead}.` : ` Responsable : ${lead}.`) : '';
 const genPt = lead ? (isDefaultFallback ? ` Líderes padrão: ${lead}.` : ` Responsável: ${lead}.`) : '';
 const genSw = lead ? (isDefaultFallback ? ` Viongozi wa kawaida: ${lead}.` : ` Kiongozi: ${lead}.`) : '';
 const genEs = lead ? (isDefaultFallback ? ` Líderes por defecto: ${lead}.` : ` Responsable: ${lead}.`) : '';
 const genAr = lead ? (isDefaultFallback ? ` القادة الافتراضيون: ${lead}.` : ` المسؤول: ${lead}.`) : '';
 const genZh = lead ? (isDefaultFallback ? `默认负责人（部门领袖）：${lead}。` : `负责人：${lead}。`) : '';
 const genHi = lead ? (isDefaultFallback ? `डिफ़ॉल्ट प्रभारी (विभाग नेतृत्व): ${lead}।` : `प्रभारी: ${lead}।`) : '';
 if (kind === 'urgent_30m') {
  switch (l) {
   case 'bem': return `[KHI URGENT - 30 MINS] Shalom ${mem}, "${title}" iletampa mu ma miniti 30 (${tm}) pa ${vn}. Mukale mu cifulo cenu ku ${dept}: ${duty}.${genBem}`;
   case 'ny':  return `[KHI URGENT - 30 MINS] Shalom ${mem}, "${title}" ikuyamba m'mphindi 30 (${tm}) pa ${vn}. Khalani m'malo mwanu mu ${dept}: ${duty}.${genNy}`;
   case 'fr':  return `[KHI URGENT - 30 MIN] Shalom ${mem}, "${title}" commence dans 30 min (${tm}) à ${vn}. Veuillez prendre poste pour ${dept} : ${duty}.${genFr}`;
   case 'pt':  return `[KHI URGENTE - 30 MIN] Shalom ${mem}, "${title}" começa em 30 min (${tm}) em ${vn}. Esteja a postos para ${dept}: ${duty}.${genPt}`;
   case 'sw':  return `[KHI HARAKA - DAKIKA 30] Shalom ${mem}, "${title}" inaanza baada ya dakika 30 (${tm}) katika ${vn}. Tafadhali kaa tayari kwa ${dept}: ${duty}.${genSw}`;
   case 'es':  return `[KHI URGENTE - 30 MIN] Shalom ${mem}, "${title}" comienza en 30 min (${tm}) en ${vn}. Por favor esté en su puesto para ${dept}: ${duty}.${genEs}`;
   case 'ar':  return `[KHI عاجل - 30 دقيقة] شالوم ${mem}، "${title}" يبدأ خلال 30 دقيقة (${tm}) في ${vn}. يرجى التواجد لخدمة ${dept}: ${duty}.${genAr}`;
   case 'zh':  return `[KHI 紧急 - 30分钟] 平安 ${mem}，「${title}」将于30分钟后（${tm}）在 ${vn} 开始。请就位服事 ${dept}：${duty}。${genZh}`;
   case 'hi':  return `[KHI आवश्यक - 30 मिनट] शालोम ${mem}, "${title}" 30 मिनट में (${tm}) ${vn} पर शुरू होगा। कृपया ${dept} के लिए तैयार रहें: ${duty}।${genHi}`;
   default:    return `[KHI URGENT - 30 MINS] Shalom ${mem}, "${title}" starts in 30 mins (${tm}) at ${vn}. Please be in position for ${dept}: ${duty}.${leadSuffix}`;
  }
 }

 switch (l) {
  case 'bem': return `[KHI] Shalom ${mem}, ukukumbushako umulimo wa ${dept} pa "${title}" ubushiku bwa ${dt} pali ${tm} (${vn}). Umulimo: ${duty}.${genBem}`;
  case 'ny':  return `[KHI] Shalom ${mem}, chikumbutso cha ntchito ya ${dept} pa "${title}" pa ${dt} nthawi ya ${tm} (${vn}). Ntchito: ${duty}.${genNy}`;
  case 'fr':  return `[KHI] Shalom ${mem}, rappel de service pour ${dept} lors de "${title}" le ${dt} à ${tm} (${vn}). Tâche : ${duty}.${genFr}`;
  case 'pt':  return `[KHI] Shalom ${mem}, lembrete de serviço de ${dept} em "${title}" no dia ${dt} às ${tm} (${vn}). Tarefa: ${duty}.${genPt}`;
  case 'sw':  return `[KHI] Shalom ${mem}, ukumbusho wa huduma ya ${dept} katika "${title}" tarehe ${dt} saa ${tm} (${vn}). Jukumu: ${duty}.${genSw}`;
  case 'es':  return `[KHI] Shalom ${mem}, recordatorio de servicio para ${dept} en "${title}" el ${dt} a las ${tm} (${vn}). Tarea: ${duty}.${genEs}`;
  case 'ar':  return `[KHI] شالوم ${mem}، تذكير بخدمة ${dept} في "${title}" بتاريخ ${dt} الساعة ${tm} (${vn}). المهمة: ${duty}.${genAr}`;
  case 'zh':  return `[KHI] 平安 ${mem}，提醒您于 ${dt} ${tm}（${vn}）「${title}」参与 ${dept} 服事。职责：${duty}。${genZh}`;
  case 'hi':  return `[KHI] शालोम ${mem}, ${dt} को ${tm} (${vn}) "${title}" में ${dept} सेवा का अनुस्मारक। कार्य: ${duty}।${genHi}`;
  default:    return `[KHI] Shalom ${mem}, reminder for ${departmentName} duty at "${title}" on ${dt} at ${tm} (${vn}). Duty: ${duty}.${leadSuffix}`;
 }
}

export function formatEngagementNotice({
 lang = 'en',
 groomName = 'Br. Groom',
 brideName = 'Sr. Bride',
 branchName = 'KHI',
 bannsDays = 21
}) {
 const l = String(lang || 'en').toLowerCase();
 const g = String(groomName || 'Br. Groom').trim();
 const b = String(brideName || 'Sr. Bride').trim();
 const u = String(branchName || 'KHI').trim();
 const days = Math.max(1, Number(bannsDays) || 21);
 switch (l) {
  case 'bem':
   return `Icipangano ca Bwinga (${u}): ${g} na ${b} baleifwaya ukupaalwa mu cupo icishilano mu nshiku ${days}. Nga cakuti kuli uwishibe umulandu uwa mu Baibolo nelyo uwa mwi funde uwingalesha ubu bwinga, mukwai tumeni ubu bukombe bwa mufiso ku bakalamba ba calici.`;
  case 'ny':
   return `Chilengezo cha Chibwenzi / Ukwati (${u}): ${g} ndi ${b} adziwitsa mpingo za chibwenzi chawo choyera kwa masiku ${days}. Ngati aliyense akudziwa chifukwa cha m'Baibulo kapena cha malamulo chomwe chingaletse ukwatiwu, tumizani uthenga wachinsinsi kwa atsogoleri a mpingo.`;
  case 'fr':
   return `Annonce de Fiançailles (${u}) : ${g} et ${b} ont exprimé leur désir de s'unir par le mariage chrétien (délai de ${days} jours). Si un membre connaît un motif biblique, légal ou moral empêchant cette union, veuillez soumettre un message confidentiel à la direction de l'église.`;
  case 'pt':
   return `Anúncio de Noivado (${u}): ${g} e ${b} manifestaram o desejo de se unir em santo matrimónio (prazo de ${days} dias). Se algum membro conhecer qualquer motivo bíblico, legal ou moral que impeça esta união, envie uma mensagem confidencial à liderança da igreja.`;
  case 'sw':
   return `Tangazo la Uchumba (${u}): ${g} na ${b} wameeleza nia yao ya kuungana katika ndoa takatifu (dirisha la siku ${days}). Iwapo mshirika yeyote anajua sababu yoyote ya kibiblia, kisheria au kimaadili inayozuia muungano huu, tafadhali tuma ujumbe wa siri kwa uongozi wa kanisa.`;
  case 'es':
   return `Anuncio de Compromiso (${u}): ${g} y ${b} han expresado su deseo de unirse en santo matrimonio (plazo de ${days} días). Si algún miembro conoce alguna razón bíblica, legal o moral por la que esta unión no deba proceder, envíe un mensaje confidencial al liderazgo de la iglesia.`;
  case 'ar':
   return `إعلان خطوبة (${u}): أعرب ${g} و ${b} عن رغبتهما في الارتباط بالزواج المقدس (مهلة ${days} يوماً). إذا علم أي عضو بأي سبب كتابي أو قانوني أو أخلاقي يمنع إتمام هذا الزواج، يرجى إرسال رسالة سرية مباشرة إلى قيادة الكنيسة.`;
  case 'zh':
   return `订婚公告 (${u})：${g} 与 ${b} 已表达在圣洁婚姻中结合的意愿（${days} 天公示期）。若任何会友知晓有圣经、法律或道德上的正当理由使该婚约不宜进行，请直接向教会领袖提交保密信息。`;
  case 'hi':
   return `सगाई की घोषणा (${u}): ${g} और ${b} ने पवित्र विवाह में जुड़ने की इच्छा व्यक्त की है (${days} दिनों की अवधि)। यदि किसी सदस्य को कोई बाइबिल, कानूनी या नैतिक कारण ज्ञात हो जिससे यह विवाह न हो सके, तो कृपया कलीसिया नेतृत्व को गोपनीय संदेश भेजें।`;
  default:
   return `Church Announcement (${u}): ${g} and ${b} have expressed their desire to unite in holy matrimony (${days}-day banns window). Should any member know of any biblical, legal, or moral reason why this union should not proceed, kindly submit a confidential message directly to church leadership.`;
 }
}

// ---------- Granular Admin-to-Secretary Permission Delegation (v10) ----------
export const SECRETARY_DELEGABLE = [
 { key: 'members',       label: 'Manage members (move, edit profile, reset passwords)', pill: '+ Manage Members' },
 { key: 'events',        label: 'Post & manage branch events',                         pill: '+ Post Events' },
 { key: 'programs',      label: 'Manage pledge programs',                              pill: '+ Pledge Programs' },
 { key: 'announcements', label: 'Post branch announcements',                           pill: '+ Announcements' },
 { key: 'engagements',   label: 'Announce engagements & view branch banns / inbox',    pill: '+ Engagement Banns' },
 { key: 'departments',   label: 'Manage department heads, assistants & duty rosters',  pill: '+ Department Rosters' },
 { key: 'expenses',      label: 'Log & review branch expenses',                        pill: '+ Branch Expenses' },
 { key: 'audit',         label: 'View branch audit log',                               pill: '+ Audit Log' },
 { key: 'void',          label: 'Void & edit entries (subject to approval threshold)', pill: '+ Void & Edit Entries' },
 { key: 'reports',       label: 'View full financial & budget reports',                pill: '+ Financial Reports' }
];

export const SECRETARY_DELEGABLE_KEYS = new Set(SECRETARY_DELEGABLE.map(x => x.key));

export function validateDelegatedPrivileges(rawList, actorPrivileges = [], isSuperOrDev = false) {
 const list = Array.isArray(rawList) ? rawList : [];
 const seen = new Set();
 const clean = [];
 for (const item of list) {
  const k = String(item || '').trim();
  if (!k || seen.has(k)) continue;
  if (!SECRETARY_DELEGABLE_KEYS.has(k)) {
   return { ok: false, error: `"${k}" is reserved and cannot be delegated to a Secretary.` };
  }
  if (!isSuperOrDev && !(Array.isArray(actorPrivileges) ? actorPrivileges : []).includes(k)) {
   return { ok: false, error: `You cannot delegate "${k}" because your Admin account does not hold that privilege.` };
  }
  seen.add(k);
  clean.push(k);
 }
 return { ok: true, privileges: clean };
}

export function effectiveSecretaryPrivileges(sec, grantorOrStaffList = null) {
 const raw = Array.isArray(sec?.privileges) ? sec.privileges : [];
 const base = raw.filter(k => SECRETARY_DELEGABLE_KEYS.has(k));
 if (!base.length) return [];
 if (!sec?.delegated_by) return base;
 const grantor = Array.isArray(grantorOrStaffList)
  ? grantorOrStaffList.find(x => x.id === sec.delegated_by)
  : grantorOrStaffList;
 if (!grantor) return [];
 if (grantor.role === 'superadmin') return grantor.active !== false ? base : [];
 if (grantor.role !== 'admin' || grantor.active === false) return [];
 const allowed = new Set(Array.isArray(grantor.privileges) ? grantor.privileges : []);
 return base.filter(k => allowed.has(k));
}

export function diffPrivileges(prevList = [], nextList = []) {
 const prev = new Set(Array.isArray(prevList) ? prevList : []);
 const next = new Set(Array.isArray(nextList) ? nextList : []);
 return {
  added: [...next].filter(k => !prev.has(k)),
  removed: [...prev].filter(k => !next.has(k))
 };
}

// ---------- v11: Future Modules Catalog & Helpers ----------
export const FUTURE_MODULES = [
 {
  key: 'stub.mobile_money',
  moduleKey: 'online_giving',
  title: 'Online Giving Gateway (Flutterwave)',
  description: 'MTN MoMo, Airtel Money, Zamtel Kwacha & Visa/Mastercard checkout, transparent fees & Settlement reports.',
  badge: 'Gateway'
 },
 {
  key: 'stub.assets',
  moduleKey: 'assets',
  title: 'Church Asset & Equipment Management',
  description: 'Hierarchical asset register, custodian department/leader links, transfers, maintenance logs & expense posting.',
  badge: 'Inventory'
 },
 {
  key: 'stub.backups_export',
  moduleKey: 'backups',
  title: 'Automated Cloud Backups & Snapshots',
  description: 'Scheduled daily/12h/weekly snapshots, SHA-256 verification, encrypted JSON archive download & restore.',
  badge: 'Recovery'
 },
 {
  key: 'stub.sms_sender_id',
  moduleKey: 'sms_sender_id',
  title: 'Custom "KHI" Branded SMS Sender ID',
  description: 'Stamps Sender ID: KHI on outbound alerts, shows country registration status & live SMS/Email Dispatch Log.',
  badge: 'Comms'
 }
];

export const ONLINE_PAYMENT_METHODS = [
 { id: 'mtn_momo',      label: 'MTN MoMo',                   kind: 'mobile', provider: 'Flutterwave MoMo' },
 { id: 'airtel_money',  label: 'Airtel Money',               kind: 'mobile', provider: 'Flutterwave MoMo' },
 { id: 'zamtel_kwacha', label: 'Zamtel Kwacha',              kind: 'mobile', provider: 'Flutterwave MoMo' },
 { id: 'card',          label: 'International Visa / Mastercard', kind: 'card',   provider: 'Flutterwave Card' }
];

const round2 = n => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

export function computeOnlineGivingFees(giftAmount, giverCoversFees = true) {
 const gift = round2(Math.max(0, Number(giftAmount) || 0));
 const providerFee = round2(gift * 0.03);
 const vatFee = round2(providerFee * 0.16);
 const devFee = round2(gift * 0.05);
 const totalFees = round2(providerFee + vatFee + devFee);
 const covers = giverCoversFees !== false;
 const totalCharged = covers ? round2(gift + totalFees) : gift;
 const netSettled = covers ? gift : round2(Math.max(0, gift - totalFees));
 return {
  giftAmount: gift,
  providerFee,
  vatFee,
  devFee,
  totalFees,
  totalCharged,
  netSettled,
  giverCoversFees: covers
 };
}

export const ASSET_CATEGORIES = [
 'Audio & Media',
 'Vehicles & Transport',
 'Musical Instruments',
 'Furniture & Tent',
 'IT & Computers',
 'Land & Buildings'
];

export const ASSET_CONDITIONS = [
 'Excellent',
 'Good',
 'Needs Repair',
 'Out of Service'
];

export const LEGACY_ASSET_CONDITIONS = ['New', 'Fair', 'Poor', 'Needs repair'];
export const ALL_VALID_ASSET_CONDITIONS = new Set([...ASSET_CONDITIONS, ...LEGACY_ASSET_CONDITIONS]);

export const SENDER_ID_REGISTRY = [
 { country: 'ZM', flag: '🇿🇲', senderId: 'KHI', status: 'Approved',                  carrier: 'Africa\'s Talking ZM (MTN/Airtel/Zamtel)' },
 { country: 'ZA', flag: '🇿🇦', senderId: 'KHI', status: 'Approved',                  carrier: 'Africa\'s Talking ZA' },
 { country: 'KE', flag: '🇰🇪', senderId: 'KHI', status: 'Approved',                  carrier: 'Africa\'s Talking KE (Safaricom/Airtel)' },
 { country: 'MW', flag: '🇲🇼', senderId: 'KHI', status: 'Registered',                carrier: 'Malawi Aggregator Gateway' },
 { country: 'TZ', flag: '🇹🇿', senderId: 'KHI', status: 'Approved',                  carrier: 'Tanzania TCRA Whitelist' },
 { country: 'ZW', flag: '🇿🇼', senderId: 'KHI', status: 'Approved',                  carrier: 'Zimbabwe POTRAZ Gateway' },
 { country: 'CD', flag: '🇨🇩', senderId: 'KHI', status: 'Pending Carrier Whitelist', carrier: 'DRC Vodacom / Orange Route' },
 { country: 'GB', flag: '🇬🇧', senderId: 'KHI', status: 'Alphanumeric Approved',     carrier: 'UK Ofcom Alphanumeric' },
 { country: 'US', flag: '🇺🇸', senderId: 'KHI', status: 'Toll-Free Verified',        carrier: 'US 10DLC / Toll-Free Relay' }
];

export function validateAttachmentDataUrl(raw) {
 if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
 const s = String(raw).trim();
 if (!s) return { ok: true, value: null };
 if (!/^data:(image\/(png|jpeg|jpg|webp|gif)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i.test(s)) {
  return { ok: false, error: 'Attachment must be an image (PNG/JPEG/WebP/GIF) or PDF document.' };
 }
 if (s.length > 6_000_000) {
  return { ok: false, error: 'Attachment exceeds the 4 MB limit.' };
 }
 return { ok: true, value: s };
}

export async function computeSha256Hex(text) {
 const input = String(text || '');
 try {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle && typeof TextEncoder !== 'undefined') {
   const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
   return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
 } catch {}
 // Deterministic 64-hex fallback when Web Crypto subtle is unavailable
 let h1 = 0x811c9dc5, h2 = 0x9e3779b9, h3 = 0x85ebca6b, h4 = 0xc2b2ae35;
 for (let i = 0; i < input.length; i++) {
  const c = input.charCodeAt(i);
  h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
  h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  h3 = Math.imul(h3 ^ (c * 31), 0xc2b2ae35) >>> 0;
  h4 = Math.imul(h4 ^ (c ^ (i << 1)), 0x27d4eb2f) >>> 0;
 }
 return [h1, h2, h3, h4, h1 ^ h3, h2 ^ h4, h1 ^ h2, h3 ^ h4]
  .map(v => (v >>> 0).toString(16).padStart(8, '0'))
  .join('');
}


