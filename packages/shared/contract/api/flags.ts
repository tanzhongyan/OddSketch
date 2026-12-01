import { z } from "zod";

/** Every feature flag with its safe default: the value used when the flag store cannot be read. */
export const FLAG_REGISTRY = {
  cosmetics_shop: {
    description: "The cosmetics shop, its pages and its purchases",
    safeDefault: false,
  },
  sponsor_page: { description: "The sponsor page and sponsor checkout", safeDefault: false },
} as const satisfies Record<string, { description: string; safeDefault: boolean }>;

export type FlagName = keyof typeof FLAG_REGISTRY;
export const FLAG_NAMES = Object.keys(FLAG_REGISTRY) as FlagName[];

export const flagsSchema = z.strictObject({
  cosmetics_shop: z.boolean(),
  sponsor_page: z.boolean(),
});
export type Flags = z.infer<typeof flagsSchema>;
