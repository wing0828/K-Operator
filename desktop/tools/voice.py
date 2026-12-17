"""Download only the three verified Whisper assets used by the local recognizer."""
import hashlib
from pathlib import Path
import sys
import tarfile
import tempfile
import urllib.request

archive = "sherpa-onnx-whisper-base.tar.bz2"
digest = "911b2083efd7c0dca2ac3b358b75222660dc09fb716d64fbfc417ba6c99ff3de"
base = Path(__file__).resolve().parents[1] / "models"
assets = {
    "base-encoder.int8.onnx": "0b8fb1304b6109976038efff5ace81720e00386f3ff6b54ee8c75291ca0a1e11",
    "base-decoder.int8.onnx": "9759d217388a01b3a4c7c15533201067b48ae819c4daafc8624e64b9409dc02d",
    "base-tokens.txt": "b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126",
}

def check(data, expected):
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError("모델의 SHA-256 검사가 실패했습니다.")

def main():
    base.mkdir(exist_ok=True)
    if all((base / name).exists() and hashlib.sha256((base / name).read_bytes()).hexdigest()==sha for name,sha in assets.items()):
        print("음성 모델이 이미 준비되어 있습니다.")
        return
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp) / archive
        if len(sys.argv)==2:
            path=Path(sys.argv[1])
        else:
            url="https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/"+archive
            with urllib.request.urlopen(url,timeout=120) as response, path.open("wb") as dest:
                while chunk:=response.read(256*1024):
                    dest.write(chunk)
                    if dest.tell()>220_000_000:
                        raise ValueError("예상 크기를 초과했습니다.")
        check(path.read_bytes(),digest)
        # Read bzip2 once. Random access here decompresses the archive repeatedly.
        needed = {"sherpa-onnx-whisper-base/" + name: name for name in assets}
        with tarfile.open(path, "r|bz2") as source:
            for member in source:
                name = needed.pop(member.name, None)
                if name is None:
                    continue
                if not member.isfile() or not 0 < member.size < 150_000_000:
                    raise ValueError("음성 모델의 파일 형식이 올바르지 않습니다.")
                data = source.extractfile(member).read()
                check(data, assets[name])
                (base / name).write_bytes(data)
                if not needed:
                    break
        if needed:
            raise ValueError("음성 모델 파일이 누락되었습니다.")
    print("한국어 음성 모델 준비 완료")

if __name__=="__main__":
    main()
