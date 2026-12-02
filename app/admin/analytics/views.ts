export const VIEWS = ["overview", "sources", "bots", "shares", "products", "journeys"] as const;
export type View = (typeof VIEWS)[number];

export function asView(input: string | undefined): View {
  return (VIEWS as readonly string[]).includes(input ?? "") ? (input as View) : "overview";
}
