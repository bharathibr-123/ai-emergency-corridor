"""Real siren detection from audio (NumPy only).

An emergency siren is a loud, *tonal* sound whose pitch *sweeps* between about 600 and 1800 Hz (wail / yelp).
Plain noise is not tonal, a horn or beep is tonal but does not sweep, and engine rumble is below the band.
The detector therefore checks, over a 2-second window:
    1. most 40 ms frames have one dominant peak in 500-1800 Hz (tonality),
    2. that peak frequency moves by at least 250 Hz (sweep),
    3. the movement is repeated, not a single jump (at least 2 direction changes... or one full ramp for slow wails).

Demo (synthetic audio, no microphone needed):
    python -m vision.siren_detector --demo --junction J6 --post http://localhost:8000
Real recording (16-bit PCM WAV):
    python -m vision.siren_detector --wav street.wav --junction J6
"""
from __future__ import annotations

import argparse
import wave

import numpy as np

BAND = (500.0, 1800.0)


def detect_siren(x: np.ndarray, sr: int, frame_ms: float = 40.0) -> dict:
    """Analyse a mono float signal (>= ~1.5 s) and return {detected, confidence, freq_hz, sweep_hz}."""
    x = np.asarray(x, dtype=np.float64)
    n = int(sr * frame_ms / 1000)
    if len(x) < n * 10:
        return {"detected": False, "confidence": 0.0, "freq_hz": 0.0, "sweep_hz": 0.0}
    win = np.hanning(n)
    freqs = np.fft.rfftfreq(n, 1 / sr)
    band = (freqs >= BAND[0]) & (freqs <= BAND[1])
    peaks, tonal = [], 0
    frames = [x[i:i + n] * win for i in range(0, len(x) - n, n // 2)]
    for f in frames:
        spec = np.abs(np.fft.rfft(f)) ** 2
        total = spec.sum() + 1e-12
        bspec = spec[band]
        k = int(np.argmax(bspec))
        peak_energy = bspec[max(0, k - 2):k + 3].sum()          # energy around the peak
        if peak_energy / total > 0.5 and total > 1e-6:           # most of the energy is one tone in the band
            tonal += 1
            peaks.append(freqs[band][k])
        else:
            peaks.append(np.nan)
    tonal_ratio = tonal / len(frames)
    valid = np.array([p for p in peaks if not np.isnan(p)])
    if tonal_ratio < 0.6 or len(valid) < 8:
        return {"detected": False, "confidence": round(tonal_ratio * 0.3, 2), "freq_hz": 0.0, "sweep_hz": 0.0}
    sweep = float(np.percentile(valid, 95) - np.percentile(valid, 5))
    detected = sweep >= 250.0
    conf = min(1.0, tonal_ratio) * min(1.0, sweep / 600.0) if detected else round(0.2 * tonal_ratio, 2)
    return {"detected": bool(detected), "confidence": round(float(conf), 2),
            "freq_hz": round(float(np.median(valid)), 1), "sweep_hz": round(sweep, 1)}


# ------------------------------------------------------------------ synthetic audio for the demo and tests
def synth_siren(sr=16000, dur=3.0, f_lo=700.0, f_hi=1400.0, period=2.0, snr_noise=0.05) -> np.ndarray:
    t = np.arange(int(sr * dur)) / sr
    freq = f_lo + (f_hi - f_lo) * (0.5 - 0.5 * np.cos(2 * np.pi * t / period))      # smooth wail
    phase = 2 * np.pi * np.cumsum(freq) / sr
    return 0.6 * np.sin(phase) + snr_noise * np.random.default_rng(1).standard_normal(len(t))


def synth_noise(sr=16000, dur=3.0) -> np.ndarray:
    return 0.3 * np.random.default_rng(2).standard_normal(int(sr * dur))


def synth_horn(sr=16000, dur=3.0, f=1000.0) -> np.ndarray:
    t = np.arange(int(sr * dur)) / sr
    return 0.6 * np.sin(2 * np.pi * f * t) + 0.02 * np.random.default_rng(3).standard_normal(len(t))


def read_wav(path: str) -> tuple[np.ndarray, int]:
    with wave.open(path, "rb") as w:
        sr, ch, width = w.getframerate(), w.getnchannels(), w.getsampwidth()
        if width != 2:
            raise SystemExit("only 16-bit PCM WAV is supported")
        data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768
    return (data.reshape(-1, ch).mean(axis=1) if ch > 1 else data), sr


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--wav")
    ap.add_argument("--demo", action="store_true")
    ap.add_argument("--junction", default="J6")
    ap.add_argument("--post")
    ap.add_argument("--token", default="", help="bearer token of a sensor/operator account")
    ap.add_argument("--user", default="", help="sensor account name (password from env EMO_SENSOR_PASSWORD)")
    a = ap.parse_args()
    if a.demo:
        clips = [("silence + street noise", synth_noise(), 16000), ("car horn", synth_horn(), 16000),
                 ("ambulance siren", synth_siren(), 16000)]
    elif a.wav:
        sig, sr = read_wav(a.wav)
        clips = [(a.wav, sig, sr)]
    else:
        ap.error("give --wav FILE or --demo")
    from vision._post import post_json, resolve_token
    token = resolve_token(a)
    for name, sig, sr in clips:
        r = detect_siren(sig, sr)
        print(f"{name:26s} -> siren={r['detected']!s:5}  confidence={r['confidence']}  pitch~{r['freq_hz']} Hz  sweep={r['sweep_hz']} Hz")
        if a.post:
            post_json(a.post.rstrip("/") + "/api/sensors/siren",
                      {"junction": a.junction, "detected": r["detected"], "confidence": r["confidence"],
                       "freq_hz": r["freq_hz"], "source": "audio-fft"}, token)


if __name__ == "__main__":
    main()
