"""Собирает сравнительные листы из фактических кадров без изменения содержимого."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
r=Path('review/WS-05/workspace');font=ImageFont.truetype('/usr/share/fonts/liberation/LiberationSans-Regular.ttf',16)
canvas=Image.new('RGB',(605,5*298),(15,18,21));draw=ImageDraw.Draw(canvas)
for i,t in enumerate([180,195,210,218,230]):
 draw.text((8,i*298+5),f'{t} с · desktop / portrait',font=font,fill='white')
 for layout,x in [('wide',0),('portrait',480)]:
  im=Image.open(r/'browser'/f'{layout}-{t}.png').convert('RGB');im=im.resize((round(im.width*270/im.height),270));canvas.paste(im,(x,i*298+28))
canvas.save(r/'browser/contact.jpg',quality=90)
canvas=Image.new('RGB',(1280,2*388),(15,18,21));draw=ImageDraw.Draw(canvas)
for row,name in enumerate(['details','side']):
 for col,(folder,title) in enumerate([('before','До коррекции ноутбука'),('studio','После коррекции ноутбука')]):
  im=Image.open(r/folder/f'{name}.png').convert('RGB').resize((640,360));canvas.paste(im,(col*640,row*388+28));draw.text((col*640+8,row*388+5),title,font=font,fill='white')
canvas.save(r/'laptop-before-after.jpg',quality=91)
canvas=Image.new('RGB',(1920,388),(15,18,21));draw=ImageDraw.Draw(canvas)
for level in [0,1,2]:
 im=Image.open(r/'lod-stand'/f'lod{level}-210.png').convert('RGB');canvas.paste(im,(level*640,28));draw.text((level*640+8,5),f'LOD {level} · камера 210 с',font=font,fill='white')
canvas.save(r/'lod-stand/contact.jpg',quality=90)
