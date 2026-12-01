"use client";

import { useRef, useState } from "react";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "~/features/canvas-engine";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { rasterInput } from "../bench/raster-input";
import { type BenchmarkSample, judgeBenchmark, summarizeBenchmark } from "../benchmark";
import { MODEL_URL } from "../constants";
import { MODEL_LABELS } from "../model-labels";
import { createWorkerRecognizer } from "../recognizer";

interface Manifest {
  weightsManifest?: { paths: string[] }[];
}

async function modelBytes(): Promise<number> {
  const base = MODEL_URL.slice(0, MODEL_URL.lastIndexOf("/") + 1);
  const json = await fetch(MODEL_URL);
  const manifest = (await json.clone().json()) as Manifest;
  let total = (await json.arrayBuffer()).byteLength;
  for (const group of manifest.weightsManifest ?? []) {
    for (const path of group.paths) total += (await (await fetch(base + path)).blob()).size;
  }
  return total;
}

async function toImageData(file: File, canvas: HTMLCanvasElement): Promise<ImageData> {
  const bitmap = await createImageBitmap(file);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) throw new Error("No 2D canvas");
  context.fillStyle = "rgb(255 255 255)";
  context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  context.drawImage(bitmap, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  bitmap.close();
  return context.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

/** Dev-only runner for spike S1: tallies top-3 hits for one target label over loaded doodles. */
export function S1Benchmark() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [target, setTarget] = useState("cat");
  const [status, setStatus] = useState("Pick doodle images (PNG, 320x240 palette canvas exports).");
  const [report, setReport] = useState<string | null>(null);

  const run = async (files: FileList | null) => {
    const canvas = canvasRef.current;
    if (files === null || files.length === 0 || canvas === null) return;
    if (!MODEL_LABELS.includes(target)) {
      setStatus(`"${target}" is not a model label.`);
      return;
    }
    const recognizer = createWorkerRecognizer();
    try {
      setStatus("Loading the model...");
      const bytes = await modelBytes();
      await recognizer.preloadRecognizer();
      const samples: BenchmarkSample[] = [];
      for (const file of Array.from(files).slice(0, 200)) {
        setStatus(`Recognising ${samples.length + 1} of ${Math.min(files.length, 200)}...`);
        const pixels = await toImageData(file, canvas);
        const started = performance.now();
        const input = rasterInput(pixels);
        const guesses = input === null ? [] : await recognizer.predictInput(input);
        samples.push({ guesses, ms: performance.now() - started });
      }
      const summary = summarizeBenchmark(target, samples);
      const verdict = judgeBenchmark(summary, bytes);
      setReport(
        JSON.stringify(
          { summary, modelBytes: bytes, verdict, userAgent: navigator.userAgent },
          null,
          2,
        ),
      );
      setStatus("Done.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The run failed.");
    }
  };

  const download = () => {
    if (report === null) return;
    const url = URL.createObjectURL(new Blob([report], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `s1-${target}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Spike S1 benchmark</h1>
      <label className="flex flex-col gap-1 text-sm" htmlFor="s1-target">
        Target label
        <Input id="s1-target" value={target} onChange={(e) => setTarget(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm" htmlFor="s1-files">
        Doodles (up to 200)
        <Input
          id="s1-files"
          type="file"
          accept="image/png"
          multiple
          onChange={(e) => void run(e.target.files)}
        />
      </label>
      <canvas ref={canvasRef} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} className="hidden" />
      <p role="status" className="text-sm">
        {status}
      </p>
      {report !== null && (
        <>
          <pre className="overflow-auto rounded-md border p-3 text-xs">{report}</pre>
          <Button onClick={download}>Download JSON</Button>
        </>
      )}
    </div>
  );
}
