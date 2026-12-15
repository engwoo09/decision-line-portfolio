'use strict';

// 선택 가능한 가상 문구만 사용하며 사용자 입력이나 방문 기록을 저장하지 않습니다.
const exhibit = {
  entry: {
    note: '확인됨 · 입장 방향',
    brief: '왼쪽 입구로 들어오세요.',
    full: '왼쪽 입구에 있는 안내 지도를 한 장씩 가져가세요. 전시는 안쪽 공간부터 시작합니다.'
  },
  event: {
    note: '미확인 · 담당자가 시간을 확인 중입니다.',
    brief: '행사 시작 시간은 확인 중입니다.',
    full: '체험 행사 시작 시간은 아직 정해지지 않았습니다. 일정이 확정되면 행사장 앞 안내판에서 확인하실 수 있습니다.'
  },
  exit: {
    note: '확인됨 · 퇴장 방향',
    brief: '오른쪽 출구를 이용해 주세요.',
    full: '관람을 마치셨다면 오른쪽 출구로 이동해 주세요. 빌린 안내 도구는 출구 옆 바구니에 놓아 주세요.'
  }
};

const topic = document.getElementById('topic');
const modes = [...document.querySelectorAll('input[name="tone"]')];
const statusLine = document.getElementById('status');
const heading = document.getElementById('heading');
const copy = document.getElementById('copy');
const note = document.getElementById('note');

function prepare(message) {
  note.textContent = exhibit[topic.value].note;
  heading.textContent = '문구 선택 대기';
  copy.textContent = '미리보기를 누르면 여기에 안내 문구가 표시됩니다.';
  statusLine.textContent = message;
}

for (const control of [topic, ...modes]) {
  control.addEventListener('change', () => {
    prepare('선택이 바뀌었습니다. 새 안내를 미리 보세요.');
  });
}

document.getElementById('preview').addEventListener('click', () => {
  const tone = modes.find(input => input.checked).value;
  heading.textContent = topic.selectedOptions[0].textContent;
  copy.textContent = exhibit[topic.value][tone];
  statusLine.textContent = '미리보기 완료 · 게시되지 않음';
});

document.getElementById('reset').addEventListener('click', () => {
  topic.value = 'entry';
  modes[0].checked = true;
  prepare('초기 선택으로 돌아왔습니다.');
  topic.focus();
});

prepare('미리보기 전 · 게시되지 않음');
