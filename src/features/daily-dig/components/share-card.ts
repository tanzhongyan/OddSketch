import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type Drawing,
  indexBufferToRgba,
  rasterizeStrokes,
} from "~/features/canvas-engine";
import { site } from "~/shared/config/site";
import { layerById, layerOf } from "../layers";
import type { RunSummary, Tier } from "../run/model";
import { cumulativeDepths } from "../run/view";
import { SHAFT_EXTRA_METRES } from "./motion";

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1350;

export interface ShareCardRound {
  round: number;
  tier: Tier | null;
  metres: number;
  depthMetres: number;
  drawing: Drawing | null;
}

/** Data only. There is no label, theme or prompt field, so none can reach the picture (R11.3). */
export interface ShareCard {
  dayNumber: number;
  date: string;
  rounds: ShareCardRound[];
  totalMetres: number;
  layerName: string;
  variant: "light" | "dark";
  url: string;
  accountName?: string;
}

export function buildCard(
  summary: Pick<RunSummary, "dayNumber" | "date" | "rounds">,
  options: { variant: "light" | "dark"; accountName?: string },
): ShareCard {
  const depths = cumulativeDepths(summary.rounds);
  const totalMetres = depths.at(-1) ?? 0;
  return {
    dayNumber: summary.dayNumber,
    date: summary.date,
    rounds: summary.rounds.map((r, i) => ({
      round: r.round,
      tier: r.tier,
      metres: r.metres,
      depthMetres: depths[i] ?? 0,
      drawing: r.drawing,
    })),
    totalMetres,
    layerName: layerById(layerOf(totalMetres)).name,
    variant: options.variant,
    url: site.host,
    ...(options.accountName ? { accountName: options.accountName } : {}),
  };
}

const TIER_TOKEN: Record<Tier, string> = {
  crumb: "--tier-1",
  pebble: "--tier-2",
  nugget: "--tier-3",
  crystal: "--tier-4",
  relic: "--tier-5",
  moonstone: "--tier-6",
};

const SHAFT = { x: 340, y: 230, w: 400, h: 840 };
const THUMB = 120;

function readToken(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function drawingCanvas(drawing: Drawing): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const image = ctx.createImageData(CANVAS_WIDTH, CANVAS_HEIGHT);
  indexBufferToRgba(rasterizeStrokes(drawing), image.data);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Draws the 1080 by 1350 card. Colours come from the tokens in force, so Light and Dark both work. */
export function paintShareCard(card: ShareCard, target: HTMLCanvasElement): void {
  target.width = SHARE_CARD_WIDTH;
  target.height = SHARE_CARD_HEIGHT;
  const ctx = target.getContext("2d");
  if (!ctx) return;
  const ink = readToken("--foreground", card.variant === "dark" ? "white" : "black");
  const paper = readToken("--background", card.variant === "dark" ? "black" : "white");
  const border = readToken("--border", ink);
  const heading = readToken("--font-heading", "cursive");
  const pixel = readToken("--font-pixel", "monospace");

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  ctx.textAlign = "center";
  ctx.fillStyle = ink;

  ctx.font = `84px ${heading}`;
  ctx.fillText(`OddSketch Daily Dig #${card.dayNumber}`, SHARE_CARD_WIDTH / 2, 120);
  ctx.font = `36px ${pixel}`;
  ctx.fillText(card.date, SHARE_CARD_WIDTH / 2, 180);

  const scale = SHAFT.h / Math.max(100, card.totalMetres + SHAFT_EXTRA_METRES);
  const yAt = (metres: number) => SHAFT.y + metres * scale;
  const bottomMetres = SHAFT.h / scale;
  const layers = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const fromMetres = [0, 10, 40, 80, 130, 190, 250, 310, 400];
  layers.forEach((n, i) => {
    const top = fromMetres[i] ?? 0;
    if (top >= bottomMetres) return;
    const next = Math.min(fromMetres[i + 1] ?? bottomMetres, bottomMetres);
    ctx.fillStyle = readToken(`--stratum-${n}`, "gray");
    ctx.fillRect(SHAFT.x, yAt(top), SHAFT.w, (next - top) * scale);
  });
  ctx.fillStyle = paper;
  ctx.globalAlpha = 0.82;
  ctx.fillRect(SHAFT.x + SHAFT.w * 0.3, SHAFT.y, SHAFT.w * 0.4, card.totalMetres * scale);
  ctx.globalAlpha = 1;
  ctx.lineWidth = 6;
  ctx.strokeStyle = border;
  ctx.strokeRect(SHAFT.x, SHAFT.y, SHAFT.w, SHAFT.h);

  card.rounds.forEach((round, i) => {
    const y = yAt(round.depthMetres);
    const left = i % 2 === 0;
    const x = left ? SHAFT.x - THUMB - 30 : SHAFT.x + SHAFT.w + 30;
    const top = Math.min(SHAFT.y + SHAFT.h - THUMB, Math.max(SHAFT.y, y - THUMB / 2));
    ctx.fillStyle = readToken("--card", paper);
    ctx.fillRect(x, top, THUMB, THUMB * 0.75 + 12);
    const canvas = round.drawing ? drawingCanvas(round.drawing) : null;
    if (canvas) ctx.drawImage(canvas, x + 6, top + 6, THUMB - 12, (THUMB - 12) * 0.75);
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.strokeRect(x, top, THUMB, THUMB * 0.75 + 12);
    ctx.fillStyle = round.tier ? readToken(TIER_TOKEN[round.tier], "goldenrod") : "dimgray";
    ctx.beginPath();
    ctx.arc(left ? SHAFT.x - 8 : SHAFT.x + SHAFT.w + 8, y, 14, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = ink;
  ctx.font = `120px ${heading}`;
  ctx.fillText(`${card.totalMetres} m deep`, SHARE_CARD_WIDTH / 2, 1190);
  ctx.font = `56px ${heading}`;
  ctx.fillText(`Reached ${card.layerName}`, SHARE_CARD_WIDTH / 2, 1252);
  ctx.font = `34px ${pixel}`;
  ctx.fillText(
    card.accountName ? `${card.accountName} · ${card.url}` : card.url,
    SHARE_CARD_WIDTH / 2,
    1312,
  );
}
