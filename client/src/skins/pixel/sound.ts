/** The design's short square-wave tick. */
let context: AudioContext | undefined;

export function click(place = false): void {
  try {
    context ??= new AudioContext();
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.type = "square";
    tone.frequency.value = place ? 662 : 480;
    gain.gain.setValueAtTime(0.034, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.085);
    tone.connect(gain);
    gain.connect(context.destination);
    tone.start();
    tone.stop(context.currentTime + 0.09);
  } catch {
    // Sound is decoration: a machine without it plays the same game.
  }
}
