import Link from "next/link";
import { aiResearchUrl, landingLinks, repositoryUrl } from "./landing-links";

export function LandingFooter() {
  return (
    <div className="landing-footer landing-width hidden">
      <Link href="/" className="brand-logo focus-ring">
        <span>
          Piggie<span className="brand-logo-word">Vault</span>
        </span>
      </Link>
      <nav aria-label="Footer navigation">
        <a href={repositoryUrl}>GitHub</a>
        <a href={aiResearchUrl}>AI Research</a>
        <a href={landingLinks.about}>About the Demo</a>
      </nav>
      <small>© {new Date().getUTCFullYear()} PiggieVault</small>
    </div>
  );
}
