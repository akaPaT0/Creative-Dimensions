import type { Metadata } from "next";
import Image from "next/image";
import { Anton } from "next/font/google";
import { Check } from "lucide-react";
import Navbar from "../components/Navbar";
import Background from "../components/Background";
import Footer from "../components/Footer";
import { getProducts } from "../lib/products-db";
import { getProductImages } from "../lib/product-seo";
import { DEFAULT_OG_IMAGE, SITE_URL } from "../lib/site";
import { FormButton, OrderButtons, TileButton, WhatsAppButton } from "./CustomOrderActions";

// Landing page for the Meta ads ("Keep them close" posters): every kind of custom
// print, figurines included. Rules: AGENTS.md, "Custom print page (/custom)".
// Static like the about page: product photos come from the cached getProducts.

const display = Anton({ weight: "400", subsets: ["latin"], display: "swap" });

const TITLE = "Custom 3D Prints & Hand-Painted Figurines From Your Photos";
const DESCRIPTION =
  "Hand-painted figurines and keychains of the people you love, made from your photos, and any custom 3D print you need. Order online or on WhatsApp, with delivery across Lebanon.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/custom` },
  openGraph: {
    title: "Custom 3D prints & figurines | Creative Dimensions",
    description: DESCRIPTION,
    url: `${SITE_URL}/custom`,
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
};

const FIGURINE = "Figurine / keychain from a photo";

// Photos of the owner's figurines. To swap a photo, put the new file in
// public/custom-prints/ and change the path here (keep it a WebP under ~150 KB).
const HERO_PHOTO = { src: "/custom-prints/figurine-family.webp", w: 396, h: 1020, alt: "Hand-painted family figurine" };

// Soft edges so the photo melts into the backdrop (its own background is the same beige).
const PHOTO_FADE = {
  maskImage:
    "linear-gradient(to right, transparent, black 14%, black 86%, transparent), linear-gradient(to bottom, transparent, black 8%, black 94%, transparent)",
  WebkitMaskImage:
    "linear-gradient(to right, transparent, black 14%, black 86%, transparent), linear-gradient(to bottom, transparent, black 8%, black 94%, transparent)",
  maskComposite: "intersect",
  WebkitMaskComposite: "source-in",
} as const;

type Tile = {
  title: string;
  text: string;
  projectType: string;
  /** A photo in public/custom-prints, or a product slug whose first photo is used. */
  photo?: string;
  productSlug?: string;
  big?: boolean;
};

const TILES: Tile[] = [
  {
    title: "Your people, as figurines",
    text: "Families, couples, weddings, friends. Sculpted from your photos and painted by hand.",
    projectType: FIGURINE,
    photo: "/custom-prints/figurine-family.webp",
    big: true,
  },
  {
    title: "Your hobby, your person",
    text: "Divers, riders, players, your job or your passion, down to the gear.",
    projectType: FIGURINE,
    photo: "/custom-prints/figurine-divers.webp",
    big: true,
  },
  {
    title: "Your car, on your keys",
    text: "Front or back of your car, in its colour.",
    projectType: "Gift / personal",
    productSlug: "mercedes-w203-front-keychain",
  },
  {
    title: "Names and photos",
    text: "Ornaments, frames and gifts with your names or pictures.",
    projectType: "Gift / personal",
    productSlug: "personalised-photo-ornament",
  },
  {
    title: "Props and cosplay",
    text: "Full-size props, swords and pieces from games and films.",
    projectType: "Prop / cosplay",
    productSlug: "full-scale-retractable-katana",
  },
  {
    title: "For your business",
    text: "Logo pieces, QR stands, signs and small batches.",
    projectType: "Business / branded",
    productSlug: "qr-payment-stand",
  },
];

const STEPS = [
  {
    title: "Send your photo or idea",
    text: "One clear photo is enough for a figurine. For anything else, a sketch, a reference or a 3D file.",
  },
  {
    title: "See a preview and a price",
    text: "We confirm the size, colours and details with you before anything is printed.",
  },
  {
    title: "Printed, painted, delivered",
    text: "Made with care in our studio and delivered anywhere in Lebanon.",
  },
];

export default async function CustomPrintsPage() {
  const products = await getProducts();
  const bySlug = new Map(products.map((p) => [p.slug, p]));

  const tiles = TILES.map((t) => {
    if (t.photo) return { ...t, src: t.photo };
    const product = t.productSlug ? bySlug.get(t.productSlug) : undefined;
    const src = product ? getProductImages(product)[0] : undefined;
    return src ? { ...t, src } : null;
  }).filter((t): t is Tile & { src: string } => Boolean(t));

  return (
    <div className="relative min-h-screen text-white">
      <Background />
      <Navbar />

      <main className="relative z-10 mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 pt-24 sm:pt-28 pb-16">
        {/* Hero: same warm studio backdrop and type as the ads */}
        <section className="relative overflow-hidden rounded-[2rem] bg-[#DFC2AA] text-[#17110D] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_70%_0%,#F1DDCB_0%,transparent_60%),linear-gradient(to_bottom,transparent_62%,#CFAF96_100%)]"
          />
          <div className="relative grid lg:grid-cols-[1.25fr_0.75fr]">
            <div className="px-6 pt-9 pb-8 sm:px-10 sm:pt-12 lg:py-16 lg:pl-14 lg:pr-0">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#17110D]/55">
                Custom 3D prints · Made in Lebanon
              </p>
              <h1
                className={`${display.className} mt-4 uppercase leading-[0.86] text-[#B4410E] text-[clamp(3.6rem,13vw,8.6rem)] lg:text-[clamp(5rem,8.4vw,8.6rem)]`}
              >
                Made from
                <br />
                your photo.
              </h1>
              <p className="mt-6 max-w-lg text-base sm:text-lg leading-relaxed text-[#17110D]/80">
                Hand-painted figurines and keychains of the people you love, and any custom print you can think of.
                Send a photo or an idea, and we&rsquo;ll show you a preview and a price before we print.
              </p>
              <OrderButtons tone="light" className="mt-8" />
              <p className="mt-4 text-sm text-[#17110D]/55">
                Use our order form to upload your photos, or just message us. Whichever you prefer.
              </p>
            </div>

            <div className="relative h-[440px] sm:h-[540px] lg:h-auto lg:min-h-[600px]">
              <div className="absolute inset-0 flex items-end justify-center">
                <Image
                  src={HERO_PHOTO.src}
                  alt={HERO_PHOTO.alt}
                  width={HERO_PHOTO.w}
                  height={HERO_PHOTO.h}
                  priority
                  sizes="(max-width: 1024px) 60vw, 420px"
                  className="h-full w-auto max-w-none"
                  style={PHOTO_FADE}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Two ways to order */}
        <section className="mt-16 sm:mt-24">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Two ways to order</h2>
          <p className="mt-2 max-w-2xl text-white/60">Pick the one that suits you. Both reach us directly.</p>

          <div className="mt-8 grid gap-4 sm:gap-5 md:grid-cols-2">
            <div className="flex flex-col rounded-3xl border border-[#FF8B64]/25 bg-[#FF8B64]/[0.06] p-6 sm:p-8">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#FF8B64]">On the site</span>
              <h3 className="mt-2 text-xl font-bold">Fill in our order form</h3>
              <ul className="mt-4 space-y-2.5 text-sm sm:text-base text-white/75">
                {[
                  "Choose what you want made",
                  "Upload up to 6 photos or 3D files",
                  "Add the size, quantity and date you need it",
                ].map((line) => (
                  <li key={line} className="flex gap-2.5">
                    <Check size={18} className="mt-0.5 shrink-0 text-[#FF8B64]" aria-hidden="true" />
                    {line}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-white/45">
                Your request opens in WhatsApp, ready to send. We reply there with a preview and a price.
              </p>
              <div className="mt-auto">
                <FormButton />
              </div>
            </div>

            <div className="flex flex-col rounded-3xl border border-[#25D366]/25 bg-[#25D366]/[0.05] p-6 sm:p-8">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#25D366]">On WhatsApp</span>
              <h3 className="mt-2 text-xl font-bold">Just message us</h3>
              <p className="mt-4 text-sm sm:text-base leading-relaxed text-white/75">
                Prefer to talk it through? Send your photos and your idea straight to us, and we&rsquo;ll take it from
                there.
              </p>
              <p className="mt-4 text-lg font-semibold tracking-wide text-white">+961 70 304 007</p>
              <div className="mt-auto">
                <WhatsAppButton />
              </div>
            </div>
          </div>
        </section>

        {/* What people order */}
        <section className="mt-16 sm:mt-24">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">What people order</h2>
          <p className="mt-2 max-w-2xl text-white/60">
            Figurines are only the start. Tap any of these to start an order for it.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {tiles.map((t) => (
              <TileButton
                key={t.title}
                projectType={t.projectType}
                label={`Start an order: ${t.title}`}
                className={`rounded-3xl border border-white/10 bg-[#1a1512] ${
                  t.big ? "col-span-2 aspect-[4/5] sm:aspect-[5/4] lg:col-span-2 lg:row-span-2 lg:aspect-auto lg:min-h-[560px]" : "aspect-[4/5]"
                }`}
              >
                <Image
                  src={t.src}
                  alt={t.title}
                  fill
                  sizes={t.big ? "(max-width: 1024px) 100vw, 600px" : "(max-width: 1024px) 50vw, 300px"}
                  className={`transition-transform duration-500 group-hover:scale-[1.04] ${
                    t.big ? "object-cover object-top" : "object-cover"
                  }`}
                />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pb-4 pt-16 sm:px-5 sm:pb-5">
                  <span className={`block font-bold text-white ${t.big ? "text-lg sm:text-2xl" : "text-sm sm:text-base"}`}>
                    {t.title}
                  </span>
                  <span className={`mt-1 block text-white/70 ${t.big ? "text-sm sm:text-base" : "text-xs sm:text-sm"}`}>
                    {t.text}
                  </span>
                </span>
              </TileButton>
            ))}
          </div>
          <p className="mt-5 text-sm text-white/45">
            Have a 3D file or a part you need made? Send it through the same form.
          </p>
        </section>

        {/* How it works */}
        <section className="mt-16 sm:mt-24 grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">How it works</h2>
            <p className="mt-2 text-white/60">No price surprises. You see it before we print it.</p>
          </div>
          <ol className="space-y-6">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-5">
                <span className={`${display.className} text-4xl leading-none text-[#FF8B64]/70 tabular-nums`}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="font-semibold text-white">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-white/60">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Closing band, same words as the ads */}
        <section className="relative mt-16 sm:mt-24 overflow-hidden rounded-[2rem] bg-[#DFC2AA] px-6 py-10 sm:px-12 sm:py-14 text-[#17110D]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_120%_at_100%_0%,#F1DDCB_0%,transparent_55%)]"
          />
          <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className={`${display.className} uppercase leading-[0.88] text-[#B4410E] text-[clamp(3rem,9vw,6rem)]`}>
                Keep them
                <br />
                close.
              </p>
              <p className="mt-4 max-w-md text-[#17110D]/75">
                A figurine or keychain of someone you love makes a gift they keep for years.
              </p>
            </div>
            <OrderButtons tone="light" className="lg:shrink-0" />
          </div>
        </section>

        <div className="mt-14">
          <Footer />
        </div>
      </main>
    </div>
  );
}
