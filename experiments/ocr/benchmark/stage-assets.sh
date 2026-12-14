#!/usr/bin/env bash
set -euo pipefail
variant="$1"
base=experiments/ocr/benchmark/public/assets
mkdir -p "$base"/{core,lang,ort,models}
if [[ "$variant" == tess-* ]]; then
 cp node_modules/tesseract.js/dist/worker.min.js "$base/"
 cp node_modules/tesseract.js-core/tesseract-core*.js "$base/core/"
 cp node_modules/tesseract.js-core/tesseract-core*.wasm "$base/core/"
 for lang in eng vie; do
  case "$variant" in
   tess-int) cp "node_modules/@tesseract.js-data/$lang/4.0.0_best_int/$lang.traineddata.gz" "$base/lang/";;
   tess-fast|tess-best)
    case "$variant" in
     tess-fast) source=tessdata_fast; rev=87416418657359cb625c412a48b6e1d6d41c29bd;;
     tess-best) source=tessdata_best; rev=e12c65a915945e4c28e237a9b52bc4a8f39a0cec;;
    esac
    curl -fL --retry 2 --max-time 120 "https://raw.githubusercontent.com/tesseract-ocr/$source/$rev/$lang.traineddata" -o "$base/lang/$lang.traineddata"
    gzip -n "$base/lang/$lang.traineddata";;
   *) exit 2;;
  esac
 done
elif [[ "$variant" == paddle-tiny ]]; then
 cp node_modules/onnxruntime-web/dist/ort-wasm*.wasm "$base/ort/"
 cp node_modules/onnxruntime-web/dist/ort-wasm*.mjs "$base/ort/"
 model_base=https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0
 for kind in det rec; do
  curl -fL --retry 2 --max-time 120 "$model_base/PP-OCRv6_tiny_""$kind""_onnx_infer.tar" -o "$base/models/$kind.tar"
  tar -tf "$base/models/$kind.tar" | grep 'inference'
 done
else exit 2
fi
find "$base" -type f -print0 | sort -z | xargs -0 sha256sum
du -sb "$base"
