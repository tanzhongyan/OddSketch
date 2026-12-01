#!/usr/bin/env python3
"""
Stage a of the offline prompt-tiers pipeline: compute Zipf word frequency priors
for every class in scripts/prompt-tiers/data/themes.json using `wordfreq`.

Run manually on a developer machine (wordfreq is intentionally NOT a repo dependency):
    python3 scripts/prompt-tiers/frequency.py
"""

from __future__ import annotations

import json
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

from wordfreq import zipf_frequency


DATA_DIR = Path(__file__).resolve().parent / "data"
THEMES_PATH = DATA_DIR / "themes.json"
OUT_PATH = DATA_DIR / "frequency.json"


def label_to_phrase(label: str) -> str:
    return label.replace("_", " ").replace("-", " ").strip().lower()


def main() -> None:
    payload = json.loads(THEMES_PATH.read_text(encoding="utf-8"))
    labels = sorted({label for theme in payload["themes"] for label in theme["classes"]})

    try:
        wf_version = version("wordfreq")
    except PackageNotFoundError:
        wf_version = "unknown"

    scores: dict[str, float] = {}
    for label in labels:
        phrase = label_to_phrase(label)
        scores[label] = round(float(zipf_frequency(phrase, "en")), 4)

    out = {
        "wordfreqVersion": wf_version,
        "scores": scores,
    }
    OUT_PATH.write_text(json.dumps(out, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"Wrote {len(scores)} frequency scores to {OUT_PATH} (wordfreq {wf_version})")


if __name__ == "__main__":
    main()
