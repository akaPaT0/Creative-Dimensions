// The shop delivers in Lebanon only.
export function isLebanon(country: string) {
  return ["lb", "lebanon", "\u0644\u0628\u0646\u0627\u0646"].includes(country.trim().toLowerCase());
}
