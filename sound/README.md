# 音の差し替え

このフォルダに音のファイル（mp3 / m4a / wav）を置き、`list.json` に名前を書くと、アプリの音が入れ替わります。書いていない音は、今まで通りアプリが計算で作ります。

例：`{"strike":"strike.mp3","bgm":"home.mp3"}`

| 名前 | 鳴る時 |
|---|---|
| bgm | メニューの画面（くり返し。カメラとシミュレーターでは止まる） |
| tap / start / stop / result | ボタン / 計測の開始 / 終了 / 結果 |
| strike / spare / gut / badge | ストライク / スペア / ガター / バッジ |
| sim_roll / sim_hit / sim_gut | シミュレーター：転がる / ピンに当たる / 溝に落ちる |
| sim_cheer / sim_ooh / sim_few / sim_sigh | シミュレーターの観客：歓声 / おぉ〜 / まばらな拍手 / ため息 |

商用利用できる音だけを使ってください。
