import type { HealthType } from "@/lib/health/core";

export const demoImagePath = "/landing/cozy-guinea-pig-cuddle.jpg";

export const demoPets = [
  {
    id: "hazel",
    name: "Hazel",
    color: "Ginger and white",
    description:
      "Curious around fresh hay and usually the first to investigate a new hiding spot.",
  },
  {
    id: "pip",
    name: "Pip",
    color: "Cream and white",
    description:
      "Loves a cozy blanket and settles beside Hazel when the room gets quiet.",
  },
] as const;

export type DemoPet = (typeof demoPets)[number];
export type DemoPetId = DemoPet["id"];

type DemoPhoto = {
  id: string;
  title: string;
  date: string;
  alt: string;
  framing: "pair" | "left" | "right";
  petIds: readonly DemoPetId[];
  caption: string;
};

export const demoPhotos = [
  {
    id: "blanket-buddies",
    title: "Blanket buddies",
    date: "2026-10-25",
    alt: "Ginger-and-white Hazel beside cream-and-white Pip on a knit blanket",
    framing: "pair",
    petIds: ["hazel", "pip"],
    caption: "Hazel and Pip settled in together after a morning hay refill.",
  },
  {
    id: "hazel-close-up",
    title: "Hazel’s close-up",
    date: "2026-10-25",
    alt: "Close-up of Hazel, the ginger-and-white guinea pig",
    framing: "left",
    petIds: ["hazel"],
    caption: "A closer crop of Hazel from the Blanket buddies photo.",
  },
  {
    id: "pip-close-up",
    title: "Pip’s close-up",
    date: "2026-10-25",
    alt: "Close-up of Pip, the cream-and-white guinea pig",
    framing: "right",
    petIds: ["pip"],
    caption: "A closer crop of Pip from the Blanket buddies photo.",
  },
] as const satisfies readonly DemoPhoto[];

export type DemoPhotoId = (typeof demoPhotos)[number]["id"];

export const demoAlbums = [
  {
    id: "cozy-afternoons",
    title: "Cozy afternoons",
    description:
      "A quiet afternoon with Hazel and Pip, from the shared moment to their close-ups.",
    photoIds: ["blanket-buddies", "hazel-close-up", "pip-close-up"],
  },
  {
    id: "portraits",
    title: "Little portraits",
    description: "A closer look at both piggies.",
    photoIds: ["hazel-close-up", "pip-close-up"],
  },
] as const satisfies readonly {
  id: string;
  title: string;
  description: string;
  photoIds: readonly DemoPhotoId[];
}[];

export const demoWeights = {
  hazel: [
    { date: "2026-09-27", grams: 997 },
    { date: "2026-10-04", grams: 1008 },
    { date: "2026-10-11", grams: 1015 },
    { date: "2026-10-18", grams: 1010 },
    { date: "2026-10-25", grams: 1025 },
  ],
  pip: [
    { date: "2026-09-27", grams: 920 },
    { date: "2026-10-04", grams: 928 },
    { date: "2026-10-11", grams: 924 },
    { date: "2026-10-18", grams: 936 },
    { date: "2026-10-25", grams: 940 },
  ],
} as const satisfies Record<
  DemoPetId,
  readonly { date: string; grams: number }[]
>;

export const demoHealth = [
  {
    id: "pip-grooming",
    petId: "pip",
    date: "2026-10-24",
    type: "treatment",
    title: "Grooming check",
    notes: "Brushed Pip’s coat and checked for tangles around the back legs.",
  },
  {
    id: "hazel-care-note",
    petId: "hazel",
    date: "2026-10-18",
    type: "general",
    title: "Appetite and activity",
    notes: "Hazel came out for hay as usual and explored the new hideout.",
  },
  {
    id: "pip-wellness",
    petId: "pip",
    date: "2026-10-11",
    type: "vet_visit",
    title: "Routine wellness visit",
    notes:
      "Recorded the sample wellness visit and brought along the weekly weight log.",
  },
  {
    id: "hazel-nails",
    petId: "hazel",
    date: "2026-10-04",
    type: "treatment",
    title: "Nail trim",
    notes: "Trimmed nails during the regular weekend care routine.",
  },
] as const satisfies readonly {
  id: string;
  petId: DemoPetId;
  date: string;
  type: HealthType;
  title: string;
  notes: string;
}[];

export const demoPredictions = [
  {
    photoId: "blanket-buddies",
    suggestedPetIds: ["hazel", "pip"],
    note: "The example suggests two pets in the frame.",
  },
  {
    photoId: "pip-close-up",
    suggestedPetIds: ["hazel"],
    note: "An intentionally incorrect example shows why a human should check a suggestion.",
  },
  {
    photoId: "hazel-close-up",
    suggestedPetIds: [],
    note: "This example abstains and leaves the identification to a reviewer.",
  },
] as const satisfies readonly {
  photoId: DemoPhotoId;
  suggestedPetIds: readonly DemoPetId[];
  note: string;
}[];

export const demoSections = [
  { slug: "pets", label: "Pets", icon: "pets" },
  { slug: "photos", label: "Photos", icon: "photos" },
  { slug: "albums", label: "Albums", icon: "albums" },
  { slug: "weight", label: "Weight Tracking", icon: "weight" },
  { slug: "health", label: "Health Records", icon: "health" },
  { slug: "review", label: "AI Review", icon: "review" },
] as const;

export const demoDetails = {
  pets: demoPets,
  photos: demoPhotos,
  albums: demoAlbums,
};
