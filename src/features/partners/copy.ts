import type { PartnerTiming } from "@repo/shared/contract";

/** Brand-facing copy for `/partner`. */
export const PARTNER_COPY = {
  headline: "Get players to draw your ad",
  line: "Post a Doodle Request. Players draw your logo, mascot or product, vote for the best, and the winners stay on the board.",
  apply: "Apply below",
  gets: {
    title: "What your brand gets",
    points: [
      "Your name and link on the Request",
      "Your reference picture beside every canvas",
      "The winning drawings pinned on the public board",
    ],
  },
  examples: {
    title: "Requests a brand could post",
    items: [
      "Draw our logo",
      "Draw our mascot at the beach",
      "Draw your favourite drink in our cup",
    ],
  },
  how: {
    title: "How it works",
    steps: [
      { title: "Apply", body: "Tell us your brand and what players should draw." },
      {
        title: "We set up your Request",
        body: "We agree the brief, your picture and the dates with you.",
      },
      {
        title: "Players draw and vote",
        body: "Players draw your Request and vote. The winners stay pinned on the board.",
      },
    ],
  },
  form: {
    title: "Apply to partner",
    lead: "It takes a minute. You do not need an account.",
    brand: "Brand name",
    contactName: "Your name",
    email: "Work email",
    website: "Website (optional)",
    websiteHint: "For example brand.com",
    idea: "What should players draw?",
    ideaHint: "For example: our logo as a ghost.",
    timing: "When would you like to start?",
    consentBefore: "You can contact me about this application. See our",
    consentLink: "privacy policy",
    trap: "Leave this empty",
    send: "Send application",
    sending: "Sending…",
    fixErrors: "Check the fields marked below.",
    failed: "We could not send this. Try again in a moment.",
    limited: "You have sent a few already today. Try again tomorrow or email us.",
    closed: "Applications just closed. Email us instead.",
  },
  thanks: {
    title: "Thanks, we got it",
    body: "We read every application and reply by email to talk about your Request.",
  },
  closed: {
    title: "Email us to partner",
    body: "The form is closed for now. Write to us and we will reply.",
    action: "Email us",
    subject: "Doodle Request partnership",
  },
} as const;

export const PARTNER_TIMING_LABELS: Record<PartnerTiming, string> = {
  asap: "As soon as possible",
  month: "Within a month",
  later: "Later",
};
