# 외부 소프트웨어 고지

코리아시바유즈의 자체 제작 부분에는 [비상업적 이용허락](../LICENSE)이 적용됩니다. 외부 코드, 모델과 의존성에는 각 권리자의 이용 조건이 적용됩니다.

## 저작권과 라이선스

- [Freefall · 8fc22dd](https://github.com/walidboulanouar/freefall/tree/8fc22dd0255aebf05d1aa777dd2920ebdcdd472a) · [MIT](third-party/freefall.LICENSE)
- [Opensky · 8ffbe2c](https://github.com/saadkamal/opensky/tree/8ffbe2c883efc585fba64ecfbaec617b4bfb1991) · [MIT](third-party/opensky.LICENSE)
- [Altitude · 2bc7d2f](https://github.com/carbongotfound/altitude/tree/2bc7d2fad6f7316f2bdc336d62c91a6e3daef21b) · [Apache 2.0](third-party/altitude.LICENSE)
- [localdive · ae156ea](https://github.com/EschatiaLabs/localdive/tree/ae156ea9612c0efcd75b71d9ae5d517376353b57) · [Apache 2.0](third-party/localdive.LICENSE)
- [Opendive · bfcff28](https://github.com/BOT-HARI-01/opendive/tree/bfcff28a372b513e18272d22c9aef7701f2fdd55) · [MIT](third-party/opendive.LICENSE)
- [K-Skill · 8012c07](https://github.com/NomaDamas/k-skill/tree/8012c07d45412436a096b3a0a8130a73c1e223f8) · [MIT](third-party/k-skill.LICENSE)

원 저작권 고지와 라이선스 전문은 [third-party](third-party)에 있습니다. 변경한 코드는 해당 파일에 표시했습니다.

## 외부 실행 구성 요소

정확한 버전과 패키지 무결성 값은 [package-lock.json](../package-lock.json)을 참조하세요. 배포본을 만들 때 외부 소프트웨어에 딸린 라이선스, 고지와 모델별 조건도 함께 확인하세요.

- [Electron](https://github.com/electron/electron)과 Chromium, [@jitsi/robotjs](https://github.com/jitsi/robotjs) — 데스크톱 창, 화면 읽기와 포인터 입력
- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), [monkt/paddleocr-onnx](https://huggingface.co/monkt/paddleocr-onnx/tree/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65), [ONNX Runtime](https://github.com/microsoft/onnxruntime) — 한국어 탐지 및 인식. [다운로드 파일과 검증 값](tools/ocr.cjs)
- [tesseract-wasm](https://github.com/robertknight/tesseract-wasm), [Tesseract 언어 데이터](https://github.com/tesseract-ocr/tessdata_fast), @tesseract.js-data/kor·eng — 기본 OCR
- [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), [Whisper](https://github.com/openai/whisper), [음성 인식 모델 배포본](https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models) — 다국어 base의 정수 양자화 모델. [다운로드 파일과 검증 값](tools/voice.py)
- [카카오 JavaScript SDK 2.8.1](https://developers.kakao.com/docs/ko/javascript/download) — 공식 공유를 열 때 별도 브라우저에서 카카오 CDN의 파일을 불러옵니다. SDK와 PC 카카오톡은 앱에 포함하지 않습니다. [카카오톡 공유 안내](https://developers.kakao.com/docs/ko/tutorial/js-share)
- [Codex CLI](https://github.com/openai/codex), [Ollama](https://github.com/ollama/ollama) — 사용자가 별도로 준비한 안내 도구
- [한국천문연구원 특일 정보](https://www.data.go.kr/data/15012690/openapi.do) — 온라인 공휴일 조회 원천
- 우주항공청 [2026년 월력요항](https://www.kasa.go.kr/bbs/BBSMSTR_000000000010/view.do?nttId=B000000001860Pe2zT3), [2027년 월력요항 및 2026년 변경 안내](https://www.kasa.go.kr/prog/plcyBrf/brief/kor/sub01_01_04/view.do?plcyBrfNo=431), 한국천문연구원 [2027년 달력 자료](https://astro.kasi.re.kr/kor/life/post/calendarData?search_year=2027) — 기기 내 참고용 날짜. 일반 일요일을 제외하며 임시 지정이나 이후 변경은 반영하지 않습니다.
