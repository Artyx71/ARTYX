"""Сравнивает один заменённый канал в неизменённой production-сцене."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
r=Path('review/WS-03/guardian/sculpt-r3');font=ImageFont.truetype('/usr/share/fonts/liberation/LiberationSans-Regular.ttf',16)
for layout in ['desktop','portrait']:
 width=640 if layout=='desktop' else 300
 samples=[]
 for second in [45,77]:
  paths=[Path(f'review/WS-03/guardian/sculpt-r2/production-final/{layout}/{second}.png'),r/f'production/{layout}/{second}-production.png',r/f'production/{layout}/{second}-albedo-only.png']
  images=[Image.open(p).convert('RGB')for p in paths];images=[im.resize((width,round(im.height*width/im.width)))for im in images]
  row=Image.new('RGB',(3*width,images[0].height+28),(15,18,21));draw=ImageDraw.Draw(row)
  for i,(im,label)in enumerate(zip(images,['R2 · production','R3 · production','R3 · albedo-only'])):row.paste(im,(i*width,28));draw.text((i*width+8,5),f'{second} с · {label}',font=font,fill='white')
  samples.append(row)
 sheet=Image.new('RGB',(samples[0].width,sum(im.height for im in samples)));y=0
 for row in samples:sheet.paste(row,(0,y));y+=row.height
 sheet.save(r/f'{layout}-comparison.jpg',quality=92)
