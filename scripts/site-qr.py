"""Generate the public classroom entry QR and verify its decoded URL.

Install scripts/qr-requirements.txt in an isolated tools directory first.
No credentials are included in these files.
"""
import json
from pathlib import Path

import qrcode
from qrcode.image.svg import SvgPathImage
from PIL import Image
import zxingcpp

URL = "https://focusflow-uil8.onrender.com/"
output = Path(__file__).resolve().parents[1] / "artifacts"
output.mkdir(exist_ok=True)
qr = qrcode.QRCode(
    error_correction=qrcode.constants.ERROR_CORRECT_Q,
    box_size=20,
    border=4,
)
qr.add_data(URL)
qr.make(fit=True)
png = output / "focusflow-qr.png"
svg = output / "focusflow-qr.svg"
qr.make_image(fill_color="black", back_color="white").save(png)
qr.make_image(image_factory=SvgPathImage).save(svg)
with Image.open(png) as image:
    decoded = zxingcpp.read_barcode(image.convert("RGB"))
    if decoded is None or decoded.text != URL:
        raise RuntimeError("Generated QR did not decode to the exact public homepage URL")
    dimensions = list(image.size)
(output / "qr-evidence.json").write_text(
    json.dumps({
        "url": URL,
        "decodedUrl": decoded.text,
        "pngSize": dimensions,
        "verified": "local barcode decode only; website HTTP checks are separate",
    }, ensure_ascii=False, indent=2) + "\n",
    encoding="utf-8",
)
print(f"QR decode verified: {decoded.text}; PNG {dimensions[0]}x{dimensions[1]}")
