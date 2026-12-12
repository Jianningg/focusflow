"""Render the self-made demo lecture video (slides with a clock) into the current folder."""
import json,subprocess,os
HERE=os.path.dirname(os.path.abspath(__file__))
from PIL import Image,ImageDraw,ImageFont
L=json.load(open(os.path.join(HERE,'lecture.json')));F='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc';R='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
lst=open('slides.txt','w')
for i,s in enumerate(L['segments']):
    im=Image.new('RGB',(1280,720),(246,247,249));d=ImageDraw.Draw(im)
    d.rectangle([0,0,1280,10],fill=(60,90,140))
    d.text((80,60),'FocusFlow 自製示範教材',font=ImageFont.truetype(R,26),fill=(120,120,130))
    d.text((80,180),s['title'],font=ImageFont.truetype(F,72),fill=(30,35,45))
    y=330
    for line in s['bullet'].split('\n'):
        d.text((100,y),'• '+line,font=ImageFont.truetype(R,46),fill=(55,60,70));y+=80
    im.save(f'slide{i}.png');lst.write(f"file 'slide{i}.png'\nduration {s['end']-s['start']}\n")
lst.write(f"file 'slide{len(L['segments'])-1}.png'\n");lst.close()
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','concat','-i','slides.txt','-vf',"fps=25,format=yuv420p,drawtext=fontfile=%s:text='%%{eif\\:floor(t/60)\\:d\\:2}\\:%%{eif\\:mod(floor(t)\\,60)\\:d\\:2}':x=w-tw-40:y=h-th-30:fontsize=30:fontcolor=0x666666"%R,'-c:v','libx264','-t','180','lecture.mp4'],check=True)
