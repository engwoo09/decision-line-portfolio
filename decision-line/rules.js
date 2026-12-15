// 결정선 | Decision Line — 화면과 저장소에 의존하지 않는 규칙 및 상태 전이
const DecisionLine = (() => {
  'use strict';
  const version = 1;
  const limit = 500;
  const key = 'decision-line.anonymous-sample.v1';
  const money = n => n.toLocaleString('ko-KR') + '원';
  // 코드, 표시 이름, 미확인 시 담당자에게 넘길 질문
  const checks = {
    customs: ['C01','통관정보','주문서에 통관정보를 확인한 기록이 있나요?'],
    holder: ['C02','명의 대조','수취인과 통관정보 명의를 대조한 기록이 있나요? 미확인은 불일치를 뜻하지 않습니다.'],
    item: ['C03','품목 대조','요청한 품목과 수량을 상품 설명과 대조했나요?'],
    combined: ['C04','합산과세 관련 검토','다른 주문과 함께 살펴볼 사항을 담당자가 확인했나요? 과세 여부를 계산하지 않습니다.'],
    quote: ['P01','견적서','견적을 확인한 기록이 있나요?'],
    delivery: ['P02','배송비 포함 여부','견적에 배송비가 포함되는지 확인했나요?'],
    proof: ['E01','영수증','증빙 확인 기록이 있나요?'],
    scope: ['E02','정산 범위','운송 구간과 정산 범위를 대조했나요?'],
    contract: ['L01','계약서 초안','초안을 검토한 기록이 있나요?'],
    terms: ['L02','해지 조건','해지 통보 기한과 약정 조건을 확인했나요?']
  };
  const proxy = ['customs','holder','item','combined'];
  const samples = [
    ['JP-104','캔버스 토트백','일본 구매대행 · 토트백 1점',42000,50000,proxy,['holder']],
    ['JP-105','빈티지 필름 카메라','일본 구매대행 · 카메라 본체와 렌즈',128000,120000,proxy,['customs','item']],
    ['JP-106','도자기 머그컵','일본 구매대행 · 같은 날 접수된 두 주문의 검토 기록',36000,40000,proxy,['combined']],
    ['JP-107','손목시계','일본 구매대행 · 시계 1점',68000,75000,proxy,[]],
    ['JP-108','문구 세트','일본 구매대행 · 노트와 펜 세트',18000,20000,proxy,proxy],
    ['P-01','포장재 구매 요청','일반 구매 · 배송 상자 200개',320000,350000,['quote','delivery'],['quote']],
    ['E-02','행사 운송비 정산','비용 정산 · 행사 물품 운송',152000,180000,['proof','scope'],['scope']],
    ['L-03','창고 계약 갱신','계약 갱신 · 연간 이용료',3480000,3600000,['contract','terms'],['terms']]
  ].map(([id,name,detail,amount,budget,fields,missing])=>({
    id,name,detail,budget,fields,initial:{amount,flags:fields.map(k=>missing.includes(k)?'unknown':'checked')}
  }));
  const outcomes = {hold:'보류',ask:'추가 확인',discuss:'진행 검토',done:'검토 완료'};
  const reasons = {
    hold:['보완 자료 대기','비용 재검토 필요','담당자 판단 대기'],
    ask:['확인 기록 보완 요청','금액 재확인 요청','조건 재확인 요청'],
    discuss:['담당자 협의 필요','추가 근거 검토 예정'],
    done:['모든 가상 항목 검토 완료']
  };
  const ensure=(ok,msg='기록 형식이 맞지 않습니다.')=>{if(!ok)throw new Error(msg)};
  function shape(obj,keys){
    ensure(obj && typeof obj==='object' && !Array.isArray(obj) &&
      Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k)));
  }
  function sample(id){
    const value=samples.find(x=>x.id===id);
    ensure(value,'등록된 가상 사례를 선택하세요.');
    return value;
  }
  function readAmount(raw){
    ensure(typeof raw==='string' && /^[1-9][0-9]{0,8}$/.test(raw),
      '금액은 1~999,999,999원 사이의 정수로 입력하세요. 쉼표, 공백, 앞자리 0은 제외하세요.');
    return Number(raw);
  }
  function evaluate(id,input){
    const s=sample(id);
    shape(input,['amount','flags']);
    ensure(Number.isInteger(input.amount) && input.amount>0 && input.amount<=999999999,'금액 범위를 확인하세요.');
    ensure(Array.isArray(input.flags) && input.flags.length===s.fields.length &&
      s.fields.every((k,i)=>['checked','unknown'].includes(input.flags[i])),'모든 항목의 확인 상태를 선택하세요.');
    const delta=input.amount-s.budget;
    const rows=[{
      code:'B01',label:'가상 예산',pending:delta>0,
      evidence:money(input.amount)+' / '+money(s.budget)+' · '+(delta===0?'예산과 동일':money(Math.abs(delta))+(delta>0?' 초과':' 여유')),
      hint:'예산을 초과한 이유와 금액 조정 가능성을 확인하세요.'
    }];
    s.fields.forEach((k,i)=>{
      const [code,label,hint]=checks[k],pending=input.flags[i]==='unknown';
      rows.push({code,label,pending,hint,evidence:pending?'확인 기록 없음':'확인 기록 있음'});
    });
    const pending=rows.filter(r=>r.pending);
    // 체험용 역할 분담입니다. 어떤 경우에도 실제 요청이나 외부 배정은 일어나지 않습니다.
    const teams={B01:'비용 담당',C01:'통관자료 담당',C02:'주문 담당',C03:'상품 담당',
      C04:'통관자료 담당',P01:'구매 담당',P02:'구매 담당',E01:'정산 담당',
      E02:'정산 담당',L01:'계약 담당',L02:'계약 담당'};
    const reviewers=[...new Set(pending.map(r=>teams[r.code]))];
    if(!reviewers.length)reviewers.push('최종 검토 담당');
    return {rows,pending,reviewers};
  }
  const fresh=()=>({version,selected:samples[0].id,events:[]});
  function same(a,b){return a.amount===b.amount && a.flags.length===b.flags.length && a.flags.every((v,i)=>v===b.flags[i])}
  // 모든 이력을 순서대로 재생하여 상태를 계산합니다. 저장된 판정 문자열은 신뢰하지 않습니다.
  function replay(state){
    shape(state,['version','selected','events']);
    sample(state.selected);
    ensure(state.version===version && Array.isArray(state.events) && state.events.length<=limit);
    const byId=Object.fromEntries(samples.map(s=>[s.id,{id:s.id,rev:0,input:s.initial,status:'new',last:null}]));
    const timeline=[];
    state.events.forEach((event,i)=>{
      const base=['id','type','rev','at'];
      shape(event,base.concat(event.type==='check'?['input']:event.type==='decide'?['read','choice','reason']:[]));
      sample(event.id);
      const row=byId[event.id];
      ensure(Number.isSafeInteger(event.at) && event.at>=0 && event.at<=8640000000000000);
      ensure(event.rev===row.rev,'이전 버전입니다. 현재 자료를 다시 검토하세요.');
      if(event.type==='check'){
        evaluate(row.id,event.input);
        ensure(!row.rev || !same(row.input,event.input),'입력값이 같습니다. 기존 결과에서 검토를 이어가세요.');
        row.rev++;
        row.input=event.input;
        row.status=row.rev===1?'review':'recheck';
      }else if(event.type==='reopen'){
        ensure(Object.hasOwn(outcomes,row.status),'기록된 결정만 다시 열 수 있습니다.');
        row.rev++;row.status='recheck';
      }else{
        ensure(event.type==='decide' && ['review','recheck'].includes(row.status),'먼저 규칙 확인을 진행하세요.');
        const result=evaluate(row.id,row.input);
        ensure(Array.isArray(event.read) && event.read.length===result.rows.length &&
          result.rows.every(r=>event.read.includes(r.code)),'모든 근거를 직접 읽고 표시하세요.');
        ensure(Object.hasOwn(outcomes,event.choice) && typeof event.choice==='string' &&
          reasons[event.choice].includes(event.reason),'결정과 사유를 선택하세요.');
        ensure(event.choice!=='done'||!result.pending.length,'예외가 남아 있어 검토를 완료할 수 없습니다.');
        row.status=event.choice;
      }
      row.last={...event,seq:i+1,revision:row.rev,input:row.input};
      timeline.push(row.last);
    });
    return {byId,timeline};
  }
  function append(state,action,at=Date.now()){
    ensure(state.events.length<limit,'기록 한도 500건에 도달했습니다. 초기화하면 처음부터 다시 사용할 수 있습니다.');
    const event=JSON.parse(JSON.stringify({...action,at}));
    const next={...state,selected:event.id,events:state.events.concat(event)};
    replay(next);
    return next;
  }
  function decode(raw){
    if(raw===null)return fresh();
    ensure(typeof raw==='string' && raw.length<=600000);
    const value=JSON.parse(raw);replay(value);return value;
  }
  // 저장이 제한되면 메모리에서 계속 진행합니다. 손상된 값과 다른 탭의 변경은 덮어쓰지 않습니다.
  function storage(getStore){
    let store,baseline,mode='local',state;
    try{store=getStore();baseline=store.getItem(key)}
    catch{mode='memory';baseline=null}
    try{state=decode(baseline)}catch{state=fresh();mode='invalid'}
    return {
      get state(){return state},get mode(){return mode},
      save(next){
        replay(next);
        if(mode==='local'){
          try{
            if(store.getItem(key)!==baseline)mode='conflict';
            else{
              const raw=JSON.stringify(next);
              store.setItem(key,raw);baseline=raw;
            }
          }catch{mode='memory'}
        }
        state=next;
      },
      reset(){
        try{
          const target=getStore();
          if(target.getItem(key)!==baseline){mode='conflict';return false}
          target.removeItem(key);
          store=target;baseline=null;mode='local';state=fresh();return true;
        }catch{state=fresh();mode='memory';return false}
      }
    };
  }
  return {version,limit,key,samples,checks,outcomes,reasons,money,sample,readAmount,evaluate,fresh,same,replay,append,decode,storage};
})();
if(typeof module!=='undefined' && module.exports)module.exports=DecisionLine;
