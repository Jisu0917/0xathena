# 0xΛTHΞNΛ 자기소개 페이지

취약점을 직접 만들고, 직접 뚫어 보며 배우는 화이트 해커 지망생의 한 페이지 자기소개입니다.

- 페이지: https://jisu0917.github.io/0xathena/
- 구성: `index.html`(내용), `style.css`(모양), `script.js`(장점 버튼 펼치기, 움직임 줄이기)
- 글꼴: [Pretendard](https://github.com/orioncactus/pretendard) (SIL Open Font License, `assets/Pretendard-LICENSE.txt`)
- 테마: 상단의 달/해 버튼으로 전환 (`theme.js`). 어두운 테마는 현대, 밝은 테마는 고대
- 인트로: '인트로 보기' 버튼을 누르면 지금 테마의 장면이 전체 화면으로 재생 (`intro.js`). 외부 라이브러리 없음
  - 어두운 테마: 킬체인 (`stage-cyber.js`). 공격 7단계가 진행되고 관제와 AI 에이전트가 6단계에서 끊는다
  - 밝은 테마: 아레나 (`stage-arena.js`). 창이 날아들고 청동 방패가 받아낸다
  - Esc 또는 '건너뛰기'로 넘기고, '움직임 줄이기'를 켜면 재생되지 않는다. 주소 끝에 `?intro`를 붙이면 자동 재생
- 배경: 본문 뒤에서 코드가 일렁이는 층 (`backdrop.js`). 밤은 회로 선과 0·1, 낮은 창의 대열과 방패(Ο)·창(Ι). 글자 대비 4.5:1을 넘지 않도록 진하기에 상한을 둠
- 초상 카드: 어두운 테마에서 뒤의 회로 부엉이가 천천히 날갯짓 (`portrait-owl.js`)
- 배경 음악: 음표 버튼을 누르면 재생 (`music.js`). 음원 파일 없이 브라우저에서 합성하며, 낮은 리라, 밤은 신시사이저 편성으로 같은 곡을 연주
