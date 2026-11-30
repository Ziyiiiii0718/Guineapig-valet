import { notFound } from "next/navigation";
import {
  GuestAlbums,
  GuestHealth,
  GuestPets,
  GuestPhotos,
  GuestReview,
  GuestWeight,
} from "@/components/demo/guest-views";
import { demoSections } from "@/lib/demo/fixtures";

const views = {
  pets: GuestPets,
  photos: GuestPhotos,
  albums: GuestAlbums,
  weight: GuestWeight,
  health: GuestHealth,
  review: GuestReview,
};

export const dynamicParams = false;

export function generateStaticParams() {
  return demoSections.map(({ slug }) => ({ section: slug }));
}

export default async function GuestSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const destination = demoSections.find(({ slug }) => slug === section);
  if (!destination) notFound();
  const View = views[destination.slug];
  return <View />;
}
