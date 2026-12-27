/**
 * An amount of money in the documents' English. Apart from `english.ts`,
 * since a form in a browser says what an answer comes to as it is typed, and
 * loads nothing of the documents for that.
 */

const formatsOf = new Map<string, { whole: Intl.NumberFormat; part: Intl.NumberFormat }>()

/** "$500", "$12.50", "$12.345": whole amounts plainly, and never a digit lost. */
export const moneyInEnglish = (value: number, currency: string): string => {
  let formats = formatsOf.get(currency)
  if (!formats) {
    const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
    formats = {
      whole: new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 0 }),
      part: new Intl.NumberFormat('en', {
        style: 'currency',
        currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: Math.max(digits, 20),
      }),
    }
    formatsOf.set(currency, formats)
  }
  return Number.isInteger(value) ? formats.whole.format(value) : formats.part.format(value)
}

/** What so many parts of an amount come to, to a thousandth: a computer's sums have more digits than anybody's money. */
export const inAll = (parts: number, amount: number): number => Math.round(parts * amount * 1000) / 1000

/** What each of so many parts of an amount is, to a hundredth, and whether that is exactly it. */
export const eachOf = (parts: number, amount: number): { each: number; exact: boolean } => {
  const each = Math.round((amount / parts) * 100) / 100
  return { each, exact: inAll(parts, each) === amount }
}
