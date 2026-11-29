/**
 * A short two-note chime, generated in the browser so there is no sound file
 * to ship. Browsers only allow sound after the admin has clicked somewhere on
 * the page; until then it stays silent.
 */
let context: AudioContext | null = null;

export function unlockChime(): void {
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
}

export function playChime(urgent = false): void {
  if (!context || context.state !== "running") return;
  const notes = urgent ? [880, 660, 880] : [660, 990];
  notes.forEach((frequency, index) => {
    const start = context!.currentTime + index * 0.18;
    const oscillator = context!.createOscillator();
    const gain = context!.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.4);
    oscillator.connect(gain).connect(context!.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.42);
  });
}
