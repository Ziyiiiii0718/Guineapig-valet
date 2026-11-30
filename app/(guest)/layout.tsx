import type { Metadata } from "next";
import Link from "next/link";
import { GuestReviewProvider } from "@/components/demo/guest-review-provider";
import { GuestNav } from "@/components/demo/guest-nav";
import { brandFonts } from "@/app/brand-fonts";
import { OutlineIcon } from "@/components/ui/outline-icon";
import "../globals.css";
import "../pets-desktop.css";
import "./guest.css";

export const metadata: Metadata = {
  title: "Guest demo | PiggieVault",
  description: "Explore a sample guinea pig dashboard without an account.",
};

export default function GuestLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={brandFonts}>
      <body className="guest-demo">
        <a
          href="#guest-content"
          className="focus-ring sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[var(--color-surface)] focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <GuestReviewProvider>
          <header className="authenticated-sidebar guest-sidebar">
            <Link
              href="/demo"
              prefetch={false}
              className="sidebar-brand focus-ring"
            >
              <OutlineIcon name="leaf" />
              PiggieVault
            </Link>
            <GuestNav />
          </header>
          <main id="guest-content" className="guest-main">
            <p className="guest-notice">
              Guest Demo · Fictional pets and sample data
            </p>
            {children}
          </main>
        </GuestReviewProvider>
      </body>
    </html>
  );
}
