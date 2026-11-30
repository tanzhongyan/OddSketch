import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";

/** The page shown while the `cosmetics_shop` flag is off. */
export function ShopClosed() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col px-4 py-12">
      <StickerCard className="gap-3 py-5">
        <h1 className="m-0 font-heading text-4xl">Shop is closed for now</h1>
        <p className="m-0 text-pretty">
          The shelves are being restocked. Your points are safe, so check back soon.
        </p>
        <CrayonLink look="button" tone="daily" href="/" className="self-start">
          Back home
        </CrayonLink>
      </StickerCard>
    </main>
  );
}
