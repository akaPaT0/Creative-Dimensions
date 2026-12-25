import type { Metadata } from "next";
import { Anton } from "next/font/google";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { serializeJsonLd } from "../lib/security/json-ld";
import { SITE_URL } from "../lib/site";
import { OrderButtons, PhotoButton } from "./OrderActions";
import Photo from "./Photo";
import PhotoViewer from "./PhotoViewer";
import { ALL_PIECES, COLLECTIONS, photoAlt, type Piece } from "./pieces";

// Custom products page, also the landing page for the "Keep them close" Meta ads.
// Rules: AGENTS.md, "Custom products page (/custom)". Fully static: no data, no server work.

const anton = Anton({ weight: "400", subsets: ["latin"], display: "swap" });
const display = `${anton.className} uppercase text-[#B4410E]`;

const DESCRIPTION =
  "Custom 3D prints made from your photos in Lebanon: wedding and couple figurines, families, cars, keychains, cake toppers and gaming pieces. Order online or on WhatsApp.";
const OG_IMAGE = { url: `${SITE_URL}/custom-prints/og.jpg`, width: 1200, height: 630, alt: "Custom 3D printed pieces by Creative Dimensions" };

export const metadata: Metadata = {
  title: "Custom 3D Prints & Figurines From Your Photos",
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/custom` },
  openGraph: {
    title: "Picture it. We'll print it. | Creative Dimensions",
    description: DESCRIPTION,
    url: `${SITE_URL}/custom`,
    type: "website",
    images: [OG_IMAGE],
  },
  twitter: { card: "summary_large_image", title: "Picture it. We'll print it.", description: DESCRIPTION, images: [OG_IMAGE.url] },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  name: "Custom 3D prints and figurines",
  description: DESCRIPTION,
  url: `${SITE_URL}/custom`,
  mainEntity: {
    "@type": "ItemList",
    itemListElement: ALL_PIECES.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: p.title,
      description: p.text,
      url: `${SITE_URL}/custom#${p.slug}`,
      image: `${SITE_URL}/custom-prints/${p.slug}-1-1600.webp`,
    })),
  },
};

const STEPS = [
  ["Send a photo or an idea", "A clear photo, a sketch, a link or a 3D file. Use the form or WhatsApp."],
  ["Agree on the details", "We settle the size, colours and price with you before we print."],
  ["Get it delivered", "Ready for pickup or delivery anywhere in Lebanon."],
];

// Large screens use 4 columns, phones 6. Position of each photo by number of photos, then the caption.
// Written out in full so Tailwind can see every class.
const LAYOUTS: Record<string, { photos: string[]; caption: string }> = {
  "3": {
    photos: [
      "col-span-6 lg:col-span-2 lg:row-span-2 lg:col-start-1 lg:row-start-1",
      "col-span-3 lg:col-span-1 lg:col-start-3 lg:row-start-1",
      "col-span-3 lg:col-span-1 lg:col-start-3 lg:row-start-2",
    ],
    caption: "lg:col-span-1 lg:col-start-4 lg:row-start-2 lg:self-end lg:pl-4",
  },
  "3-flip": {
    photos: [
      "col-span-6 lg:col-span-2 lg:row-span-2 lg:col-start-3 lg:row-start-1",
      "col-span-3 lg:col-span-1 lg:col-start-2 lg:row-start-1",
      "col-span-3 lg:col-span-1 lg:col-start-2 lg:row-start-2",
    ],
    caption: "lg:col-span-1 lg:col-start-1 lg:row-start-2 lg:self-end lg:pr-4",
  },
  "4": {
    photos: [
      "col-span-6 lg:col-span-2 lg:row-span-2 lg:col-start-1 lg:row-start-1",
      "col-span-2 lg:col-span-1 lg:col-start-3 lg:row-start-1",
      "col-span-2 lg:col-span-1 lg:col-start-4 lg:row-start-1",
      "col-span-2 lg:col-span-1 lg:col-start-3 lg:row-start-2",
    ],
    caption: "lg:col-span-1 lg:col-start-4 lg:row-start-2 lg:self-end lg:pl-4",
  },
  "4-flip": {
    photos: [
      "col-span-6 lg:col-span-2 lg:row-span-2 lg:col-start-3 lg:row-start-1",
      "col-span-2 lg:col-span-1 lg:col-start-1 lg:row-start-1",
      "col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-1",
      "col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-2",
    ],
    caption: "lg:col-span-1 lg:col-start-1 lg:row-start-2 lg:self-end lg:pr-4",
  },
  "6": {
    photos: [
      "col-span-6 lg:col-span-2 lg:row-span-2 lg:col-start-1 lg:row-start-1",
      "col-span-3 lg:col-span-1 lg:col-start-3 lg:row-start-1",
      "col-span-3 lg:col-span-1 lg:col-start-4 lg:row-start-1",
      "col-span-2 lg:col-span-1 lg:col-start-3 lg:row-start-2",
      "col-span-2 lg:col-span-1 lg:col-start-4 lg:row-start-2",
      "col-span-2 lg:col-span-1 lg:col-start-4 lg:row-start-3",
    ],
    caption: "lg:col-span-3 lg:col-start-1 lg:row-start-3 lg:self-start lg:pt-3",
  },
};

function PieceBlock({ piece }: { piece: Piece }) {
  const half = piece.photos <= 2;
  const layout = LAYOUTS[`${piece.photos}${piece.flip ? "-flip" : ""}`];
  const photoClass = (i: number) =>
    half ? (piece.photos === 1 ? "col-span-6 sm:col-span-3 lg:col-span-2" : "col-span-3 lg:col-span-2") : layout.photos[i];
  const captionClass = half
    ? piece.photos === 1
      ? "sm:col-span-3 sm:self-end sm:pl-4 lg:col-span-2"
      : "lg:col-span-4 lg:pt-2"
    : layout.caption;

  return (
    <article
      id={piece.slug}
      className={`grid scroll-mt-28 grid-cols-6 content-start gap-2 lg:grid-cols-4 lg:gap-3 ${half ? "" : "lg:col-span-2"}`}
    >
      {Array.from({ length: piece.photos }, (_, i) => (
        <PhotoButton
          key={i}
          slug={piece.slug}
          n={i + 1}
          label={`Enlarge photo ${i + 1} of ${piece.title}`}
          className={photoClass(i)}
        >
          <Photo
            slug={piece.slug}
            n={i + 1}
            alt={photoAlt(piece, i + 1)}
            sizes={
              !half && i === 0
                ? "(max-width: 1024px) 100vw, 680px"
                : piece.photos === 1
                  ? "(max-width: 640px) 100vw, 340px"
                  : "(max-width: 1024px) 50vw, 340px"
            }
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        </PhotoButton>
      ))}
      <div className={`col-span-6 pt-2 ${captionClass}`}>
        <h3 className="text-xl font-bold tracking-tight">{piece.title}</h3>
        <p className="mt-1.5 max-w-md text-[15px] leading-relaxed text-[#17110D]/75">{piece.text}</p>
        <OrderButtons piece={piece} className="mt-4" />
      </div>
    </article>
  );
}

export default function CustomProductsPage() {
  return (
    <div className="relative min-h-screen bg-[#EAD6C4] text-[#17110D]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      {/* The shop header has white text, so it gets a dark bar on this light page. */}
      <div aria-hidden="true" className="fixed inset-x-0 top-0 z-[15] h-[66px] bg-[#0D0D0D] lg:h-[77px]" />
      <Navbar />

      <main>
        {/* Hero: the shop's own pieces lined up on the ads' backdrop. */}
        <section className="relative overflow-hidden bg-[#DFC9B6] pt-[66px] lg:pt-[77px]">
          <div className="relative z-10 px-4 pt-9 sm:px-6 lg:absolute lg:inset-x-0 lg:px-10 lg:pt-[2.6vw] 2xl:px-16">
            <h1 className={`${display} text-[clamp(4.2rem,21.5vw,9rem)] leading-[0.95] lg:whitespace-nowrap lg:text-[8.6vw] lg:leading-none`}>
              Picture it. <br className="lg:hidden" />
              We&rsquo;ll print it.
            </h1>
            <div className="mt-5 flex flex-col gap-6 lg:mt-[1.6vw] lg:flex-row lg:items-center lg:justify-between">
              <p className="max-w-xl text-base leading-relaxed text-[#17110D]/85 sm:text-lg">
                Your wedding, your family, your car, your favourite character. Send a photo or an idea and we&rsquo;ll
                make it into something you can hold.
              </p>
              <OrderButtons size="lg" className="lg:shrink-0" />
            </div>
          </div>
          <picture>
            <source
              media="(min-width: 1024px)"
              srcSet="/custom-prints/hero-wide-1200.webp 1200w, /custom-prints/hero-wide-1800.webp 1800w, /custom-prints/hero-wide-2400.webp 2400w"
              sizes="100vw"
              width={2400}
              height={1300}
            />
            <img
              src="/custom-prints/hero-tall-1000.webp"
              srcSet="/custom-prints/hero-tall-600.webp 600w, /custom-prints/hero-tall-1000.webp 1000w"
              sizes="100vw"
              width={1000}
              height={930}
              alt="Custom 3D printed pieces: couples, a family, scuba divers and a pickup truck"
              fetchPriority="high"
              className="h-auto w-full max-lg:[mask-image:linear-gradient(to_bottom,transparent,black_18%)]"
            />
          </picture>
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-b from-transparent to-[#EAD6C4] lg:h-24" />
        </section>

        <div className="mx-auto w-full max-w-[1480px] px-4 sm:px-6 lg:px-10">
          <nav aria-label="Custom products" className="flex flex-wrap gap-x-7 gap-y-1 pt-8 lg:pt-10">
            {COLLECTIONS.map((c) => (
              <a
                key={c.id}
                href={`#${c.id}`}
                className="py-1.5 text-base font-semibold underline decoration-[#B4410E]/40 decoration-2 underline-offset-[6px] transition hover:text-[#B4410E] hover:decoration-[#B4410E] lg:text-lg"
              >
                {c.nav}
              </a>
            ))}
          </nav>

          {COLLECTIONS.map((c) => (
            <section key={c.id} id={c.id} className="scroll-mt-20 pt-16 lg:pt-28">
              <h2 className={`${display} text-[clamp(3.1rem,13vw,7.5rem)] leading-[0.95]`}>{c.title}</h2>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-[#17110D]/80 sm:text-lg">{c.text}</p>
              <div className="mt-8 grid gap-x-3 gap-y-14 lg:mt-10 lg:grid-cols-2 lg:gap-y-20">
                {c.pieces.map((p) => (
                  <PieceBlock key={p.slug} piece={p} />
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Everything that isn't in the photos. */}
        <section className="mt-20 bg-[#B4410E] text-[#FBEADC] lg:mt-32">
          <div className="mx-auto grid w-full max-w-[1480px] gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-20 lg:px-10 lg:py-24">
            <div>
              <h2 className={`${anton.className} text-[clamp(3.1rem,13vw,7.5rem)] uppercase leading-[0.95]`}>
                Not here?
                <br />
                Ask anyway.
              </h2>
              <p className="mt-5 max-w-xl text-lg leading-relaxed">
                Spare parts, prototypes, logo pieces, signs, props, gifts for a whole team. If you can show us or
                describe it, we&rsquo;ll tell you how we&rsquo;d make it.
              </p>
              <OrderButtons size="lg" className="mt-8" />
            </div>
            <ol className="self-end">
              {STEPS.map(([title, text]) => (
                <li key={title} className="border-t border-[#FBEADC]/30 py-5">
                  <h3 className="text-lg font-bold">{title}</h3>
                  <p className="mt-1 leading-relaxed text-[#FBEADC]/90">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <div className="bg-[#0D0D0D] px-4 py-10 text-white sm:px-6 lg:px-10">
        <Footer />
      </div>
      <PhotoViewer />
    </div>
  );
}
