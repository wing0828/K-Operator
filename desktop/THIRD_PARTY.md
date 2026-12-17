# 외부 프로젝트와 변경 내역

일모아 0.2에 사용한 소스의 기준 버전과 변경 범위입니다. 일모아 자체 제작 부분에는 [비상업적 이용허락](../LICENSE)이 적용됩니다. 아래 외부 코드, 모델과 의존성은 원 권리자의 이용 조건을 따릅니다. 일모아의 이용 조건으로 외부 자료에 대한 기존 권한을 변경하지 않습니다.

## 화면과 음성

| 프로젝트와 기준 버전 | 참고한 부분 | 일모아에서 적용한 방식 |
| --- | --- | --- |
| [Freefall · 8fc22dd](https://github.com/walidboulanouar/freefall/tree/8fc22dd0255aebf05d1aa777dd2920ebdcdd472a) · [MIT](third-party/freefall.LICENSE) | [FrameGate.swift](https://github.com/walidboulanouar/freefall/blob/8fc22dd0255aebf05d1aa777dd2920ebdcdd472a/app/Sources/FreefallClient/FrameGate.swift), 에이전트 연결 | [화면 대조](lib/perception.cjs)에 256×160 밝기 격자 계산을 이식했습니다. 바뀐 셀의 수와 목표 주변 원본 픽셀도 확인합니다. [MCP](tools/mcp.cjs)는 텍스트 초안 한 방향으로 제한했습니다. |
| [Opensky · 8ffbe2c](https://github.com/saadkamal/opensky/tree/8ffbe2c883efc585fba64ecfbaec617b4bfb1991) · [MIT](third-party/opensky.LICENSE) | [pointing.js](https://github.com/saadkamal/opensky/blob/8ffbe2c883efc585fba64ecfbaec617b4bfb1991/app/pointing.js), label-worker, codex, local-services, controls/guard, gnome-portal | [한글 표적 대조](lib/perception.cjs), [로컬 OCR](lib/ocr.cjs), [Codex](lib/codex.cjs), [Ollama](lib/ollama.cjs)의 기반입니다. [GNOME 도우미](lib/gnome.py)를 수정해 키보드와 권한 저장을 제외하고 화면 한 곳과 승인된 포인터 동작에 한정했습니다. |
| [Altitude · 2bc7d2f](https://github.com/carbongotfound/altitude/tree/2bc7d2fad6f7316f2bdc336d62c91a6e3daef21b) · [Apache 2.0](third-party/altitude.LICENSE) | [Annotations.swift](https://github.com/carbongotfound/altitude/blob/2bc7d2fad6f7316f2bdc336d62c91a6e3daef21b/Sources/AltitudeApp/Annotations.swift)의 HandArrow | Swift의 곡선 화살표를 [SVG 경로](lib/perception.cjs)로 옮겼습니다. [투명 표시 창](ui/overlay.html)은 마우스 입력을 통과시키며 글자 폭에 맞춘 타원을 표시합니다. |
| [localdive · ae156ea](https://github.com/EschatiaLabs/localdive/tree/ae156ea9612c0efcd75b71d9ae5d517376353b57) · [Apache 2.0](third-party/localdive.LICENSE) | [voice/commands.py](https://github.com/EschatiaLabs/localdive/blob/ae156ea9612c0efcd75b71d9ae5d517376353b57/src/localdive/voice/commands.py), voice/stt, mcp_server | [중단·지우기·초기화](lib/language.cjs)를 한국어 문장 전체로 판별하도록 확장했습니다. [오프라인 음성 인식](lib/voice.cjs)은 한국어로 지정한 Whisper를 별도 프로세스에서 사용합니다. |
| [Opendive · bfcff28](https://github.com/BOT-HARI-01/opendive/tree/bfcff28a372b513e18272d22c9aef7701f2fdd55) · [MIT](third-party/opendive.LICENSE) | [voice/recorder.ts](https://github.com/BOT-HARI-01/opendive/blob/bfcff28a372b513e18272d22c9aef7701f2fdd55/src/voice/recorder.ts), core/workflows, core/frameDiff, platform/portal | [30ms 단위 음성 감지](ui/speech.js)를 Web Audio에 맞춰 변경했습니다. [여러 단계 처리](lib/language.cjs)는 저장하지 않고 단계마다 새로 대조합니다. 화면 차이 검출은 비교 시험에 사용했습니다. |
| [K-Skill · 8012c07](https://github.com/NomaDamas/k-skill/tree/8012c07d45412436a096b3a0a8130a73c1e223f8) · [MIT](third-party/k-skill.LICENSE) | [korean-character-count](https://github.com/NomaDamas/k-skill/blob/8012c07d45412436a096b3a0a8130a73c1e223f8/korean-character-count/scripts/korean_character_count.js), korean-holiday-calendar | [문자 수 계산](lib/count.cjs)에서 명령줄과 파일 접근을 제거했습니다. [공휴일 조회](lib/holidays.cjs)는 선택 연월만 사용하는 조회 인터페이스에 맞췄습니다. |

원 저작권 고지와 라이선스 전문은 [third-party](third-party)에 있습니다. 위 프로젝트의 전체 앱, 빌드 결과물, 계정 정보는 포함하지 않습니다. 각 프로젝트의 공식 제품 또는 제휴 서비스가 아닙니다.

## 외부 실행 구성 요소

정확한 버전과 패키지 무결성 값은 [package-lock.json](../package-lock.json)을 참조하세요. 배포본을 만들 때 외부 소프트웨어에 딸린 라이선스, 고지와 모델별 조건도 함께 확인하세요.

- [Electron](https://github.com/electron/electron)과 Chromium, [@jitsi/robotjs](https://github.com/jitsi/robotjs) — 데스크톱 창, 화면 읽기와 포인터 입력
- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), [monkt/paddleocr-onnx](https://huggingface.co/monkt/paddleocr-onnx/tree/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65), [ONNX Runtime](https://github.com/microsoft/onnxruntime) — 한국어 탐지 및 인식. [다운로드 파일과 검증 값](tools/ocr.cjs)
- [tesseract-wasm](https://github.com/robertknight/tesseract-wasm), [Tesseract 언어 데이터](https://github.com/tesseract-ocr/tessdata_fast), @tesseract.js-data/kor·eng — 기본 OCR
- [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), [Whisper](https://github.com/openai/whisper), [음성 인식 모델 배포본](https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models) — 다국어 base의 정수 양자화 모델. [다운로드 파일과 검증 값](tools/voice.py)
- [Codex CLI](https://github.com/openai/codex), [Ollama](https://github.com/ollama/ollama) — 사용자가 별도로 준비한 안내 도구
- [한국천문연구원 특일 정보](https://www.data.go.kr/data/15012690/openapi.do) — 온라인 공휴일 조회 원천
- 우주항공청 [2026년 월력요항](https://www.kasa.go.kr/bbs/BBSMSTR_000000000010/view.do?nttId=B000000001860Pe2zT3), [2027년 월력요항 및 2026년 변경 안내](https://www.kasa.go.kr/prog/plcyBrf/brief/kor/sub01_01_04/view.do?plcyBrfNo=431), 한국천문연구원 [2027년 달력 자료](https://astro.kasi.re.kr/kor/life/post/calendarData?search_year=2027) — 기기 내 참고용 날짜. 일반 일요일을 제외하며 임시 지정이나 이후 변경은 반영하지 않습니다.
