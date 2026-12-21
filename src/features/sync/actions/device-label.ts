// First match wins: Edge and Opera also say "Chrome", Chrome also says
// "Safari", and Android also says "Linux".
const BROWSERS: [RegExp, string][] = [
  [/Edg/, "Edge"],
  [/OPR/, "Opera"],
  [/Firefox|FxiOS/, "Firefox"],
  [/Chrome|CriOS/, "Chrome"],
  [/Safari/, "Safari"],
];
const PLATFORMS: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Mac OS X/, "Mac"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

// "Chrome on Mac". The server requires a label for each device; nothing shows
// it yet, so an approximate one is enough.
export function deviceLabel(userAgent = navigator.userAgent): string {
  const find = (list: [RegExp, string][], fallback: string) =>
    list.find(([pattern]) => pattern.test(userAgent))?.[1] ?? fallback;
  return `${find(BROWSERS, "Browser")} on ${find(PLATFORMS, "unknown device")}`;
}
