import { appErrorCode, errorCode, type VoteErrorKind, voteErrorKind } from "./requests-port";

export const GENERIC_ERROR_COPY = "Something went wrong. Try again.";

const VOTE_COPY: Record<VoteErrorKind, string> = {
  cap: "You have cast all the votes you can on this Request. Thanks for judging.",
  pair: "That pair ran out of time. Here is a fresh pair.",
};

const APP_COPY: Record<string, string> = {
  link_required: "Link your account to do this.",
  request_not_open: "This Request is not open for that right now.",
  moderation_flagged: "That drawing could not be accepted. Try a different one.",
  moderation_unavailable: "We could not check that drawing. Try again in a moment.",
  banned: "This account cannot do that.",
  feature_disabled: "This is switched off for now.",
};

const TRPC_COPY: Record<string, string> = {
  TOO_MANY_REQUESTS: "Slow down a little, then try again.",
  NOT_FOUND: "That Request does not exist or is not open yet.",
  UNAUTHORIZED: "Sign in again, then try once more.",
};

/** Player copy for a failed Requests call, chosen by code. Never the server's message. */
export function requestErrorCopy(error: unknown): string {
  const vote = voteErrorKind(error);
  if (vote) return VOTE_COPY[vote];
  const app = appErrorCode(error);
  if (app && APP_COPY[app]) return APP_COPY[app];
  const code = errorCode(error);
  return (code && TRPC_COPY[code]) || GENERIC_ERROR_COPY;
}
