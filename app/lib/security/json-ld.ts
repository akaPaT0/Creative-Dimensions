/** Keep catalog text inside the HTML script element while preserving its JSON value. */
export function serializeJsonLd(value: object) {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}
