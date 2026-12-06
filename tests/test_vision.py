"""Tests for the real queue-counting and siren-detection modules."""
import pytest

np = pytest.importorskip("numpy")

from vision.siren_detector import detect_siren, synth_horn, synth_noise, synth_siren  # noqa: E402


def test_siren_detected():
    r = detect_siren(synth_siren(), 16000)
    assert r["detected"] and r["confidence"] > 0.7 and 600 < r["freq_hz"] < 1500


def test_noise_horn_and_rumble_are_not_sirens():
    assert not detect_siren(synth_noise(), 16000)["detected"]
    assert not detect_siren(synth_horn(), 16000)["detected"]          # tonal but no sweep
    t = np.arange(48000) / 16000
    assert not detect_siren(0.8 * np.sin(2 * np.pi * 120 * t), 16000)["detected"]   # engine rumble, below the band


def test_short_clip_is_safe():
    assert detect_siren(np.zeros(100), 16000)["detected"] is False


def test_queue_counter_matches_ground_truth():
    pytest.importorskip("cv2")
    from vision.queue_counter import BackgroundQueueCounter, render_frame
    c = BackgroundQueueCounter()
    c.set_reference(render_frame(0))
    for q in range(0, 9):
        assert c.count(render_frame(q))[0] == q
