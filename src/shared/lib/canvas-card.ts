/** Reads a CSS colour or font token in force, so a painted card follows the Light or Dark theme. */
export function readToken(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/** Paints a fresh canvas and returns it as a PNG file, or null when the browser cannot encode it. */
export async function paintToPng(
  paint: (canvas: HTMLCanvasElement) => void,
  fileName: string,
): Promise<File | null> {
  const canvas = document.createElement("canvas");
  paint(canvas);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob ? new File([blob], fileName, { type: "image/png" }) : null;
}
