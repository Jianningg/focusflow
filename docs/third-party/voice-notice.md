# 示範影片配音來源

重做版使用本機 Kokoro v1.1-zh（zf_001）合成中文旁白，透過 sherpa-onnx 1.13.8 執行。背景配樂與提示音由 `scripts/render-demo-v2.py` 以振盪器自行合成。字幕為繁體中文。

- 原模型：https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh
- 官方 ONNX 發行：https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models
- 模型檔：kokoro-int8-multi-lang-v1_1.tar.bz2
- 官方發行 SHA256：259c9c8bc906d6078e4e0570421885dabb68b539c2f970fcbb890a58eeaf3e9c
- 已保留發行包的 [Apache 2.0 授權文字](kokoro-model-LICENSE.txt)。

模型與工具放於忽略的 `.local/`，不提交大型權重。影片中的操作畫面來自實際執行的本機系統；配音、字幕與重點框為後製，不代表已接通生成式 AI。
