import Image from "next/image";
import demoDashboard from "@/docs/images/dashboard.png";
import { aiWorkflowUrl, landingLinks, liveDemoUrl } from "./landing-links";

const features = [
  {
    title: "Organize Photos",
    description: "Private galleries and custom albums.",
    icon: "M4 6h3l2-3h6l2 3h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Zm12 7a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z",
  },
  {
    title: "Track Their Care",
    description: "Log weight, vet visits, and health notes over time.",
    icon: "M2.4 11.5a5.6 5.6 0 0 1 9.6-5.6 5.6 5.6 0 0 1 9.6 5.6M5.3 15.3 12 22l6.7-6.7M2 13h5l2-4 3 7 2-3h8",
  },
  {
    title: "AI Photo Recognition",
    description:
      "Identify your guinea pigs with AI-assisted photo recognition and human review.",
    icon: "M12 5a3 3 0 0 0-5.8-1A4 4 0 0 0 4 10a4 4 0 0 0 1.4 7.2A3.4 3.4 0 0 0 12 19V5Zm0 0a3 3 0 0 1 5.8-1A4 4 0 0 1 20 10a4 4 0 0 1-1.4 7.2A3.4 3.4 0 0 1 12 19M8 7c0 2-1 3-3 3m3 6c0-1-.5-2-1.5-2.5M16 7c0 2 1 3 3 3m-3 6c0-1 .5-2 1.5-2.5",
  },
];

export function LandingFeatures() {
  return (
    <section
      id={landingLinks.features.slice(1)}
      className="landing-features"
      aria-label="Features"
    >
      <ul className="landing-feature-list landing-width">
        {features.map(({ title, description, icon }) => (
          <li key={title} className="landing-feature">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={icon} />
            </svg>
            <div>
              <h2>{title}</h2>
              <p>{description}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LandingPreview() {
  return (
    <section
      id={landingLinks.demo.slice(1)}
      className="landing-preview landing-width"
      aria-labelledby="landing-preview-title"
    >
      <div className="landing-preview-copy">
        <p className="landing-preview-label">Product preview</p>
        <h2 id="landing-preview-title">A closer look at PiggieVault.</h2>
        <p>
          A full-stack pet-care platform designed for real guinea pig owners.
        </p>
        <p className="landing-preview-note">
          Explore a safe demo environment with sample pets and data. Live AI
          inference is disabled in the public demo.
        </p>
        <a
          className="landing-button landing-button-primary landing-launch"
          href={liveDemoUrl}
          aria-describedby="landing-demo-access"
        >
          Launch Live Demo <span aria-hidden="true">→</span>
        </a>
        <p className="landing-preview-note" id="landing-demo-access">
          Interactive access requires a reviewer account.
        </p>
      </div>
      <figure className="landing-preview-shot">
        <Image
          src={demoDashboard}
          alt="Demo dashboard showing Clover and Juniper’s profiles, recent photos, the AI review queue, and shortcuts for albums, weight, and health records"
          sizes="(max-width: 799px) calc(100vw - 40px), (max-width: 1360px) 58vw, 835px"
        />
        <figcaption>
          <a href={demoDashboard.src}>
            View the full-size dashboard screenshot
          </a>
        </figcaption>
      </figure>
    </section>
  );
}

const productBenefits = [
  "Record growth and health changes over time.",
  "Create private albums for special moments.",
  "Keep photos and care records private and organized.",
];

export function LandingValue() {
  return (
    <section
      className="landing-value landing-width"
      aria-labelledby="landing-value-title"
    >
      <div className="landing-value-photo">
        <Image
          src="/landing/cozy-guinea-pig-cuddle.jpg"
          alt=""
          fill
          sizes="(max-width: 799px) calc(100vw - 40px), (max-width: 1360px) 48vw, 620px"
        />
      </div>
      <div className="landing-value-copy">
        <h2 id="landing-value-title">More than just a photo album.</h2>
        <ul>
          {productBenefits.map((benefit) => (
            <li key={benefit}>
              <span aria-hidden="true">✓</span>
              {benefit}
            </li>
          ))}
        </ul>
        <p>
          With AI inference configured, PiggieVault compares an uploaded photo
          with your pets’ reference photos and suggests a label or marks the
          result Unknown. You can confirm, correct, or skip the suggestion.
          PiggieVault saves your final labels separately.
        </p>
        <a className="landing-workflow-link" href={aiWorkflowUrl}>
          Read how photo recognition works
        </a>
      </div>
    </section>
  );
}

export function LandingDemoNotice() {
  return (
    <section
      id={landingLinks.about.slice(1)}
      className="landing-demo-notice landing-width"
      aria-labelledby="landing-demo-title"
    >
      <h2 id="landing-demo-title">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v6m0-10v1" />
        </svg>
        About the Demo
      </h2>
      <p>
        The public preview uses fictional pets and synthetic data. Sign in with
        a reviewer account provided by the project owner to explore the
        interactive demo and label photos manually. Live AI inference is
        disabled.
      </p>
    </section>
  );
}
