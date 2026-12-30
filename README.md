# INO ARCADE

Forklift Works、Fleet Battle、平安京、PetMessenger、羅占盤（Meiban9）の入口をまとめたゲームセンターです。プレビューは左右のボタンで切り替えられます。作品カードを押すと各作品の公開ページへ進みます。

![ゲームセンターの画面](preview.jpg)

## 開き方

`index.html` をブラウザーで開いてください。ポータルの画像とスタイルは同梱しています。ビルドは不要です。GitHub Pagesで手動公開するときは、このフォルダーの中身を同じ配置で置きます。作品のリンク・説明・並び順は `index.html` の作品一覧で管理します。

手元のゲームへつないで確認する場合は、KiroProjectsフォルダーで `python3 -m http.server 8000 --bind 127.0.0.1` を実行し、<http://127.0.0.1:8000/GameCenter-public/?local=1> を開きます。このモードでは各カードの `data-local` にある同階層の作品に移動します。

## 掲載作品

| 作品 | 公開ページ |
| --- | --- |
| Forklift Works | <https://ino0190.github.io/Forklift-Works/> |
| Fleet Battle | <https://ino0190.github.io/Fleet-Battle/> |
| 平安京 | <https://ino0190.github.io/heiankyo/> |
| PetMessenger | <https://ino0190.github.io/PetMessenger/> |
| 羅占盤（Meiban9） | <https://rasenban.com/> |

## 作品ロゴ

作品一覧と大きなプレビューで同じロゴを使用しています。個別の画像は [assets/logos](assets/logos/) にあります。Forklift Worksは既存のロゴの暗色背景用配色、羅占盤は既存の金色の星盤と題字を横組みにしたものです。暗いカードでも読めるように羅占盤の金色を少し明るくしています。Fleet Battleは黒鉄色の銘板に真鍮色の太い活字を配し、二本煙突の艦影を左の紋章に収めました。平安京は朱雀門の朱印、PetMessengerは手紙を届けるネコをあしらいました。

![5作品のロゴ一覧](logos.png)

## 紹介画像

Forklift Worksの車体をゲームから描画し、ポータル用の背景と組み合わせました。Fleet Battleはゲーム画面、平安京は朱雀門の画面を使用しています。PetMessengerは作品のスクリーンショットから部屋の部分を切り出し、羅占盤は作品の紹介画像を使いました。平安京の地形は国土地理院の数値標高モデルを加工したものです。各画像はWebP形式に変換しています。

PetMessengerと羅占盤の画像は © 2026 Ikuo Inouchi。各作品の表示条件は同梱文書を参照してください。[PetMessenger](assets/PetMessenger_LICENSE.md)・[羅占盤](assets/meiban9_LICENSE.md)
