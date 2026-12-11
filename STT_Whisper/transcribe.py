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


def merge_segments(segments, max_chars=220, max_sentences=6, max_seconds=45):
    """Join consecutive Whisper sentences; start a new segment when adding the
    next sentence would exceed any limit. A single sentence is never split."""
    merged, current, count = [], None, 0
    for item in segments:
        if current is not None:
            joiner = " " if current["text"][-1:].isascii() and item["text"][:1].isascii() else ""
            text = current["text"] + joiner + item["text"]
            if len(text) <= max_chars and count < max_sentences and item["end"] - current["start"] <= max_seconds:
                current = {"start": current["start"], "end": item["end"], "text": text}
                count += 1
                continue
            merged.append(current)
        current, count = dict(item), 1
    if current is not None:
        merged.append(current)
    return merged


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--model", default="small")
    parser.add_argument("--language", default=None, help="例如 zh；省略則自動偵測")
    parser.add_argument("--beam-size", type=int, default=5)
    parser.add_argument("--max-chars", type=int, default=220)
    parser.add_argument("--max-sentences", type=int, default=6)
    parser.add_argument("--max-seconds", type=float, default=45)
    args = parser.parse_args()
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        raise RuntimeError("未安裝 faster-whisper，請安裝 STT_Whisper/requirements.txt") from None
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", args.input], check=True, capture_output=True, text=True, timeout=30)
    duration = float(json.loads(probe.stdout)["format"]["duration"])
    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    segments, _ = model.transcribe(args.input, beam_size=args.beam_size, vad_filter=True, language=args.language)
    merged = merge_segments(normalize_segments(segments, duration), args.max_chars, args.max_sentences, args.max_seconds)
    print(json.dumps({"duration": duration, "segments": merged}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
