"use client";

import { createContext, useContext, useReducer, type Dispatch, type ReactNode } from "react";
import { updateGuestReview, type GuestReviewAction, type GuestReviewState } from "@/lib/demo/review";

const GuestReviewContext = createContext<{
  decisions: GuestReviewState;
  dispatch: Dispatch<GuestReviewAction>;
} | null>(null);

export function GuestReviewProvider({ children }: { children: ReactNode }) {
  const [decisions, dispatch] = useReducer(updateGuestReview, {});
  return (
    <GuestReviewContext.Provider value={{ decisions, dispatch }}>
      {children}
    </GuestReviewContext.Provider>
  );
}

export function useGuestReview() {
  const review = useContext(GuestReviewContext);
  if (!review) throw new Error("Guest review requires the guest layout.");
  return review;
}
