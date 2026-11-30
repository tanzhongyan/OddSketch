# Requirements Document

## Introduction

This spec defines server-enforced kill switches for features that may be unused or abused. The first two switches cover the cosmetics shop and the sponsor page. The flag store is Vercel Global Config, read on the server. The spec records why it beats the PostHog flag option for this use and how the app can move to PostHog later without changing callers.

Related specs: [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md) (the gated features), [admin-console](../admin-console/requirements.md) (read-only flag view), [fe-be-contract](../fe-be-contract/requirements.md) (flag names in the contract).

The template has PostHog flag helpers (`getFeatureFlag` in `src/server/analytics.ts`, `useFeatureFlag` in the analytics provider). They stay for experiments and are not used for kill switches.

## Glossary

- **Flag_Registry**: The typed list of flag names, descriptions and safe defaults in the Contract_Package.
- **Flag_Reader**: The server function `isFeatureEnabled(flag)` in `src/server/flags.ts`.
- **Global_Config**: The Vercel JSON store read through `@vercel/edge-config`, connected by the `EDGE_CONFIG` environment variable.
- **Safe_Default**: The value a flag takes when the store cannot be read. It is `false` for every risky feature.
- **Kill_Switch**: A flag that turns a feature off for everyone.

## Requirements

### Requirement 1: Flag registry and reader

**User Story:** As a developer, I want one typed place for flags, so that a typo cannot silently disable a feature.

#### Acceptance Criteria

1. THE Flag_Registry SHALL list each flag with a name, a description and a Safe_Default, and SHALL contain `cosmetics_shop` and `sponsor_page`, both with Safe_Default `false`.
2. THE Flag_Reader SHALL accept only names in the Flag_Registry, checked by the type system.
3. WHEN the Flag_Reader is called, THE Flag_Reader SHALL read all flags from Global_Config with one read and cache the result in memory for 60 seconds per server instance.
4. IF Global_Config cannot be read or a flag is absent, THEN THE Flag_Reader SHALL return the Safe_Default and log a JSON line at warning level.
5. WHILE `EDGE_CONFIG` is unset, THE Flag_Reader SHALL read the JSON object in `FEATURE_FLAGS_OVERRIDE` and, if that is unset too, return the Safe_Defaults.
6. THE `.env.example` SHALL set `FEATURE_FLAGS_OVERRIDE` to turn both flags on for local work.
7. THE Flag_Reader SHALL read flags only on the server and SHALL pass the values to the browser through server components or a public `flags.get` procedure, never through a client SDK key.

### Requirement 2: Enforcement

**User Story:** As the owner, I want a flipped switch to stop the feature everywhere, so that I can react to abuse in seconds.

#### Acceptance Criteria

1. WHILE `cosmetics_shop` is `false`, THE shop pages SHALL answer 404, THE shop and checkout procedures SHALL fail with the error code `feature_disabled`, and THE navigation SHALL show no shop entry.
2. WHILE `sponsor_page` is `false`, THE sponsor page SHALL answer 404, THE sponsor checkout procedure SHALL fail with `feature_disabled`, and THE house card SHALL link nowhere (see [adblock-monetisation](../adblock-monetisation/requirements.md)).
3. WHILE a flag is `false`, THE payment webhook route SHALL keep processing events, so that refunds and disputes still revoke entitlements.
4. WHILE `cosmetics_shop` is `false`, THE player SHALL keep and equip cosmetics already owned.
5. WHEN a flag changes in Global_Config, THE change SHALL take effect within 70 seconds: up to 10 seconds of store propagation plus the 60-second cache.
6. THE tests SHALL prove each gated procedure and page for both flag values.

### Requirement 3: Operation

**User Story:** As staff, I want to see which switches are on, so that I know the live state during an incident.

#### Acceptance Criteria

1. THE admin console SHALL show each flag's current value and Safe_Default, read-only.
2. THE `RUNBOOK.md` SHALL describe how to flip a flag in the Vercel dashboard and name Vercel's backup restore as the undo path.
3. THE `DEVELOPMENT.md` SHALL document `EDGE_CONFIG` and `FEATURE_FLAGS_OVERRIDE`.
4. WHEN a new gated feature is added, THE author SHALL add its flag to the Flag_Registry in the same pull request.
5. THE Flag_Reader SHALL hide its storage behind one function, so that a move to PostHog changes one file.

## Option comparison

Prices and limits are from [Vercel Global Config limits](https://vercel.com/docs/global-config/global-config-limits) and [PostHog Feature Flags pricing](https://posthog.com/feature-flags/pricing). Content was rephrased for compliance with licensing restrictions.

| Aspect                          | Vercel Global Config (chosen)                     | Flags SDK with PostHog adapter                                      |
| ------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------- |
| Fit for a kill switch           | One JSON, global on or off, read on the server    | Per-user evaluation by distinct id, targeting and A/B tests         |
| Free allowance                  | Hobby: 100,000 reads a month; then $3 per million | 1 million flag requests a month                                     |
| Propagation                     | Up to 10 seconds                                  | Seconds to a minute, depending on polling                           |
| New dependency                  | `@vercel/edge-config`                             | None for server flags; `@flags-sdk/posthog` would be new            |
| Works without a third-party key | Yes, with the local override                      | The existing helper returns `false` when `POSTHOG_API_KEY` is unset |
| Extra moving part               | One Vercel store                                  | A third-party service in the request path                           |
| Targeting and experiments       | None                                              | Yes                                                                 |

Reasoning: both options fit the free allowance. A kill switch needs no targeting, and it must work even when analytics is unconfigured or down, so a store on the host platform is simpler. The existing PostHog helper stays for experiments. The 1 MB store limit and 100,000 free reads are enough with the 60-second cache. The recommendation stays the default unless the owner wants A/B tests on the shop, in which case PostHog replaces the store behind the Flag_Reader (Requirement 3.5).

## Open questions

1. Is the Vercel plan Hobby or Pro? Recommended default: Hobby suffices; reads past 100,000 a month cost $3 per million.
2. Should flags beyond the two ship now? Recommended default: no; add them with their feature.
3. Should an admin flip flags from the console? Recommended default: no; the Vercel dashboard is the only writer, which avoids a new write path.
