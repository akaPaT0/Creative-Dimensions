import Link from "next/link";
import Background from "./components/Background";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen flex-col text-white selection:bg-[#FF8B64]/30 selection:text-[#FF8B64]">
      <Background />
      <Navbar />

      <main className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 items-center px-4 pb-8 pt-32 sm:px-6 sm:pt-40 lg:px-10 xl:px-14">
        <section className="grid w-full items-center gap-6 text-center lg:grid-cols-[1.1fr_1fr] lg:gap-x-14 lg:text-left">
          <div className="relative">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-8 left-1/2 h-44 w-64 -translate-x-1/2 rounded-full bg-[#FF8B64]/12 blur-3xl lg:left-24"
            />
            <p className="relative mb-3 text-xs font-semibold tracking-[0.2em] text-[#FF8B64]">
              404 <span aria-hidden="true">/</span> PAGE NOT FOUND
            </p>
            <h1 className="relative text-[clamp(2.75rem,8vw,5.4rem)] font-extrabold leading-[1.08] tracking-tight">
              This page
              <span className="mt-1 block bg-gradient-to-r from-[#FF8B64] via-[#ffa282] to-[#ffd0b5] bg-clip-text text-transparent sm:mt-2">
                isn’t here.
              </span>
            </h1>
          </div>

          <div>
            <p className="mx-auto max-w-md text-sm leading-relaxed text-white/70 sm:text-base lg:mx-0 lg:text-lg">
              The link may have changed. Browse the shop for ready-made prints,
              or send us your idea and we’ll quote it.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3.5 sm:mt-8 sm:gap-4 lg:justify-start">
              <Link
                href="/shop"
                className="inline-flex items-center justify-center rounded-2xl bg-[#FF8B64] px-8 py-3.5 text-sm font-bold text-[#0D0D0D] shadow-lg transition hover:bg-[#ffa282] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF8B64] sm:text-base"
              >
                Browse Shop
              </Link>
              <a
                href="/custom-order"
                className="inline-flex items-center justify-center rounded-2xl border border-white/15 bg-[#232326] px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-[#2c2c30] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF8B64] sm:text-base"
              >
                Get a Quote
              </a>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
