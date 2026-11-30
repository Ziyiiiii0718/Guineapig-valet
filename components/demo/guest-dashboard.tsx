import Link from "next/link";
import {
  GuestHeading,
  GuestPetCards,
  GuestPhotoImage,
} from "@/components/demo/guest-views";
import { demoPhotos, demoSections } from "@/lib/demo/fixtures";
import { OutlineIcon } from "@/components/ui/outline-icon";

export function GuestDashboard() {
  const photo = demoPhotos[0];
  return (
    <>
      <GuestHeading
        title="Sample dashboard"
        description="Meet Hazel and Pip and see how PiggieVault brings pet care and photos together."
      />
      <section aria-labelledby="guest-pets" className="guest-section">
        <h2 id="guest-pets" className="heading-section">
          Your sample piggies
        </h2>
        <GuestPetCards />
      </section>
      <section aria-labelledby="guest-moments" className="guest-section">
        <h2 id="guest-moments" className="heading-section">
          Recent moments
        </h2>
        <Link
          className="card guest-moment guest-card-link focus-ring"
          href={`/demo/photos/${photo.id}`}
        >
          <GuestPhotoImage photo={photo} />
          <div>
            <h2 className="heading-section">{photo.title}</h2>
            <p className="text-secondary">{photo.caption}</p>
          </div>
        </Link>
      </section>
      <section aria-labelledby="guest-shortcuts" className="guest-section">
        <h2 id="guest-shortcuts" className="heading-section">
          Explore the demo
        </h2>
        <ul className="guest-grid">
          {demoSections.map(({ slug, label, icon }) => (
            <li key={slug}>
              <Link
                className="card guest-shortcut focus-ring"
                href={`/demo/${slug}`}
              >
                <OutlineIcon name={icon} /> {label}{" "}
                <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
