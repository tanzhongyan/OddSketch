import { Caveat_Brush, Pixelify_Sans, Shantell_Sans } from "next/font/google";

const caveatBrush = Caveat_Brush({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-caveat-brush",
});

const shantellSans = Shantell_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-shantell-sans",
});

const pixelifySans = Pixelify_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-pixelify-sans",
});

/** Class names that define the three font variables; put them on `<html>`. */
export const fontVariables = [caveatBrush, shantellSans, pixelifySans]
  .map((font) => font.variable)
  .join(" ");
