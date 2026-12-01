"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { OutlineIcon } from "@/components/ui/outline-icon";
import { demoSections } from "@/lib/demo/fixtures";

const destinations = [
  { href: "/demo", label: "Dashboard", icon: "home" },
  ...demoSections.map(({ slug, label, icon }) => ({
    href: `/demo/${slug}`,
    label,
    icon,
  })),
] as const;

export function GuestNav() {
  const pathname = usePathname();

  return (
    <nav className="sidebar-links" aria-label="Guest demo navigation">
      {destinations.map(({ href, label, icon }) => (
        <Link
          key={href}
          href={href}
          className="sidebar-link focus-ring"
          aria-current={
            pathname === href
              ? "page"
              : pathname.startsWith(`${href}/`) && href !== "/demo"
                ? "location"
                : undefined
          }
        >
          <OutlineIcon name={icon} />
          {label}
        </Link>
      ))}
      <Link
        href="/"
        prefetch={false}
        className="sidebar-link focus-ring guest-exit"
      >
        Exit Demo <span aria-hidden="true">↗</span>
      </Link>
    </nav>
  );
}
