from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFont

root = Path(sys.argv[1])
names = ('Губка-чаша', 'Пальчатая губка', 'Актиния', 'Офиура', 'Криль')
font = ImageFont.truetype(sys.argv[2], 17)
width, height = 350, 318
sheet = Image.new('RGB', (width * len(names) + 72, height * 2 + 64), '#22252b')
draw = ImageDraw.Draw(sheet)
for index, name in enumerate(names):
    left = 68 + width * index
    draw.text((left+12, 12), name, fill='#e1e5e9', font=font)
    for row, phase in enumerate(('before', 'after')):
        frame = Image.open(root / f'{index:02}-{phase}.png').convert('RGB')
        frame = frame.resize((width - 4, height - 4), Image.Resampling.LANCZOS)
        sheet.paste(frame, (left, height * row + 35))
for row, label in enumerate(('База', 'V3')):
    draw.text((13, (row+.48)*height), label, fill='#e1e5e9', font=font)
draw.text((68, height*2+40), 'Cycles · Общие ракурс и свет внутри каждой пары · Просвечивание криля показано в Blender',
          fill='#e1e5e9', font=font)
sheet.save(root / 'comparison.jpg', quality=94)
