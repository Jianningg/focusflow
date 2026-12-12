"""Cut raw.mp4 into the final demo: title/outro cards, subtitles, demo badge, click and chime sounds."""
import json,subprocess
from PIL import Image,ImageDraw,ImageFont
E=json.load(open('events.json'))
F='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc';R='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
sc={e['id']:e['t'] for e in E if e['type']=='scene'}
cut=[e['t'] for e in E if e['type']=='cut'][0]; end=[e['t'] for e in E if e['type']=='end'][0]
TITLE,TRANS,OUTRO=4.0,2.5,5.0
# parts: (raw_start, raw_end, speed)
parts=[(1.0,sc['t4']+0.8,1),(sc['t4']+0.8,sc['t5']-0.6,(sc['t5']-0.6-sc['t4']-0.8)/4.0),(sc['t5']-0.6,cut,1),None,(sc['s1']-0.4,end,1)]
def card(name,lines):
    im=Image.new('RGB',(1920,1080),(250,250,250));d=ImageDraw.Draw(im)
    y=sum([l[1]*1.5 for l in lines]);y=540-y/2
    for text,size,font,color in [(l[0],l[1],l[2],l[3]) for l in lines]:
        f=ImageFont.truetype(font,size);w=d.textlength(text,font=f);d.text(((1920-w)/2,y),text,font=f,fill=color);y+=size*1.5
    im.save(name)
card('title.png',[('FocusFlow AI',96,F,(20,20,24)),('有疑問，直接回到課程找答案',54,R,(60,60,70)),('',30,R,(0,0,0)),('示範畫面：本機示範環境，教材影片與 AI 回答為模擬資料',30,R,(130,130,140))])
card('trans.png',[('換到學生畫面',64,F,(20,20,24))])
card('outro.png',[('提問・核對來源・回到影片',72,F,(20,20,24)),('FocusFlow AI',48,R,(90,90,100)),('',30,R,(0,0,0)),('示範畫面：本機示範環境，教材影片與 AI 回答為模擬資料',30,R,(130,130,140))])
# timeline map
segs=[];o=TITLE
for p in parts:
    if p is None: o+=TRANS;continue
    a,b,s=p;d=(b-a)/s;segs.append((a,b,s,o));o+=d
total=o+OUTRO
def m(t):
    for a,b,s,oo in segs:
        if a<=t<=b: return oo+(t-a)/s
    return None
# subtitles
S=[('t1','t2','老師建好課程後，打開「教材與名單管理」'),('t2','t3','在「YouTube 自動逐字稿」填上標題、貼上影片網址'),('t3','t4','按「開始處理」，Gemini 會讀影片，產生有時間點的逐字稿'),
('t4','t5','處理中……（實際約需幾分鐘，這裡已加速）'),('t5',cut,'完成後顯示「已完成」，學生就能開始提問'),
('s1','s2','學生打開課程，影片和問答在同一頁'),('s2',sc['s2']+6.6,'在「回答模式」選擇生成式 AI'),(sc['s2']+6.6,'s3','標頭顯示「生成式 AI 回答（Gemini）」，清楚知道是誰在回答'),
('s3','s4','直接打出疑問'),('s4','s5','Gemini 只依這門課的影片內容回答……'),('s5',sc['s5']+4.8,'回答用 [1]、[2]、[3] 標出處'),(sc['s5']+4.8,'s6','每個引用都對應影片裡的一段時間'),
('s6','s7','點一下引用'),('s7',end,'影片直接跳到 00:45，從老師講到這裡的地方開始播放')]
def ts(x):h=int(x//3600);mi=int(x%3600//60);s=x%60;return f'{h}:{mi:02d}:{s:05.2f}'
g=lambda v: sc[v] if isinstance(v,str) else v
ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1920','PlayResY: 1080','','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Sub,Noto Sans CJK TC,50,&H00FFFFFF,&H00FFFFFF,&H50101014,&H50101014,1,0,0,0,100,100,1,0,3,18,0,2,80,80,70,1',
'Style: Badge,Noto Sans CJK TC,26,&H00FFFFFF,&H00FFFFFF,&H70303038,&H70303038,0,0,0,0,100,100,0,0,3,10,0,8,40,40,24,1',
'','[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']
for a,b,t in S:
    x,y=m(g(a)+0.15),m(g(b)-0.05)
    if b==cut: y=m(cut)
    ass.append(f'Dialogue: 0,{ts(x)},{ts(y)},Sub,,0,0,0,,{{\\fad(200,200)}}{t}')
for a,b,s,oo in segs: ass.append(f'Dialogue: 0,{ts(oo)},{ts(oo+(b-a)/s)},Badge,,0,0,0,,示範環境・模擬資料')
open('subs.ass','w').write('\n'.join(ass))
# video graph
inp=['-loop','1','-t',str(TITLE),'-i','title.png','-loop','1','-t',str(TRANS),'-i','trans.png','-loop','1','-t',str(OUTRO),'-i','outro.png','-i','raw.mp4']
fc=[];labels=[]
fc.append(f'[0]fps=30,format=yuv420p,fade=out:st={TITLE-0.4}:d=0.4[c0]')
k=0;order=['c0']
for p in parts:
    if p is None:
        fc.append(f'[1]fps=30,format=yuv420p,fade=in:d=0.3,fade=out:st={TRANS-0.3}:d=0.3[ct]');order.append('ct');continue
    a,b,s=p;fc.append(f'[3]trim={a}:{b},setpts=(PTS-STARTPTS)/{s},fps=30,format=yuv420p[p{k}]');order.append(f'p{k}');k+=1
fc.append(f'[2]fps=30,format=yuv420p,fade=in:d=0.4[c9]');order.append('c9')
fc.append(''.join(f'[{x}]' for x in order)+f'concat=n={len(order)}:v=1:a=0,ass=subs.ass[v]')
# audio: clicks + chimes
clk=[m(e['t']) for e in E if e['type']=='click' and m(e['t'])]
chm=[m(e['t']) for e in E if e['type']=='done']+[m(sc['s5'])]
ainp=['-i','click.wav','-i','chime.wav'];ai=4;al=[]
for i,t in enumerate(clk): fc.append(f'[{ai}]adelay={int(t*1000)}:all=1[a{i}]');al.append(f'a{i}')
for j,t in enumerate(chm): fc.append(f'[{ai+1}]adelay={int(t*1000)}:all=1[b{j}]');al.append(f'b{j}')
fc[-1:]=fc[-1:]
# need split of inputs
n1,n2=len(clk),len(chm)
fc=[x for x in fc if not x.startswith(f'[{ai}]adelay') and not x.startswith(f'[{ai+1}]adelay')]
fc.append(f'[{ai}]asplit={n1}'+''.join(f'[k{i}]' for i in range(n1)))
fc.append(f'[{ai+1}]asplit={n2}'+''.join(f'[h{j}]' for j in range(n2)))
for i,t in enumerate(clk): fc.append(f'[k{i}]adelay={int(t*1000)}:all=1[a{i}]')
for j,t in enumerate(chm): fc.append(f'[h{j}]adelay={int(t*1000)}:all=1[b{j}]')
fc.append(f'anullsrc=r=48000:cl=stereo,atrim=0:{total}[sil]')
fc.append('[sil]'+''.join(f'[{x}]' for x in al)+f'amix=inputs={len(al)+1}:normalize=0,atrim=0:{total}[aout]')
cmd=['ffmpeg','-loglevel','error','-y',*inp,*ainp,'-filter_complex',';'.join(fc),'-map','[v]','-map','[aout]','-c:v','libx264','-preset','slow','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-movflags','+faststart','focusflow-demo.mp4']
subprocess.run(cmd,check=True);print('total',round(total,1))
