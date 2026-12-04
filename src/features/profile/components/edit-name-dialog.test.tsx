import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "~/shared/components/ui/dialog";
import { EditNamePanel, type EditNamePanelProps } from "./edit-name-dialog";

const inDialog = (node: ReactNode) => renderToStaticMarkup(<Dialog open>{node}</Dialog>);

const html = (over: Partial<EditNamePanelProps> = {}) =>
  inDialog(
    <EditNamePanel
      value="Moody Teapot 4821"
      error={null}
      pending={false}
      onChange={() => {}}
      onSave={() => {}}
      onCancel={() => {}}
      {...over}
    />,
  );

describe("EditNamePanel", () => {
  it("labels the field and ties the rules to it", () => {
    const out = html();
    expect(out).toContain('for="display-name"');
    expect(out).toContain(">Display name<");
    expect(out).toContain('aria-describedby="display-name-hint"');
    expect(out).toContain("3 to 20 letters, numbers, spaces, _ or -");
    expect(out).toContain("3 times a day");
    expect(out).toContain('maxLength="20"');
    expect(out).not.toContain('aria-invalid="');
  });

  it("marks the field invalid and announces the error", () => {
    const out = html({ error: "Use 3 to 20 characters." });
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('aria-describedby="display-name-hint display-name-error"');
    expect(out).toMatch(/role="alert"[^>]*>Use 3 to 20 characters\.</);
  });

  it("shows Saving and disables both buttons while the save is in flight", () => {
    const out = html({ pending: true });
    expect(out).toContain("Saving...");
    expect(out.match(/<button[^>]* disabled=""/g)?.length).toBe(2);
  });

  it("saves on submit and not while pending", () => {
    const onSave = vi.fn();
    const submit = (pending: boolean) => {
      const tree = EditNamePanel({
        value: "Pixel Pal",
        error: null,
        pending,
        onChange: () => {},
        onSave,
        onCancel: () => {},
      });
      (tree.props as { onSubmit: (e: { preventDefault(): void }) => void }).onSubmit({
        preventDefault: () => {},
      });
    };
    submit(true);
    expect(onSave).not.toHaveBeenCalled();
    submit(false);
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
