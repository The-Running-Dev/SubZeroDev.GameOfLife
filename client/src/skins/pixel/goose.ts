/**
 * The goose: decoration beside the week's clock, a stand-in drawn in code until `goose.png` exists.
 * To swap it, return an `<image>` of the same size from here; to move it, change the place each
 * board passes. It covers no building or control and says nothing.
 */
const pixels = [
  "......kkkk......",
  ".....kwwwwk.....",
  ".....kwkwwk.....",
  ".....kwwwwooook.",
  ".....kwwwkoooOk.",
  ".....kwwwk......",
  ".....kwwwk......",
  "..k..kwwwk......",
  "..kkkkwwwwkk....",
  ".kwwwwwwwwwwk...",
  ".kwwwssssswwwk..",
  "..kwwwssssswwk..",
  "..kwwwwssswwwk..",
  "...kkwwwwwwwk...",
  ".....kkkkkkk....",
  "......ok..ok....",
  "......ok..ok....",
  ".....oook.oook..",
];
const palette: Record<string, string> = { k: "#1b1830", w: "#fff8e6", s: "#b5c6e8", o: "#ffa629", O: "#c9671a" };

/** `x` and `y` are where its feet stand, in the board's stage. */
export function goose(x: number, y: number, unit = 4.5): string {
  const cells = pixels.flatMap((row, j) => [...row].map((ch, i) => (palette[ch] ? `<path fill="${palette[ch]}" d="M${i} ${j}h1.02v1.02h-1.02z"/>` : "")));
  return `<g id="goose" shape-rendering="crispEdges"><ellipse cx="${x}" cy="${y}" rx="${7 * unit}" ry="${1.4 * unit}" fill="#10121f" opacity=".35"/>` +
    `<g transform="translate(${x - 8 * unit} ${y - pixels.length * unit}) scale(${unit})">${cells.join("")}</g></g>`;
}
