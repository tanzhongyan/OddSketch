import type * as React from "react";
import { cn } from "~/shared/lib/utils";
import { LabelTag } from "./label-tag";

export interface CorkBoardProps extends Omit<React.ComponentProps<"div">, "title"> {
  /** Optional title pinned at the top of the cork panel. */
  title?: React.ReactNode;
  /** Optional id for the title heading, for landmark `aria-labelledby`. */
  titleId?: string;
  /** Extra classes for the inner cork panel (for example a grid layout). */
  panelClassName?: string;
}

/**
 * A cork notice board on two wooden posts: `cork` surface, `pole` wooden frame, dark outline,
 * hard offset shadow and two posts below. Shared by the home page notice board and the Draw
 * tab's pinned wall.
 */
export function CorkBoard({
  title,
  titleId,
  children,
  className,
  panelClassName,
  ...props
}: CorkBoardProps) {
  return (
    <div
      data-cork-board=""
      className={cn(
        "relative isolate pb-10",
        "before:absolute before:bottom-0 before:left-[18%] before:-z-10 before:h-12 before:w-2.5 before:rounded-b-[2px] before:border-[2.5px] before:border-t-0 before:border-shadow before:bg-pole before:content-['']",
        "after:absolute after:right-[18%] after:bottom-0 after:-z-10 after:h-12 after:w-2.5 after:rounded-b-[2px] after:border-[2.5px] after:border-t-0 after:border-shadow after:bg-pole after:content-['']",
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          "rounded-[4px_8px_4px_8px] border-[6px] border-pole bg-cork p-3 shadow-[4px_5px_0_var(--color-shadow)] outline-[2.5px] outline-shadow",
          panelClassName,
        )}
      >
        {title ? (
          <LabelTag tilt="left" className="mb-3 inline-flex items-center px-3.5 py-1.5">
            <h2
              id={titleId}
              className="m-0 font-heading text-3xl leading-none font-normal text-foreground"
            >
              {title}
            </h2>
          </LabelTag>
        ) : null}
        {children}
      </div>
    </div>
  );
}
