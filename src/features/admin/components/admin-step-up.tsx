"use client";

import { Check, Copy, Loader2, ShieldCheck } from "lucide-react";
import {
  type FormEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import {
  type AdminGateState,
  normalizeTotpCode,
  toQrDataUri,
  useAdminGate,
} from "../hooks/use-admin-gate";

export interface AdminStepUpViewProps {
  state: AdminGateState;
  code: string;
  copied?: boolean;
  onCodeChange: (value: string) => void;
  onSubmit: () => void;
  onCopySecret?: (secret: string) => void;
  onRetryOpen?: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
}

/**
 * Presentational TOTP enrolment & challenge card for the `/admin` 404 gate.
 * Renders nothing while `state.kind === "idle"`.
 */
export function AdminStepUpView({
  state,
  code,
  copied = false,
  onCodeChange,
  onSubmit,
  onCopySecret,
  onRetryOpen,
  inputRef,
}: AdminStepUpViewProps) {
  const codeId = useId();
  const errorId = useId();

  if (state.kind === "idle") {
    return null;
  }

  if (state.kind === "opening") {
    return (
      <main className="mx-auto flex w-full max-w-md flex-col items-center justify-center px-4 py-16">
        <StickerCard className="w-full gap-4 py-6 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full border-2 border-border bg-secondary">
            <Loader2 aria-hidden="true" className="size-6 animate-spin text-brand-purple-ink" />
          </div>
          <h1 className="m-0 font-heading text-3xl">Opening console</h1>
          <p role="status" aria-live="polite" className="m-0 text-base text-muted-foreground">
            {state.error ?? "Checking your session and loading the console."}
          </p>
          {state.error && onRetryOpen ? (
            <CrayonButton type="button" onClick={onRetryOpen} className="w-full">
              Try again
            </CrayonButton>
          ) : null}
        </StickerCard>
      </main>
    );
  }

  const isEnrol = state.kind === "enrol";
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <main className="mx-auto flex w-full max-w-md flex-col justify-center px-4 py-12">
      <StickerCard className="w-full gap-5 py-6">
        <div className="flex items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border-2 border-border bg-secondary">
            <ShieldCheck aria-hidden="true" className="size-6 text-brand-purple-ink" />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="m-0 font-heading text-3xl leading-tight">
              {isEnrol ? "Set up authenticator" : "Enter 6-digit code"}
            </h1>
            <p className="m-0 text-base text-muted-foreground">
              {isEnrol
                ? "Scan this QR code with your authenticator app, then enter the 6-digit code."
                : "Open your authenticator app and enter the newest 6-digit code to continue."}
            </p>
          </div>
        </div>

        {isEnrol ? (
          <div className="flex flex-col gap-3 rounded-xl border-2 border-border bg-secondary p-4">
            <div className="mx-auto flex size-48 items-center justify-center rounded-lg border-2 border-border bg-card p-2">
              {/* biome-ignore lint/performance/noImgElement: inline SVG data URI returned by Supabase mfa.enroll */}
              <img
                src={toQrDataUri(state.qrCode)}
                alt="Authenticator app QR code"
                width={176}
                height={176}
                className="size-full object-contain"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-foreground">Manual setup key</span>
              <div className="flex items-center gap-2">
                <code
                  data-testid="totp-secret"
                  className="min-w-0 flex-1 overflow-x-auto rounded-lg border-2 border-border bg-card px-3 py-2 font-mono text-sm font-bold tracking-wider break-all text-foreground"
                >
                  {state.secret}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onCopySecret?.(state.secret)}
                  className="min-h-11 shrink-0 border-2 border-border px-3"
                  aria-label={copied ? "Secret copied" : "Copy secret"}
                >
                  {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={codeId} className="text-base font-bold">
              6-digit code
            </Label>
            <Input
              ref={inputRef}
              id={codeId}
              name="totp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="123456"
              value={code}
              disabled={state.verifying}
              aria-invalid={state.error ? true : undefined}
              aria-describedby={state.error ? errorId : undefined}
              onChange={(event) => onCodeChange(normalizeTotpCode(event.target.value))}
              className="h-12 border-2 border-border bg-card font-mono text-xl tracking-[0.3em]"
            />
            <div
              id={errorId}
              role="alert"
              aria-live="assertive"
              className="min-h-6 text-sm font-bold text-destructive"
            >
              {state.error ?? ""}
            </div>
          </div>

          <CrayonButton
            type="submit"
            disabled={state.verifying || code.length !== 6}
            className="w-full"
          >
            {state.verifying ? (
              <>
                <Loader2 aria-hidden="true" className="size-5 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : isEnrol ? (
              "Confirm and open console"
            ) : (
              "Verify and open console"
            )}
          </CrayonButton>
        </form>
      </StickerCard>
    </main>
  );
}

/**
 * Client gate mounted inside `src/app/not-found.tsx`.
 * Renders `fallback` untouched for every visitor until `admin.whoami` confirms a Listed_User.
 */
export function AdminStepUp({ fallback }: { fallback: ReactNode }) {
  const gate = useAdminGate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  if (gate.state.kind === "idle") {
    return <>{fallback}</>;
  }

  const handleSubmit = () => {
    void gate.submitCode().then((ok) => {
      if (!ok) {
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    });
  };

  const handleCopy = (secret: string) => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard
      .writeText(secret)
      .then(() => {
        setCopied(true);
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null;
          setCopied(false);
        }, 2000);
      })
      .catch(() => {});
  };

  return (
    <AdminStepUpView
      state={gate.state}
      code={gate.code}
      copied={copied}
      onCodeChange={gate.setCode}
      onSubmit={handleSubmit}
      onCopySecret={handleCopy}
      onRetryOpen={gate.retryOpen}
      inputRef={inputRef}
    />
  );
}
