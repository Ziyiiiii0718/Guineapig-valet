# 08. Simple UI and Accessibility

## What This Feature Does

The first UI provides a clean landing page, auth forms, navigation, error/loading states, dashboard placeholders, centralized design tokens, and a small set of reusable components.

## Why It Is Needed

Early UI should make the app usable without distracting from architecture, security, and data isolation.

## Complete Request and Data Flow

```text
User visits page -> sees clear navigation -> submits accessible form -> receives success, error, loading, or missing-config state
```

## Important Files

- `app/page.tsx`
- `app/layout.tsx`
- `app/loading.tsx`
- `app/error.tsx`
- `components/main-nav.tsx`
- `components/auth-form.tsx`
- `components/placeholder-section.tsx`
- `components/ui/button.tsx`
- `components/ui/card.tsx`
- `components/ui/form-field.tsx`
- `components/ui/badge.tsx`
- `components/ui/alert.tsx`
- `app/globals.css`

## Responsibilities

Navigation exposes routes. Forms use labels and required fields. Placeholder sections clearly say features are planned. Error and loading pages provide feedback. Global CSS variables define the warm oatmeal, green, orange, brown text, radius, shadow, and font system in one place.

## Concepts

Intuitive: accessibility means more people can use the app.

PiggieVault example: login inputs have labels so screen readers can identify them.

Technical: semantic HTML, focus states, responsive layouts, labels, status roles, and centralized design tokens improve usability and maintainability.

Interview explanation: "I kept the UI simple but professional, with semantic forms, responsive layout, and honest placeholder states."

## Why This Implementation Was Chosen

The requirements prioritize correct architecture and working functionality before visual polish.

## Alternatives and Trade-offs

Large UI library: faster components but more dependency weight. Custom design system: polished but premature. No styling: fast but unprofessional.

## Security, Privacy, Performance, Failure

The UI does not fake private data. It communicates missing Supabase configuration. Simple CSS keeps performance predictable.

## Common Mistakes

- Inputs without labels.
- Buttons with unclear purpose.
- Placeholder content that looks real.
- Desktop-only layouts.
- Spending too much time on animations before core features work.

## Interview Questions

1. Why simple UI first? It keeps attention on architecture and correctness.
2. What accessibility features exist? Labels, semantic sections, focus states, status messages.
3. How is mobile handled? Layouts use responsive Tailwind classes.
4. Why show placeholders? To communicate planned scope honestly.
5. Why avoid a component library now? It is unnecessary for Phase 1A.
6. Why use design tokens? They make color, radius, shadow, and typography changes consistent.

## How I would explain this feature in 60 seconds.

The Phase 1A UI is intentionally simple but not careless. It uses centralized design tokens for the warm oatmeal background, green brand color, soft cards, rounded buttons, and visible focus states. The landing page, auth forms, navigation, dashboard placeholders, loading state, and error state share the same small component foundation. It stays honest about unimplemented features and leaves complex visual polish for later.

## Glossary

- Semantic HTML: tags that describe meaning.
- Accessibility: design that supports users with different abilities.
- Focus state: visible indication of keyboard focus.
- Responsive design: layout adapting to screen size.
- Empty state: UI shown when no data exists.
- Design token: named style value such as a color, radius, or shadow.
- Component: reusable UI building block.

## Public landing page redesign

Checkpoint 1 gives signed-out visitors a dedicated navbar and photo hero. The landing stylesheet uses the existing color and font tokens, and the shared layout keeps rendering the familiar app shell for signed-in visitors and other routes. The approved AI-generated hero is stored as a local JPEG, and CSS shapes the image without affecting its alternative text. Until Checkpoint 2 adds the on-page Product Preview, Explore Demo and the Demo nav link lead to the repository's product preview.

Checkpoint 2 adds the feature cards and connects the Features and Demo links to their sections on the landing page. Product Preview imports the same synthetic-data dashboard capture used in the README. A full-size link makes the original screenshot available on smaller screens. The preview explains that AI photo inference is disabled in the hosted demo, while the feature card describes the implemented human-review workflow.

Checkpoint 3 adds the product value and demo access sections. The preview links to the documented V1.0 demo entry point, where interactive access still requires a reviewer account. The product copy describes how configured inference suggests labels for human review, with the final labels stored separately. The editorial photo reuses the approved AI-generated asset.

The public landing footer links to the reviewed development branch, published AI experiment notes, and the landing page’s demo information. It wraps on smaller screens and uses the existing site footer landmark.

## V1.2 guest dashboard isolation

The site and guest demo use separate App Router root layouts. The route groups are folder names, so existing URLs still resolve as before. The site layout owns the authenticated shell and session reads. The guest layout uses the shared brand and presentation components and renders only local examples. A regular page under the previous root layout would still run its session lookup.

The request proxy exits before it constructs a Supabase client for `/demo` or a path under `/demo/`. Similar names, such as `/demolition`, continue through the existing proxy. All private route and action authorization still applies independently. Guest screenshots and browser tests use the approved local hero image and fictional pets. This checkpoint adds the shell and sample dashboard, with the interactive views reserved for later checkpoints.

Checkpoint 2 adds static guest section and detail routes generated from the fictional Hazel and Pip fixtures. A single approved photo supplies the shared moment and two explicitly labeled crops. Albums, profiles, weight records, health notes, and precomputed AI examples link to that same sample library. The demo reuses the application weight chart and date formatters without importing write forms. The landing hero links to the account-free demo, and the Product Preview keeps the reviewer-gated option. The AI examples leave human decisions pending until Checkpoint 3.

### Guest AI review

The guest layout keeps temporary review decisions in React memory. Guest links keep that layout mounted, so visitors can open a photo and return to their decisions. Reloading clears the memory and starts a fresh review, as does the Reset reviews button.

Each card presents its fixture suggestion separately from the human decision. Confirm accepts the suggested pets, Correct selects a fictional pet, and Unknown completes the review without assigning a pet. When an example abstains, Confirm is disabled. Skip keeps the example pending and the queue recommends unreviewed examples first. The guest UI uses precomputed predictions and public photos without calling a backend or persisting decisions.
