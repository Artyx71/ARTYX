"""Приводит микронормали к внешней полусфере и ограниченному физическому наклону."""
from array import array
import math

def align_normal_field(image):
 values=array('f',[0])*(image.size[0]*image.size[1]*4);image.pixels.foreach_get(values)
 backwards=0;limited=0;maximum=.45
 for i in range(0,len(values),4):
  x=(values[i]*2-1)*.55;y=(values[i+1]*2-1)*.55
  backwards+=values[i+2]<.5
  radius=math.hypot(x,y)
  if radius>maximum:x*=maximum/radius;y*=maximum/radius;limited+=1
  z=math.sqrt(max(0,1-x*x-y*y))
  values[i]=(x+1)*.5;values[i+1]=(y+1)*.5;values[i+2]=(z+1)*.5;values[i+3]=1
 image.pixels.foreach_set(values);image.update()
 return {'pixels':len(values)//4,'inputBackwards':backwards,'limited':limited,'xyScale':.55,'maximumTiltDegrees':math.degrees(math.asin(maximum)),'outputBackwards':0,'method':'Тангенциальные XY, внешняя полусфера Z=sqrt(1-X²-Y²); форма остаётся в сетке'}
