// Every piece shown on /custom. Rules: AGENTS.md, "Custom products page (/custom)".
// Photos: public/custom-prints/<slug>-<number>-<400|800|1600>.webp, numbered from 1; photo 1 is the big one.

export const FIGURINE_TYPE = "Figurine / keychain from a photo";

export type Piece = {
  slug: string;
  title: string;
  text: string;
  /** How many photos the piece has. The page has layouts for 1, 2, 3, 4 and 6. */
  photos: number;
  /** One of PROJECT_TYPES in CustomRequestModal, picked when the order form opens. */
  projectType: string;
  /** Mirrors the layout (big photo on the right) on large screens. */
  flip?: boolean;
};

export type Collection = { id: string; nav: string; title: string; text: string; pieces: Piece[] };

const figurine = (slug: string, photos: number, title: string, text: string, flip = false): Piece => ({
  slug,
  photos,
  title,
  text,
  flip,
  projectType: FIGURINE_TYPE,
});

export const COLLECTIONS: Collection[] = [
  {
    id: "couples",
    nav: "Weddings & couples",
    title: "Keep them close.",
    text: "Your wedding, your engagement or just the two of you, made from your own photos.",
    pieces: [
      figurine("wedding-embrace", 3, "The first dance", "Off-shoulder gown, tiara and bouquet, with the groom in his glasses."),
      figurine("bouquet-couple", 2, "The big bouquet", "Matching blue outfits and a bouquet bigger than both of them."),
      figurine("ring-couple", 2, "She said yes", "Hands up to show the rings, both of them in black."),
      figurine("red-gown-couple", 3, "The red gown", "A full textured skirt, and a bow tie and pocket square to match.", true),
      figurine("wedding-long-train", 2, "The long train", "A full bridal train, spread out behind her."),
      figurine("caftan-couple", 2, "A kiss on the forehead", "An ivory caftan with its gold trim painted in."),
      figurine("pale-blue-couple", 4, "The pleated dress", "Pale blue pleats that hold up from every side."),
      figurine("blue-gown-couple", 2, "The blue gown", "A wide sky-blue skirt with small white details."),
      figurine("flowers-couple", 2, "Flowers for her", "Gold scarf, soft blue dress and a wrapped bouquet."),
      figurine("slow-dance-couple", 3, "The slow dance", "Forehead to forehead, with the scarf falling down her back.", true),
    ],
  },
  {
    id: "family",
    nav: "Family & people",
    title: "The people you love.",
    text: "Parents, kids, friends, colleagues. In their own clothes, doing their own thing.",
    pieces: [
      figurine("family-of-three", 4, "The three of us", "Mum, dad and the little one, down to the flowers on the dress."),
      figurine("scuba-divers", 2, "The dive buddies", "Tanks, masks, fins and the OK sign, on a display base."),
      figurine("straw-hat-portrait", 1, "One of a kind", "White coat, blue badge and a wide straw hat."),
    ],
  },
  {
    id: "cars",
    nav: "Cars",
    title: "Your ride, in small.",
    text: "Send photos of your car and the parts you added to it.",
    pieces: [
      {
        slug: "pickup-truck",
        photos: 4,
        title: "The built pickup",
        text: "Roof lights, snorkel, bed rack and red tow hooks, all where they belong.",
        projectType: "Gift / personal",
        flip: true,
      },
    ],
  },
  {
    id: "small-gifts",
    nav: "Keychains & toppers",
    title: "Small enough to carry.",
    text: "Little gifts with their face on them.",
    pieces: [
      figurine("couple-keychains", 3, "You two, on your keys", "Cartoon versions of you both, as a matching pair."),
      {
        slug: "birthday-toppers",
        photos: 1,
        title: "Birthday cake toppers",
        text: "Their photo, their age and a birthday message, ready to go on the cake.",
        projectType: "Gift / personal",
      },
    ],
  },
  {
    id: "gaming",
    nav: "Gaming & display",
    title: "Straight out of the game.",
    text: "Characters, scenes and display pieces with your name on them.",
    pieces: [
      {
        slug: "game-diorama",
        photos: 6,
        title: "The three-hero diorama",
        text: "Three painted characters on one stone base, with a name on the plaque.",
        projectType: "Prop / cosplay",
      },
    ],
  },
];

export const ALL_PIECES = COLLECTIONS.flatMap((c) => c.pieces);

export const photoAlt = (piece: Piece, n: number) =>
  `${piece.title}: custom 3D printed piece by Creative Dimensions${piece.photos > 1 ? `, view ${n} of ${piece.photos}` : ""}`;
