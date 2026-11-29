# Пары одинаковых камер: базовый LOD1, новый LOD0, дальний LOD2 и материал на той же геометрии.
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[4];OUT=ROOT/'review/HF-04/quality-whale'
font=ImageFont.truetype('/usr/share/fonts/liberation/LiberationSans-Regular.ttf',22)
for a,b in [('lod1','lod0'),('lod0','lod2'),('lod2-pbr','lod2')]:
 for phase in ['neutral','stroke-up','stroke-down']:
  for view in ['profile','head','ventral','fins','tail','distance']:
   x,y=OUT/f'{a}-{phase}-{view}.png',OUT/f'{b}-{phase}-{view}.png'
   if not x.exists() or not y.exists():continue
   aa,bb=Image.open(x).convert('RGB'),Image.open(y).convert('RGB');out=Image.new('RGB',(aa.width*2,aa.height+40),(40,40,40));out.paste(aa,(0,40));out.paste(bb,(aa.width,40));d=ImageDraw.Draw(out);d.text((15,8),f'{a} · {phase} · {view}',font=font,fill='white');d.text((aa.width+15,8),f'{b} · та же камера, свет и масштаб',font=font,fill='white');out.save(OUT/f'pair-{a}-{b}-{phase}-{view}.jpg',quality=92)
