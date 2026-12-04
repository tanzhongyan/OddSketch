import { CorkBoard } from "~/shared/components/crayon/cork-board";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { cn } from "~/shared/lib/utils";
import { HOME_COPY, type HomeRequest } from "../copy";
import { formatNoticePrizeLine, formatPhaseClosesIn } from "../featured-request";
import { CupIcon } from "./landmarks";

/** Longer cork legs, shared by the Doodle Requests board and the two hill billboards. */
export const NOTICE_BOARD_LEGS = "pb-[35px] before:h-[43px] after:h-[43px]";

const pinClass =
  "before:absolute before:top-[-6px] before:left-1/2 before:z-[1] before:-ml-[5px] before:size-[11px] before:rounded-full before:border-2 before:border-shadow before:bg-house-red before:content-['']";

export interface NoticeBoardProps {
  request: HomeRequest | null;
  /** Reference clock for formatting time left (defaults to current time). */
  now?: Date;
}

/**
 * The cork Notice_Board on the home hill showing the Featured_Request:
 * requester, description, closing countdown, prize line, optional pinned reference picture,
 * or the empty-board prompt linking to `/board`.
 */
export function NoticeBoard({ request, now = new Date() }: NoticeBoardProps) {
  return (
    <CorkBoard
      data-no-scribble=""
      className={cn("max-w-[520px] self-stretch", NOTICE_BOARD_LEGS)}
      panelClassName={cn(
        "grid gap-2 p-2 min-[700px]:gap-2.5 min-[700px]:p-2.5",
        request?.referenceImage
          ? "grid-cols-[minmax(0,1fr)_98px] min-[700px]:grid-cols-[minmax(0,1fr)_104px]"
          : "grid-cols-1",
      )}
    >
      {request ? (
        <>
          <div
            className={cn(
              "relative flex -rotate-1 flex-col gap-1 rounded-[18px_24px_16px_22px/22px_16px_24px_18px] border-3 border-border bg-card px-3 pt-2.5 pb-2 text-card-foreground shadow-[4px_5px_0_var(--color-shadow)]",
              pinClass,
            )}
          >
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CupIcon className="size-5 shrink-0 rounded-md bg-chip" />
              Requested by {request.requesterName}
            </span>
            <p className="m-0 text-base leading-snug font-bold">{request.description}</p>
            <p className="m-0 text-xs leading-snug text-card-foreground">
              {formatNoticePrizeLine(request.prizes)}
            </p>
            <span className="text-xs text-muted-foreground">
              {formatPhaseClosesIn(request.phase, request.endsAt, now)}
              {request.moreOpen > 0
                ? ` · ${request.moreOpen} more ${request.moreOpen === 1 ? "request" : "requests"} open`
                : ""}
            </span>
          </div>
          {request.referenceImage ? (
            <figure
              className={cn(
                "relative m-0 flex rotate-3 flex-col gap-[3px] self-start rounded-[3px] border-[2.5px] border-shadow bg-house-white px-1.5 pt-1.5 pb-1 text-xs leading-[1.2] font-bold text-wood-ink shadow-[2px_3px_0_var(--color-shadow)]",
                pinClass,
              )}
            >
              {/* biome-ignore lint/performance/noImgElement: first-party reference picture */}
              <img
                src={request.referenceImage.url}
                alt={request.referenceImage.alt}
                width={160}
                height={120}
                className="block aspect-[4/3] h-auto w-full border-[1.5px] border-shadow object-cover"
              />
              <figcaption>Reference picture</figcaption>
            </figure>
          ) : null}
        </>
      ) : (
        <div className="col-span-full flex flex-col items-start gap-2 rounded-xl border-3 border-dashed border-border bg-card p-3 text-card-foreground">
          <p className="m-0">{HOME_COPY.draw.emptyBoard}</p>
          <CrayonLink href={HOME_COPY.draw.href}>{HOME_COPY.draw.seeAll}</CrayonLink>
        </div>
      )}
    </CorkBoard>
  );
}
