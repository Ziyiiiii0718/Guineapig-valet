import { describe, expect, it } from "vitest";
import { demoPredictions } from "@/lib/demo/fixtures";
import { guestReviewProgress, updateGuestReview } from "@/lib/demo/review";

describe("guest review", () => {
  it("confirms the complete suggestion and preserves the fixture", () => {
    const original = structuredClone(demoPredictions);
    const confirmed = updateGuestReview({}, { photoId: "blanket-buddies", kind: "confirmed" });
    expect(confirmed["blanket-buddies"]).toEqual({ kind: "confirmed", petIds: ["hazel", "pip"] });
    expect(confirmed["blanket-buddies"]).not.toBe(demoPredictions[0]);
    expect(demoPredictions).toEqual(original);
  });

  it("accepts only fictional pets when correcting a suggestion", () => {
    const state = {};
    expect(updateGuestReview(state, { photoId: "pip-close-up", kind: "corrected", petId: "other" })).toBe(state);
    expect(updateGuestReview(state, { photoId: "pip-close-up", kind: "corrected", petId: "pip" }))
      .toEqual({ "pip-close-up": { kind: "corrected", petId: "pip" } });
    expect(demoPredictions[1].suggestedPetIds).toEqual(["hazel"]);
  });

  it("leaves abstentions pending on confirm or skip and completes them on unknown", () => {
    const state = {};
    expect(updateGuestReview(state, { photoId: "hazel-close-up", kind: "confirmed" })).toBe(state);
    const skipped = updateGuestReview(state, { photoId: "hazel-close-up", kind: "skipped" });
    expect(guestReviewProgress(skipped)).toEqual({ pending: 3, completed: 0 });
    const reviewed = updateGuestReview(skipped, { photoId: "hazel-close-up", kind: "unknown" });
    expect(reviewed["hazel-close-up"]).toEqual({ kind: "unknown" });
    expect(guestReviewProgress(reviewed)).toEqual({ pending: 2, completed: 1 });
    expect(updateGuestReview(reviewed, { kind: "reset" })).toEqual({});
  });
});
