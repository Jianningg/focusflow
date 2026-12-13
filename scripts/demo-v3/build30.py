"""Cut the same raw.mp4 into a 30-second version: subtitles + light sounds, no narration.
Run after run.sh (needs raw.mp4, events.json, click.wav, chime.wav in .local/demo-v3)."""
import json,subprocess
from PIL import Image,ImageDraw,ImageFont
E=json.load(open('events.json'))
F='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc';R='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
sc={e['id']:e['t'] for e in E if e['type']=='scene'}
done=[e['t'] for e in E if e['type']=='done'][0]
TITLE,TRANS,OUTRO=2.2,1.0,2.6
# Kept pieces of raw.mp4: (raw_start, raw_end, speed). None = "學生畫面" card.
P=[(sc['t2']+0.5,sc['t4']-3.3,2.9),        # 0 teacher fills title + URL, presses 開始處理
   (sc['t4']-3.3,done-0.8,10.0),           # 1 processing, fast-forward
   (done-0.8,done+3.6,2.0),                # 2 "已完成"
   None,                                   # 3 card
   (sc['s2']+1.8,sc['s3']-2.8,2.8),        # 4 pick Gemini mode, banner
   (sc['s3']+0.3,sc['s4']-0.2,2.6),        # 5 type question, send
   (sc['s4']-0.2,sc['s5'],4.0),            # 6 waiting
   (sc['s5'],sc['s6']-0.5,1.9),            # 7 answer with [1][2][3]
   (sc['s6']-0.5,sc['s7']+3.8,1.35)]       # 8 click [1] -> player jumps
# Subtitles: (first part, last part, text)
SUB=[(0,0,'老師貼上 YouTube 網址，按「開始處理」'),(1,1,'Gemini 自動產生有時間點的逐字稿（已加速）'),(2,2,'處理完成'),
     (4,4,'學生選擇「生成式 AI」回答模式'),(5,6,'直接打出疑問'),(7,7,'回答用 [1] [2] [3] 標出處'),(8,8,'點 [1]，影片跳到老師講這段的地方')]
def card(name,lines):
    im=Image.new('RGB',(1920,1080),(250,250,250));d=ImageDraw.Draw(im)
    y=540-sum(l[1]*1.5 for l in lines)/2
    for text,size,font,color in lines:
        f=ImageFont.truetype(font,size);w=d.textlength(text,font=f);d.text(((1920-w)/2,y),text,font=f,fill=color);y+=size*1.5
    im.save(name)
note=('示範畫面：本機示範環境，教材影片與 AI 回答為模擬資料',30,R,(130,130,140))
card('title30.png',[('FocusFlow AI',96,F,(20,20,24)),('有疑問，直接回到課程找答案',54,R,(60,60,70)),('',30,R,(0,0,0)),note])
card('trans30.png',[('學生畫面',64,F,(20,20,24))])
card('outro30.png',[('提問・核對來源・回到影片',72,F,(20,20,24)),('FocusFlow AI',48,R,(90,90,100)),('',30,R,(0,0,0)),note])
seg=[];o=TITLE
for p in P:
    if p is None: seg.append((None,None,None,o,o+TRANS));o+=TRANS;continue
    a,b,s=p;seg.append((a,b,s,o,o+(b-a)/s));o+=(b-a)/s
total=o+OUTRO
def m(t):
    for a,b,s,oo,_ in seg:
        if a is not None and a<=t<b: return oo+(t-a)/s
def ts(x):return f'0:{int(x//60):02d}:{x%60:05.2f}'
ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1920','PlayResY: 1080','','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Sub,Noto Sans CJK TC,54,&H00FFFFFF,&H00FFFFFF,&H50101014,&H50101014,1,0,0,0,100,100,1,0,3,18,0,2,80,80,70,1',
'Style: Badge,Noto Sans CJK TC,26,&H00FFFFFF,&H00FFFFFF,&H70303038,&H70303038,0,0,0,0,100,100,0,0,3,10,0,8,40,40,24,1',
'','[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']
for i,j,t in SUB: ass.append(f'Dialogue: 0,{ts(seg[i][3]+0.05)},{ts(seg[j][4]-0.05)},Sub,,0,0,0,,{{\\fad(120,120)}}{t}')
ass.append(f'Dialogue: 0,{ts(TITLE)},{ts(total-OUTRO)},Badge,,0,0,0,,示範環境・模擬資料')
open('subs30.ass','w').write('\n'.join(ass))
inp=['-loop','1','-t',str(TITLE),'-i','title30.png','-loop','1','-t',str(TRANS),'-i','trans30.png','-loop','1','-t',str(OUTRO),'-i','outro30.png','-i','raw.mp4','-i','click.wav','-i','chime.wav']
fc=[f'[0]fps=30,format=yuv420p,fade=out:st={TITLE-0.3}:d=0.3[c0]'];order=['c0']
for k,p in enumerate(P):
    if p is None: fc.append(f'[1]fps=30,format=yuv420p,fade=in:d=0.2,fade=out:st={TRANS-0.2}:d=0.2[ct]');order.append('ct');continue
    a,b,s=p;fc.append(f'[3]trim={a}:{b},setpts=(PTS-STARTPTS)/{s},fps=30,format=yuv420p[p{k}]');order.append(f'p{k}')
fc.append('[2]fps=30,format=yuv420p,fade=in:d=0.3[c9]');order.append('c9')
fc.append(''.join(f'[{x}]' for x in order)+f'concat=n={len(order)}:v=1:a=0,ass=subs30.ass[v]')
clk=[x for x in (m(e['t']) for e in E if e['type']=='click') if x]
# drop clicks closer than 0.25 s apart (fast-forwarded parts)
c2=[];[c2.append(x) for x in clk if not c2 or x-c2[-1]>0.25];clk=c2
chm=[m(done),m(sc['s5'])]
fc.append('[4]asplit=%d'%len(clk)+''.join(f'[k{i}]' for i in range(len(clk))))
fc.append('[5]asplit=2[h0][h1]')
al=[]
for i,t in enumerate(clk): fc.append(f'[k{i}]adelay={int(t*1000)}:all=1[a{i}]');al.append(f'a{i}')
for j,t in enumerate(chm): fc.append(f'[h{j}]adelay={int(t*1000)}:all=1[b{j}]');al.append(f'b{j}')
fc.append(f'anullsrc=r=48000:cl=stereo,atrim=0:{total}[sil]')
fc.append('[sil]'+''.join(f'[{x}]' for x in al)+f'amix=inputs={len(al)+1}:normalize=0,atrim=0:{total}[aout]')
subprocess.run(['ffmpeg','-loglevel','error','-y',*inp,'-filter_complex',';'.join(fc),'-map','[v]','-map','[aout]','-c:v','libx264','-preset','slow','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-movflags','+faststart','focusflow-demo-30s.mp4'],check=True)
print('total',round(total,1));[print(round(x[3],1),round(x[4],1)) for x in seg]
