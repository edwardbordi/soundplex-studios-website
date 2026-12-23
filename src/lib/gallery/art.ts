/**
 * The art on SoundPlex's walls (Ed, 2026-12-23: show it honestly until we know more).
 *
 * WHAT'S REAL: the photos, and the five titles and artists Lisa Silas and Matthew Riggs confirmed
 * (Unease Aunt Louise, Still Life, Yellow Ground, Sybil, Notes on a Figure). Every other piece has
 * a plain numbered name ("Painting No. 4") and no artist, because its old title and artist were
 * placeholders. Prices, years, sizes, materials, rooms and "sold" marks were all made up, so they're
 * gone, and nothing here can be bought. Anyone interested asks George about the piece by its name.
 *
 * To add a real piece back: a photo in public/gallery/<slug>.webp, then one entry with its real
 * title and artist. Selling comes back once there are real prices (see git history for the old
 * store and checkout).
 *
 * Order here = the order on the wall (featured pieces float to the top, `last` hangs at the end).
 * `wall` = the colored wall behind each piece, computed from the photo (2026-10-28).
 */
export type Medium = "painting" | "drawing" | "sculpture" | "mixed";
export type ArtPiece = {
  slug: string;
  /** The real title, or a numbered stand-in ("Painting No. 4") until we know it. */
  title: string;
  /** Only when confirmed by the artist. */
  artist?: string;
  medium: Medium;
  featured?: boolean;
  /** The one piece in the spotlight at the top of the gallery. */
  spotlight?: boolean;
  /** Always hangs last (the big WoodRoom painting by the stage). */
  last?: boolean;
  width: number;
  height: number;
  alt: string;
  /** Two tones from the art's own average color, deepened and muted. Recompute when a photo changes. */
  wall?: [string, string];
};

export const MEDIUMS: { id: Medium; label: string }[] = [
  { id: "painting", label: "Paintings" },
  { id: "drawing", label: "Drawings" },
  { id: "sculpture", label: "Sculpture" },
];

export const ART: ArtPiece[] = [
  { slug: "bust-downcast", title: "Sculpture No. 1", medium: "sculpture", width: 1600, height: 2400, alt: "Sculpted bust of a young woman with her eyes lowered, mounted on a plain block.", wall: ["#442a22", "#8a5b4c"] },
  { slug: "study-of-hands", title: "Sculpture No. 2", medium: "sculpture", width: 1600, height: 2400, alt: "Sculpted study of two hands, lit sharply from one side against a dark ground.", wall: ["#223244", "#4c698a"] },
  { slug: "still-life-plaster-and-glass", title: "Painting No. 1", medium: "painting", featured: true, width: 1600, height: 1982, alt: "Still life painting: a small plaster figure among glass bottles and folded drapery.", wall: ["#443422", "#8a6e4c"] },
  { slug: "gilded-bust", title: "Sculpture No. 3", medium: "sculpture", featured: true, width: 1600, height: 2378, alt: "Gilded bronze bust of a woman on a plinth, warm light across the shoulders.", wall: ["#443322", "#8a6c4c"] },
  { slug: "charcoal-figure-from-behind", title: "Drawing No. 1", medium: "drawing", width: 1400, height: 1867, alt: "Charcoal study of a standing figure seen from behind, taped to the drawing board.", wall: ["#44223b", "#8a4c79"] },
  { slug: "head-in-profile", title: "Sculpture No. 4", medium: "sculpture", width: 1600, height: 2225, alt: "Sculpted head seen in profile against a dark ground.", wall: ["#224422", "#4d8a4c"] },
  { slug: "childs-head", title: "Sculpture No. 5", medium: "sculpture", width: 1600, height: 2012, alt: "Sculpted head of a child with curling hair, on a wooden base.", wall: ["#443b22", "#8a794c"] },
  { slug: "painted-portrait", title: "Painting No. 2", medium: "painting", width: 1400, height: 1871, alt: "Painted portrait built from blocks of high-key color — a looser, more personal handling.", wall: ["#442a22", "#8a5b4c"] },
  { slug: "still-life-red-drape", title: "Painting No. 3", medium: "painting", width: 742, height: 747, alt: "Still life painting: a glowing form against a red drape, objects gathered on the table below.", wall: ["#442522", "#8a534c"] },
  { slug: "seated-figure-charcoal", title: "Drawing No. 2", medium: "drawing", width: 1200, height: 1600, alt: "Charcoal study of a seated female figure, the drapery behind her rubbed back into the ground.", wall: ["#223244", "#4c698a"] },
  { slug: "standing-figure-with-anatomy-notes", title: "Notes on a Figure", artist: "Lisa Silas", medium: "drawing", width: 1075, height: 1430, alt: "Charcoal study of a standing figure from behind, with smaller anatomical diagrams worked out beside it.", wall: ["#443422", "#8a6e4c"] },
  { slug: "torso-patinated", title: "Sculpture No. 6", medium: "sculpture", width: 1170, height: 1111, alt: "Sculpted female torso with a mottled green and ochre patina, broken off at the upper arms.", wall: ["#44223b", "#8a4c79"] },
  { slug: "relief-procession", title: "Sculpture No. 7", medium: "sculpture", width: 604, height: 267, alt: "Low-relief panel of a classical procession — seated figures, pipes and dancers in a frieze.", wall: ["#224422", "#4d8a4c"] },
  { slug: "skull-study", title: "Drawing No. 3", medium: "drawing", width: 406, height: 401, alt: "Charcoal study of a human skull in three-quarter view, modeled in soft tone.", wall: ["#443b22", "#8a794c"] },
  { slug: "young-man-portrait-trimmed", title: "Painting No. 4", medium: "painting", width: 750, height: 1176, alt: "Painted portrait of a young man in a dark t-shirt, one hand raised to his collar.", wall: ["#442a22", "#8a5b4c"] },
  { slug: "night-figures-trimmed", title: "Painting No. 5", medium: "painting", width: 750, height: 499, alt: "Painting of figures gathered around a low fire at night, lit warm against a dark hillside.", wall: ["#442922", "#8a594c"] },
  { slug: "profile-portrait-headscarf-trimmed", title: "Painting No. 6", medium: "painting", width: 750, height: 950, alt: "Painted profile portrait of a woman in a patterned headscarf and jacket.", wall: ["#443422", "#8a6d4c"] },
  { slug: "bearded-man-charcoal-trimmed", title: "Drawing No. 4", medium: "drawing", width: 750, height: 897, alt: "Charcoal portrait of a bearded man looking out of the picture, drawn on white paper.", wall: ["#223244", "#4c698a"] },
  { slug: "standing-figure-graphite", title: "Drawing No. 5", medium: "drawing", width: 692, height: 1092, alt: "Graphite study of a standing figure with both arms raised to her hair, on a dark mount.", wall: ["#443422", "#8a6e4c"] },
  { slug: "still-life-flag", title: "Painting No. 7", medium: "painting", width: 750, height: 925, alt: "Still life painting in high-key greens: a striped flag hung behind a turned wooden form.", wall: ["#224426", "#4c8a55"] },
  { slug: "self-portrait-cap", title: "Painting No. 8", medium: "painting", width: 710, height: 966, alt: "Painted portrait of a bearded man in a cap, built from broad strokes of orange, blue and green.", wall: ["#443322", "#8a6b4c"] },
  { slug: "still-life-blue-vase", title: "Still Life", artist: "Matthew Riggs", medium: "painting", width: 720, height: 540, alt: "Still life painting: a blue-and-white vase, a copper pan, an egg and a small bronze on a draped table.", wall: ["#44223b", "#8a4c79"] },
  { slug: "ecorche-standing-wall-dim", title: "Sculpture No. 8", medium: "sculpture", width: 1591, height: 2000, alt: "Clay écorché of a standing figure, the muscles modeled over the skeleton, on a wooden turntable among sculpting tools.", wall: ["#224422", "#4d8a4c"] },
  { slug: "unease-aunt-louise", title: "Unease Aunt Louise", artist: "Matthew Riggs", medium: "drawing", featured: true, width: 1600, height: 2030, alt: "Charcoal and chalk portrait of a woman facing straight out, her face emerging from a dark, textured ground.", wall: ["#223344", "#4c6b8a"] },
  { slug: "portrait-yellow-ground", title: "Yellow Ground", artist: "Matthew Riggs", medium: "painting", width: 1523, height: 1938, alt: "Painted portrait of a man with a gray mustache, his face built from strokes of blue, violet and orange against a bright yellow-green ground.", wall: ["#404422", "#838a4c"] },
  { slug: "portrait-yellow-shawl-butterflies", title: "Painting No. 9", medium: "painting", featured: true, spotlight: true, width: 1600, height: 1995, alt: "Painted portrait of a woman with blue eyes looking up and away, a yellow shawl drawn around her shoulders, two moths in the pale ground beside her.", wall: ["#443222", "#8a684c"] },
  { slug: "sybil", title: "Sybil", artist: "Lisa Silas", medium: "sculpture", width: 594, height: 890, alt: "Sculpted bust of an older woman with her face turned upward, the surface pale with traces of gold leaf and green patina, against black.", wall: ["#443b22", "#8a794c"] },
  { slug: "woodroom-lyrist", title: "Painting No. 10", medium: "painting", last: true, width: 760, height: 1080, alt: "A large painting of a crowned figure playing a lyre, in a heavy gilt frame, hanging on the WoodRoom's brick wall", wall: ["#2f1a3a", "#6e4880"] },
];

export const artBySlug = (slug: string) => ART.find((a) => a.slug === slug);

/** What someone says when they ask George about a piece: its name, and its artist when known. */
export const pieceName = (p: ArtPiece) => (p.artist ? `${p.title} by ${p.artist}` : p.title);
