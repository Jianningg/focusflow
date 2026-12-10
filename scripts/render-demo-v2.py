"""Edit verified real UI footage into a narrated 1080p / 30s feature demo."""
from pathlib import Path
import json,subprocess,math,wave,array,random,shutil
ROOT=Path(__file__).resolve().parent.parent
WORK=ROOT/'.local/video-v2';WORK.mkdir(parents=True,exist_ok=True)
SCENES=json.loads((ROOT/'docs/demo-storyboard.json').read_text())
CAP=json.loads((WORK/'capture.json').read_text());RAW=CAP['raw'];EVENTS=CAP['events']
FONT='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc';BOLD='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
GREEN='0x143e38';PAPER='0xF5F6EF';ACCENT='0x80C5A0';MUTED='0x6D8275'

def run(args,log):
 with open(WORK/log,'w') as f:
  p=subprocess.run(args,stdout=f,stderr=subprocess.STDOUT)
 if p.returncode:raise RuntimeError(f'{log}: '+(WORK/log).read_text()[-2000:])

def label(text,x,y,size=30,color=GREEN,bold=False,name='text',alpha=None):
 p=WORK/f'{name}.txt';p.write_text(text)
 return f"drawtext=fontfile={BOLD if bold else FONT}:textfile='{p}':fontsize={size}:fontcolor={color}:x={x}:y={y}:line_spacing=18"+(f":alpha='{alpha}'" if alpha else '')

def crop_rect(scene):
 if scene=='ask':
  p=EVENTS['ask']['panel'];r=EVENTS['ask']['rect'];x=p['x']-10;y=min(max(0,r['y']-300),CAP['height']-520);w=p['width']+20;h=520
 elif scene=='answer':
  r=EVENTS['answer']['rect'];x=r['x']-18;y=r['y']-18;w=r['width']+36;h=r['height']+36
 elif scene=='click':
  r=EVENTS['click']['rect'];x=r['x']-45;y=r['y']-95;w=r['width']+90;h=r['height']+190
 elif scene=='seek':
  r=EVENTS['seek']['rect'];n=EVENTS['seek']['notice'];x=r['x']-12;y=r['y']-12;w=r['width']+24;h=n['y']+n['height']-y+16
 else:
  r=EVENTS['teacher']['rect'];x=r['x']-24;y=r['y']-24;w=r['width']+48;h=r['height']+48
 x=max(0,int(x)//2*2);y=max(0,int(y)//2*2);w=min(int(w)//2*2,CAP['width']-x);h=min(int(h)//2*2,CAP['height']-y)
 return x,y,w,h

for i,s in enumerate(SCENES):
 name=s['id'];d=s['duration'];dark=name in ['intro','outro'];bg=GREEN if dark else PAPER
 args=['ffmpeg','-y','-hide_banner','-filter_complex_threads','1','-f','lavfi','-i',f'color=c={bg}:s=1920x1080:r=30:d={d}']
 filters=[]
 if not dark:
  event=EVENTS[name];start=max(0,event['start']-.10);span=max(.4,event['end']-event['start']+.1)
  args+=['-ss',str(start),'-t',str(span),'-i',RAW]
  x,y,w,h=crop_rect(name);factor=(d-.05)/span
  filters.append(f'[1:v]setpts={factor}*(PTS-STARTPTS),crop={w}:{h}:{x}:{y},scale=1080:760:force_original_aspect_ratio=decrease:flags=lanczos,pad=1080:760:(ow-iw)/2:(oh-ih)/2:white,setsar=1,fps=30,tpad=stop_mode=clone:stop_duration={d},trim=duration={d}[shot]')
  frame_height=520 if name=='teacher' else 760
  frame_top=278 if name=='teacher' else 158
  if name=='teacher':
   filters[0]=filters[0].replace('scale=1080:760','scale=1080:520').replace('pad=1080:760','pad=1080:520')
  base=f'drawbox=x=742:y={frame_top+12}:w=1080:h={frame_height}:color=0x143e38@0.07:t=fill,drawbox=x=730:y={frame_top}:w=1080:h={frame_height}:color=white:t=fill' 
  filters.append(f'[0:v]{base}[canvas]');filters.append(f'[canvas][shot]overlay=730:{frame_top}:shortest=1[composite]')
  typography=[label('focusflow  /  AI',96,62,36,bold=True,name=name+'-brand'),label('實際操作｜課程原文檢索',1430,72,23,name=name+'-mode'),label(s['chapter'],96,248,25,MUTED,name=name+'-chapter'),label(s['title'],96,337,64,bold=True,name=name+'-title'),label(s['body'],96,574,29,MUTED,name=name+'-body'),label('01 提問  ─  02 看來源  ─  03 回影片',96,958,25,name=name+'-steps'),label('本機實作示範・人工逐字稿・合成旁白',96,1023,19,MUTED,name=name+'-foot')]
  typography+=['drawbox=x=96:y=920:w=520:h=4:color=0xDBE5D8:t=fill',f'drawbox=x=96:y=920:w={min(520,130*i)}:h=4:color=0x548C68:t=fill']
  if name=='click':typography.append(label('00:12',96,710,88,'0x4D8D66',bold=True,name='time-marker'))
  filters.append('[composite]'+','.join(typography)+',format=yuv420p,setsar=1,settb=1/30[out]')
 else:
  typography=[label('focusflow  /  AI',96,62,38,'0xE9F5E9',bold=True,name=name+'-brand'),label('本機實作示範・課程原文檢索',96,1020,22,'0xA4C8AF',name=name+'-foot')]
  if name=='intro':
   typography += [label('有疑問，',96,260,98,'0xF4F8EE',bold=True,name='intro-line1',alpha='min(1,t*3)'),label('直接回到課程。',96,390,98,'0xABD5B8',bold=True,name='intro-line2',alpha='min(1,max(0,(t-0.2)*3))'),label('提問、核對來源、接續理解。',100,588,36,'0xD8EADC',name='intro-sub')]
   for j,t in enumerate(['01  提出問題','02  核對來源','03  回到片段']):
    yy=255+j*160;typography += [f'drawbox=x=1270:y={yy}:w=550:h=115:color=0xFFFFFF@0.055:t=fill',label(t,1312,yy+35,36,'0xD8EADC',name='intro-card'+str(j))]
  else:
   typography += [label(s['title'],'(w-tw)/2',337,84,'0xEFF7E9',bold=True,name='outro-title'),label(s['body'],'(w-tw)/2',485,36,'0xB5DCC0',name='outro-sub'),label('FocusFlow AI','(w-tw)/2',670,44,'0xE7F5DF',bold=True,name='outro-brand'), 'drawbox=x=810:y=782:w=300:h=4:color=0x8CC7A1:t=fill']
  filters.append('[0:v]'+','.join(typography)+',format=yuv420p,setsar=1,settb=1/30[out]')
 args+=['-filter_complex',';'.join(filters),'-map','[out]','-an','-t',str(d),'-c:v','libx264','-preset','fast','-threads','2','-crf','18','-pix_fmt','yuv420p',str(WORK/f'{name}.mp4')]
 print('Rendering',name,flush=True);run(args,name+'-render.log')

# Fixed 250ms crossfades: 31.5 seconds of scenes -> exactly 30 seconds.
args=['ffmpeg','-y','-hide_banner','-filter_complex_threads','1']
for s in SCENES:args+=['-i',str(WORK/(s['id']+'.mp4'))]
filters=[];label_in='0:v';elapsed=SCENES[0]['duration']
for i in range(1,len(SCENES)):
 offset=elapsed-.25;label_out=f'x{i}';filters.append(f'[{label_in}][{i}:v]xfade=transition=fade:duration=0.25:offset={offset}[{label_out}]');label_in=label_out;elapsed+=SCENES[i]['duration']-.25
args+=['-filter_complex',';'.join(filters),'-map',f'[{label_in}]','-t','30','-c:v','libx264','-threads','2','-preset','fast','-crf','18','-pix_fmt','yuv420p',str(WORK/'picture.mp4')]
print('Editing scenes',flush=True);run(args,'edit.log')

# Build a quiet original music bed, with gentle cues at each chapter.
sr=48000;music=array.array('h');melody=[440,523.251,659.255,587.33,523.251,440,391.995,440];chords=[(130.81,164.81,196),(110,130.81,164.81),(87.31,110,130.81),(98,123.47,146.83),(130.81,164.81,196)];cues=[2.75,8.5,15.25,17.75,23.25,27]
random.seed(1)
for n in range(sr*30):
 t=n/sr;chord=chords[min(4,int(t/6))];pad=sum(math.sin(2*math.pi*f*t) for f in chord)*.010
 age=t%1.2;note=melody[int(t/1.2)%len(melody)];tone=(math.sin(2*math.pi*note*t)+.2*math.sin(4*math.pi*note*t))*math.exp(-age*5)*.025
 tick=sum(.015*math.sin(2*math.pi*990*(t-c))*math.exp(-(t-c)*80) for c in cues if 0<=t-c<.1)
 envelope=min(1,t/.5,(30-t)/1.2);v=(pad+tone+tick)*envelope;music.append(int(max(-1,min(1,v))*32767))
with wave.open(str(WORK/'music.wav'),'wb') as f:f.setnchannels(1);f.setsampwidth(2);f.setframerate(sr);f.writeframes(music.tobytes())

# Voice-over remains above the music; each sentence is aligned to its scene.
args=['ffmpeg','-y','-hide_banner','-i',str(WORK/'picture.mp4'),'-i',str(WORK/'music.wav')]
for s in SCENES:args+=['-i',str(WORK/'voice'/(s['id']+'.wav'))]
filters=[];start=0;voice_labels=[];subtitle_lines=[]
for i,s in enumerate(SCENES):
 voice=str(WORK/'voice'/(s['id']+'.wav'));probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','json',voice]));voice_duration=float(probe['format']['duration']);available=s['duration']-.28
 tempo=max(1,voice_duration/available)
 if tempo>1.3:raise RuntimeError(f"Narration for {s['id']} too long: {voice_duration:.2f}s, rewrite it")
 delay=round((start+.08)*1000);tag=f'voice{i}';voice_labels.append(f'[{tag}]');filters.append(f'[{i+2}:a]atempo={tempo:.6f},loudnorm=I=-17:TP=-2:LRA=7,afade=t=in:d=0.04,afade=t=out:st={max(.1,voice_duration/tempo-.08)}:d=0.08,adelay={delay}|{delay},apad,atrim=duration=30[{tag}]')
 subtitle_lines.append({'start':round(start+.08,3),'end':round(min(30,start+.08+voice_duration/tempo),3),'text':s['narration']});start+=s['duration']-.25
filters.append(''.join(voice_labels)+f'amix=inputs={len(SCENES)}:normalize=0[narrator]')
filters.append('[1:a]volume=0.45[bed]');filters.append('[narrator][bed]amix=inputs=2:normalize=0,alimiter=limit=0.89,atrim=duration=30[audio]')
# Narration also ships as selectable subtitles, with large on-screen captions carrying the key actions.
def stamp(t):
 ms=round(t*1000);return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}'
srt=ROOT/'artifacts/focusflow-demo-v2.zh-TW.srt';srt.write_text('\n\n'.join(f"{i+1}\n{stamp(x['start'])} --> {stamp(x['end'])}\n{x['text']}" for i,x in enumerate(subtitle_lines))+'\n')
ass=WORK/'narration.ass'
def ass_time(t):
 cs=round(t*100);return f'{cs//360000:01}:{cs//6000%60:02}:{cs//100%60:02}.{cs%100:02}'
header='[Script Info]\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 2\n\n[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\nStyle: Narration,Noto Sans CJK TC,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,2,100,100,25,1\n\n[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n'
ass.write_text(header+'\n'.join(f"Dialogue: 0,{ass_time(x['start'])},{ass_time(x['end'])},Narration,,0,0,0,,{{\\fad(60,80)}}{x['text']}" for x in subtitle_lines))
args+=['-filter_complex',';'.join(filters),'-map','0:v','-map','[audio]','-vf',f"drawbox=x=0:y=990:w=1920:h=90:color=0x123B34@0.98:t=fill,ass='{ass}'",'-c:v','libx264','-preset','fast','-threads','2','-crf','18','-c:a','aac','-b:a','192k','-ar','48000','-ac','2','-t','30','-movflags','+faststart','-metadata','title=FocusFlow AI — 30秒特色示範','-metadata','comment=Actual UI recording; extractive retrieval; synthetic Mandarin narration; original generated music.',str(ROOT/'artifacts/focusflow-demo-v2.mp4')]
print('Mixing Mandarin narration and music',flush=True);run(args,'mix.log')
shutil.copyfile(ROOT/'artifacts/focusflow-demo-v2.mp4',ROOT/'artifacts/focusflow-demo.mp4')
(ROOT/'artifacts/video-v2-evidence.json').write_text(json.dumps({'capture':'Actual authenticated browser operations, fresh conversation','syntheticNarration':True,'voiceModel':'Kokoro v1.1-zh int8 / zf_001','modelSha256':'259c9c8bc906d6078e4e0570421885dabb68b539c2f970fcbb890a58eeaf3e9c','resolution':'1920x1080','duration':30,'music':'Original synthesized instrumental bed','disclosure':'Local extractive course retrieval, manual transcript; no generated answer claimed','narration':subtitle_lines,'pageErrors':CAP['errors']},ensure_ascii=False,indent=2))
print('Finished artifacts/focusflow-demo-v2.mp4',flush=True)
