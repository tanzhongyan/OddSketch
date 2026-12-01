"use client";

import { MODEL_LABELS } from "@repo/shared/contract";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  DrawingCanvas,
  indexBufferToRgba,
  rasterizeStrokes,
  StaticCanvas,
  ToolDock,
  useDrawingCanvas,
} from "~/features/canvas-engine";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { guessText } from "~/shared/components/crayon/submit-state";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { cn } from "~/shared/lib/utils";
import { type BenchEntry, parseBenchSet, serialiseBenchSet } from "../bench/bench-set";
import { rasterInput } from "../bench/raster-input";
import {
  type BenchmarkSample,
  type BenchmarkSummary,
  type BenchmarkVerdict,
  type InputKind,
  judgeBenchmark,
  S1_BARS,
  summarizeBenchmark,
} from "../benchmark";
import { MODEL_URL } from "../constants";
import { createWorkerRecognizer, type WorkerRecognizer } from "../recognizer";
import type { Guess } from "../types";
import { vectorInput } from "../vector-input";
import { InputGrid } from "./input-grid";

const STORAGE_KEY = "oddsketch.s1.set";
const KINDS: readonly InputKind[] = ["vector", "raster"];
const KIND_NAMES: Record<InputKind, string> = { vector: "Vector input", raster: "Raster input" };
const LABEL_SET = new Set<string>(MODEL_LABELS);

type Answers = Record<InputKind, Guess[]>;

interface Report {
  summaries: Record<InputKind, BenchmarkSummary>;
  verdict: BenchmarkVerdict;
  modelBytes: number;
}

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

/** The raster reference: the canvas pixels exactly as the player saw them, through the pixel crop. */
function rasterOf(strokes: BenchEntry["strokes"]): Float32Array | null {
  const data = new Uint8ClampedArray(CANVAS_WIDTH * CANVAS_HEIGHT * 4);
  indexBufferToRgba(rasterizeStrokes(strokes), data);
  return rasterInput({ data, width: CANVAS_WIDTH, height: CANVAS_HEIGHT });
}

/** Runs one doodle through both inputs on the same worker, timing each. */
async function answer(
  recognizer: WorkerRecognizer,
  entry: BenchEntry,
): Promise<Record<InputKind, BenchmarkSample>> {
  let started = performance.now();
  const vector = await recognizer.recognizeDoodle(entry.strokes);
  const vectorMs = performance.now() - started;
  started = performance.now();
  const input = rasterOf(entry.strokes);
  const raster = input === null ? [] : await recognizer.predictInput(input);
  const rasterMs = performance.now() - started;
  return {
    vector: { label: entry.label, guesses: vector, ms: vectorMs },
    raster: { label: entry.label, guesses: raster, ms: rasterMs },
  };
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

const percent = (rate: number) => `${Math.round(rate * 100)}%`;
const ms = (value: number) => `${value.toFixed(1)} ms`;
const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

function Heading({ children }: { children: ReactNode }) {
  return <h2 className="m-0 font-heading text-2xl leading-tight">{children}</h2>;
}

function TopThree({ guesses }: { guesses: Guess[] | undefined }) {
  if (guesses === undefined)
    return <p className="m-0 text-sm text-muted-foreground">Not run yet.</p>;
  if (guesses.length === 0) return <p className="m-0 text-sm text-muted-foreground">No ink.</p>;
  return (
    <ol className="m-0 list-decimal ps-5 text-sm">
      {guesses.map((guess) => (
        <li key={guess.label}>
          {guessText(guess.label)}{" "}
          <span className="text-muted-foreground">{percent(guess.confidence)}</span>
        </li>
      ))}
    </ol>
  );
}

function Results({ report }: { report: Report }) {
  const { summaries, verdict, modelBytes: bytes } = report;
  const bars: [string, boolean][] = [
    [`Top-3 at least ${percent(S1_BARS.top3Rate)}`, verdict.top3],
    [`Model under ${megabytes(S1_BARS.modelBytes)} (${megabytes(bytes)})`, verdict.size],
    [`Median inference under ${S1_BARS.inferenceMs} ms`, verdict.speed],
    [`At least ${S1_BARS.doodles} doodles`, verdict.enoughDoodles],
  ];
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="m-0 mb-1 text-sm">
          Model size: {megabytes(bytes)}, the same for both inputs.
        </p>
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Bench results per input</caption>
          <thead>
            <tr className="border-b-2 border-border">
              <th scope="col" className="py-1 pe-3">
                Input
              </th>
              <th scope="col" className="py-1 pe-3">
                Top-1
              </th>
              <th scope="col" className="py-1 pe-3">
                Top-3
              </th>
              <th scope="col" className="py-1 pe-3">
                Median
              </th>
              <th scope="col" className="py-1">
                95th pct
              </th>
            </tr>
          </thead>
          <tbody>
            {KINDS.map((kind) => {
              const s = summaries[kind];
              return (
                <tr key={kind} className="border-b border-border">
                  <th scope="row" className="py-1 pe-3 font-bold">
                    {KIND_NAMES[kind]}
                  </th>
                  <td className="py-1 pe-3">
                    {percent(s.top1Rate)} ({s.top1Hits}/{s.doodles})
                  </td>
                  <td className="py-1 pe-3">
                    {percent(s.top3Rate)} ({s.top3Hits}/{s.doodles})
                  </td>
                  <td className="py-1 pe-3">{ms(s.medianMs)}</td>
                  <td className="py-1">{ms(s.p95Ms)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div>
        <h3 className="m-0 mb-1 font-heading text-xl">Pass bars, vector input</h3>
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
          {bars.map(([name, passed]) => (
            <li key={name} className="flex items-center gap-2">
              <span
                className={cn(
                  "rounded-md border-2 px-1.5 font-bold",
                  passed
                    ? "border-border text-foreground"
                    : "border-dashed border-destructive text-destructive",
                )}
              >
                {passed ? "passed" : "failed"}
              </span>
              {name}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The `/dev/s1` bench: record doodles, keep them as a set, run both inputs and compare. */
export function S1Benchmark() {
  const controller = useDrawingCanvas();
  const [recognizer] = useState(() => createWorkerRecognizer());
  const [entries, setEntries] = useState<BenchEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [label, setLabel] = useState("");
  const [status, setStatus] = useState("");
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [answers, setAnswers] = useState<(Answers | undefined)[]>([]);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    const parsed = stored === null ? null : parseBenchSet(stored);
    if (parsed?.ok) setEntries(parsed.entries);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, serialiseBenchSet(entries));
  }, [entries, loaded]);

  const replaceSet = (next: BenchEntry[]) => {
    setEntries(next);
    setAnswers([]);
    setReport(null);
    setSelected(null);
  };

  const labelOk = LABEL_SET.has(label);
  const canAdd = labelOk && controller.strokes.length > 0 && !running;

  const add = () => {
    if (!canAdd) return;
    const strokes = controller.snapshot();
    setEntries((list) => [...list, { label, strokes }]);
    setStatus(`Added a ${guessText(label)}. The set has ${entries.length + 1} doodles.`);
    controller.reset();
  };

  const importFile = async (file: File | undefined) => {
    if (file === undefined) return;
    const parsed = parseBenchSet(await file.text());
    if (!parsed.ok) {
      setStatus(`Import failed. ${parsed.error}`);
      return;
    }
    replaceSet(parsed.entries);
    setStatus(`Imported ${parsed.entries.length} doodles.`);
  };

  const run = async () => {
    if (entries.length === 0 || running) return;
    setRunning(true);
    try {
      setStatus("Loading the model…");
      const bytes = await modelBytes();
      await recognizer.preloadRecognizer();
      const samples: Record<InputKind, BenchmarkSample[]> = { vector: [], raster: [] };
      const next: Answers[] = [];
      for (const [index, entry] of entries.entries()) {
        setStatus(`Running ${index + 1} of ${entries.length}…`);
        const result = await answer(recognizer, entry);
        for (const kind of KINDS) samples[kind].push(result[kind]);
        next.push({ vector: result.vector.guesses, raster: result.raster.guesses });
      }
      const summaries = {
        vector: summarizeBenchmark("vector", samples.vector),
        raster: summarizeBenchmark("raster", samples.raster),
      };
      setAnswers(next);
      setReport({ summaries, verdict: judgeBenchmark(summaries.vector, bytes), modelBytes: bytes });
      setStatus(`Bench done: ${entries.length} doodles.`);
    } catch (error) {
      setStatus(error instanceof Error ? `The run failed: ${error.message}` : "The run failed.");
    } finally {
      setRunning(false);
    }
  };

  const entry = selected === null ? undefined : entries[selected];
  const answered = selected !== null && answers[selected] !== undefined;

  useEffect(() => {
    if (selected === null || entry === undefined || answered || running) return;
    let current = true;
    answer(recognizer, entry).then(
      (result) => {
        if (!current) return;
        setAnswers((list) => {
          const next = [...list];
          next[selected] = { vector: result.vector.guesses, raster: result.raster.guesses };
          return next;
        });
      },
      () => current && setStatus("The model could not read this doodle."),
    );
    return () => {
      current = false;
    };
  }, [selected, entry, answered, running, recognizer]);
  const grids = useMemo(
    () =>
      entry === undefined
        ? null
        : { vector: vectorInput(entry.strokes), raster: rasterOf(entry.strokes) },
    [entry],
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-heading text-4xl leading-tight">Spike S1 bench</h1>
        <p className="m-0 text-muted-foreground">
          Draw team doodles, label each with the class you meant, then compare what the model gets
          from the vector input and from the canvas pixels.
        </p>
      </header>

      <p role="status" className="m-0 min-h-6 font-bold">
        {status}
      </p>

      <div className="grid gap-5 min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <StickerCard className="flex flex-col gap-3 py-4">
          <Heading>Draw a doodle</Heading>
          <DrawingCanvas controller={controller} />
          <ToolDock controller={controller} />
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-48 flex-1 flex-col gap-1">
              <Label htmlFor="s1-label">Class you drew</Label>
              <Input
                id="s1-label"
                list="s1-labels"
                value={label}
                autoComplete="off"
                aria-invalid={label !== "" && !labelOk}
                aria-describedby="s1-label-hint"
                onChange={(event) => setLabel(event.target.value.trim())}
              />
              <datalist id="s1-labels">
                {MODEL_LABELS.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              <span id="s1-label-hint" className="text-sm text-muted-foreground">
                {label !== "" && !labelOk
                  ? "Not a model class."
                  : `${MODEL_LABELS.length} classes; type to search.`}
              </span>
            </div>
            <CrayonButton disabled={!canAdd} focusableWhenDisabled onClick={add}>
              Add to set
            </CrayonButton>
          </div>
        </StickerCard>

        <StickerCard className="flex flex-col gap-3 py-4">
          <Heading>Bench set: {entries.length} doodles</Heading>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="s1-import">Import a set</Label>
              <Input
                id="s1-import"
                type="file"
                accept="application/json,.json"
                disabled={running}
                onChange={(event) => {
                  void importFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </div>
            <Button
              variant="outline"
              disabled={entries.length === 0}
              onClick={() => download("s1-bench-set.json", serialiseBenchSet(entries))}
            >
              Export set
            </Button>
            <CrayonButton
              tone="daily"
              disabled={entries.length === 0 || running}
              focusableWhenDisabled
              onClick={() => void run()}
            >
              Run bench
            </CrayonButton>
          </div>
          {entries.length > 0 ? (
            <ul className="m-0 flex max-h-72 list-none flex-wrap gap-2 overflow-y-auto p-0">
              {entries.map((item, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: entries have no id and are only appended or replaced
                <li key={index}>
                  <Button
                    variant={selected === index ? "default" : "outline"}
                    aria-pressed={selected === index}
                    onClick={() => setSelected(index)}
                  >
                    {index + 1}. {guessText(item.label)}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-sm text-muted-foreground">
              Add drawings on the left or import a set file.
            </p>
          )}
          {report !== null ? (
            <>
              <Results report={report} />
              <Button
                variant="outline"
                className="self-start"
                onClick={() =>
                  download(
                    "s1-report.json",
                    JSON.stringify({ ...report, userAgent: navigator.userAgent }, null, 2),
                  )
                }
              >
                Download report
              </Button>
            </>
          ) : null}
        </StickerCard>
      </div>

      {entry !== undefined && grids !== null && selected !== null ? (
        <StickerCard className="flex flex-col gap-3 py-4">
          <Heading>
            Compare doodle {selected + 1}: {guessText(entry.label)}
          </Heading>
          <div className="grid gap-4 min-[700px]:grid-cols-3">
            <figure className="m-0 flex flex-col gap-2">
              <StaticCanvas strokes={entry.strokes} fill />
              <figcaption className="font-bold">Drawing</figcaption>
            </figure>
            {KINDS.map((kind) => (
              <figure key={kind} className="m-0 flex flex-col gap-2">
                <InputGrid
                  input={grids[kind]}
                  label={`${KIND_NAMES[kind]}, 28 by 28`}
                  className="max-w-56"
                />
                <figcaption className="flex flex-col gap-1">
                  <span className="font-bold">{KIND_NAMES[kind]}</span>
                  <TopThree guesses={answers[selected]?.[kind]} />
                </figcaption>
              </figure>
            ))}
          </div>
        </StickerCard>
      ) : null}
    </main>
  );
}
