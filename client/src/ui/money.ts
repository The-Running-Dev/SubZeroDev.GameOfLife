/**
 * How an amount reads. The currency and the language of the text are the campaign's, as two
 * separate entries of its strings table, so a campaign sets either without the other.
 */

export interface Culture {
  /** ISO 4217. */
  currency: string;
  /** The language of the campaign's text, as BCP 47. */
  locale: string;
}

export const DEFAULT_CULTURE: Culture = { currency: "USD", locale: "en" };

export const cultureOf = (strings: Readonly<Record<string, string>>): Culture => ({
  currency: strings["campaign.currency"] ?? DEFAULT_CULTURE.currency,
  locale: strings["campaign.locale"] ?? DEFAULT_CULTURE.locale,
});

let format = formatter(DEFAULT_CULTURE);

function formatter({ currency, locale }: Culture): Intl.NumberFormat {
  return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "narrowSymbol" });
}

/** Said once, for the campaign on screen. */
export function useCulture(culture: Culture): void {
  format = formatter(culture);
}

export const money = (cents: number): string => `${cents < 0 ? "−" : ""}${format.format(Math.abs(cents) / 100)}`;

export const currencySymbol = (): string => format.formatToParts(0).find((part) => part.type === "currency")!.value;
