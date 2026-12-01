import { describe, expect, it } from "vitest";
import {
  demoAlbums,
  demoDetails,
  demoHealth,
  demoImagePath,
  demoPets,
  demoPhotos,
  demoPredictions,
  demoSections,
  demoWeights,
} from "@/lib/demo/fixtures";
import { isValidCalendarDate } from "@/lib/weights/core";

describe("guest fixtures", () => {
  const owners = new Set<string>(demoPets.map(({ id }) => id));
  const photos = new Map<string, (typeof demoPhotos)[number]>(
    demoPhotos.map((photo) => [photo.id, photo]),
  );

  it("uses known fictional pets and stable routes", () => {
    expect(demoPets.map(({ name }) => name)).toEqual(["Hazel", "Pip"]);
    expect(demoImagePath).toBe("/landing/cozy-guinea-pig-cuddle.jpg");
    expect(new Set(demoSections.map(({ slug }) => slug)).size).toBe(
      demoSections.length,
    );
    for (const entries of Object.values(demoDetails)) {
      expect(new Set(entries.map(({ id }) => id)).size).toBe(entries.length);
    }
  });

  it("links photos and albums to known fixtures", () => {
    for (const photo of demoPhotos) {
      expect(photo.petIds.every((id) => owners.has(id))).toBe(true);
      expect(isValidCalendarDate(photo.date)).toBe(true);
    }
    for (const album of demoAlbums) {
      expect(album.photoIds.every((id) => photos.has(id))).toBe(true);
    }
  });

  it("gives each pet dated health and weight history", () => {
    expect(Object.keys(demoWeights).sort()).toEqual([...owners].sort());
    for (const petId of owners) {
      expect(demoHealth.some((entry) => entry.petId === petId)).toBe(true);
    }
    for (const entry of demoHealth) {
      expect(owners.has(entry.petId)).toBe(true);
      expect(isValidCalendarDate(entry.date)).toBe(true);
    }
    for (const readings of Object.values(demoWeights)) {
      const dates = readings.map(({ date }) => date);
      expect([...new Set(dates)].sort()).toEqual(dates);
      expect(dates.every(isValidCalendarDate)).toBe(true);
      expect(readings.every(({ grams }) => grams > 0)).toBe(true);
    }
  });

  it("includes a match, intentional mismatch and abstention without adding human decisions", () => {
    const examples = demoPredictions.map((item) => {
      const photo = photos.get(item.photoId);
      expect(photo).toBeDefined();
      expect(item.suggestedPetIds.every((id) => owners.has(id))).toBe(true);
      expect(item).not.toHaveProperty("decision");
      if (!item.suggestedPetIds.length) return "abstention";
      return [...item.suggestedPetIds].sort().join() ===
        [...photo!.petIds].sort().join()
        ? "match"
        : "mismatch";
    });
    expect(examples).toEqual(["match", "mismatch", "abstention"]);
  });
});
