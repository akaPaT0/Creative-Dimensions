import type { Metadata } from "next";
import Background from "../components/Background";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { serializeJsonLd } from "../lib/security/json-ld";
import { SITE_URL } from "../lib/site";
import { OrderButtons } from "./OrderActions";
import PhotoViewer from "./PhotoViewer";
import PieceBrowser from "./PieceBrowser";
import { ALL_PIECES } from "./pieces";

// Custom products page, also the landing page for the "Keep them close" Meta ads.
// Rules: AGENTS.md, "Custom products page (/custom)". Fully static: no data, no server work.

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

export default function CustomProductsPage() {
  return (
    <div className="relative min-h-screen text-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <Background />
      <Navbar />

      <main className="relative z-10 mx-auto w-full max-w-[1400px] px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8">
        <section className="grid grid-cols-1 items-center gap-10 pb-6 lg:grid-cols-[1.1fr_0.9fr] lg:pb-12">
          <div>
            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Picture it.{" "}
              <span className="block bg-gradient-to-r from-[#FF8B64] via-[#ffa282] to-[#ffd0b5] bg-clip-text text-transparent">
                We&rsquo;ll print it.
              </span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-white/70 sm:text-lg">
              Your wedding, your family, your car, your favourite character. Send a photo or an idea and we&rsquo;ll
              make it into something you can hold.
            </p>
            <OrderButtons className="mt-6" />
          </div>
          {/* Phones go straight to the cards, so this photo isn't even downloaded there. */}
          <div className="relative hidden aspect-[3/2] overflow-hidden rounded-3xl border border-white/10 lg:block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/custom-prints/hero-tall-1000.webp"
              width={1000}
              height={930}
              loading="lazy"
              alt="Custom 3D printed couple and pickup truck"
              className="absolute inset-0 h-full w-full object-cover object-[50%_60%]"
            />
          </div>
        </section>

        <PieceBrowser />

        <section className="mt-16 grid grid-cols-1 gap-10 rounded-3xl border border-white/10 bg-[#141417]/90 p-5 sm:p-10 lg:mt-24 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Not here? Ask anyway.</h2>
            <p className="mt-3 max-w-xl leading-relaxed text-white/70">
              Spare parts, prototypes, logo pieces, signs, props, gifts for a whole team. If you can show us or
              describe it, we&rsquo;ll tell you how we&rsquo;d make it.
            </p>
            <OrderButtons className="mt-6" />
          </div>
          <ol className="divide-y divide-white/10">
            {STEPS.map(([title, text]) => (
              <li key={title} className="py-4 first:pt-0 last:pb-0">
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-white/60">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <div className="mt-14">
          <Footer />
        </div>
      </main>
      <PhotoViewer />
    </div>
  );
}
