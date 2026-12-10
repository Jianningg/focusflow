"""Fetch the official local narration model and verify its release SHA256."""
from pathlib import Path
import hashlib,subprocess,tarfile
root=Path(__file__).resolve().parent.parent
folder=root/'.local/video-v2/voice-model';folder.mkdir(parents=True,exist_ok=True)
archive=folder/'model.tar.bz2'
url='https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-multi-lang-v1_1.tar.bz2'
expected='259c9c8bc906d6078e4e0570421885dabb68b539c2f970fcbb890a58eeaf3e9c'
if not archive.exists():subprocess.run(['curl','-fL','--retry','2','--max-time','240',url,'-o',str(archive)],check=True)
actual=hashlib.sha256(archive.read_bytes()).hexdigest()
if actual!=expected:raise RuntimeError('Model SHA256 does not match official release; do not use the archive')
with tarfile.open(archive) as data:data.extractall(folder,filter='data')
print('Official Kokoro v1.1-zh model verified and prepared')
