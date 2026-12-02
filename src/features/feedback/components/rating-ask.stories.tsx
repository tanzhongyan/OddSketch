import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import {
  RATING_ANNOUNCEMENT,
  RatingAskView,
  type RatingAskViewProps,
  type RatingScore,
} from "./rating-ask";

const meta: Meta<typeof RatingAskView> = {
  title: "Feedback/RatingAsk",
  component: RatingAskView,
};

export default meta;
type Story = StoryObj<typeof RatingAskView>;

function InteractiveRatingAsk(initial: Partial<RatingAskViewProps>) {
  const [score, setScore] = useState<RatingScore | null>(initial.score ?? null);
  const [note, setNote] = useState(initial.note ?? "");
  const [phase, setPhase] = useState<RatingAskViewProps["phase"]>(initial.phase ?? "open");
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) {
    return <p className="text-sm text-muted-foreground">Dismissed for today.</p>;
  }

  return (
    <RatingAskView
      score={score}
      note={note}
      phase={phase}
      pending={initial.pending}
      error={initial.error}
      announcement={RATING_ANNOUNCEMENT}
      onSelectScore={setScore}
      onNoteChange={setNote}
      onSend={() => setPhase("thanks")}
      onDismiss={() => setDismissed(true)}
    />
  );
}

export const Default: Story = {
  render: () => <InteractiveRatingAsk />,
};

export const WithChoice: Story = {
  render: () => <InteractiveRatingAsk score={3} note="Fast, funny rounds!" />,
};

export const ErrorState: Story = {
  render: () => <InteractiveRatingAsk score={2} error />,
};

export const Thanks: Story = {
  render: () => <InteractiveRatingAsk score={3} phase="thanks" />,
};
