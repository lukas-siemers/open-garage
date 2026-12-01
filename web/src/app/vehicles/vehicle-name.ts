/**
 * Display name for an NHTSA make or model, which are stored in upper case.
 * Short words and words with digits or hyphens stay upper case, since they are usually
 * acronyms or model codes: "GRAND CHEROKEE" -> "Grand Cherokee", "CR-V" -> "CR-V",
 * "BMW" -> "BMW", "SILVERADO 1500" -> "Silverado 1500".
 */
export function vehicleName(name: string): string {
  return name
    .split(' ')
    .map((w) => (w.length <= 3 || /[\d-]/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()))
    .join(' ');
}
