import { notFound } from "next/navigation";
import {
  GuestAlbumDetails,
  GuestPetDetails,
  GuestPhotoDetails,
} from "@/components/demo/guest-views";
import {
  demoAlbums,
  demoDetails,
  demoPets,
  demoPhotos,
} from "@/lib/demo/fixtures";

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.entries(demoDetails).flatMap(([section, entries]) =>
    entries.map(({ id }) => ({ section, id })),
  );
}

export default async function GuestDetailsPage({
  params,
}: {
  params: Promise<{ section: string; id: string }>;
}) {
  const { section, id } = await params;
  if (section === "pets") {
    const pet = demoPets.find((item) => item.id === id);
    if (pet) return <GuestPetDetails pet={pet} />;
  }
  if (section === "photos") {
    const photo = demoPhotos.find((item) => item.id === id);
    if (photo) return <GuestPhotoDetails photo={photo} />;
  }
  if (section === "albums") {
    const album = demoAlbums.find((item) => item.id === id);
    if (album) return <GuestAlbumDetails album={album} />;
  }
  notFound();
}
