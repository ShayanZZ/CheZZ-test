"""Synthesises the CheZZ sound sets (original, CC0) and encodes them as MP3.

    python3 tools/sounds/generate.py            writes apps/web/src/audio/files/<set>/<event>.mp3 (needs numpy, scipy and ffmpeg)

Three sets, all "a wooden piece set down on a board", from crisp to soft, so the owner can choose by ear:

- clack  (default): hard wood on hard wood. A bright 2 ms contact click, then short, high wooden resonances (about 0.9 to 2.8 kHz,
                    damped in 6 to 14 ms) over a faint board thump. Dry, no room. This is the character of the move sound in
                    most chess apps and the one phone speakers reproduce best.
- wood:             warmer: the same parts with the resonances lower (about 0.5 to 2.2 kHz), a longer body and a little room.
- felt:             a soft landing: the click is filtered away and the body sits low (about 0.25 to 1.2 kHz), like pieces on a cloth.

Each set has two sounds for a plain move, like chess.com: one for the player's own moves and a slightly higher, lighter one for the
opponent's. Every sound is one fixed recording (no random variants, no pitch jitter). Nothing is derived from any recording and the
output is deterministic (fixed seed). Files are `<set>/<event>.mp3`: to use your own recordings, replace them under the same names.
"""
import subprocess
import wave
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from scipy.signal import butter, lfilter

RATE = 44100
ROOT = Path(__file__).resolve().parents[2] / "apps" / "web" / "src" / "audio" / "files"
rng = np.random.default_rng(20261126)


def t_axis(seconds: float) -> np.ndarray:
    return np.arange(int(RATE * seconds)) / RATE


def band_noise(seconds: float, low: float, high: float, tau: float) -> np.ndarray:
    t = t_axis(seconds)
    b, a = butter(2, [low / (RATE / 2), min(high, RATE / 2 - 1) / (RATE / 2)], btype="band")
    x = lfilter(b, a, rng.standard_normal(len(t)))
    x /= np.max(np.abs(x)) or 1
    return x * np.exp(-t / tau)


def mode(freq: float, tau: float, seconds: float, amp: float, phase: float = 0.0) -> np.ndarray:
    t = t_axis(seconds)
    # A hard strike excites a mode with a tiny downward pitch glide as the amplitude dies away.
    glide = 1.0 - 0.012 * (1.0 - np.exp(-t / (tau * 0.8)))
    return amp * np.sin(2 * np.pi * freq * glide * t + phase) * np.exp(-t / tau)


def resonance(freq: float, tau: float, seconds: float, amp: float, bw: float) -> np.ndarray:
    """A damped wooden resonance: noise through a band around `freq`, so it is a dull \"tok\", not a ringing \"ting\".

    A pure sine that rings for ten milliseconds is what glass and ceramic sound like. Wood has no single pitch: the strike
    excites a band of neighbouring partials that cancel each other within a few milliseconds.
    """
    return amp * band_noise(seconds, freq * (1 - bw / 2), freq * (1 + bw / 2), tau)


def place(base: np.ndarray, part: np.ndarray, at: float, gain: float = 1.0) -> None:
    start = int(at * RATE)
    end = min(len(base), start + len(part))
    if start < end:
        base[start:end] += gain * part[: end - start]


def room(signal: np.ndarray) -> np.ndarray:
    """A few early reflections of a small room, quiet enough to add air without a tail."""
    out = signal.copy()
    for delay, gain in [(0.0071, 0.16), (0.0139, 0.10), (0.0237, 0.06), (0.0413, 0.03)]:
        place(out, signal, delay, gain)
    return out


def soften(signal: np.ndarray, cutoff: float) -> np.ndarray:
    b, a = butter(2, min(cutoff, RATE / 2 - 100) / (RATE / 2))
    return lfilter(b, a, signal)


def attack(signal: np.ndarray, seconds: float = 0.002) -> np.ndarray:
    n = max(1, int(RATE * seconds))
    out = signal.copy()
    out[:n] *= np.linspace(0, 1, n)
    return out


@dataclass(frozen=True)
class Voice:
    """The sound of one kind of wood and board."""

    click: tuple[float, float, float, float]  # band low, band high, decay (s), level of the contact click
    thump: tuple[float, float, float]  # board resonance: frequency, decay (s), level
    modes: tuple[tuple[float, float, float, float], ...]  # frequency, decay (s), level, (unused)
    bw: float  # relative bandwidth of each resonance (0.3 = a dull knock; wider = softer)
    cutoff: float
    room: float  # level of the early reflections
    peak: float


VOICES = {
    "clack": Voice(
        click=(900, 5200, 0.0015, 0.70),
        thump=(190, 0.022, 0.42),
        modes=((640, 0.016, 1.00, 0.0), (1010, 0.012, 0.80, 0.0), (1560, 0.008, 0.50, 0.0), (2300, 0.005, 0.26, 0.0)),
        bw=0.32,
        cutoff=6200,
        room=0.15,
        peak=0.46,
    ),
    "wood": Voice(
        click=(700, 3800, 0.0022, 0.45),
        thump=(160, 0.034, 0.40),
        modes=((430, 0.026, 1.00, 0.0), (720, 0.020, 0.75, 0.0), (1180, 0.012, 0.45, 0.0), (1750, 0.008, 0.22, 0.0)),
        bw=0.40,
        cutoff=4600,
        room=0.5,
        peak=0.40,
    ),
    "felt": Voice(
        click=(400, 1500, 0.003, 0.16),
        thump=(130, 0.045, 0.48),
        modes=((260, 0.040, 1.00, 0.0), (470, 0.026, 0.55, 0.0), (800, 0.016, 0.25, 0.0)),
        bw=0.60,
        cutoff=2800,
        room=0.5,
        peak=0.36,
    ),
}


def knock(voice: Voice, weight: float = 1.0, pitch: float = 1.0, seconds: float = 0.26) -> np.ndarray:
    """One wooden piece set down. `weight` scales the body, `pitch` shifts every resonance."""
    out = np.zeros(int(RATE * seconds))
    low, high, tau, level = voice.click
    place(out, attack(band_noise(0.02, low, high, tau), 0.0003), 0.0, level)
    freq, tau, level = voice.thump
    place(out, attack(mode(freq * pitch, tau, seconds, level * weight), 0.001), 0.0)
    for freq, tau, amp, _ in voice.modes:
        place(out, attack(resonance(freq * pitch, tau, seconds, amp * weight, voice.bw), 0.0006), 0.0)
    return out


def bell(freq: float, seconds: float, tau: float, amp: float = 1.0) -> np.ndarray:
    """A soft, round tone: a sine with a slow-ish attack and one quiet overtone, no bright partials."""
    return attack(mode(freq, tau, seconds, amp) + mode(freq * 2.0, tau * 0.5, seconds, amp * 0.12), 0.008)


def room(signal: np.ndarray, amount: float) -> np.ndarray:
    """A few early reflections of a small room, quiet enough to add air without a tail."""
    out = signal.copy()
    if amount <= 0:
        return out
    for delay, gain in [(0.0071, 0.16), (0.0139, 0.10), (0.0237, 0.06), (0.0413, 0.03)]:
        place(out, signal, delay, gain * amount)
    return out


def finish(voice: Voice, signal: np.ndarray, peak: float) -> np.ndarray:
    signal = soften(room(signal, voice.room), voice.cutoff)
    fade = int(RATE * 0.02)
    signal = signal.copy()
    signal[-fade:] *= np.linspace(1, 0, fade)
    signal -= np.mean(signal)
    return signal / (np.max(np.abs(signal)) or 1) * peak * (voice.peak / 0.40)


def silence(seconds: float) -> np.ndarray:
    return np.zeros(int(RATE * seconds))


def build(voice: Voice) -> dict[str, np.ndarray]:
    k = lambda **kw: knock(voice, **kw)  # noqa: E731

    move = finish(voice, k(weight=1.0, pitch=1.0, seconds=0.24), 0.32)
    # The same character, a little higher and lighter, so the two sides can be told apart without any attention.
    opponent = finish(voice, k(weight=0.9, pitch=1.14, seconds=0.24), 0.30)

    # A capture is one firmer, deeper strike (the moving piece lands on another piece), followed by a very quiet,
    # low tick of the captured piece being lifted away. No second loud click: that read as a clatter.
    s = silence(0.36)
    place(s, k(weight=1.35, pitch=0.82, seconds=0.3), 0.0)
    place(s, k(weight=0.35, pitch=0.9, seconds=0.12), 0.13, 0.35)
    capture = finish(voice, s, 0.42)

    s = silence(0.45)
    place(s, k(weight=1.0, pitch=0.93), 0.0)
    place(s, k(weight=0.9, pitch=1.06), 0.15, 0.85)
    castle = finish(voice, s, 0.34)

    s = silence(0.55)
    place(s, k(weight=1.1, pitch=0.95, seconds=0.3), 0.0)
    place(s, bell(659, 0.45, 0.09, 0.30), 0.05)
    check = finish(voice, s, 0.38)

    s = silence(0.7)
    place(s, k(weight=1.0), 0.0)
    place(s, bell(523, 0.5, 0.11, 0.32), 0.1)
    place(s, bell(784, 0.55, 0.14, 0.32), 0.23)
    promote = finish(voice, s, 0.36)

    # Game start: two pieces set on the board, one after the other (low, then a little higher). Wood only, no tone.
    s = silence(0.5)
    place(s, k(weight=0.9, pitch=0.86, seconds=0.2), 0.0, 0.85)
    place(s, k(weight=0.95, pitch=1.02, seconds=0.2), 0.17, 0.95)
    start = finish(voice, s, 0.34)

    s = silence(1.4)
    place(s, k(weight=1.0, pitch=0.9), 0.0, 0.7)
    for i, f in enumerate([523, 440, 349]):
        place(s, bell(f, 0.9, 0.22, 0.4), 0.1 + i * 0.24)
    end = finish(voice, s, 0.36)

    s = silence(0.2)
    place(s, attack(mode(110, 0.045, 0.2, 1.0), 0.004), 0.0)
    place(s, attack(mode(190, 0.025, 0.2, 0.3), 0.004), 0.0)
    illegal = finish(voice, s, 0.22)

    return {
        "move": move,
        "move-opponent": opponent,
        "capture": capture,
        "castle": castle,
        "check": check,
        "promote": promote,
        "start": start,
        "end": end,
        "illegal": illegal,
    }


def write(directory: Path, name: str, signal: np.ndarray) -> None:
    wav = directory / f"{name}.wav"
    with wave.open(str(wav), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes((np.clip(signal, -1, 1) * 32767).astype("<i2").tobytes())
    mp3 = directory / f"{name}.mp3"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", str(mp3)], check=True)
    wav.unlink()


def main() -> None:
    for old in ROOT.glob("*.mp3"):  # the flat files of earlier versions
        old.unlink()
    for set_id, voice in VOICES.items():
        directory = ROOT / set_id
        directory.mkdir(parents=True, exist_ok=True)
        for name, signal in build(voice).items():
            write(directory, name, signal)
        total = sum(f.stat().st_size for f in directory.glob("*.mp3"))
        print(f"{set_id}: 9 files, {total} bytes")


if __name__ == "__main__":
    main()
