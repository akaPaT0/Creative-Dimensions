import Link from "next/link";
import { ArrowRight, House, Layers3, MessageSquareText } from "lucide-react";

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-300";

export default function NotFound() {
  return (
    <main className="relative flex min-h-[100svh] flex-col overflow-hidden bg-[#0d0d0d] text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_75%_35%,#392019_0%,transparent_52%)]"
      />

      <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col px-6 py-7 sm:px-10 sm:py-10">
        <Link
          href="/"
          className={`inline-flex w-fit items-center gap-2.5 rounded-sm text-sm font-semibold ${focus}`}
        >
          <Layers3 aria-hidden="true" className="size-5 text-orange-300" />
          Creative Dimensions
        </Link>

        <div className="grid flex-1 items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1fr_0.85fr] lg:gap-16">
          <div className="max-w-xl">
            <p className="font-mono text-xs font-semibold tracking-[0.2em] text-orange-300">
              ERROR 404
            </p>
            <h1 className="mt-4 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
              This page didn’t make the print.
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-neutral-300 sm:text-lg">
              The link may be old, or the page may have moved. Find your next print
              in the shop, or send us your idea for a custom quote.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/shop"
                className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-orange-300 px-5 text-sm font-bold text-[#17110e] hover:bg-orange-200 ${focus}`}
              >
                Browse the shop <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <a
                href="/custom-order"
                className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-neutral-500 bg-[#171311] px-5 text-sm font-semibold hover:border-orange-300 ${focus}`}
              >
                <MessageSquareText aria-hidden="true" className="size-4" />
                Get a custom quote
              </a>
            </div>

            <Link
              href="/"
              className={`mt-6 inline-flex w-fit items-center gap-2 rounded-sm text-sm text-neutral-300 underline-offset-4 hover:text-white hover:underline ${focus}`}
            >
              <House aria-hidden="true" className="size-4" /> Back to home
            </Link>
          </div>

          <div
            aria-hidden="true"
            className="relative mx-auto grid min-h-36 w-full max-w-sm place-items-center rounded-3xl border border-[#533328] bg-[#191310] p-8 sm:min-h-56 lg:min-h-80"
          >
            <div className="absolute inset-3 rounded-2xl border border-dashed border-[#674336]" />
            <span className="font-mono text-7xl font-bold leading-none tracking-[-0.1em] text-orange-300/85 sm:text-8xl lg:text-9xl">
              404
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
