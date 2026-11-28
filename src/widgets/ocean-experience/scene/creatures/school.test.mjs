import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeSchool,advanceSchool} from './school.ts';

test('Одинаковое зерно воспроизводит исходную стаю',()=>{
  assert.deepEqual(makeSchool(32),makeSchool(32));
  assert.notDeepEqual(makeSchool(32,2),makeSchool(32,3));
});
test('Рядом с тапом рыбы расходятся и возвращаются к группе',()=>{
  const normal=makeSchool(80), touched=makeSchool(80);
  const run=(from,to,point)=>{
    for(let frame=from;frame<to;frame++){
      advanceSchool(normal,frame/30,1/30,null);
      advanceSchool(touched,frame/30,1/30,point);
    }
  };
  const distances=()=>normal.map((f,i)=>f.p.distanceTo(touched[i].p));
  run(0,60,null);
  run(60,80,normal[0].p.clone());
  const afterTap=distances();
  assert.ok(Math.max(...afterTap)>1);
  assert.ok(afterTap.filter(d=>d>.1).length<40);
  run(80,170,null);
  assert.ok(Math.max(...distances())<.25);
});
