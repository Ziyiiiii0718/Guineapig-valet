"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useGuestReview } from "@/components/demo/guest-review-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { demoPets, demoPhotos, demoPredictions, type DemoPetId } from "@/lib/demo/fixtures";
import { guestReviewProgress, type GuestDecision } from "@/lib/demo/review";

function petNames(ids: readonly DemoPetId[]) {
  return ids.map((id) => demoPets.find((pet) => pet.id === id)?.name).join(" and ");
}

function finalDecision(decision?: GuestDecision) {
  switch (decision?.kind) {
    case "confirmed":
      return `Confirmed · ${petNames(decision.petIds)}`;
    case "corrected":
      return `Corrected · ${petNames([decision.petId])}`;
    case "unknown":
      return "Unknown · No pet identified";
    default:
      return "Awaiting review";
  }
}

export function GuestReviewQueue({ images }: { images: ReactNode[] }) {
  const { decisions, dispatch } = useGuestReview();
  const { pending, completed } = guestReviewProgress(decisions);

  const next = demoPredictions.find(({ photoId }) => !decisions[photoId])
    ?? demoPredictions.find(({ photoId }) => decisions[photoId]?.kind === "skipped");

  return (
    <>
      <div className="guest-review-summary">
        <div>
          <p role="status"><strong>{pending} pending · {completed} completed</strong></p>
          {next && (
            <p>Next to review · <a className="link-primary focus-ring" href={`#review-${next.photoId}`}>
              {demoPhotos.find(({ id }) => id === next.photoId)?.title}
            </a></p>
          )}
          <p className="text-secondary">Decisions are temporary and clear on reload.</p>
        </div>
        <Button variant="secondary" onClick={() => dispatch({ kind: "reset" })}>Reset reviews</Button>
      </div>
      <ul className="guest-grid" aria-label="Example review queue">
        {demoPredictions.map(({ photoId, suggestedPetIds, note }, index) => {
          const photo = demoPhotos.find(({ id }) => id === photoId)!;
          const decision = decisions[photoId];
          const isCompleted = decision && decision.kind !== "skipped";
          return (
            <li key={photoId}>
              <Card as="section" aria-labelledby={`review-${photoId}`} className="guest-panel guest-review-card">
                {images[index]}
                <div className="guest-review-badges">
                  <Badge tone="success">Precomputed example</Badge>
                  <Badge>{isCompleted ? "Completed" : decision ? "Skipped · Pending" : "Pending"}</Badge>
                </div>
                <h2 className="heading-section" id={`review-${photoId}`} tabIndex={-1}>
                  <Link className="link-primary focus-ring" href={`/demo/photos/${photoId}`}>
                    {photo.title}
                  </Link>
                </h2>
                <p><strong>Original suggestion</strong> · {petNames(suggestedPetIds) || "Unknown"}</p>
                <p className="text-secondary">{note}</p>
                <p aria-live="polite"><strong>Human decision</strong> · {finalDecision(decision)}</p>
                <div className="guest-review-actions">
                  <div className="guest-review-buttons">
                    <Button
                      disabled={!suggestedPetIds.length}
                      onClick={() => dispatch({ photoId, kind: "confirmed" })}
                    >
                      Confirm
                    </Button>
                    <Button variant="secondary" onClick={() => dispatch({ photoId, kind: "unknown" })}>
                      Unknown
                    </Button>
                    {!isCompleted && (
                      <Button variant="ghost" onClick={() => dispatch({ photoId, kind: "skipped" })}>Skip</Button>
                    )}
                  </div>
                  <form className="guest-review-correction" onSubmit={(event) => {
                    event.preventDefault();
                    const form = event.currentTarget;
                    const petId = new FormData(form).get("pet");
                    if (typeof petId === "string") dispatch({ photoId, kind: "corrected", petId });
                    form.reset();
                  }}>
                    <label htmlFor={`correct-${photoId}`}>Choose a pet to correct</label>
                    <div>
                      <select className="focus-ring" id={`correct-${photoId}`} name="pet" defaultValue="" required>
                        <option value="" disabled>Select a pet</option>
                        {demoPets.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                      </select>
                      <Button type="submit" variant="secondary">Correct</Button>
                    </div>
                  </form>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}
