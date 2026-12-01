import { site } from "~/shared/config/site";
import { STRATA, type StratumId, stratumName } from "./rarity";

const STRATUM_EMOJI: Record<StratumId, string> = {
  lawn: "🟩",
  topsoil: "🟫",
  "grave-row": "🟫",
  catacombs: "⬛",
  fossil: "🦴",
  core: "🔥",
  fog: "🌫",
};

export function buildShareText(
  r: { dayNumber: number; depth: number; stratum: StratumId },
  url?: string,
): string {
  const line1 = `OddSketch #${r.dayNumber} ⛏ ${r.depth} m — ${stratumName(r.stratum)}`;

  let line2: string;
  if (r.stratum === "fog") {
    line2 = STRATUM_EMOJI.fog;
  } else {
    const strip: string[] = [];
    for (const stratum of STRATA) {
      strip.push(STRATUM_EMOJI[stratum.id]);
      if (stratum.id === r.stratum) {
        break;
      }
    }
    line2 = strip.join("");
  }

  const line3 = url ?? site.host;

  return `${line1}\n${line2}\n${line3}`;
}
