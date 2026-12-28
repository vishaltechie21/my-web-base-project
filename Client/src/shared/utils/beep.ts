let context: AudioContext | null = null

/** The sound of a till: high and short when it worked, low and long when it did not. */
export function beep(worked: boolean) {
  try {
    context ??= new AudioContext()
    const tone = context.createOscillator()
    const volume = context.createGain()
    tone.type = worked ? 'sine' : 'square'
    tone.frequency.value = worked ? 1400 : 220
    volume.gain.value = worked ? 0.15 : 0.08
    tone.connect(volume).connect(context.destination)
    tone.start()
    tone.stop(context.currentTime + (worked ? 0.08 : 0.3))
  } catch {
    // No sound on this device; the screen says the same thing.
  }
}
