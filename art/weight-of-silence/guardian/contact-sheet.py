"""Собирает неизменённые пары доказательств в компактный лист."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import argparse

parser=argparse.ArgumentParser()
parser.add_argument("folder",type=Path)
args=parser.parse_args()
font=ImageFont.truetype("/usr/share/fonts/liberation/LiberationSans-Regular.ttf",16)
for layout in ("wide","portrait"):
    pairs=[]
    for second in (25,45,77):
        images=[Image.open(args.folder/f"{layout}-{second}-{stage}.png").convert("RGB") for stage in ("before","after")]
        width=620 if layout=="wide" else 300
        images=[im.resize((width,round(im.height*width/im.width))) for im in images]
        row=Image.new("RGB",(width*2,images[0].height+28),(20,25,27))
        draw=ImageDraw.Draw(row)
        for column,(image,label) in enumerate(zip(images,("До","После"))):
            row.paste(image,(column*width,28))
            draw.text((column*width+10,5),f"{second} с · {label}",font=font,fill="white")
        pairs.append(row)
    sheet=Image.new("RGB",(pairs[0].width,sum(im.height for im in pairs)))
    offset=0
    for row in pairs:
        sheet.paste(row,(0,offset))
        offset+=row.height
    sheet.save(args.folder/f"{layout}-before-after.jpg",quality=90)
