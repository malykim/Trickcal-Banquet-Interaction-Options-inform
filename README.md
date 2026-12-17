# 트릭컬 - 연회 상호작용 공략집

## 🔗 바로가기
**[👉 공략집 웹사이트 접속하기](https://banquet-script.pages.dev/)**

---

## ✨ 현재 지원 기능
* **사도별 질문 및 3점 답변 정리** 연회장 상호작용 선택지 중 호감도를 가장 높게 쳐주는 답변만 한눈에 보기 쉽게 정리했습니다.
* **PC, 모바일 전체 가능**: PC는 기본, 스마트폰에서도 한손으로 편하게 검색하고 확인할 수 있는 반응형 UI를 제공합니다.
---

## 🛠 사용된 기술
* **Frontend**: React.js, Vite
* **Data**: Google Sheets API (via PapaParse)
* **Deployment**: CloudFlare
* **Icons**: Lucide-React

---

## 📬 문의 및 피드백
공략집 내용에 오류가 있거나 새로운 건의 사항이 있다면 아래의 방법으로 알려주세요!

* **이메일**: [malykim1753@gmail.com](mailto:malykim1753@gmail.com)
* **GitHub Issues**: [이슈 게시판에 제보하기](https://github.com/malykim/Trickcal-Banquet-Interaction-Options-inform/issues)

---

## ⚖️ 저작권 안내
본 프로젝트에 사용된 모든 게임 관련 이미지 및 데이터의 저작권은 **(주)에피드게임즈(EPID Games)**에 있습니다. 
본 사이트는 팬 메이드 공략 사이트이며 상업적 용도로 사용되지 않습니다.

---

## 🧰 시트 관리 스크립트
`scripts/sheet/banquet.gs` : 구글 시트용 Apps Script.
1. 시트 메뉴 [확장 프로그램] > [Apps Script]에 파일 내용 붙여넣고 저장
2. 시트 새로고침 → 상단 "연회 도구" 메뉴
   - **사도 추가**: 사도명·성격·성급 입력 → 목록 탭 재정렬, 대사 탭 정렬 위치에 삽입. 잡지식 시트에서 3점 답 자동 채움, 못 찾으면 빈칸 20행
   - **대사 재확인**: 대사 탭 빈칸을 잡지식 시트에서 다시 찾아 채움. 이미 채워진 칸은 유지
   - 두 기능 실행 후 색 자동 갱신: B열 성격 색, 질문·3점 답 모두 채워진 사도는 A열 주황
3. 탭 이름은 파일 상단 `CONFIG`에서 변경
