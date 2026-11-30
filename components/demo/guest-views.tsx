import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { GuestReviewQueue } from "@/components/demo/guest-review-queue";
import { PetAvatar } from "@/components/pets/pet-avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { WeightChart } from "@/components/weights/weight-chart";
import {
  demoAlbums,
  demoHealth,
  demoImagePath,
  demoPets,
  demoPhotos,
  demoPredictions,
  demoWeights,
  type DemoPet,
  type DemoPetId,
} from "@/lib/demo/fixtures";
import { formatHealthDate, HEALTH_TYPE_LABELS } from "@/lib/health/core";
import { formatWeightGrams, type WeightRecord } from "@/lib/weights/core";

type Photo = (typeof demoPhotos)[number];
type Album = (typeof demoAlbums)[number];

export function GuestHeading({
  title,
  description,
  back,
}: {
  title: string;
  description: string;
  back?: { href: string; label: string };
}) {
  return (
    <header className="guest-heading dashboard-welcome">
      <div>
        {back && (
          <Link className="link-primary focus-ring" href={back.href}>
            ← {back.label}
          </Link>
        )}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
    </header>
  );
}

function GuestCardLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link className="card guest-card-link focus-ring" href={href}>
      {children}
    </Link>
  );
}

export function GuestPhotoImage({ photo }: { photo: Photo }) {
  return (
    <div className={`guest-photo guest-photo-${photo.framing}`}>
      <Image
        src={demoImagePath}
        alt={photo.alt}
        fill
        sizes="(max-width: 600px) 90vw, 640px"
      />
    </div>
  );
}

function PetLinks({ ids }: { ids: readonly DemoPetId[] }) {
  return (
    <ul className="guest-tags" aria-label="Pets in photo">
      {demoPets
        .filter(({ id }) => ids.includes(id))
        .map((pet) => (
          <li key={pet.id}>
            <Link
              className="link-primary focus-ring"
              href={`/demo/pets/${pet.id}`}
            >
              {pet.name}
            </Link>
          </li>
        ))}
    </ul>
  );
}

export function GuestPetCards() {
  return (
    <ul className="guest-grid">
      {demoPets.map((pet) => (
        <li key={pet.id}>
          <GuestCardLink href={`/demo/pets/${pet.id}`}>
            <div className="guest-pet-card">
              <PetAvatar name={pet.name} />
              <div>
                <h2 className="heading-section">{pet.name}</h2>
                <p className="text-secondary">{pet.color}</p>
                <Badge tone="success">
                  {formatWeightGrams(demoWeights[pet.id].at(-1)!.grams)}
                </Badge>
              </div>
            </div>
          </GuestCardLink>
        </li>
      ))}
    </ul>
  );
}

export function GuestPets() {
  return (
    <>
      <GuestHeading
        title="Pets"
        description="Meet the two fictional guinea pigs in the guest demo."
      />
      <GuestPetCards />
    </>
  );
}

function GuestPhotoGrid({ photos }: { photos: readonly Photo[] }) {
  return (
    <ul className="guest-grid">
      {photos.map((photo) => (
        <li key={photo.id}>
          <GuestCardLink href={`/demo/photos/${photo.id}`}>
            <GuestPhotoImage photo={photo} />
            <h2 className="heading-section">{photo.title}</h2>
            <p className="text-secondary">{formatHealthDate(photo.date)}</p>
          </GuestCardLink>
        </li>
      ))}
    </ul>
  );
}

export function GuestPhotos() {
  return (
    <>
      <GuestHeading
        title="Photos"
        description="Browse one approved sample photo and two crops from it."
      />
      <GuestPhotoGrid photos={demoPhotos} />
    </>
  );
}

export function GuestPhotoDetails({ photo }: { photo: Photo }) {
  const albums = demoAlbums.filter((album) =>
    album.photoIds.some((id) => id === photo.id),
  );
  return (
    <>
      <GuestHeading
        title={photo.title}
        description={photo.caption}
        back={{ href: "/demo/photos", label: "Photos" }}
      />
      <Card as="section" className="guest-panel">
        <GuestPhotoImage photo={photo} />
        <p className="text-secondary">{formatHealthDate(photo.date)}</p>
        <PetLinks ids={photo.petIds} />
        <ul className="guest-tags" aria-label="Albums containing this photo">
          {albums.map((album) => (
            <li key={album.id}>
              <Link
                className="link-primary focus-ring"
                href={`/demo/albums/${album.id}`}
              >
                {album.title}
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

export function GuestAlbums() {
  return (
    <>
      <GuestHeading
        title="Albums"
        description="See how Hazel and Pip’s photos can be grouped into collections."
      />
      <ul className="guest-grid">
        {demoAlbums.map((album) => {
          const cover = demoPhotos.find(({ id }) => id === album.photoIds[0])!;
          return (
            <li key={album.id}>
              <GuestCardLink href={`/demo/albums/${album.id}`}>
                <GuestPhotoImage photo={cover} />
                <h2 className="heading-section">{album.title}</h2>
                <p className="text-secondary">{album.photoIds.length} photos</p>
              </GuestCardLink>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function GuestAlbumDetails({ album }: { album: Album }) {
  const photos = album.photoIds.map((id) =>
    demoPhotos.find((photo) => photo.id === id)!,
  );
  return (
    <>
      <GuestHeading
        title={album.title}
        description={album.description}
        back={{ href: "/demo/albums", label: "Albums" }}
      />
      <GuestPhotoGrid photos={photos} />
    </>
  );
}

function WeightHistory({ pet }: { pet: DemoPet }) {
  const readings = demoWeights[pet.id];
  const records: WeightRecord[] = readings.map(({ date, grams }) => ({
    id: `${pet.id}-${date}`,
    pet_id: pet.id,
    user_id: "guest-demo",
    recorded_at: date,
    weight_grams: grams,
    created_at: date,
    updated_at: date,
  }));
  return (
    <Card
      as="section"
      id={pet.id}
      aria-labelledby={`weight-${pet.id}`}
      className="guest-panel"
    >
      <h2 id={`weight-${pet.id}`} className="heading-section">
        {pet.name}
      </h2>
      <WeightChart records={records} />
      <table className="guest-weight-table">
        <caption className="sr-only">{pet.name} weight history</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Weight</th>
          </tr>
        </thead>
        <tbody>
          {[...readings].reverse().map(({ date, grams }) => (
            <tr key={date}>
              <td>
                <time dateTime={date}>{formatHealthDate(date)}</time>
              </td>
              <td>{formatWeightGrams(grams)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export function GuestWeight() {
  return (
    <>
      <GuestHeading
        title="Weight Tracking"
        description="Follow five sample weekly weigh-ins for each piggie."
      />
      <div className="guest-grid">
        {demoPets.map((pet) => (
          <WeightHistory pet={pet} key={pet.id} />
        ))}
      </div>
    </>
  );
}

export function GuestHealth() {
  return (
    <>
      <GuestHeading
        title="Health Records"
        description="Browse Hazel and Pip’s sample care timeline, newest first."
      />
      <ol className="guest-timeline">
        {demoHealth.map((record) => (
          <li key={record.id}>
            <Card as="section" id={record.id} className="guest-panel">
              <div className="guest-tags">
                <Badge tone="success">{HEALTH_TYPE_LABELS[record.type]}</Badge>
                <time className="text-secondary" dateTime={record.date}>
                  {formatHealthDate(record.date)}
                </time>
              </div>
              <h2 className="heading-section">{record.title}</h2>
              <Link
                className="link-primary focus-ring"
                href={`/demo/pets/${record.petId}`}
              >
                {demoPets.find((pet) => pet.id === record.petId)?.name}
              </Link>
              <p>{record.notes}</p>
            </Card>
          </li>
        ))}
      </ol>
    </>
  );
}

export function GuestPetDetails({ pet }: { pet: DemoPet }) {
  const photos = demoPhotos.filter(({ petIds }) =>
    petIds.some((id) => id === pet.id),
  );
  const health = demoHealth.filter(({ petId }) => petId === pet.id);
  return (
    <>
      <GuestHeading
        title={pet.name}
        description={pet.description}
        back={{ href: "/demo/pets", label: "Pets" }}
      />
      <Card as="section" className="guest-panel">
        <div className="guest-pet-card">
          <PetAvatar name={pet.name} />
          <div>
            <h2 className="heading-section">Profile</h2>
            <p>{pet.color}</p>
            <p>
              Latest weight ·{" "}
              {formatWeightGrams(demoWeights[pet.id].at(-1)!.grams)}
            </p>
          </div>
        </div>
        <ul className="guest-tags">
          <li>
            <Link
              className="link-primary focus-ring"
              href={`/demo/weight#${pet.id}`}
            >
              View weight history
            </Link>
          </li>
          <li>
            <Link
              className="link-primary focus-ring"
              href={`/demo/health#${health[0].id}`}
            >
              View latest care record
            </Link>
          </li>
        </ul>
      </Card>
      <section className="guest-section" aria-label={`Photos of ${pet.name}`}>
        <h2 className="heading-section">Photo moments</h2>
        <GuestPhotoGrid photos={photos} />
      </section>
    </>
  );
}

export function GuestReview() {
  return (
    <>
      <GuestHeading
        title="AI Review"
        description="Precomputed example predictions. Live AI inference is disabled in this guest demo."
      />
      <GuestReviewQueue
        images={demoPredictions.map(({ photoId }) => {
          const photo = demoPhotos.find(({ id }) => id === photoId)!;
          return <GuestPhotoImage key={photoId} photo={photo} />;
        })}
      />
    </>
  );
}
