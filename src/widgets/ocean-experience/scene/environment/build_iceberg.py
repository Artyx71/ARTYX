"""Воспроизводимая сетка единого ледового массива в метрах."""
import json
import math
import random
import struct
from pathlib import Path

rng = random.Random(817)
columns = 78
rings = [
    (-41, .05), (-37, .43), (-30, .67), (-22, .74), (-14, .94),
    (-8, 1.02), (-2, 1.08), (1.1, 1), (2.7, .94), (4.6, .735),
    (8.1, .71), (9.1, .48), (11.1, .405), (11.7, .12)
]
vertices = []
indices = []
for row, (height, width) in enumerate(rings):
    for col in range(columns):
        a = 2*math.pi*(col+rng.uniform(-.13,.13))/columns
        wall = 1+.08*math.cos(3*a+.3)+.09*math.sin(5*a-.8)+.039*math.cos(11*a)+.036*math.sin(26*a+.1*row)+rng.uniform(-.021,.021)
        x = 20*width*wall*math.cos(a)+max(0,height)*.36
        z = 10.5*width*wall*math.sin(a)-max(0,height)*.19
        y = height + (1 if height<0 else min(1.4,height*.6))*(.68*math.sin(3*a+row*.19)+.53*math.cos(8*a)+rng.uniform(-.72,.72))
        y += max(0,height)*.24*math.cos(a-.8)+max(0,height)*.073*math.sin(a*3+row*.15)
        vertices.extend([x,y,z])
        if row:
            k = row*columns+col
            n = row*columns+(col+1)%columns
            indices.extend([k,n-columns,k-columns,k,n,n-columns])
for col in range(1,columns-1):
    k = (len(rings)-1)*columns
    indices.extend([k,k+col+1,k+col])
pos=struct.pack('<%sf'%len(vertices),*vertices)
idx=struct.pack('<%sH'%len(indices),*indices)
mesh=pos+idx
gltf={'asset':{'version':'2.0','generator':'ARTYX iceberg'},'scene':0,'scenes':[{'nodes':[0]}],
      'nodes':[{'name':'Ice mass','mesh':0}],'meshes':[{'primitives':[{'attributes':{'POSITION':0},'indices':1}]}],
      'buffers':[{'byteLength':len(mesh)}],'bufferViews':[{'buffer':0,'byteLength':len(pos),'target':34962},{'buffer':0,'byteOffset':len(pos),'byteLength':len(idx),'target':34963}],
      'accessors':[{'bufferView':0,'componentType':5126,'count':len(vertices)//3,'type':'VEC3','min':[min(vertices[i::3]) for i in range(3)],'max':[max(vertices[i::3]) for i in range(3)]},{'bufferView':1,'componentType':5123,'count':len(indices),'type':'SCALAR'}]}
desc=json.dumps(gltf,separators=(',',':')).encode()
desc+=b' '*((-len(desc))%4)
mesh+=b'\x00'*((-len(mesh))%4)
path=Path(__file__).resolve().parents[5]/'public/models/iceberg.glb'
path.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(desc)+len(mesh))+struct.pack('<I4s',len(desc),b'JSON')+desc+struct.pack('<I4s',len(mesh),b'BIN\x00')+mesh)
