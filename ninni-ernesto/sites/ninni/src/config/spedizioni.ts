/**
 * Spedizioni del sito Ninni Sansonne — MODIFICA QUI costi e tempi. Sostituisce packages/core/src/config/shipping.ts
 * solo per questo sito (plugin «spedizioni-ninni» in astro.config.mjs); gli altri siti restano come sono.
 *
 * ninni 01/12: «spedizione Italia, Europa e mondo, spedizioni a parte» → si paga sempre a parte, niente soglie gratis.
 * Importi in centesimi (prezzi finali, regime forfettario). Valori proposti da Claude, da confermare con il corriere:
 *   edizione (Volto, 114 × 164 cm con cornice, in cassa): Italia 120 €, Europa e UK/CH 250 €, resto del mondo 450 €
 *   stampe (una volta per ordine): Italia 12 €, Europa e UK/CH 25 €, resto del mondo 45 €
 */
import type { ShippingZoneId } from '../../../../packages/core/src/types.ts';

export interface ZoneRates {
  original: {
    /** Packing + courier, per original. */
    perItemCents: number;
    /** Insurance as a fraction of the artwork price (e.g. 0.01 = 1%). */
    insuranceRate: number;
    /** Minimum insurance per original. */
    insuranceMinCents: number;
    /** Extra cost per original whose longest side exceeds `OVERSIZE_THRESHOLD_CM`. */
    oversizeSurchargeCents: number;
  };
  print: {
    firstItemCents: number;
    additionalItemCents: number;
    /** Prints subtotal (gross) from which print shipping is free; `null` = never free. */
    freeAboveCents: number | null;
  };
  deliveryDays: { min: number; max: number };
  /** Show the "duties may apply" note. */
  outsideEU: boolean;
}

export const OVERSIZE_THRESHOLD_CM = 150;

/**
 * Business days in the studio before shipping (demo decision of 19/10/2026, to confirm with Isabella).
 * Prints: 3, as on the current shop. An order leaves all together: the longest wins (`preparationDays`).
 */
export const PREPARATION_BUSINESS_DAYS: Record<'original' | 'print', number> = { original: 10, print: 5 };

export function preparationDays(lines: readonly { kind: 'original' | 'print' }[]): number {
  if (!lines.length) return PREPARATION_BUSINESS_DAYS.original;
  return Math.max(...lines.map((l) => PREPARATION_BUSINESS_DAYS[l.kind]));
}

/** Order matters: it is the order zones are shown in tables. */
export const SHIPPING_ZONE_ORDER: ShippingZoneId[] = ['italy', 'eu', 'uk-ch', 'world', 'asia'];

const NO_EXTRAS = { insuranceRate: 0, insuranceMinCents: 0, oversizeSurchargeCents: 0 };

export const SHIPPING_RATES: Record<ShippingZoneId, ZoneRates> = {
  italy: {
    original: { perItemCents: 12000, ...NO_EXTRAS },
    print: { firstItemCents: 1200, additionalItemCents: 0, freeAboveCents: null },
    deliveryDays: { min: 2, max: 3 },
    outsideEU: false,
  },
  eu: {
    original: { perItemCents: 25000, ...NO_EXTRAS },
    print: { firstItemCents: 2500, additionalItemCents: 0, freeAboveCents: null },
    deliveryDays: { min: 5, max: 8 },
    outsideEU: false,
  },
  'uk-ch': {
    original: { perItemCents: 25000, ...NO_EXTRAS },
    print: { firstItemCents: 2500, additionalItemCents: 0, freeAboveCents: null },
    deliveryDays: { min: 5, max: 10 },
    outsideEU: true,
  },
  world: {
    original: { perItemCents: 45000, ...NO_EXTRAS },
    print: { firstItemCents: 4500, additionalItemCents: 0, freeAboveCents: null },
    deliveryDays: { min: 7, max: 12 },
    outsideEU: true,
  },
  asia: {
    original: { perItemCents: 45000, ...NO_EXTRAS },
    print: { firstItemCents: 4500, additionalItemCents: 0, freeAboveCents: null },
    deliveryDays: { min: 8, max: 14 },
    outsideEU: true,
  },
};

/** ISO 3166-1 alpha-2 country codes per zone. Countries not listed fall into `world`. */
export const ZONE_COUNTRIES: Record<Exclude<ShippingZoneId, 'world'>, string[]> = {
  italy: ['IT', 'SM', 'VA'],
  eu: [
    'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
    'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'MC',
  ],
  'uk-ch': ['GB', 'CH', 'LI', 'NO'],
  asia: ['CN', 'HK', 'MO', 'TW', 'JP', 'KR', 'SG', 'TH', 'MY', 'VN', 'PH', 'ID', 'IN'],
};

/**
 * Countries offered in the checkout country select (in this order after the user's own).
 * Names are produced at runtime with `Intl.DisplayNames`, so no translation is needed.
 */
export const SHIPPABLE_COUNTRIES: string[] = [
  'IT', 'SM', 'VA',
  ...ZONE_COUNTRIES.eu,
  ...ZONE_COUNTRIES['uk-ch'],
  'US', 'CA', 'AU', 'NZ', 'AE', 'IL', 'BR', 'MX',
  ...ZONE_COUNTRIES.asia,
];
