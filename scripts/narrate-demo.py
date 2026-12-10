"""Generate Mandarin narration with verified local Kokoro v1.1-zh (no API key)."""
import json,os,sys,time
from pathlib import Path
root=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(root/'.local/voice-tools'))
import sherpa_onnx
import soundfile as sf
from opencc import OpenCC
model=root/'.local/video-v2/voice-model/kokoro-int8-multi-lang-v1_1'
out=root/'.local/video-v2/voice';out.mkdir(parents=True,exist_ok=True)
config=sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=str(model/'model.int8.onnx'),voices=str(model/'voices.bin'),tokens=str(model/'tokens.txt'),lexicon=str(model/'lexicon-us-en.txt')+','+str(model/'lexicon-zh.txt'),data_dir=str(model/'espeak-ng-data'),dict_dir=str(model/'dict'),lang='zh'),num_threads=2,debug=False),rule_fsts=','.join(str(model/x) for x in ['phone-zh.fst','date-zh.fst','number-zh.fst']),max_num_sentences=2)
assert config.validate(),'Invalid voice model configuration'
tts=sherpa_onnx.OfflineTts(config)
cc=OpenCC('t2s');results=[]
for scene in json.loads((root/'docs/demo-storyboard.json').read_text()):
 t=time.monotonic();audio=tts.generate(cc.convert(scene['narration']),sid=3,speed=1.06)
 assert audio.sample_rate>0 and len(audio.samples)>0
 sf.write(out/f"{scene['id']}.wav",audio.samples,audio.sample_rate)
 duration=len(audio.samples)/audio.sample_rate
 results.append({'scene':scene['id'],'seconds':round(duration,3),'narration':scene['narration'],'speaker':'zf_001','synthetic':True})
 print(scene['id'],round(duration,2),'seconds; generated in',round(time.monotonic()-t,2),flush=True)
(out/'manifest.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
