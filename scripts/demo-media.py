from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import subprocess
root=Path(__file__).resolve().parent.parent
out=root/'backend/uploads';out.mkdir(parents=True,exist_ok=True)
font='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
slides=[('理解資料正規化','把資料整理好，讓知識更清楚。',['01  清楚的資料結構','02  降低資料冗餘','03  避免更新異常']),('正規化是什麼？','拆分資料表，以關聯取代重複。',['學生資料 → 學生資料表','修課紀錄 → 修課資料表','主鍵 + 外鍵 → 建立可靠關聯']),('三個重要步驟','從欄位到關聯，一步一步整理。',['1NF  每個欄位只保存一個值','2NF  移除部分相依','3NF  移除遞移相依'])]
for i,(title,sub,lines) in enumerate(slides):
 im=Image.new('RGB',(1280,720),'#143e38');d=ImageDraw.Draw(im)
 def text(x,y,s,size,color='#eef7ed'):d.text((x,y),s,font=ImageFont.truetype(font,size),fill=color)
 text(65,45,'FOCUSFLOW / CLASSROOM',20,'#a1d8b7');text(65,135,title,56);text(68,230,sub,29,'#a1c1b1')
 for n,line in enumerate(lines):
  d.rounded_rectangle((65,315+n*92,1215,387+n*92),radius=12,fill='#214e42');text(95,331+n*92,line,27)
 text(65,650,'自製示範教材 · 人工逐字稿 · 非語音辨識產物',19,'#93b5a2');text(1140,650,f'0{i+1}',22)
 im.save(out/f'slide-{i}.png')
with open(out/'slides.txt','w') as f:
 for i,duration in enumerate([12,15,18]):f.write(f"file 'slide-{i}.png'\nduration {duration}\n")
 f.write("file 'slide-2.png'\n")
subprocess.run(['ffmpeg','-y','-f','concat','-safe','0','-i',str(out/'slides.txt'),'-t','45','-vf','fps=24','-c:v','libx264','-threads','2','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart',str(out/'demo-normalization.mp4')],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
