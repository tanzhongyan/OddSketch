import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, TRPCClientError, type TRPCLink } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import {
  createFakeRecognizer,
  type Recognizer,
  RecognizerProvider,
} from "~/features/doodle-recognition";
import type { AppRouter } from "~/server/api/root";
import { createQueryClient } from "~/trpc/query-client";
import { TRPCProvider } from "~/trpc/react";
import { routeFixtures } from "./route-fixtures";

/**
 * Shared mock providers for stories: theme, auth-flavoured tRPC, query client
 * and a fake doodle recognizer (no worker, no model). Auth is canned as
 * story-user. Procedures resolve from the route fixtures by path; pass mocks
 * per story to add data or errors. A mock may be a function of the input.
 */
export type MockMap = Record<string, unknown | Error>;

const storyGuesses = [
  [{ label: "pizza", confidence: 0.06 }],
  [{ label: "pizza", confidence: 0.31 }],
  [{ label: "pizza", confidence: 0.62 }],
];

const mockLink = (mocks: MockMap): TRPCLink<AppRouter> => {
  const table: MockMap = { ...routeFixtures, ...mocks };
  return () => {
    return ({ op }) => {
      return observable((emit) => {
        const entry = table[op.path];
        const canned = typeof entry === "function" ? entry(op.input) : entry;
        if (canned instanceof Error) {
          emit.error(new TRPCClientError(canned.message));
        } else if (canned === undefined) {
          emit.error(new TRPCClientError(`No mock for ${op.path}`));
        } else {
          emit.next({ result: { data: canned } });
          emit.complete();
        }
      });
    };
  };
};

export function MockAppProviders({
  children,
  mocks = {},
  theme = "light",
  recognizer,
}: {
  children: React.ReactNode;
  mocks?: MockMap;
  theme?: string;
  recognizer?: Recognizer;
}) {
  const [queryClient] = useState<QueryClient>(() => {
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false } });
    return client;
  });
  const [trpcClient] = useState(() => createTRPCClient<AppRouter>({ links: [mockLink(mocks)] }));
  const [fakeRecognizer] = useState(() => createFakeRecognizer(storyGuesses, { loadMs: 300 }));

  return (
    // Stories render on the client only, where React logs an error for next-themes' inline
    // script. A JSON-typed script is inert, and the provider still sets the theme class in an effect.
    <ThemeProvider
      attribute="class"
      forcedTheme={theme}
      disableTransitionOnChange
      scriptProps={{ type: "application/json" }}
    >
      <QueryClientProvider client={queryClient}>
        <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
          <RecognizerProvider recognizer={recognizer ?? fakeRecognizer}>
            {children}
          </RecognizerProvider>
        </TRPCProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
