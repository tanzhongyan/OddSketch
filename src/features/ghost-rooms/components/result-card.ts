import type { Standing } from "@repo/shared/contract";
import { site } from "~/shared/config/site";
import { readToken } from "~/shared/lib/canvas-card";
import { clampHandle } from "../lib/handle";

export const RESULT_CARD_WIDTH = 1080;
export const RESULT_CARD_HEIGHT = 1350;

export interface ResultCardRow {
  place: number;
  handle: string;
  points: number;
  self: boolean;
}

/** Data only for the result picture: places, clamped handles and points. No drawing or chat. */
export interface ResultCard {
  place: number;
  players: number;
  headline: string;
  podium: ResultCardRow[];
  url: string;
}

export function buildResultCard(
  end: { standings: readonly Standing[] },
  selfId: string | null,
): ResultCard | null {
  const mine = end.standings.find((s) => s.playerId === selfId);
  if (!mine) return null;
  const top = [...end.standings].sort((a, b) => a.place - b.place).slice(0, 3);
  return {
    place: mine.place,
    players: end.standings.length,
    headline: mine.place === 1 ? "I won!" : `I came #${mine.place}`,
    podium: top.map((s) => ({
      place: s.place,
      handle: clampHandle(s.handle),
      points: s.points,
      self: s.playerId === selfId,
    })),
    url: site.host,
  };
}

function ghost(ctx: CanvasRenderingContext2D, cx: number, top: number, w: number, h: number) {
  const r = w / 2;
  const bottom = top + h;
  ctx.beginPath();
  ctx.moveTo(cx - r, bottom);
  ctx.lineTo(cx - r, top + r);
  ctx.arc(cx, top + r, r, Math.PI, 0);
  ctx.lineTo(cx + r, bottom);
  const waves = 4;
  const step = w / waves;
  for (let i = 0; i < waves; i++) {
    const x = cx + r - step * i;
    ctx.quadraticCurveTo(x - step / 2, bottom - (i % 2 === 0 ? 26 : -10), x - step, bottom);
  }
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = Array.from(text);
  while (out.length > 1 && ctx.measureText(`${out.join("")}…`).width > maxWidth)
    out = out.slice(0, -1);
  return `${out.join("")}…`;
}

/** Draws the 1080 by 1350 result card with the colours and fonts in force. */
export function paintResultCard(card: ResultCard, target: HTMLCanvasElement): void {
  target.width = RESULT_CARD_WIDTH;
  target.height = RESULT_CARD_HEIGHT;
  const ctx = target.getContext("2d");
  if (!ctx) return;
  const W = RESULT_CARD_WIDTH;
  const ink = readToken("--foreground", "black");
  const paper = readToken("--background", "white");
  const cardFill = readToken("--card", paper);
  const border = readToken("--border", ink);
  const purple = readToken("--mode-multiplayer", "rebeccapurple");
  const purpleInk = readToken("--mode-multiplayer-ink", "white");
  const gold = readToken("--mode-daily", "gold");
  const goldInk = readToken("--mode-daily-ink", "black");
  const heading = readToken("--font-heading", "cursive");
  const pixel = readToken("--font-pixel", "monospace");

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, RESULT_CARD_HEIGHT);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = purple;
  ctx.beginPath();
  ctx.roundRect(240, 70, 600, 110, 28);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.fillStyle = purpleInk;
  ctx.font = `64px ${heading}`;
  ctx.fillText("Ghost Rooms", W / 2, 148);

  ghost(ctx, W / 2, 290, 220, 230);
  ctx.fillStyle = cardFill;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.fillStyle = border;
  for (const dx of [-42, 42]) {
    ctx.beginPath();
    ctx.ellipse(W / 2 + dx, 400, 16, 24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (card.place === 1) {
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 80, 300);
    ctx.lineTo(W / 2 - 90, 230);
    ctx.lineTo(W / 2 - 40, 265);
    ctx.lineTo(W / 2, 215);
    ctx.lineTo(W / 2 + 40, 265);
    ctx.lineTo(W / 2 + 90, 230);
    ctx.lineTo(W / 2 + 80, 300);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.stroke();
  }

  ctx.fillStyle = ink;
  ctx.font = `150px ${heading}`;
  ctx.fillText(card.headline, W / 2, 680);
  ctx.font = `44px ${pixel}`;
  ctx.fillText(`out of ${card.players} ${card.players === 1 ? "ghost" : "ghosts"}`, W / 2, 745);

  card.podium.forEach((row, i) => {
    const y = 805 + i * 130;
    const first = row.place === 1;
    ctx.fillStyle = first ? gold : row.self ? purple : cardFill;
    ctx.beginPath();
    ctx.roundRect(150, y, 780, 106, 24);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = border;
    ctx.stroke();
    const rowInk = first ? goldInk : row.self ? purpleInk : ink;
    ctx.fillStyle = rowInk;
    ctx.textAlign = "left";
    ctx.font = `64px ${heading}`;
    ctx.fillText(String(row.place), 190, y + 76);
    ctx.font = `48px ${heading}`;
    const points = `${row.points} pts`;
    ctx.textAlign = "right";
    ctx.fillText(points, 890, y + 70);
    const pointsW = ctx.measureText(points).width;
    ctx.textAlign = "left";
    const name = row.self ? `${row.handle} (you)` : row.handle;
    ctx.fillText(fitText(ctx, name, 890 - pointsW - 40 - 270), 270, y + 70);
  });

  ctx.textAlign = "center";
  ctx.fillStyle = ink;
  ctx.font = `36px ${pixel}`;
  ctx.fillText(`OddSketch · ${card.url}`, W / 2, 1300);
}
