# Сопоставимые пары без коррекции пикселей: один ракурс, поза, освещение и масштаб.
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[4];OUT=ROOT/'review/HF-04/quality-gull';font=ImageFont.truetype('/usr/share/fonts/liberation/LiberationSans-Regular.ttf',22)
for a,b in [('baseline-close','gull-lod0'),('gull-lod0','gull-lod1'),('gull-lod1','gull-lod2')]:
 for phase in ['glide','up','down']:
  for view in ['side','three-quarter','under-sky','head','distance']:
   x,y=OUT/f'{a}-{phase}-{view}.png',OUT/f'{b}-{phase}-{view}.png'
   if not x.exists()or not y.exists():continue
   aa,bb=Image.open(x).convert('RGB'),Image.open(y).convert('RGB');im=Image.new('RGB',(aa.width*2,aa.height+40),(42,42,42));im.paste(aa,(0,40));im.paste(bb,(aa.width,40));d=ImageDraw.Draw(im);d.text((12,8),f'{a} · {phase} · {view}',font=font,fill='white');d.text((aa.width+12,8),f'{b} · та же камера, свет и масштаб',font=font,fill='white');im.save(OUT/f'pair-{a}-{b}-{phase}-{view}.jpg',quality=92)
