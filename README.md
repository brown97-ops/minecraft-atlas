# 마인크래프트 테마 아틀라스

중앙 정원과 둘레 16개 테마의 배치, 이름, 메모와 블록 팔레트·재료 수량을 함께 편집하는 월드 계획표입니다.

**새 재료 관리:** 구역별 블록·색상·목표·확보·부족 수량, 전체 자동 합산, 스택·셜커 환산, 콘크리트·테라코타·유리·염료의 원재료 계산을 지원합니다. 자세한 사용법과 JSON 호환성·동시 편집 처리는 [MATERIALS.md](MATERIALS.md)를 참고하세요.

업데이트 후 공동 편집자도 사이트를 새로고침해야 새 재료 필드를 보존할 수 있습니다.
HTML/CSS/JavaScript만 사용하며 설치나 빌드 과정이 없습니다.

**사이트 주소:** https://brown97-ops.github.io/minecraft-atlas/ (아래 Pages 설정 후 사용 가능)

## 사이트 게시: 처음 한 번

1. [Settings → Pages](https://github.com/brown97-ops/minecraft-atlas/settings/pages)를 여세요.
2. Build and deployment → Source를 **Deploy from a branch**로 설정하세요.
3. Branch **main**, 폴더 **/ (root)**를 선택하고 **Save**를 누르세요.
4. 게시가 끝나면 위 사이트 주소로 접속하세요. 진행 상황은 저장소 Actions에서 확인할 수 있어요.

## 함께 사용하기

- 사이트 열기: 로그인 없이 공동 계획을 볼 수 있어요. 계획과 메모, 변경 이력은 공개돼요.
- 이름·메모·배치 수정: 각자 브라우저에 임시 보관돼요.
- **편집 연결 → 공동 저장**: 내 수정을 GitHub의 `restored-plan.json`에 저장해 친구와 공유해요.
- **새 변경 불러오기**: 친구가 저장한 내용을 바로 확인해요. 내 미저장 수정도 함께 합쳐요.
- 화면을 보고 있고 입력·드래그 중이 아닐 때 약 2분마다 새 변경을 확인해요. 편집 연결 중에는 약 30초마다 확인해요.
- 같은 구역의 다른 항목은 자동으로 합쳐요. 같은 항목을 서로 다르게 수정했거나 삭제와 수정이 겹치면 양쪽 내용을 보여주고 남길 내용을 물어요.
- 충돌 선택은 먼저 내 초안에 적용돼요. 공유하려면 **공동 저장**을 누르세요. 공동 저장 도중 선택한 경우에는 저장을 이어서 진행해요.
- 통신 오류가 나면 임시 수정은 유지돼요. 다시 불러오거나 저장할 수 있어요. 브라우저 저장이 제한되면 계획 복사로 직접 백업하세요.

문서 편집기처럼 글자마다 즉시 전송하는 실시간 공동 편집은 아닙니다. **공동 저장 버튼으로 공유하는 방식**입니다.

## 저장소 주인의 편집 연결

1. 사이트에서 **편집 연결**을 누르고 ‘저장소 주인’ 안내를 여세요.
2. 안내 링크로 본인 계정의 **fine-grained personal access token**을 만드세요.
3. Repository access → **Only select repositories → minecraft-atlas만** 선택하세요.
4. Repository permissions → **Contents: Read and write**를 지정하세요.
5. 만료일을 정하고 토큰을 생성한 뒤, 사이트의 토큰 입력란에 직접 입력하세요.

토큰은 현재 열린 페이지의 메모리에만 보관합니다. 새로고침하면 다시 연결해야 합니다.
사이트는 토큰을 GitHub API 인증에만 사용하며 localStorage, sessionStorage, 계획, 백업 파일에 저장하지 않습니다.
토큰을 채팅, 메모, 코드, JSON 파일에 붙여넣거나 다른 사람과 공유하지 마세요.

## 친구 초대와 편집 연결

1. 저장소 주인이 [Settings → Collaborators](https://github.com/brown97-ops/minecraft-atlas/settings/access)에서 **Add people**로 친구 GitHub 계정을 초대하세요.
2. 친구가 초대를 수락하면 코드와 공동 계획을 편집할 수 있어요.
3. 친구는 사이트의 **편집 연결 → 함께 편집하는 친구** 안내를 따라 **본인 계정의 classic 토큰**을 만들고 **public_repo**만 선택하세요.
4. 사이트에 본인의 토큰을 입력하고 수정 후 공동 저장하세요. 비공개 저장소 접근용 `repo` 권한은 필요하지 않아요.

GitHub의 fine-grained 토큰은 다른 개인이 소유한 저장소의 공동 편집을 지원하지 않습니다.
친구의 `public_repo` 토큰은 이 저장소뿐 아니라 친구가 편집할 수 있는 다른 공개 저장소에도 권한이 적용됩니다.
사이트의 인증은 ChatGPT에 연결한 GitHub 계정과 별개입니다.

## 기존 계획 옮기기

원래 아틀라스에서 **계획 복사 · 백업**을 누르고 텍스트 전체를 복사하세요.
새 사이트에서 **텍스트로 불러오기**로 가져온 후 공동 저장하세요.
이전 사이트의 브라우저 임시 저장은 새 사이트 주소로 자동 이동하지 않습니다.

## 파일과 개발

| 파일 | 역할 |
| --- | --- |
| `index.html` | 원래 지도와 구역 편집 화면, 기본 17개 테마 |
| `restored-plan.json` | GitHub에 저장되는 공동 계획 |
| `sync-core.js` | 데이터 검사와 항목별 변경 병합 |
| `sync.js` | GitHub 읽기·저장, 인증, 충돌 선택, 브라우저 초안 |
| `sync.css` | 공동 저장 바와 연결·충돌 화면 스타일 |
| `.nojekyll` | 정적 파일 게시 설정 |

코드를 수정하려면 GitHub에서 해당 파일의 연필 버튼을 누르고 커밋하면 됩니다.
배포된 `restored-plan.json`이 갱신되기를 기다리지 않고 GitHub API에서 최신 공동 계획을 직접 읽습니다.
저장할 때 최신 파일 SHA를 확인하고, 경합으로 409 응답이 오면 최신 계획을 다시 읽고 병합합니다.
API 한도나 브랜치 보호 규칙으로 저장이 거절되면 화면에 안내합니다.

로컬에서는 폴더에서 `python -m http.server 8000`을 실행하고 http://localhost:8000 에 접속하세요.
로컬에서도 편집 연결 후 공동 저장하면 실제 GitHub 공동 계획이 바뀝니다.

### 검사

```sh
npm test
# 또는 node --test tests/*.test.cjs
python tests/shared-storage.py
```

브라우저 검사에는 Python Playwright와 Chromium이 필요합니다.
`python -m pip install playwright`와 `python -m playwright install chromium`으로 준비할 수 있습니다.
시스템 Chromium이 있으면 `CHROMIUM_PATH=/실행파일/경로`를 지정할 수 있습니다.
브라우저 검사는 GitHub API를 모의하며 실제 저장소에 테스트 데이터를 쓰지 않습니다.
두 브라우저의 병합, 충돌 선택, SHA 경합 재시도, 통신 실패 후 초안 복원, 토큰 미보관, 모바일 화면을 확인합니다.

참고: [GitHub Pages 설정](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), [GitHub 토큰과 제한 사항](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens), [Contents API](https://docs.github.com/en/rest/repos/contents).
