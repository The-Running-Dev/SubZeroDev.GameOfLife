/**
 * A look is drawn only once its pictures are in hand: a missing or damaged one would leave a board
 * with holes in it, and nothing would say why.
 */
const loaded = new Set<string>();
/** A picture that has not come by now is treated as one that will not. */
const PATIENCE = 15_000;

async function load(url: string): Promise<void> {
  const picture = new Image();
  picture.src = url;
  let timer: number | undefined;
  try {
    await Promise.race([
      picture.decode(),
      new Promise((_, reject) => (timer = window.setTimeout(() => reject(new Error(`${url} did not arrive`)), PATIENCE))),
    ]);
    loaded.add(url);
  } finally {
    clearTimeout(timer);
  }
}

/** Whether every one of these pictures can be shown. A failure is not remembered: asking again tries again. */
export async function loadArt(urls: readonly string[]): Promise<boolean> {
  try {
    await Promise.all(urls.filter((url) => !loaded.has(url)).map(load));
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}
