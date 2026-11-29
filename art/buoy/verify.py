"""Проверка неизменности посадки, адресуемых узлов и линзы буя без сторонних библиотек."""
import argparse
import hashlib
import json
import struct
from pathlib import Path


def load(path):
    raw=path.read_bytes()
    size=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:20+size])
    binary=raw[28+size:]
    return raw,doc,binary


def inspect(path):
    raw,g,binary=load(path)
    points=[]
    for node in g['nodes']:
        assert not any(k in node for k in ('rotation','scale','matrix','children')),'Неожиданный transform'
        shift=node.get('translation',[0,0,0])
        for primitive in g['meshes'][node['mesh']]['primitives']:
            accessor=g['accessors'][primitive['attributes']['POSITION']]
            points.extend([[p[i]+shift[i] for i in range(3)] for p in (accessor['min'],accessor['max'])])
    return {
        'path':str(path),'sha256':hashlib.sha256(raw).hexdigest(),'bytes':len(raw),
        'bounds':{'min':[min(p[i] for p in points) for i in range(3)],'max':[max(p[i] for p in points) for i in range(3)]},
        'nodes':g['nodes'],'materials':[m['name'] for m in g['materials']],
        'triangles':sum(g['accessors'][p['indices']]['count']//3 for m in g['meshes'] for p in m['primitives']),
        'uploadVertices':sum(g['accessors'][p['attributes']['POSITION']]['count'] for m in g['meshes'] for p in m['primitives']),
        'primitives':sum(len(m['primitives']) for m in g['meshes']),
        'images':g.get('images',[]),'animations':g.get('animations',[]),
        'skins':g.get('skins',[]),'extensionsRequired':g.get('extensionsRequired',[]),
    }


def mesh_signature(path,material):
    _,g,binary=load(path)
    def values(index):
        a=g['accessors'][index];v=g['bufferViews'][a['bufferView']]
        count={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        code={5123:'H',5125:'I',5126:'f'}[a['componentType']]
        element=struct.calcsize('<'+code*count)
        offset=v.get('byteOffset',0)+a.get('byteOffset',0)
        return [struct.unpack_from('<'+code*count,binary,offset+i*v.get('byteStride',element)) for i in range(a['count'])]
    result=[]
    for mesh in g['meshes']:
        for primitive in mesh['primitives']:
            if g['materials'][primitive['material']]['name']!=material:
                continue
            # Разворачиваем индексы: удаление ненужных UV вправе объединить совпадающие вершины.
            indices=[i[0] for i in values(primitive['indices'])]
            content=[]
            for key in ('POSITION','NORMAL'):
                vertices=values(primitive['attributes'][key])
                content.append((key,[(vertices[i]) for i in indices]))
            result.append(content)
    return result


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before',type=Path);parser.add_argument('after',type=Path)
    parser.add_argument('--report',type=Path,required=True)
    args=parser.parse_args();before=inspect(args.before);after=inspect(args.after)
    assert before['nodes']==after['nodes'],'Изменена иерархия, имена или origin'
    assert before['materials']==after['materials'],'Изменены имена материалов'
    for end in ('min','max'):
        assert all(abs(a-b)<1e-6 for a,b in zip(before['bounds'][end],after['bounds'][end])),'Изменены габариты'
    for material in before['materials']:
        source=mesh_signature(args.before,material);candidate=mesh_signature(args.after,material)
        assert len(source)==len(candidate),'Изменено число примитивов материала'
        for a,b in zip(source,candidate):
            for (key,old),(other,new) in zip(a,b):
                assert key==other and new[:len(old)]==old,'Изменена исходная геометрия: '+material
    for material in ('Amber Fresnel emitter','Honey glass ridges'):
        assert mesh_signature(args.before,material)==mesh_signature(args.after,material),'Изменена геометрия линзы'
        a=next(m for m in load(args.before)[1]['materials'] if m['name']==material)
        b=next(m for m in load(args.after)[1]['materials'] if m['name']==material)
        assert a==b,'Изменён материал линзы'
    def image_hashes(path):
        _,g,binary=load(path)
        result={}
        for image in g['images']:
            v=g['bufferViews'][image['bufferView']];offset=v.get('byteOffset',0)
            result[image['name']]=hashlib.sha256(binary[offset:offset+v['byteLength']]).hexdigest()
        return result
    baseline_images=image_hashes(args.before);candidate_images=image_hashes(args.after)
    assert all(candidate_images[name]==digest for name,digest in baseline_images.items()),'Изменены исходные карты цвета/нормалей'
    assert after['primitives']==7 and after['triangles']<=20000,'Превышен бюджет рабочего LOD1'
    assert after['bytes']<=before['bytes'],'Превышен исходный размер GLB'
    assert not after['animations'] and not after['skins'] and not after['extensionsRequired'],'Нарушен статический контракт/decoder'
    args.report.write_text(json.dumps({'before':before,'after':after,'status':'PASS','boundsToleranceMeters':1e-6},indent=2)+'\n')
    print('PASS: габариты, origin, материалы, линза, семь групп и бюджет подтверждены')


if __name__=='__main__':
    main()
