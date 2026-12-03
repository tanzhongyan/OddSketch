import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("~/shared/config/env", () => ({ env: {} }));

import { EMAIL_ERROR_COPY } from "./email";
import { EmailSignIn } from "./email-sign-in";

const text = (html: string) => html.replace(/<[^>]+>/g, "");

describe("EmailSignIn", () => {
  it("shows only the 'or use email' toggle until it is opened", () => {
    const html = renderToStaticMarkup(<EmailSignIn />);
    expect(text(html)).toContain("or use email");
    expect(html).not.toContain("<input");
    expect(text(html)).not.toContain("Forgot password?");
  });

  it("gives the spec's copy for every error code", () => {
    expect(EMAIL_ERROR_COPY).toEqual({
      email_taken: "That email already has a player. Log in instead.",
      bad_login: "Email or password is wrong.",
      not_confirmed: "Confirm your email first. Send the link again?",
      weak_password: "Use at least 6 characters for your password.",
      rate_limited: "Too many emails. Try again in a few minutes.",
      failed: "Something went wrong. Try again.",
    });
  });
});
