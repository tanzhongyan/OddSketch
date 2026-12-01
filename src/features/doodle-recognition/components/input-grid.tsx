"use client";

import { useEffect, useRef } from "react";
import { cn } from "~/shared/lib/utils";
import { MODEL_INPUT_SIZE } from "../constants";

/** A 28x28 model input drawn as the model reads it, white ink on black, enlarged without blur. */
export function InputGrid({
  input,
  label,
  className,
}: {
  input: Float32Array | null;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = ref.current?.getContext("2d");
    if (!context) return;
    const image = context.createImageData(MODEL_INPUT_SIZE, MODEL_INPUT_SIZE);
    for (let i = 0; i < MODEL_INPUT_SIZE * MODEL_INPUT_SIZE; i++) {
      const level = Math.round((input?.[i] ?? 0) * 255);
      image.data.set([level, level, level, 255], i * 4);
    }
    context.putImageData(image, 0, 0);
  }, [input]);

  return (
    <canvas
      ref={ref}
      width={MODEL_INPUT_SIZE}
      height={MODEL_INPUT_SIZE}
      role="img"
      aria-label={label}
      style={{ imageRendering: "pixelated" }}
      className={cn("aspect-square w-full rounded-md border-3 border-border", className)}
    />
  );
}
