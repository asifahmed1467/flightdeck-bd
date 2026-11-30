/** A soft synthesised cabin hum (no audio files). Call only from a user tap. */
export function startHum(kind: 'turboprop' | 'jet'): () => void {
  const audio = new AudioContext();
  const master = audio.createGain();
  master.gain.setValueAtTime(0, audio.currentTime);
  master.gain.linearRampToValueAtTime(0.12, audio.currentTime + 1);
  master.connect(audio.destination);

  // Brown noise: the rush of air.
  const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i += 1) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  const noise = audio.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const lowpass = audio.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = kind === 'jet' ? 520 : 260;
  noise.connect(lowpass).connect(master);
  noise.start();

  // Two close tones beat against each other like paired propellers.
  const tones = kind === 'jet' ? [118] : [84, 87];
  for (const frequency of tones) {
    const tone = audio.createOscillator();
    const level = audio.createGain();
    tone.type = 'triangle';
    tone.frequency.value = frequency;
    level.gain.value = kind === 'jet' ? 0.08 : 0.25;
    tone.connect(level).connect(master);
    tone.start();
  }
  void audio.resume();

  return () => {
    void audio.close();
  };
}
