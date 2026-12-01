import { demoPets, demoPredictions, type DemoPetId, type DemoPhotoId } from "./fixtures";

export type GuestDecision =
  | { kind: "confirmed"; petIds: readonly DemoPetId[] }
  | { kind: "corrected"; petId: DemoPetId }
  | { kind: "unknown" }
  | { kind: "skipped" };

export type GuestReviewState = Partial<Record<DemoPhotoId, GuestDecision>>;

export type GuestReviewAction =
  | { kind: "reset" }
  | { photoId: DemoPhotoId; kind: "confirmed" | "unknown" | "skipped" }
  | { photoId: DemoPhotoId; kind: "corrected"; petId: string };

export function updateGuestReview(state: GuestReviewState, action: GuestReviewAction): GuestReviewState {
  if (action.kind === "reset") return {};

  const prediction = demoPredictions.find(({ photoId }) => photoId === action.photoId);
  if (!prediction) return state;

  switch (action.kind) {
    case "confirmed":
      if (!prediction.suggestedPetIds.length) return state;
      return { ...state, [action.photoId]: { kind: action.kind, petIds: [...prediction.suggestedPetIds] } };
    case "corrected": {
      const pet = demoPets.find(({ id }) => id === action.petId);
      if (!pet) return state;
      return { ...state, [action.photoId]: { kind: action.kind, petId: pet.id } };
    }
    case "unknown":
    case "skipped":
      return { ...state, [action.photoId]: { kind: action.kind } };
  }
}

export function guestReviewProgress(state: GuestReviewState) {
  const completed = demoPredictions.filter(({ photoId }) => {
    const decision = state[photoId];
    return decision && decision.kind !== "skipped";
  }).length;
  return { completed, pending: demoPredictions.length - completed };
}
