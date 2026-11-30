/** Shop copy per cosmetic id, from `docs/design/cosmetics.md`. */
export interface ItemCopy {
  description: string;
  /** A seasonal item shows a Halloween chip. */
  halloween?: boolean;
  /** A Request reward names the fictional requester whose Request gives it. */
  requestReward?: string;
  /** The sponsor card line for a sponsor gift. */
  sponsorLine?: string;
}

const COPY: Record<string, ItemCopy> = {
  "wobble-spade": {
    description: 'Orange crayon spade with a lopsided blade. Hits with a soft "thup".',
  },
  "big-spoon": { description: 'Scoops soil like ice cream. "Plink"' },
  "sandcastle-scoop": { description: 'Red beach spade with a tiny flag. "Fwump"' },
  "pointy-pete": { description: 'A pickaxe with a face. "Tonk"' },
  "twirly-drill": { description: 'Pink candy-swirl drill. "Zzzirrp"' },
  "brrrt-hammer": { description: "Yellow jackhammer. Shakes a pixel per hit." },
  "chonk-digger": { description: 'Fat toy digger truck. "Chunk-a-chunk"' },
  "candy-corn-pick": { description: 'Striped pickaxe. "Crrrunch"', halloween: true },
  "espresso-auger": {
    description: 'Coffee-bean drill bit. "Shhhhk-glug"',
    requestReward: "Grave Grounds Coffee",
  },
  "spoke-pick": {
    description: 'Pickaxe with a bike-wheel head. "Ting-ting"',
    requestReward: "Bonebreak Bikes",
  },
  "golden-spoon": {
    description: "The shiniest digger in the graveyard.",
    sponsorLine: "You get The Golden Spoon, the shiniest digger in the graveyard.",
  },
  blobby: { description: "White bedsheet ghost, one wobbly smile." },
  "lil-cloud": { description: "Small grey cloud with a tiny drizzle." },
  "toast-ghost": { description: "A slice of toast with a ghost face." },
  "teacup-boo": { description: "Teapot-shaped ghost with a steam curl." },
  "sir-wiggles": { description: "A worm in a tiny top hat." },
  mewsper: { description: "A cat wearing a bedsheet." },
  "big-bun": { description: "Giant fluffy bunny ghost." },
  "jack-o-lil": { description: "Small pumpkin with a ghost sheet.", halloween: true },
  goldie: {
    description: "A golden ghost with a crown and a coin shower.",
    sponsorLine: "You get Goldie, a golden ghost with a crown and a coin shower.",
  },
  "plain-crayon": { description: "Wax-blue trail, slightly uneven edge." },
  crumbs: { description: "Cookie crumbs drop off the stroke." },
  "wobble-worm": { description: "Your stroke is a fat caterpillar." },
  "confetti-pop": { description: "Each stroke end pops paper dots." },
  "glow-snail": { description: "Slimy shimmer with a tiny snail at the tip." },
  "moonbeam-chalk": { description: "Pale purple chalk with floating stars.", halloween: true },
  "doodle-box": { description: "Hand-drawn square, one corner doubled." },
  "washi-tape": { description: "Four corners of striped tape." },
  "sticker-sheet": { description: "A border of tiny stickers." },
  "paw-prints": { description: "Muddy paw prints walk around." },
  "gold-star-chart": { description: "A teacher chart of gold stars." },
  "gold-sticker-pack": {
    description: "A frame of shiny gold star stickers.",
    sponsorLine: "You get a gold star frame that twinkles on your profile.",
  },
};

/** The copy of one item; an unknown id gets an empty description. */
export function itemCopy(id: string): ItemCopy {
  return COPY[id] ?? { description: "" };
}

/** `sgd-15` as `SGD 15`. */
export function sponsorTierLabel(tier: string): string {
  return tier.replace(/^([a-z]+)-/, (_, code: string) => `${code.toUpperCase()} `);
}
