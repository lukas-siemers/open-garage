/**
 * Turns an NHTSA component name into something readable.
 * "ELECTRICAL SYSTEM: 12V/24V/48V BATTERY" -> { area: "Electrical system", detail: "12V/24V/48V battery" }
 */
export function componentLabel(component: string): { area: string; detail: string | null } {
  const [area, ...rest] = component.split(':');
  const detail = rest.join(':').trim();
  return { area: sentenceCase(area), detail: detail ? sentenceCase(detail, false) : null };
}

function sentenceCase(text: string, capitalizeFirst = true): string {
  // Keep tokens with digits (12V, 4WD) upper case; lower-case everything else.
  const words = text
    .trim()
    .split(/\s+/)
    .map((w) => (/\d/.test(w) ? w : w.toLowerCase()));
  const joined = words.join(' ');
  return capitalizeFirst ? joined.charAt(0).toUpperCase() + joined.slice(1) : joined;
}
