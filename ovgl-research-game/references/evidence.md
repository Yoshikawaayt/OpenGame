# 要件別の根拠文献と解釈

2026年12月18日の要件集に記録された文献・節と解釈を要約した。各項目の「文献」は報告・要望・考察の範囲、「設計への適用」は本要件集での判断を示す。実装例だけで参加者への効果は保証できない。Järvelä らは OVGL 外の補助文献。出典リンクは詳細を調べるためのもので、照合に必要な内容は本文に含む。

## R06　研究目的に応じた操作・タスクの限定

- 区分　導出要件（実装例・実験利用）
- 文献　射撃中心の課題と移動を伴う課題、テニスで移動と打ち分けを分けた例。後二文献のテニスは同一事例。
- 設計への適用　対象外の技能が測定に影響するときに課題を絞る。課題分割の効果は未検証。
- [林ら（2022） FPSゲームの要素分析とそれに基づくオープンなFPSゲームの開発 §5.2](https://openvideogame.cc/_nuxt/5.DVru1mYY.pdf#page=5)
- [飯田・渡邊（2024） アバタの抽象度と研究適用可能性 §3.2.2](https://www.interaction-ipsj.org/proceedings/2024/data/pdf/1B-28.pdf#page=3)
- [飯田ら（EC2024） OVGLの開発とケーススタディ §4.3.3](https://ipsj.ixsq.nii.ac.jp/record/238690/files/IPSJ-EC2024001.pdf#page=8)

## R21　評価対象となる操作を含む実験タスクの設計

- 区分　導出要件（実装例・実験利用）
- 文献　ポインティング中心と移動を含むFPSの各モード、テニスで移動・打ち分けを重視した課題。
- 設計への適用　評価対象の操作と本試行の場面を対応付ける。この手順の効果は未検証。
- [林ら（2022） FPSゲームの要素分析とそれに基づくオープンなFPSゲームの開発 §5.2](https://openvideogame.cc/_nuxt/5.DVru1mYY.pdf#page=5)
- [飯田・渡邊（2024） 異なる抽象度のビデオゲームアバタがプレイヤに与える影響の調査と各アバタの研究適用可能性の分析 §3.2.2](https://www.interaction-ipsj.org/proceedings/2024/data/pdf/1B-28.pdf#page=3)

## R03　実験条件間の意図しない差の抑制

- 区分　導出要件（実装例・方法論）
- 文献　表示速度を変えても打鍵時刻を維持した実装。補助文献は実験刺激の統制に関する方法論。
- 設計への適用　何を固定し何の連動を認めるかを研究目的と測定から決める。
- [飯田ら（2025） 研究用リズムゲームの要件分析と試作 §3.3](https://www.interaction-ipsj.org/proceedings/2025/data/pdf/3B-47.pdf#page=4)
- 補助文献（OVGL外） [Järvelä et al.（2014） A Practical Guide to Using Digital Games as an Experiment Stimulus p.90、pp.92–105](https://todigra.org/index.php/todigra/article/view/1699)

## R08　実験パラメータおよび実験刺激の設定・切り替え

- 区分　導出要件（要件分析・実装例・実験利用）
- 文献　難易度・制限時間の編集、調整項目の不足、楽曲と譜面の読み込み。
- 設計への適用　数値と刺激を同じ切替手順で扱う。対になるデータ、反映時点、固定要素を指定する。
- [岡ら（2022） HCI研究における評価実験用ビデオゲームの要件探究 §3.1(1)、§5.1](https://keita-lab.jp/publications/dyhyblamc/)
- [飯田ら（EC2024） OVGLの開発とケーススタディ §§4.1.1–4.1.3、5.2](https://ipsj.ixsq.nii.ac.jp/record/238690/files/IPSJ-EC2024001.pdf#page=7)
- [飯田ら（2025） 研究用リズムゲームの要件分析と試作 §2.4.1、§3.4](https://www.interaction-ipsj.org/proceedings/2025/data/pdf/3B-47.pdf#page=3)

## R18　アバタの外見と動作の識別への配慮

- 区分　導出要件（比較実験）
- 文献　テニス課題で12名が4種のアバタを評価し、好みや動作の区別などの主観評価に差があった。
- 設計への適用　必要な動作と外見の統制を設計する。骨格単独の因果効果や他ジャンルへの一般化は未確認。
- [飯田・渡邊（2024） アバタの抽象度と研究適用可能性 §§3.2–3.4、§4](https://www.interaction-ipsj.org/proceedings/2024/data/pdf/1B-28.pdf#page=3)

## R02　実験条件と取得データの対応付け

- 区分　導出要件（実装例・設計上の考察）
- 文献　ラウンド別集計と使用設定の明記に関する議論。
- 設計への適用　結果と条件を再結合できることを独立に確認する。共通IDは実装例。
- [林ら（2022） FPSゲームの要素分析とそれに基づくオープンなFPSゲームの開発 §5.3](https://openvideogame.cc/_nuxt/5.DVru1mYY.pdf#page=5)
- [飯田ら（2023） OVGLの開発とユースケース §6.2.2](https://www.interaction-ipsj.org/proceedings/2023/data/pdf/1A-01.pdf#page=6)

## R09　評価指標に必要なデータの取得・出力

- 区分　明示要件（要件分析・実装例・実験利用）
- 文献　データ出力の要望と実装、モード別の命中率や被弾数、課題に対する質問紙評価。
- 設計への適用　評価指標から記録項目を逆算し、外部測定の対象区間を対応付ける。
- [岡ら（2022） HCI研究における評価実験用ビデオゲームの要件探究 §3.1(2)、§5.1](https://keita-lab.jp/publications/dyhyblamc/)
- [Iida et al.（VRST 2023） Open Video Game Library §3.1](https://doi.org/10.1145/3611659.3617194)
- [林ら（2022） FPSゲームの要素分析とそれに基づくオープンなFPSゲームの開発 §§4.1.2–4.1.3、5.2](https://openvideogame.cc/_nuxt/5.DVru1mYY.pdf#page=5)
- [飯田・渡邊（2024） アバタの抽象度と研究適用可能性 §§3.2.2、3.2.5](https://www.interaction-ipsj.org/proceedings/2024/data/pdf/1B-28.pdf#page=3)

## R14　プレイ映像と参加者の反応の記録

- 区分　明示要件（実験利用・実装例）
- 文献　複数視点の同時記録と実験後の振り返り。
- 設計への適用　必要な記録対象と試行境界の識別方法を決める。外部録画も選べる。
- [岡ら（2022） HCI研究における評価実験用ビデオゲームの要件探究 §§3.1(3)、3.2](https://keita-lab.jp/publications/dyhyblamc/)
- [川島・渡邊（2022） あアラウド法の提案と検証 §§4.1、4.3](https://openvideogame.cc/_nuxt/6.CrDNQ2B5.pdf#page=3)
- [飯田ら（2023） OVGLの開発とユースケース §§5.1–5.2](https://www.interaction-ipsj.org/proceedings/2023/data/pdf/1A-01.pdf#page=5)

## R10　設定情報の保存と再適用

- 区分　明示要件（実装例・設計上の考察）
- 文献　調整値の書き出し・読み込みと、設定共有による条件再構成の議論。
- 設計への適用　可変設定は復元して確かめ、固定設定は版と値を残す。実験全体の再現性は別に検討する。
- [飯田ら（2023） OVGLの開発とユースケース §4.7、§6.2.2](https://www.interaction-ipsj.org/proceedings/2023/data/pdf/1A-01.pdf#page=5)
- [飯田ら（EC2024） OVGLの開発とケーススタディ §3.1.3、§5.1](https://ipsj.ixsq.nii.ac.jp/record/238690/files/IPSJ-EC2024001.pdf#page=4)

## R12　乱数による刺激系列の再現

- 区分　明示要件（利用者の要望・要件分析）
- 文献　研究者による乱数制御の要望と条件統制の必要性。
- 設計への適用　再提示された内容を比較する。シードの一致だけでは判定しない。
- [岡ら（2022） HCI研究における評価実験用ビデオゲームの要件探究 §3.1(5) p.4](https://keita-lab.jp/publications/dyhyblamc/)

## R01　試行開始時の状態初期化と次試行への移行

- 区分　導出要件（実装例・実験利用）
- 文献　反復・ラウンド別表示と複数課題を順に実施した事例。
- 設計への適用　試行境界を定義し、初期化と持ち越しを状態別に指定する。
- [林ら（2022） FPSゲームの要素分析とそれに基づくオープンなFPSゲームの開発 §§5.1–5.3](https://openvideogame.cc/_nuxt/5.DVru1mYY.pdf#page=5)
- [川島・渡邊（2022） あアラウド法の提案と検証 §4.3](https://openvideogame.cc/_nuxt/6.CrDNQ2B5.pdf#page=3)

## R11　プレイ時間と試行終了条件の設定

- 区分　導出要件（サーベイ・実験利用）
- 文献　時間固定と所要時間測定の事例。早期終了で必要な映像時間を確保できなかった報告。
- 設計への適用　観測時間と失敗時の処理を合わせて定める。
- [川島ら（2022） 日本のHCI分野におけるビデオゲームを使った評価に関するサーベイ §3.1](https://openvideogame.cc/_nuxt/3.ed5h1UnK.pdf#page=4)
- [飯田ら（EC2024） OVGLの開発とケーススタディ §4.1.3、§5.2](https://ipsj.ixsq.nii.ac.jp/record/238690/files/IPSJ-EC2024001.pdf#page=7)

## R04　実験タスクと操作方法の教示

- 区分　導出要件（実験利用・設計上の考察）
- 文献　練習用・本番用の各ゲームでルールと操作を説明した。
- 設計への適用　ゲーム内表示は教示方法の一案。理解度は別途確認が必要。
- [川島・渡邊（2022） あアラウド法の提案と検証 §4.3 手順(3)(5)](https://openvideogame.cc/_nuxt/6.CrDNQ2B5.pdf#page=3)
- [飯田ら（2023） OVGLの開発とユースケース §3.2.4](https://www.interaction-ipsj.org/proceedings/2023/data/pdf/1A-01.pdf#page=3)

## R05　練習機会の提供と本試行の区別

- 区分　導出要件（実験利用）
- 文献　練習と本番を分けた実験や、両者で標的の出現頻度を変えた事例。
- 設計への適用　初期化と練習記録の集計方法を明記する。初見反応を測る場合は練習を自動追加しない。
- [川島・渡邊（2022） あアラウド法の提案と検証 §4.3 手順(4)(6)(7)](https://openvideogame.cc/_nuxt/6.CrDNQ2B5.pdf#page=3)
- [飯田ら（EC2024） OVGLの開発とケーススタディ §4.1.1](https://ipsj.ixsq.nii.ac.jp/record/238690/files/IPSJ-EC2024001.pdf#page=7)

## R13　反復による意図しない慣れの管理

- 区分　明示要件（設計上の考察・実装例・要件分析）
- 文献　ステージ自動生成や楽曲変更の提案・実装。
- 設計への適用　刺激の選び方と提示順を決める。慣れの低減や難易度の同等性は未検証。
- [岡ら（2021） 研究利用しやすく標準性を目指したビデオゲームの設計と開発 §5.1](https://keita-lab.jp/publications/ryelz1t6bp/)
- [林ら（2022） FPSゲームの要素分析とそれに基づくオープンなFPSゲームの開発 §5.2](https://openvideogame.cc/_nuxt/5.DVru1mYY.pdf#page=5)
- [飯田ら（2025） 研究用リズムゲームの要件分析と試作 §2.4.1](https://www.interaction-ipsj.org/proceedings/2025/data/pdf/3B-47.pdf#page=3)

## R15　実験対象となる画面要素の編集

- 区分　明示要件（実装例・要件分析）
- 文献　照準や背景、インタフェースの変更例。
- 設計への適用　刺激の変更と固定するゲーム規則を分ける。参加者への効果の検証は別途必要。
- [岡ら（2022） HCI研究における評価実験用ビデオゲームの要件探究 §3.3、§§4.4–4.5](https://keita-lab.jp/publications/dyhyblamc/)
- [飯田ら（2023） OVGLの開発とユースケース §4.1](https://www.interaction-ipsj.org/proceedings/2023/data/pdf/1A-01.pdf#page=3)

## R16　指定した入力デバイスと操作方法への対応

- 区分　明示要件（要件分析・実験利用・実装例）
- 文献　独自コントローラによる操作例。
- 設計への適用　課題ごとに機器、入力範囲、動作の対応を追跡する。
- [岡ら（2021） 研究利用しやすく標準性を目指したビデオゲームの設計と開発 §3.2.3](https://keita-lab.jp/publications/ryelz1t6bp/)
- [飯田ら（EC2024） OVGLの開発とケーススタディ §§4.2.1–4.2.3、5.3](https://ipsj.ixsq.nii.ac.jp/record/238690/files/IPSJ-EC2024001.pdf#page=7)
- [飯田ら（2025） 研究用リズムゲームの要件分析と試作 §2.4.2、§3.5](https://www.interaction-ipsj.org/proceedings/2025/data/pdf/3B-47.pdf#page=3)

## R17　外部実験システムへのイベント通知

- 区分　導出要件（サーベイ・設計上の考察）
- 文献　触覚・温度・嗅覚の提示にゲーム内の動作やトリガーを利用した事例。
- 設計への適用　通知対象と受信時点を確認する。通信方式や同期精度は実験に応じて決める。
- [川島ら（2022） 日本のHCI分野におけるビデオゲームを使った評価に関するサーベイ §2.1](https://openvideogame.cc/_nuxt/3.ed5h1UnK.pdf#page=3)
- [岡ら（2022） HCI研究における評価実験用ビデオゲームの要件探究 §2.2](https://keita-lab.jp/publications/dyhyblamc/)

## R20　実験で使う端末・実行環境への対応

- 区分　導出要件（要件分析・実装例）
- 文献　リズムゲームのスマートフォン対応とVRゲームの試作。
- 設計への適用　指定端末への一般化はAI提案。対象環境で課題を完遂できるか確認する。
- [飯田ら（2025） 研究用リズムゲームの要件分析と試作 §2.4.4、§3.6](https://www.interaction-ipsj.org/proceedings/2025/data/pdf/3B-47.pdf#page=3)
- [柴田ら（2024） 研究者の利用を目的としたオープンなVRゲームの試作 §2.3、§3](https://www.interaction-ipsj.org/proceedings/2024/data/pdf/1A-01.pdf#page=2)
