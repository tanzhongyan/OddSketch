import { z } from "zod";

/** Every feature flag with its safe default: the value used when the flag store cannot be read. */
export const FLAG_REGISTRY = {
  cosmetics_shop: {
    description: "The cosmetics shop, its pages and its purchases",
    safeDefault: false,
  },
  sponsor_page: { description: "The sponsor page and sponsor checkout", safeDefault: false },
  password_login: {
    description: "Email and password sign-in, shown under the Google sign-in",
    safeDefault: false,
  },
  partner_form: {
    description: "The application form on the partner page; off shows the email address",
    safeDefault: true,
  },
} as const satisfies Record<string, { description: string; safeDefault: boolean }>;

export type FlagName = keyof typeof FLAG_REGISTRY;
export const FLAG_NAMES = Object.keys(FLAG_REGISTRY) as FlagName[];

export const flagsSchema = z.strictObject({
  cosmetics_shop: z.boolean(),
  sponsor_page: z.boolean(),
  password_login: z.boolean(),
  partner_form: z.boolean(),
});
export type Flags = z.infer<typeof flagsSchema>;
