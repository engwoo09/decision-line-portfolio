'use strict';
const test=require('node:test');
const a=require('node:assert/strict');
const D=require('./rules.js');
const id='JP-104',original=D.sample(id).initial;
const clean={amount:42000,flags:Array(4).fill('checked')};
const check=(input=original,rev=0,key=id)=>({type:'check',id:key,input,rev});
const decision=(choice='hold',rev=1)=>({id,type:'decide',choice,rev,
  reason:D.reasons[choice][0],read:['B01','C01','C02','C03','C04']});
const add=(s,act)=>D.append(s,act,1700000000000+s.events.length);
const reviewed=()=>add(D.fresh(),check());
const held=()=>add(reviewed(),decision());
const row=s=>D.replay(s).byId[id];
const flags=(input)=>D.evaluate(id,input).pending.map(r=>r.code);
test('가상 사례 8개 각각의 분류가 고정되어 있다',()=>{
 a.deepEqual(D.samples.map(s=>D.evaluate(s.id,s.initial).pending.map(r=>r.code)),
 [['C02'],['B01','C01','C03'],['C04'],[],['C01','C02','C03','C04'],['P01'],['E02'],['L02']]);
});
test('확인 상태 16개 조합과 예산 이하·동일·초과를 독립적으로 평가한다',()=>{
 for(let bits=0;bits<16;bits++)for(const amount of [49999,50000,50001]){
  const expected=['C01','C02','C03','C04'].filter((_,i)=>bits & (1<<i));
  if(amount>50000)expected.unshift('B01');
  a.deepEqual(flags({amount,flags:clean.flags.map((_,i)=>bits&(1<<i)?'unknown':'checked')}),expected);
 }
});
test('금액 경계와 입력 형식',()=>{
 for(const value of ['1','999999999'])a.equal(D.readAmount(value),Number(value));
 for(const value of ['',null,1,' 1','01','0','-3','1e3','1.3','10,000','1000000000','이름','42 '])a.throws(()=>D.readAmount(value));
});
test('등록되지 않은 사례·상태·추가 데이터 거부',()=>{
 for(const bad of [{...clean,amount:1.5},{...clean,flags:[]},{...clean,flags:[...clean.flags,'unknown']},
 {...clean,flags:['other',...clean.flags.slice(1)]},{...clean,note:'extra'}])a.throws(()=>D.evaluate(id,bad));
 a.throws(()=>D.evaluate('not-a-sample',clean));
});
test('확인 결과는 스스로 결정되지 않는다',()=>{
 const s=add(D.fresh(),check(clean));a.equal(row(s).status,'review');
 a.equal(row(add(s,decision('done'))).status,'done');
 a.throws(()=>add(D.fresh(),decision('hold',0)));
});
test('미확인 또는 예산 초과가 남으면 완료를 차단하고 세 가지 대안을 허용한다',()=>{
 for(const input of [original,{...clean,amount:50001}]){
  const s=add(D.fresh(),check(input));
  a.throws(()=>add(s,decision('done')));
  for(const value of ['hold','ask','discuss'])a.equal(row(add(s,decision(value))).status,value);
 }
});
test('근거 누락, 중복 체크, 부적절한 판단 사유를 거부한다',()=>{
 for(const bad of [{read:[]},{read:Array(5).fill('C02')},{reason:''},{reason:'임의의 메모'},{choice:'approve'}])
  a.throws(()=>add(reviewed(),{...decision(),...bad}));
});
test('같은 버전의 중복 기록과 동일 입력 재제출을 거부한다',()=>{
 a.throws(()=>add(held(),decision()));
 a.throws(()=>add(reviewed(),check(original,1)));
 a.throws(()=>add(reviewed(),{type:'reopen',id,rev:1}));
});
test('입력 변경 시 이전 버전 결정을 재사용할 수 없고 이전 이력은 보존된다',()=>{
 const s=add(held(),check(clean,1));
 a.equal(row(s).status,'recheck');a.equal(row(s).rev,2);
 a.throws(()=>add(s,decision('done',1)));
 const final=add(s,decision('done',2)),timeline=D.replay(final).timeline;
 a.equal(timeline[1].input.flags[1],'unknown');a.equal(timeline[1].choice,'hold');
 a.equal(timeline[3].choice,'done');a.equal(timeline[3].revision,2);
});
test('같은 입력을 다시 열 때도 재검토를 요구한다',()=>{
 const s=add(held(),{type:'reopen',id,rev:1});
 a.equal(row(s).status,'recheck');a.throws(()=>add(s,decision()));
 a.equal(row(add(s,decision('ask',2))).status,'ask');
});
test('사례 전환과 복원 후에도 각 진행 상태와 결정이 독립적이다',()=>{
 const target=D.sample('JP-107');
 const s=add(held(),check(target.initial,0,target.id));
 const restored=D.decode(JSON.stringify(s));
 a.equal(restored.selected,'JP-107');a.equal(row(restored).status,'hold');
 a.equal(D.replay(restored).byId[target.id].status,'review');
 a.equal(D.replay(restored).byId['P-01'].status,'new');
});
test('손상, 버전 불일치, 이력 순서와 잘못된 완료를 검출한다',()=>{
 const s=held();
 for(const value of ['{','null','[]',JSON.stringify({...s,version:2}),JSON.stringify({...s,selected:'none'}),
 JSON.stringify({...s,events:[...s.events].reverse()}),JSON.stringify({...s,events:[s.events[0],{...decision('done'),at:1}]})])
  a.throws(()=>D.decode(value));
});
function fake(raw=null){
 const data=new Map([['other','untouched']]);
 if(raw!==null)data.set(D.key,raw);
 return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
test('로컬 저장·재실행·초기화는 이 데모의 키만 변경한다',()=>{
 const db=fake(),repo=D.storage(()=>db);repo.save(held());
 const restored=D.storage(()=>db);a.equal(row(restored.state).status,'hold');
 a.equal(restored.reset(),true);a.deepEqual(restored.state,D.fresh());
 a.deepEqual([...db.data],[['other','untouched']]);
});
test('손상된 저장본은 명시적으로 초기화하기 전까지 보존한다',()=>{
 const db=fake('broken'),repo=D.storage(()=>db);a.equal(repo.mode,'invalid');
 repo.save(held());a.equal(db.getItem(D.key),'broken');
 a.equal(repo.reset(),true);a.equal(db.getItem(D.key),null);
});
test('저장 접근 거부·용량 초과·삭제 실패에 대응한다',()=>{
 const denied=()=>{throw Error('denied')};
 const repo=D.storage(denied);repo.save(held());a.equal(repo.mode,'memory');
 a.equal(row(repo.state).status,'hold');a.equal(repo.reset(),false);a.deepEqual(repo.state,D.fresh());
 const db=fake();db.setItem=denied;db.removeItem=denied;
 const full=D.storage(()=>db);full.save(held());a.equal(full.mode,'memory');a.equal(full.reset(),false);
});
test('다른 탭의 변경을 발견하면 이전 상태로 덮어쓰거나 삭제하지 않는다',()=>{
 const db=fake(),old=D.storage(()=>db),current=D.storage(()=>db);
 current.save(held());old.save(reviewed());a.equal(old.mode,'conflict');a.equal(old.reset(),false);
 a.equal(row(D.storage(()=>db).state).status,'hold');
});
test('기록 한도를 초과하면 누적된 내역을 자르지 않고 추가를 거부한다',()=>{
 const events=Array.from({length:D.limit},(_,i)=>({...(i===0?check():i%2?decision('hold',(i+1)/2):{id,rev:i/2,type:'reopen'}),at:i}));
 const s={...D.fresh(),events};a.equal(D.replay(s).timeline.length,D.limit);
 a.throws(()=>add(s,{type:'reopen',id,rev:D.limit/2}));a.equal(s.events.length,D.limit);
});
test('가상 담당 역할은 미확인 근거로만 정해지며 중복되지 않는다',()=>{
 a.deepEqual(D.evaluate(id,original).reviewers,['주문 담당']);
 a.deepEqual(D.evaluate(id,clean).reviewers,['최종 검토 담당']);
 a.deepEqual(D.evaluate(id,{amount:50001,flags:Array(4).fill('unknown')}).reviewers,
  ['비용 담당','통관자료 담당','주문 담당','상품 담당']);
 for(const s of D.samples)a.ok(D.evaluate(s.id,s.initial).reviewers.every(Boolean));
});

test('독립 실행본의 내장 규칙이 단위 테스트 대상과 같다',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
 const embedded=read('index.html').split('<script id="rules">')[1].split('</script>')[0];
 a.equal(embedded.trim(),read('rules.js').trim());
});
