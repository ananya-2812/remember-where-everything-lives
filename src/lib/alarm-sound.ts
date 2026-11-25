export type AlarmPlayer = { stop: () => void };

/** A gentle repeating two-tone alarm. Call again from a tap if the browser blocks autoplay. */
export async function startAlarmSound(): Promise<AlarmPlayer> {
  const scope = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Context = scope.AudioContext ?? scope.webkitAudioContext;
  if (!Context) throw new Error("Sound is not supported in this browser");
  const context = new Context();
  await context.resume();
  if (context.state !== "running") {
    await context.close();
    throw new Error("Tap Play sound to allow the alarm");
  }

  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  gain.gain.setValueAtTime(0, context.currentTime);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  let high = false;
  const beep = () => {
    const now = context.currentTime;
    high = !high;
    oscillator.frequency.setValueAtTime(high ? 880 : 660, now);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.04);
    gain.gain.setValueAtTime(0.22, now + 0.35);
    gain.gain.linearRampToValueAtTime(0, now + 0.55);
  };
  beep();
  const timer = window.setInterval(beep, 900);
  let stopped = false;
  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      window.clearInterval(timer);
      try { oscillator.stop(); } catch { /* already stopped */ }
      void context.close();
    },
  };
}
