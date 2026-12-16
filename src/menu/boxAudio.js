// Time each sound from the user's action, including the impact on landing.
export function createBoxAudio() {
  if (!window.AudioContext) return null;
  let context;
  try {
    context = new AudioContext();
    const output = context.createGain();
    output.connect(context.destination);
    const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    function cue(start, duration, volume, frequency, end, type = 'noise') {
      const source = type === 'noise' ? context.createBufferSource() : context.createOscillator();
      const gain = context.createGain();
      let pitch;
      if (type === 'noise') {
        source.buffer = noise;
        const filter = context.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 0.7;
        pitch = filter.frequency;
        source.connect(filter).connect(gain);
      } else {
        source.type = type;
        pitch = source.frequency;
        source.connect(gain);
      }
      pitch.setValueAtTime(frequency, start);
      pitch.exponentialRampToValueAtTime(end, start + duration);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + duration * (type === 'noise' ? 0.18 : 0.025));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      gain.connect(output);
      source.start(start);
      source.stop(start + duration);
    }

    return {
      setDown() {
        const t = context.currentTime;
        cue(t + 0.46, 0.22, 0.24, 280, 95);
        cue(t + 0.49, 0.16, 0.11, 116, 54, 'sine');
      },
      liftLid() {
        const t = context.currentTime;
        cue(t, 0.48, 0.17, 460, 1220);
        cue(t + 0.23, 0.36, 0.08, 1140, 590);
        cue(t + 0.56, 0.27, 0.045, 820, 340);
      },
      takeManual() {
        const t = context.currentTime;
        cue(t, 0.32, 0.072, 1800, 4600);
        cue(t + 0.14, 0.31, 0.055, 3900, 1100);
        cue(t + 0.49, 0.15, 0.065, 720, 220);
      },
      takeTray(index) {
        const t = context.currentTime;
        cue(t, 0.14, 0.06, 950, 1900);
        cue(t + 0.36, 0.14, 0.14, 460, 165);
        cue(t + 0.37, 0.064, 0.075, 3400, 850);
        cue(t + 0.38, 0.073, 0.032, 1020 + (index % 3) * 215, 540, 'triangle');
      },
      mute(value) { output.gain.setTargetAtTime(value ? 0 : 1, context.currentTime, 0.01); },
      dispose() { context.close().catch(() => {}); },
    };
  } catch {
    context?.close().catch(() => {});
    return null;
  }
}
