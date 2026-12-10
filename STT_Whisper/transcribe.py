#!/usr/bin/env python3
"""Real Faster-Whisper adapter. Writes one JSON result; diagnostics go to stderr."""
import argparse
import json
import math
import subprocess
import sys


def normalize_segments(segments, duration):
    if not math.isfinite(duration) or duration <= 0 or duration > 86400:
        raise ValueError("影片時長無效或超過 24 小時")
    result = []
    for item in segments:
        start, end, text = float(item.start), float(item.end), item.text.strip()
        if not text:
            continue
        if not math.isfinite(start) or not math.isfinite(end) or start < 0 or end <= start:
            raise ValueError("辨識時間戳無效")
        end = min(end, duration)
        if start < end:
            result.append({"start": start, "end": end, "text": text})
    if not result:
        raise ValueError("影片沒有可辨識的語音，不能標示完成")
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--model", default="small")
    args = parser.parse_args()
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        raise RuntimeError("未安裝 faster-whisper，請安裝 STT_Whisper/requirements.txt") from None
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", args.input], check=True, capture_output=True, text=True, timeout=30)
    duration = float(json.loads(probe.stdout)["format"]["duration"])
    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    segments, _ = model.transcribe(args.input, beam_size=5, vad_filter=True)
    print(json.dumps({"duration": duration, "segments": normalize_segments(segments, duration)}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
