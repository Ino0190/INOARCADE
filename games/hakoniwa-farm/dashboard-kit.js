/*!
 * dashboard-kit.js — ダッシュボード部品キット本体（単一IIFE・1行読み込み）
 *
 * 使い方: <script src="DashboardKit/dashboard-kit.js"></script>
 * グローバルは window.DK のみ。ビルド不要・外部ライブラリ非依存。
 *
 * 構造方針:
 * - 本体はブラウザ向けの単一即時実行関数（IIFE）
 * - 中核ロジック（継承導出・系列スタイル解決・単調補間・期間バリデーション・
 *   テーマ検証）は純関数として内部に定義し、Node実行時のみ
 *   `typeof module !== 'undefined'` ガードでエクスポートしてテスト可能にする
 */
(function () {
  'use strict';

  // ======================================================================
  // 二重読み込みガード（要件1-6）
  // 同一ページで2回以上読み込まれた場合、2回目以降は初期化を一切行わず
  // 1回目の初期化状態（window.DK）をそのまま保持する。エラーも警告も出さない。
  // 非対応環境で置いた { supported: false } も再読み込みで上書きしない。
  // ======================================================================
  if (typeof window !== 'undefined' && window.DK) return;

  // ======================================================================
  // 内部純関数（Nodeテスト対象）
  // タスク2.x で実装する。ここは骨格のみ。
  // ======================================================================

  // --- テーマ定義検証（validateTheme）の定義表 ---
  // UIパレット（UI_Palette）の全必須キー（design.md「Data Models」ThemeDef の ui 準拠）
  var UI_PALETTE_KEYS = [
    'bgPage', 'bgCard', 'bgHeader', 'bgToolbar', 'bgTableHeader',
    'textPrimary', 'textBody', 'textSub', 'textOnHeader',
    'border', 'shadow', 'radius', 'accent',
    'alertDanger', 'alertWarn', 'alertOk',
    'btnBg', 'btnText', 'inputBg', 'inputBorder',
  ];
  // グラフパレット（Chart_Palette）の必須キー（独立モード時・要件2-10）
  var CHART_PALETTE_KEYS = ['colors', 'dashes', 'fills', 'markers'];

  // UIパレットの任意項目（登録検証の必須項目には加えない・指定時のみ引き継ぐ）。
  // fontFamily=タスク17.2 / headerLine・cardBorder=タスク40.1（EP-001 忠実化・要件27-1, 27-2）
  var UI_OPTIONAL_KEYS = ['fontFamily', 'headerLine', 'cardBorder'];

  // UIパレットの任意項目 fontFamily の既定 sans スタック（タスク17.2・要件14-3）。
  // demo.html の body と同じ現行 sans スタック。テーマの ui.fontFamily 省略時は
  // --dk-font-family へこの値が書き出される＝fontFamily 無指定テーマへの切替で
  // 明朝体等から既定 sans へ確実に戻る。
  var DK_DEFAULT_FONT_FAMILY = "'Yu Gothic','游ゴシック','Noto Sans JP',sans-serif";

  /** 値が空でない文字列かどうか */
  function isNonEmptyString(v) {
    return typeof v === 'string' && v.length > 0;
  }

  /**
   * テーマ定義の検証（タスク2.1）
   *
   * 純関数: 入力 themeDef を変更せず、検証を通過した場合は正規化済みの
   * 新しいテーマ定義オブジェクトを返す。検証に失敗した場合は欠落項目名を
   * 含む Error を throw する（呼び出し側 DK.registerTheme がそのまま throw できる形）。
   *
   * 検証内容:
   * - 必須項目 id・label・ui の欠落検出（要件3-9）
   * - UIパレット全項目（UI_PALETTE_KEYS）の欠落検出
   * - 独立モード（chart にオブジェクト指定）時の colors・dashes・fills・markers の
   *   欠落検出（要件2-10）。空配列も実質未定義として欠落扱いにする
   * - chart 省略時は継承モード 'inherit' を既定として解決（要件2-4, 2-8）
   */
  function validateTheme(themeDef) {
    if (themeDef === null || typeof themeDef !== 'object' || Array.isArray(themeDef)) {
      throw new Error('[DashboardKit] テーマ定義はオブジェクトで指定してください');
    }

    var missing = [];

    // --- 必須項目: id・label（識別名と表示名） ---
    if (!isNonEmptyString(themeDef.id)) missing.push('id');
    if (!isNonEmptyString(themeDef.label)) missing.push('label');

    // --- 必須項目: ui（UIパレット・全項目必須） ---
    var ui = themeDef.ui;
    if (ui === null || ui === undefined || typeof ui !== 'object' || Array.isArray(ui)) {
      missing.push('ui');
    } else {
      for (var i = 0; i < UI_PALETTE_KEYS.length; i++) {
        var key = UI_PALETTE_KEYS[i];
        if (!isNonEmptyString(ui[key])) missing.push('ui.' + key);
      }
    }

    // --- chart: 省略時は継承モード（'inherit'）を既定とする（要件2-8） ---
    var chart = themeDef.chart === undefined ? 'inherit' : themeDef.chart;
    if (chart !== 'inherit') {
      if (chart === null || typeof chart !== 'object' || Array.isArray(chart)) {
        // 'inherit' でもオブジェクトでもない指定は定義ミスとして即座に知らせる
        throw new Error(
          "[DashboardKit] テーマ「" + (themeDef.id || '(idなし)') +
          "」の chart は 'inherit' またはグラフパレットのオブジェクトで指定してください"
        );
      }
      // 独立モード: グラフパレット必須項目の欠落検出（要件2-10）
      for (var j = 0; j < CHART_PALETTE_KEYS.length; j++) {
        var ckey = CHART_PALETTE_KEYS[j];
        var cval = chart[ckey];
        if (!Array.isArray(cval) || cval.length === 0) missing.push('chart.' + ckey);
      }
    }

    if (missing.length > 0) {
      throw new Error(
        '[DashboardKit] テーマ定義に必須項目が欠けています: ' + missing.join(', ')
      );
    }

    // --- 正規化済みテーマ定義を新しいオブジェクトとして返す（入力は変更しない） ---
    var normalizedUi = {};
    for (var k = 0; k < UI_PALETTE_KEYS.length; k++) {
      normalizedUi[UI_PALETTE_KEYS[k]] = ui[UI_PALETTE_KEYS[k]];
    }
    // 任意項目（UI_OPTIONAL_KEYS・タスク17.2, 40.1）: 指定時のみ引き継ぐ。
    // 検証の必須項目には加えない（後方互換・既存テーマは無指定のまま動作）
    for (var ok = 0; ok < UI_OPTIONAL_KEYS.length; ok++) {
      var okey = UI_OPTIONAL_KEYS[ok];
      if (isNonEmptyString(ui[okey])) normalizedUi[okey] = ui[okey];
    }
    var normalizedChart;
    if (chart === 'inherit') {
      normalizedChart = 'inherit';
    } else {
      normalizedChart = {
        colors: chart.colors.slice(),
        dashes: chart.dashes.slice(),
        fills: chart.fills.slice(),
        markers: chart.markers.slice(),
      };
    }
    return {
      id: themeDef.id,
      label: themeDef.label,
      ui: normalizedUi,
      chart: normalizedChart,
    };
  }

  // ----------------------------------------------------------------------
  // 色ヘルパー（タスク2.3・すべて純関数）
  // 継承導出とコントラスト検証で使う。後続タスク（8.6の検証等）でも共用する。
  // ----------------------------------------------------------------------

  /** hex色（#rgb / #rrggbb）→ {r,g,b}（0〜255）。パース不能なら null */
  function hexToRgb(hex) {
    var m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(String(hex).trim());
    if (!m) return null;
    var s = m[1];
    if (s.length === 3) {
      s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
    }
    return {
      r: parseInt(s.slice(0, 2), 16),
      g: parseInt(s.slice(2, 4), 16),
      b: parseInt(s.slice(4, 6), 16),
    };
  }

  /** 0〜255 の整数を2桁hexへ */
  function toHex2(n) {
    var h = n.toString(16);
    return h.length === 1 ? '0' + h : h;
  }

  /** {r,g,b} → #rrggbb */
  function rgbToHex(rgb) {
    return '#' + toHex2(rgb.r) + toHex2(rgb.g) + toHex2(rgb.b);
  }

  /** RGB（0〜255）→ HSL（h: 0〜360度・s/l: 0〜1） */
  function rgbToHsl(rgb) {
    var r = rgb.r / 255, g = rgb.g / 255, b = rgb.b / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var l = (max + min) / 2;
    var d = max - min;
    var h = 0, s = 0;
    if (d !== 0) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s, l: l };
  }

  /** HSL（h: 度・s/l: 0〜1）→ RGB（0〜255・四捨五入） */
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    var m = l - c / 2;
    var r1, g1, b1;
    if (h < 60) { r1 = c; g1 = x; b1 = 0; }
    else if (h < 120) { r1 = x; g1 = c; b1 = 0; }
    else if (h < 180) { r1 = 0; g1 = c; b1 = x; }
    else if (h < 240) { r1 = 0; g1 = x; b1 = c; }
    else if (h < 300) { r1 = x; g1 = 0; b1 = c; }
    else { r1 = c; g1 = 0; b1 = x; }
    return {
      r: Math.round((r1 + m) * 255),
      g: Math.round((g1 + m) * 255),
      b: Math.round((b1 + m) * 255),
    };
  }

  /** WCAG相対輝度（0〜1） */
  function relativeLuminance(rgb) {
    function lin(v) {
      var c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
  }

  /**
   * WCAGコントラスト比（1〜21）。引数はhex色文字列（#rgb / #rrggbb）。
   * 後続タスク（同梱テーマのコントラスト検証・要件8-6）でも使う共用ヘルパー。
   */
  function contrastRatio(hexA, hexB) {
    var a = hexToRgb(hexA);
    var b = hexToRgb(hexB);
    if (!a || !b) {
      throw new Error(
        '[DashboardKit] contrastRatio: hex色（#rgb / #rrggbb）を指定してください: ' +
        hexA + ' / ' + hexB
      );
    }
    var la = relativeLuminance(a);
    var lb = relativeLuminance(b);
    var hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  /** 数値を [min, max] にクランプ */
  function clampNum(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  /**
   * 背景色（hex）がダーク系かを判定する純関数（タスク23.2・要件11-11）。
   * relativeLuminance が 0.5 未満ならダーク系。hex でパースできない色
   * （rgb() 等）はライト系扱いにフォールバックする（安全側＝正本の既定色）。
   */
  function isDarkBg(hex) {
    var rgb = hexToRgb(hex);
    if (!rgb) return false;
    return relativeLuminance(rgb) < 0.5;
  }

  /**
   * hex 色に bgHex を ratio（0〜1）で混色した hex を返す純関数
   * （タスク23.4・要件12-7, 12-8）。RGB線形補間・各成分は四捨五入。
   * ratio=0 で元の色・ratio=1 で bgHex。どちらかがパース不能なら
   * 元の hex をそのまま返す（tint なしで描画を継続する）。
   */
  function tintColor(hex, bgHex, ratio) {
    var c = hexToRgb(hex);
    var b = hexToRgb(bgHex);
    if (!c || !b) return hex;
    var r = clampNum(typeof ratio === 'number' && isFinite(ratio) ? ratio : 0, 0, 1);
    return rgbToHex({
      r: Math.round(c.r + (b.r - c.r) * r),
      g: Math.round(c.g + (b.g - c.g) * r),
      b: Math.round(c.b + (b.b - c.b) * r),
    });
  }

  // グラフパレット導出の定数（design.md「継承導出規則」準拠）
  var DERIVE_SERIES_COUNT = 6;          // 系列色は6色生成
  var DERIVE_S_MIN = 0.60, DERIVE_S_MAX = 0.75;   // 彩度クランプ帯域（S 60〜75%）
  var DERIVE_L_MIN = 0.40, DERIVE_L_MAX = 0.50;   // 明度クランプ帯域（L 40〜50%）
  var DERIVE_MIN_CONTRAST = 3;          // bgCard とのコントラスト比下限（3:1）
  var DERIVE_FILL_ALPHA = 0.12;         // 塗り = 系列色の透明度12%版
  // マーカー固定順（正本 2026-07 確定ルール）
  var DERIVE_MARKERS = ['circle', 'diamond', 'triangle', 'square', 'triangleDown'];

  /**
   * 系列色1色を確定する: HSL をクランプ帯域へ収め、bgCard との
   * コントラスト比 3:1 を満たすまで明度を段階的に調整する。
   *
   * 補正の考え方: bgCard が明るければ暗く、暗ければ明るくする方向へ
   * L を 0.02 刻みで動かす。帯域（0.40〜0.50）内で満たせない場合は
   * 帯域を離れてでもコントラスト確保を優先する（要件2-7 の保証が優先）。
   */
  function resolveSeriesColor(h, s, l, bgCardRgb, bgCardLum) {
    s = clampNum(s, DERIVE_S_MIN, DERIVE_S_MAX);
    l = clampNum(l, DERIVE_L_MIN, DERIVE_L_MAX);
    // bgCard が明るい（輝度0.5超）なら色を暗く、暗いなら明るくする
    var step = bgCardLum > 0.5 ? -0.02 : 0.02;
    var rgb = hslToRgb(h, s, l);
    var guard = 0;
    while (guard < 60) {
      var lum = relativeLuminance(rgb);
      var hi = Math.max(lum, bgCardLum), lo = Math.min(lum, bgCardLum);
      if ((hi + 0.05) / (lo + 0.05) >= DERIVE_MIN_CONTRAST) break;
      l = clampNum(l + step, 0, 1);
      rgb = hslToRgb(h, s, l);
      guard++;
      // 端（黒/白）に到達したらこれ以上は動かせない
      if (l <= 0 || l >= 1) break;
    }
    return rgb;
  }

  /**
   * UIパレットからグラフパレットを導出する純関数（タスク2.3・要件2-5, 2-7）
   *
   * 導出規則（design.md「継承導出規則」）:
   * - 系列色: ui.accent を1色目とし、HSL色相環上で等間隔（360/6=60度刻み）に
   *   回して計6色生成。彩度 S 60〜75%・明度 L 40〜50% の帯域にクランプし、
   *   ui.bgCard とのコントラスト比 3:1 以上を保証（満たすまで明度を補正）
   * - 線種: 既定 ['solid']（系列側の指定が優先・要件6-5）
   * - 塗り: 系列色の透明度12%版（rgba文字列）
   * - マーカー: 固定順 ['circle','diamond','triangle','square','triangleDown']
   *
   * 決定性: 入力が同じなら常に同じ結果を返す（乱数・日時・外部状態を使わない）。
   * 同一の UI_Palette に対して常に同一の Chart_Palette を導出する（要件2-7）。
   */
  function deriveChartPalette(ui) {
    if (ui === null || typeof ui !== 'object') {
      throw new Error('[DashboardKit] deriveChartPalette: UIパレットのオブジェクトを指定してください');
    }
    var accentRgb = hexToRgb(ui.accent);
    var bgCardRgb = hexToRgb(ui.bgCard);
    if (!accentRgb || !bgCardRgb) {
      throw new Error(
        '[DashboardKit] deriveChartPalette: accent / bgCard は hex色（#rgb / #rrggbb）で指定してください: ' +
        'accent=' + ui.accent + ', bgCard=' + ui.bgCard
      );
    }

    var accentHsl = rgbToHsl(accentRgb);
    var bgCardLum = relativeLuminance(bgCardRgb);

    var colors = [];
    var fills = [];
    for (var i = 0; i < DERIVE_SERIES_COUNT; i++) {
      // accent の色相を基点に等間隔（60度刻み）で回す
      var h = accentHsl.h + (360 / DERIVE_SERIES_COUNT) * i;
      var rgb = resolveSeriesColor(h, accentHsl.s, accentHsl.l, bgCardRgb, bgCardLum);
      colors.push(rgbToHex(rgb));
      // 塗りは系列色の透明度12%版
      fills.push('rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + DERIVE_FILL_ALPHA + ')');
    }

    return {
      colors: colors,
      dashes: ['solid'],
      fills: fills,
      markers: DERIVE_MARKERS.slice(),
    };
  }

  /**
   * 系列スタイル解決（タスク2.6・要件2-9, 6-4, 6-5, 6-12）
   *
   * 系列 i のスタイルをグラフパレット（Chart_Palette）から解決する純関数。
   * 入力（series・chartPalette）は変更しない。
   *
   * 解決規則（design.md「系列（Series）と系列スタイル解決」）:
   * - color  = colors[i mod colors.length]   … 超過系列は先頭から循環（要件2-9, 6-12）
   * - marker = markers[i mod markers.length]
   * - fill   = fills[i mod fills.length]
   * - dash   = 系列側の線種指定を優先（要件6-5）:
   *     series.dash === true       → 'dashed'（破線=予測系列）
   *     series.dash が文字列       → その値をそのまま使う
   *     false・省略                → dashes[i mod dashes.length]（既定 'solid' = 実線）
   */
  function resolveSeriesStyle(series, index, chartPalette) {
    if (chartPalette === null || typeof chartPalette !== 'object' || Array.isArray(chartPalette)) {
      throw new Error(
        '[DashboardKit] resolveSeriesStyle: グラフパレットのオブジェクトを指定してください'
      );
    }
    if (typeof index !== 'number' || !isFinite(index) || index < 0 || Math.floor(index) !== index) {
      throw new Error(
        '[DashboardKit] resolveSeriesStyle: 系列番号 index は0以上の整数で指定してください: ' + index
      );
    }
    var colors = chartPalette.colors;
    var markers = chartPalette.markers;
    var fills = chartPalette.fills;
    if (!Array.isArray(colors) || colors.length === 0 ||
        !Array.isArray(markers) || markers.length === 0 ||
        !Array.isArray(fills) || fills.length === 0) {
      throw new Error(
        '[DashboardKit] resolveSeriesStyle: colors / markers / fills は1件以上の配列で指定してください'
      );
    }

    // --- 色・マーカー・塗り: [i mod 定義数] の循環割り当て ---
    var color = colors[index % colors.length];
    var marker = markers[index % markers.length];
    var fill = fills[index % fills.length];

    // --- 線種: 系列側の指定を優先。指定がなければパレットの既定（実線）へ ---
    var dash;
    var seriesDash = (series !== null && typeof series === 'object') ? series.dash : undefined;
    if (seriesDash === true) {
      dash = 'dashed';
    } else if (typeof seriesDash === 'string' && seriesDash.length > 0) {
      dash = seriesDash;
    } else {
      var dashes = chartPalette.dashes;
      dash = (Array.isArray(dashes) && dashes.length > 0)
        ? dashes[index % dashes.length]
        : 'solid';
    }

    return { color: color, marker: marker, fill: fill, dash: dash };
  }

  /**
   * 単調3次補間（Fritsch–Carlson法）によるSVGパス文字列生成（純関数）。
   * 正本 TKK/TKK様検討/260808_ep001.html の monotonePath() を移植。
   * 山谷を捏造せず（オーバーシュートなし）に角を取る。
   *
   * 入力: 座標点配列 [{x, y}]。y が null/undefined の点（または点自体が null）は
   *       線の分断として扱い、次の非null点から別の M コマンドで新しいセグメントを始める
   *       （null を 0 に落とさない・要件6-2）。
   * 出力: SVGパス文字列（M/L/C コマンド）。全点 null や空配列は '' を返す。
   */
  function monotonePath(points) {
    if (!Array.isArray(points)) {
      throw new Error('[DashboardKit] monotonePath: 座標点の配列を指定してください');
    }
    // --- null値による線の分断: 連続する非null点をセグメント（run）にまとめる ---
    var runs = [];
    var cur = [];
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      if (p === null || p === undefined || p.y === null || p.y === undefined) {
        if (cur.length) { runs.push(cur); cur = []; }
        continue;
      }
      if (typeof p.x !== 'number' || !isFinite(p.x) ||
          typeof p.y !== 'number' || !isFinite(p.y)) {
        throw new Error(
          '[DashboardKit] monotonePath: 座標点は数値の x, y を持つ必要があります（' + i + '番目）'
        );
      }
      cur.push(p);
    }
    if (cur.length) runs.push(cur);

    var d = '';
    for (var r = 0; r < runs.length; r++) {
      d += monotoneSegmentPath(runs[r]);
    }
    return d;
  }

  /**
   * 1セグメント（null分断のない連続点）の単調3次補間パスを生成する。
   * 正本のアルゴリズムそのまま:
   *   1. 各区間の割線勾配 m を求める
   *   2. 各点の接線勾配 t を決める（端点=隣接区間の勾配・内点=両隣の平均・山谷=0）
   *   3. Fritsch–Carlson条件（α²+β²>9）で接線を縮小し、補間曲線が
   *      隣接2データ点の値の範囲を超えない（オーバーシュートなし）ことを保証する
   *   4. 3次エルミートをベジェ（Cコマンド・制御点は端点から区間幅の1/3）に変換する
   */
  function monotoneSegmentPath(pts) {
    var n = pts.length;
    if (n === 0) return '';
    if (n === 1) return 'M' + pts[0].x + ',' + pts[0].y;
    if (n === 2) {
      return 'M' + pts[0].x + ',' + pts[0].y + 'L' + pts[1].x + ',' + pts[1].y;
    }
    var dx = [], dy = [], m = [];
    for (var i = 0; i < n - 1; i++) {
      dx[i] = pts[i + 1].x - pts[i].x;
      dy[i] = pts[i + 1].y - pts[i].y;
      m[i] = dx[i] ? dy[i] / dx[i] : 0;
    }
    // 接線勾配 t: 山谷（勾配の符号が変わる点）は 0 にして極値を保つ
    var t = new Array(n);
    t[0] = m[0];
    t[n - 1] = m[n - 2];
    for (var k = 1; k < n - 1; k++) {
      t[k] = (m[k - 1] * m[k] <= 0) ? 0 : (m[k - 1] + m[k]) / 2;
    }
    // Fritsch–Carlson勾配クランプ: α²+β²>9 なら接線を縮小してオーバーシュートを防ぐ
    for (var j = 0; j < n - 1; j++) {
      if (m[j] === 0) {
        t[j] = 0;
        t[j + 1] = 0;
      } else {
        var a = t[j] / m[j];
        var b = t[j + 1] / m[j];
        var h = Math.hypot(a, b);
        if (h > 3) {
          var tau = 3 / h;
          t[j] = tau * a * m[j];
          t[j + 1] = tau * b * m[j];
        }
      }
    }
    // ベジェ変換: 制御点 = 端点 + 接線 × 区間幅/3
    var d = 'M' + pts[0].x + ',' + pts[0].y;
    for (var s = 0; s < n - 1; s++) {
      var x1 = pts[s].x + dx[s] / 3;
      var y1 = pts[s].y + t[s] * dx[s] / 3;
      var x2 = pts[s + 1].x - dx[s] / 3;
      var y2 = pts[s + 1].y - t[s + 1] * dx[s] / 3;
      d += 'C' + x1 + ',' + y1 + ' ' + x2 + ',' + y2 + ' ' + pts[s + 1].x + ',' + pts[s + 1].y;
    }
    return d;
  }

  /**
   * 'YYYY-MM-DD' 形式の文字列を比較可能な数値（y*10000 + m*100 + d）へ解析する。
   * 形式不正・存在しない日付（2026-02-30 等）は null を返す。
   * Date オブジェクトは使わない（タイムゾーン・自動繰り上がりの影響を受けない純関数にするため）。
   */
  function parseYmd(s) {
    if (typeof s !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12) return null;
    var leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    var daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
    if (d < 1 || d > daysInMonth) return null;
    return y * 10000 + mo * 100 + d;
  }

  /**
   * ISO日付ラベルの短縮（タスク23.3・要件11-12・純関数）。
   * parseYmd で有効な 'YYYY-MM-DD' なら「M/D」（ゼロ埋めなし・例 2026-01-15 → 1/15）
   * へ変換し、それ以外は恒等でそのまま返す。X軸ラベルの表示専用で、
   * labels 配列・readout 見出し・Today_Mark・週末帯判定には使わない。
   */
  function shortDateLabel(label) {
    var n = parseYmd(label);
    if (n === null) return label;
    return (Math.floor(n / 100) % 100) + '/' + (n % 100);
  }

  /** その月の日数を返す（parseYmd と同じ閏年判定・純関数）。カレンダー描画（タスク6.3）で使う */
  function daysInMonthOf(y, mo) {
    var leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  }

  /** 年・月・日を 'YYYY-MM-DD' 文字列へ整形する（ゼロ埋め・純関数） */
  function formatYmd(y, mo, d) {
    function pad2(n) { return n < 10 ? '0' + n : String(n); }
    return y + '-' + pad2(mo) + '-' + pad2(d);
  }

  /**
   * 曜日を返す純関数（0=日曜〜6=土曜・Zellerの公式）。
   * Date を使わない（parseYmd と同じくタイムゾーンの影響を受けない）。
   * カレンダーの日グリッドの開始位置合わせ（タスク6.3）で使う。
   */
  function dayOfWeekOf(y, mo, d) {
    if (mo < 3) { mo += 12; y -= 1; }
    var K = y % 100;
    var J = Math.floor(y / 100);
    // Zellerの h は 0=土曜。0=日曜へずらす
    var h = (d + Math.floor((13 * (mo + 1)) / 5) + K + Math.floor(K / 4) +
             Math.floor(J / 4) + 5 * J) % 7;
    return (h + 6) % 7;
  }

  /**
   * 年月日を連番の日数（day number）へ変換する純関数（タスク29.1・要件19-1）。
   * days-from-civil アルゴリズム。Date を使わない（parseYmd と同じく
   * タイムゾーン・自動繰り上がりの影響を受けない）。
   * 2つの日付の day number の差 = 実カレンダー上の日数差になる。
   */
  function dayNumberOf(y, mo, d) {
    y -= mo <= 2 ? 1 : 0;
    var era = Math.floor(y / 400);
    var yoe = y - era * 400;                                   // 紀元内の年 [0, 399]
    var doy = Math.floor((153 * (mo + (mo > 2 ? -3 : 9)) + 2) / 5) + d - 1;
    var doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe;
  }

  /**
   * Time_Axis の内部変換（純関数・タスク29.1・要件19-1, 19-2）。
   * ISO日付（YYYY-MM-DD）の配列を「min日からの日数オフセット配列」と
   * 「min〜max の全日数 total」へ変換する: ['2026-06-01','2026-06-04'] →
   * { offsets: [0, 3], total: 4 }。
   * parseYmd で解釈できないラベルが1つでも混在する場合は null を返し、
   * 呼び出し側（createChartContext）が timeAxis を無効化して
   * カテゴリ軸へフォールバックする（console.warn は呼び出し側で1回）。
   */
  function dateOffsets(labels) {
    if (!Array.isArray(labels) || labels.length === 0) return null;
    var nums = [];
    var i;
    for (i = 0; i < labels.length; i++) {
      var n = parseYmd(labels[i]);
      if (n === null) return null;   // 非ISO混在 → フォールバック判定
      nums.push(dayNumberOf(Math.floor(n / 10000), Math.floor(n / 100) % 100, n % 100));
    }
    var min = Infinity, max = -Infinity;
    for (i = 0; i < nums.length; i++) {
      if (nums[i] < min) min = nums[i];
      if (nums[i] > max) max = nums[i];
    }
    var offsets = [];
    for (i = 0; i < nums.length; i++) offsets.push(nums[i] - min);
    return { offsets: offsets, total: max - min + 1 };
  }

  /**
   * 期間バリデーション（純関数・要件4-9）。
   * 開始日 > 終了日、および形式不正（YYYY-MM-DDでない・存在しない日付）を不正と判定する。
   * 戻り値は { valid: boolean, message?: string }。message は日本語で、
   * ツールバー統合（タスク6.4）がそのままエラー表示に使える形にする。
   * throw はしない（利用側の適用ボタン処理で分岐しやすくするため）。
   */
  function validatePeriod(from, to) {
    var f = parseYmd(from);
    if (f === null) {
      return { valid: false, message: '開始日は YYYY-MM-DD 形式の有効な日付で入力してください' };
    }
    var t = parseYmd(to);
    if (t === null) {
      return { valid: false, message: '終了日は YYYY-MM-DD 形式の有効な日付で入力してください' };
    }
    if (f > t) {
      return { valid: false, message: '開始日が終了日より後になっています' };
    }
    return { valid: true };
  }

  // ======================================================================
  // 内部状態管理（DKState・タスク4.1）
  //
  // テーマ機構のコア（登録・一覧・状態の入れ物）は window / document に
  // 一切依存しない関数として定義し、Node / jsdom から直接テストできるようにする。
  // ブラウザ初期化ブロックはこれらを DK.registerTheme / DK.themes に配線するだけ。
  // ======================================================================

  /**
   * 内部状態（DKState）を生成する（design.md「内部状態（DKState）」準拠）。
   * localStorage は使用しない。テーマ選択状態はページ読み込みごとに初期テーマへ戻る
   * （HTMLが正本・SlideKit 流儀）。
   */
  function createDKState() {
    return {
      // 登録済みテーマ。Map は挿入順を保持するため「登録順」がそのまま候補順になる
      themes: new Map(),
      // 適用中テーマの識別名（applyTheme・タスク4.2 で設定）
      activeThemeId: null,
      // 適用中テーマの解決済みパレット { ui, chart }（継承モードなら導出後の値）。
      // applyTheme のたびに作り直し、部品は描画時にここを参照する
      // （部品側にパレットのコピーを持たせず、更新漏れを構造的に防ぐ）
      resolved: null,
      // 生存中の部品インスタンス（テーマ切替時の再描画通知先・タスク5.1 で登録/除外）
      instances: new Set(),
    };
  }

  /**
   * テーマ登録（タスク4.1・要件2-1〜2-3, 3-1, 3-5, 3-6, 3-9）。
   *
   * - validateTheme で検証し、失敗時はそのまま throw する。throw した場合、
   *   state.themes への書き込みは一切行われないため登録済み状態は不変（要件3-9）
   * - 検証を通過した正規化結果（UIパレットとグラフパレットを別定義として保持した
   *   テーマ構造）をそのまま保存する（要件2-1）
   * - 同一idの再登録は上書き（複製→色変更→登録の運用を想定・要件3-6）。
   *   Map.set は既存キーの挿入位置を保つため、候補順は初回登録時の位置を維持する
   * - 登録されたテーマは listThemes（DK.themes()）の切替候補に反映される（要件3-1）
   */
  function registerThemeIn(state, themeDef) {
    var normalized = validateTheme(themeDef);
    state.themes.set(normalized.id, normalized);
    return normalized;
  }

  /**
   * 登録済みテーマの一覧を登録順で返す（タスク4.1・要件3-1, 3-6）。
   * 返す配列・要素は毎回新しく生成する（内部状態を外へ漏らさない）。
   */
  function listThemes(state) {
    var out = [];
    state.themes.forEach(function (t) {
      out.push({ id: t.id, label: t.label });
    });
    return out;
  }

  // ======================================================================
  // テーマ適用（applyTheme）とCSSカスタムプロパティ公開（タスク4.2）
  //
  // コア処理（テーマ解決・CSS変数名変換・:root書き出し・通知）は window に
  // 依存しない関数として定義し、jsdom の document を渡して直接テストできる
  // ようにする（要件9-2, 9-3, 9-5）。ブラウザ初期化ブロックは配線するだけ。
  // ======================================================================

  /**
   * UIパレットのキー名（camelCase）をCSSカスタムプロパティ名へ変換する純関数。
   * design.md「CSSカスタムプロパティの命名」の一覧に準拠する。
   * 例: bgPage → --dk-bg-page / textPrimary → --dk-text-primary /
   *     bgTableHeader → --dk-bg-table-header / alertDanger → --dk-alert-danger /
   *     btnBg → --dk-btn-bg / inputBorder → --dk-input-border
   */
  function cssVarName(uiKey) {
    return '--dk-' + String(uiKey).replace(/[A-Z]/g, function (c) {
      return '-' + c.toLowerCase();
    });
  }

  /**
   * テーマ解決（純関数・要件2-5, 2-6）。
   * - 継承モード（chart === 'inherit'）: deriveChartPalette(ui) を実行して導出。
   *   UIパレットの変更が確定された後の再適用では、変更後のUIパレットから
   *   再導出されるため、次回描画に反映される（要件2-5）
   * - 独立モード: 独自定義値をそのまま使用（UIパレットと無関係・要件2-6）
   * 返り値 { ui, chart } は毎回新しいオブジェクトとして作る
   * （登録済みテーマ定義への参照を外へ漏らさない）。
   */
  function resolveThemePalettes(theme) {
    var ui = {};
    for (var i = 0; i < UI_PALETTE_KEYS.length; i++) {
      ui[UI_PALETTE_KEYS[i]] = theme.ui[UI_PALETTE_KEYS[i]];
    }
    // 任意項目（UI_OPTIONAL_KEYS・タスク17.2, 40.1）: 指定テーマのみ引き継ぐ
    for (var oi = 0; oi < UI_OPTIONAL_KEYS.length; oi++) {
      var okey = UI_OPTIONAL_KEYS[oi];
      if (isNonEmptyString(theme.ui[okey])) ui[okey] = theme.ui[okey];
    }
    var chart;
    if (theme.chart === 'inherit') {
      chart = deriveChartPalette(ui);
    } else {
      chart = {
        colors: theme.chart.colors.slice(),
        dashes: theme.chart.dashes.slice(),
        fills: theme.chart.fills.slice(),
        markers: theme.chart.markers.slice(),
      };
    }
    return { ui: ui, chart: chart };
  }

  /**
   * 解決済みパレットから :root へ書き出すCSSカスタムプロパティの
   * { 変数名: 値 } マップを生成する純関数（要件9-3）。
   * - UIパレット全項目: --dk-bg-page 等（cssVarName で変換）
   * - グラフ系列色: --dk-chart-1 〜 N / 塗り: --dk-chart-fill-1 〜 N
   */
  function buildCssVars(resolved) {
    var vars = {};
    for (var i = 0; i < UI_PALETTE_KEYS.length; i++) {
      var key = UI_PALETTE_KEYS[i];
      vars[cssVarName(key)] = resolved.ui[key];
    }
    var colors = resolved.chart.colors;
    for (var c = 0; c < colors.length; c++) {
      vars['--dk-chart-' + (c + 1)] = colors[c];
    }
    var fills = resolved.chart.fills;
    for (var f = 0; f < fills.length; f++) {
      vars['--dk-chart-fill-' + (f + 1)] = fills[f];
    }
    // --dk-font-family（タスク17.2・要件14-3）: 常に書き出す。
    // fontFamily 無指定テーマへの切替時も既定 sans スタックで上書きされるため、
    // newspaper（明朝体）から他テーマへ切り替えると確実に既定へ戻る
    vars['--dk-font-family'] = isNonEmptyString(resolved.ui.fontFamily)
      ? resolved.ui.fontFamily
      : DK_DEFAULT_FONT_FAMILY;
    // ヘッダー下端線・カード枠線（タスク40.1・要件27-1, 27-2）: 常に書き出す
    // （無指定テーマへの切替時も既定値で上書き＝EP-001 系の線が残らない）
    vars['--dk-header-line'] = isNonEmptyString(resolved.ui.headerLine)
      ? resolved.ui.headerLine
      : '1px solid ' + resolved.ui.border;
    vars['--dk-card-border'] = isNonEmptyString(resolved.ui.cardBorder)
      ? resolved.ui.cardBorder
      : '1px solid ' + resolved.ui.border;
    return vars;
  }

  /**
   * テーマ適用のコア処理（window 非依存・jsdomテスト可能）。
   * design.md「テーマ適用とCSSカスタムプロパティ公開」の処理順そのまま:
   *   1. テーマ解決（継承なら導出実行）→ state.resolved を作り直す
   *   2. :root へ --dk-* を書き出し（切替前の値を上書き・要件9-3）
   *   3. 登録済み部品インスタンス全件へ再描画通知（要件7-9）
   *   4. document へ dk:themechange イベント発火（detail.themeId 付き・要件3-4）
   * 処理はすべて同期のため「1秒以内」（要件3-3）は構造的に満たす。
   * 未登録テーマidの適用は理由を含むエラーを throw する。
   */
  function applyThemeIn(state, themeId, doc) {
    var theme = state.themes.get(themeId);
    if (!theme) {
      var ids = [];
      state.themes.forEach(function (t) { ids.push(t.id); });
      throw new Error(
        '[DashboardKit] テーマ「' + themeId + '」は登録されていないため適用できません。' +
        'DK.registerTheme() で登録してから適用してください（登録済み: ' +
        (ids.length ? ids.join(', ') : 'なし') + '）'
      );
    }

    // --- 1. テーマ解決: resolved は適用のたびに作り直す（要件2-5, 2-6） ---
    // 切替前のグラフ系列数を控えておく（新テーマの系列数が少ない場合、
    // 余った --dk-chart-N が前テーマの値のまま残らないよう後で除去する）
    var prevColorCount = state.resolved ? state.resolved.chart.colors.length : 0;
    var prevFillCount = state.resolved ? state.resolved.chart.fills.length : 0;
    var resolved = resolveThemePalettes(theme);
    state.activeThemeId = themeId;
    state.resolved = resolved;

    // --- 2. :root へCSSカスタムプロパティを書き出し（上書き・要件9-3） ---
    var vars = buildCssVars(resolved);
    var rootStyle = doc.documentElement.style;
    for (var name in vars) {
      if (Object.prototype.hasOwnProperty.call(vars, name)) {
        rootStyle.setProperty(name, vars[name]);
      }
    }
    // 前テーマの方が系列数が多かった場合の残骸を除去する
    for (var c = resolved.chart.colors.length + 1; c <= prevColorCount; c++) {
      rootStyle.removeProperty('--dk-chart-' + c);
    }
    for (var f = resolved.chart.fills.length + 1; f <= prevFillCount; f++) {
      rootStyle.removeProperty('--dk-chart-fill-' + f);
    }

    // --- 3. 部品インスタンス全件へ再描画通知（要件7-9） ---
    // 部品実装は後続タスク（5.x〜）のため、内部フック _onThemeChange を持つ
    // インスタンスのみ呼び、持たないものはスキップする。
    // フック内の例外は隔離し、他インスタンスの通知とイベント発火を止めない。
    state.instances.forEach(function (inst) {
      if (inst && typeof inst._onThemeChange === 'function') {
        try {
          inst._onThemeChange();
        } catch (err) {
          console.error('[DashboardKit] テーマ切替の再描画中にエラーが発生しました:', err);
        }
      }
    });

    // --- 4. dk:themechange イベント発火（要件3-4, 9-5） ---
    // React でも vanilla でも同一方式（document のイベント購読）で受け取れる。
    var win = doc.defaultView;
    if (win && typeof win.CustomEvent === 'function') {
      doc.dispatchEvent(new win.CustomEvent('dk:themechange', {
        detail: { themeId: themeId },
      }));
    }

    return resolved;
  }

  /**
   * テーマ変更イベント購読の糖衣（window 非依存・要件3-4, 9-5）。
   * document の 'dk:themechange' を購読し、購読解除関数を返す。
   * リスナーには CustomEvent がそのまま渡る（e.detail.themeId で識別名を参照）。
   */
  function onThemeChangeIn(doc, fn) {
    if (typeof fn !== 'function') {
      throw new Error('[DashboardKit] onThemeChange: 関数を指定してください');
    }
    doc.addEventListener('dk:themechange', fn);
    return function unsubscribe() {
      doc.removeEventListener('dk:themechange', fn);
    };
  }

  // ======================================================================
  // マウント形式（mount形式）の部品共通基盤（タスク5.1・要件9-1, 9-6, 9-7）
  //
  // すべての部品生成API（DK.kpi / DK.chart 等・タスク5.3以降）はこの基盤の
  // 上に乗る。window に依存しないコア関数として定義し、jsdom でテストできる。
  //
  // renderFn の契約（後続タスクの部品実装が従うこと）:
  //   renderFn(container, opts, resolved, inst)
  //   - container: 描画先のコンテナ要素（Container_Element）。renderFn は
  //     この内部の要素のみを生成・参照・変更する。コンテナ外のDOM
  //     （親・兄弟・document直下）を参照・変更してはならない（要件9-6, 9-7）
  //   - opts: 現在のオプション（update で差し替え後の値）
  //   - resolved: 適用中テーマの解決済みパレット参照 { ui, chart }
  //     （state.resolved そのもの。コピーを持たず毎描画で参照する）
  //   - inst: 生成中の部品インスタンス。コンテナ外に付けざるを得ない
  //     リスナー（document への一時リスナー等）は inst.addCleanup(fn) で
  //     解除関数を登録すると、再描画・destroy 時に自動で解除される
  // ======================================================================

  /**
   * 利用側コールバックの例外隔離ヘルパー（design.md「Error Handling」補足準拠）。
   * onApply / onSelect 等の利用側コールバックが throw しても、部品の内部状態と
   * 表示は維持する。try/catch で吸収し console.error へ出力するだけで、
   * 例外は呼び出し元（部品内部の処理）へ伝播させない。
   */
  function safeCallback(fn, arg, componentName) {
    if (typeof fn !== 'function') return;   // 未登録はエラーなしで何もしない（要件5-8と同方針）
    try {
      fn(arg);
    } catch (err) {
      console.error(
        '[DashboardKit] ' + componentName + ' のコールバックでエラーが発生しました' +
        '（部品の表示と状態は維持されます）:', err
      );
    }
  }

  /**
   * 部品インスタンスを生成する共通関数（タスク5.1・要件9-1, 9-6, 9-7）。
   *
   * 共通契約:
   * - 第1引数がDOM要素（nodeType === 1）でなければ部品名を含むエラーを throw
   *   （サイレント失敗はデバッグ不能のため・design.md「コンテナ検証」）
   * - 生成時に state.instances へ登録し、テーマ切替の再描画通知
   *   （applyThemeIn が呼ぶ _onThemeChange フック・タスク4.2実装済み）に接続する
   * - inst.update(newOpts): オプションを浅いマージで差し替えて再描画する
   *   （部分指定を許す。全置換したい場合は全項目を渡す）
   * - inst.destroy(): コンテナ内部を空にし、登録済みクリーンアップ
   *   （イベントリスナーの解除等）を実行して state.instances から除外する。
   *   destroy 後の update / _onThemeChange は何もしない
   */
  function createComponentIn(state, el, componentName, opts, renderFn) {
    // --- コンテナ検証: DOM要素でなければ部品名を含むエラーを throw ---
    if (!el || typeof el !== 'object' || el.nodeType !== 1) {
      throw new Error(
        '[DashboardKit] ' + componentName +
        ': 第1引数にはコンテナのDOM要素（Container_Element）を指定してください'
      );
    }
    if (typeof renderFn !== 'function') {
      throw new Error('[DashboardKit] ' + componentName + ': renderFn は関数で指定してください');
    }

    var destroyed = false;
    var currentOpts = (opts !== null && typeof opts === 'object') ? opts : {};
    // 再描画・destroy 時に実行するクリーンアップ関数（リスナー解除等）の束
    var cleanups = [];

    var inst = {
      /** 描画先コンテナ要素（Container_Element） */
      el: el,
      /** リスナー解除等のクリーンアップ関数を登録する（再描画・destroy 時に実行） */
      addCleanup: function (fn) {
        if (typeof fn === 'function') cleanups.push(fn);
      },
    };

    /** 登録済みクリーンアップを全件実行する。1件の失敗で他を止めない（例外隔離） */
    function runCleanups() {
      while (cleanups.length > 0) {
        var fn = cleanups.pop();
        try {
          fn();
        } catch (err) {
          console.error(
            '[DashboardKit] ' + componentName + ' のクリーンアップ中にエラーが発生しました:', err
          );
        }
      }
    }

    /** コンテナ内部を空にする（コンテナ自体とコンテナ外のDOMには触れない・要件9-7） */
    function clearContainer() {
      while (el.firstChild) el.removeChild(el.firstChild);
    }

    /** 再描画: クリーンアップ→コンテナ内クリア→renderFn 実行 */
    function render() {
      if (destroyed) return;
      runCleanups();
      clearContainer();
      // resolved は state を毎回参照する（部品側にパレットのコピーを持たせない）
      renderFn(el, currentOpts, state.resolved, inst);
    }

    /** データ・設定の差し替え（浅いマージ）と再描画 */
    inst.update = function (newOpts) {
      if (destroyed) return;
      if (newOpts !== null && typeof newOpts === 'object') {
        var merged = {};
        var k;
        for (k in currentOpts) {
          if (Object.prototype.hasOwnProperty.call(currentOpts, k)) merged[k] = currentOpts[k];
        }
        for (k in newOpts) {
          if (Object.prototype.hasOwnProperty.call(newOpts, k)) merged[k] = newOpts[k];
        }
        currentOpts = merged;
      }
      render();
    };

    /** 破棄: コンテナ内部を空にしリスナーを解除して instances から除外する */
    inst.destroy = function () {
      if (destroyed) return;
      destroyed = true;
      runCleanups();
      clearContainer();
      state.instances.delete(inst);
    };

    // テーマ切替の再描画通知（applyThemeIn の _onThemeChange フック）への接続。
    // 系列トグル等の部品側状態は renderFn がクロージャで保持するため維持される。
    inst._onThemeChange = function () {
      render();
    };

    // --- インスタンスの登録と初回描画 ---
    state.instances.add(inst);
    render();
    return inst;
  }

  // ======================================================================
  // 基本部品: KPIカード・カード・テーブル・バッジ（タスク5.3）
  //
  // - 全部品の色・スタイルは CSS カスタムプロパティ（var(--dk-*)）経由で
  //   UIパレットから取得する（要件7-6）。テーマ切替時は :root の変数
  //   書き換えだけで表示が自動更新される（要件7-9を構造的に満たす）
  // - キット共通スタイルは <style id="dk-styles"> としてブラウザ初期化
  //   ブロックで1回だけ document.head へ注入する。機能検出NG時は注入しない
  //   （要件9-4「DOM変更なし」の維持）
  // - 見た目の正本: TKK/TKK様検討/260808_ep001.html
  //   KPIカードは正本規約（ラベルbold・数値extrabold 30px・単位bold）を踏襲し、
  //   フォントサイズは要件8に合わせ本文16px以上・ラベル14px以上へ引き上げる
  // ======================================================================

  var DK_STYLE_CSS = [
    '/* dashboard-kit 基本部品スタイル（色は全て var(--dk-*) 経由・要件7-6） */',
    '.dk-kpi{background:var(--dk-bg-card);border:var(--dk-card-border,1px solid var(--dk-border));border-radius:var(--dk-radius);box-shadow:var(--dk-shadow);padding:14px 20px;}',
    '.dk-kpi-label{font-size:14px;font-weight:700;color:var(--dk-text-sub);}',
    '.dk-kpi-row{display:flex;align-items:baseline;gap:4px;margin-top:4px;}',
    '.dk-kpi-value{font-size:30px;font-weight:800;line-height:1;color:var(--dk-text-primary);}',
    '.dk-kpi-unit{font-size:14px;font-weight:700;color:var(--dk-text-sub);}',
    '.dk-card{background:var(--dk-bg-card);border:var(--dk-card-border,1px solid var(--dk-border));border-radius:var(--dk-radius);box-shadow:var(--dk-shadow);padding:16px 20px;}',
    '.dk-card-title{font-size:16px;font-weight:700;color:var(--dk-text-primary);margin-bottom:12px;}',
    '/* パレットウインドウ（Palette_Panel・タスク41.1・要件29-1）: 色は全て var(--dk-*) 経由 */',
    '.dk-palette-panel{background:var(--dk-bg-card);border:var(--dk-card-border,1px solid var(--dk-border));border-radius:var(--dk-radius);box-shadow:var(--dk-shadow);padding:16px;display:flex;flex-direction:column;gap:8px;}',
    '.dk-palette-panel-title{font-size:16px;font-weight:700;color:var(--dk-text-primary);}',
    '.dk-palette-panel-section{font-size:14px;font-weight:700;color:var(--dk-text-sub);margin-top:10px;border-top:1px solid var(--dk-border);padding-top:10px;}',
    '.dk-palette-panel-row{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--dk-text-body);}',
    '.dk-palette-panel-row>span{flex:1;min-width:0;}',
    '.dk-palette-panel-row input[type=color]{width:36px;height:28px;border:1px solid var(--dk-input-border);border-radius:4px;background:var(--dk-input-bg);padding:1px;cursor:pointer;flex-shrink:0;}',
    '/* 色番号（hex）の直接入力欄（v10・ユーザー要望） */',
    '.dk-palette-panel-hex{width:78px;font-size:14px;font-family:ui-monospace,Menlo,Consolas,monospace;padding:3px 6px;border:1px solid var(--dk-input-border);border-radius:4px;background:var(--dk-input-bg);color:var(--dk-text-body);box-sizing:border-box;flex-shrink:0;}',
    '.dk-palette-panel-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;}',
    '/* 保存についての常時注記（v12・ユーザー指摘「いじっても保存されない」） */',
    '.dk-palette-panel-note{font-size:14px;color:var(--dk-text-sub);line-height:1.7;margin-top:8px;border-top:1px solid var(--dk-border);padding-top:10px;}',
    '.dk-palette-panel-error{font-size:14px;font-weight:700;color:var(--dk-alert-danger);}',
    '.dk-palette-panel-error[hidden]{display:none;}',
    '.dk-table{width:100%;border-collapse:collapse;background:var(--dk-bg-card);color:var(--dk-text-body);font-size:16px;}',
    '.dk-table thead th{background:var(--dk-bg-table-header);color:var(--dk-text-on-header);font-size:14px;font-weight:700;text-align:left;padding:9px 12px;}',
    '.dk-table tbody td{font-size:16px;padding:9px 12px;border-bottom:1px solid var(--dk-border);}',
    '.dk-badge{display:inline-block;font-size:14px;font-weight:700;line-height:1.5;padding:3px 10px;border-radius:999px;min-width:60px;text-align:center;white-space:nowrap;}',
    '.dk-badge-success{background:var(--dk-alert-ok);}',
    '.dk-badge-warn{background:var(--dk-alert-warn);}',
    '.dk-badge-error{background:var(--dk-alert-danger);}',
    '.dk-badge-info{background:var(--dk-text-primary);}',
    '/* フォーム部品（タスク5.4・要件7-5）: dk-input / dk-select / dk-btn の3状態（通常・:focus・:disabled）。 */',
    '/* 色は全て var(--dk-*) 経由（要件7-6）・フォントは本文基準の16px以上（要件8-1）。 */',
    '/* font:inherit で親のフォントを継承した上で16pxを明示する（ブラウザ既定のフォーム縮小を打ち消す）。 */',
    '.dk-input,.dk-select{font:inherit;font-size:16px;color:var(--dk-text-body);background:var(--dk-input-bg);border:1px solid var(--dk-input-border);border-radius:6px;padding:8px 12px;}',
    '.dk-input:focus,.dk-select:focus{outline:2px solid var(--dk-accent);outline-offset:1px;border-color:var(--dk-accent);}',
    '.dk-input:disabled,.dk-select:disabled{background:var(--dk-bg-page);color:var(--dk-text-sub);cursor:not-allowed;}',
    '.dk-btn{font:inherit;font-size:16px;font-weight:700;color:var(--dk-btn-text);background:var(--dk-btn-bg);border:1px solid var(--dk-border);border-radius:6px;padding:8px 18px;cursor:pointer;}',
    '.dk-btn:focus{outline:2px solid var(--dk-accent);outline-offset:2px;}',
    '.dk-btn:disabled{opacity:.5;cursor:not-allowed;}',
    '/* フォームのラベル: ラベル基準14px以上（要件8-2）。 */',
    '.dk-form-label{display:block;font-size:14px;font-weight:700;color:var(--dk-text-sub);margin-bottom:4px;}',
    '/* dk-clickable のホバー規約（タスク5.4・要件7-7, 7-10）: */',
    '/* :hover で枠線色が差し色（--dk-accent）へ変化＋ポインターカーソル。 */',
    '/* 解除は :hover 疑似クラスの離脱で自動的にホバー前の状態へ戻る（要件7-10）。 */',
    '.dk-clickable{cursor:pointer;}',
    '.dk-clickable:hover{border-color:var(--dk-accent);}',
    '/* TKKガイドラインのクリッカビリティ規約: クリック可能な card / kpi は */',
    '/* 右端に「›」矢印を常時表示する（ホバー依存にしない・要件7-7）。 */',
    '.dk-kpi.dk-clickable,.dk-card.dk-clickable{position:relative;padding-right:40px;}',
    '.dk-kpi.dk-clickable::after,.dk-card.dk-clickable::after{content:"›";position:absolute;right:14px;top:50%;transform:translateY(-50%);font-size:20px;font-weight:700;line-height:1;color:var(--dk-text-sub);}',
    '/* ヘッダー部品（タスク6.1・要件4-1, 4-6）: 見た目の正本は 260808_ep001.html の <header>。 */',
    '/* 背景 --dk-bg-header・文字 --dk-text-on-header・高さ58px・下境界線。 */',
    '.dk-header{display:flex;align-items:center;gap:14px;min-height:58px;padding:0 24px;background:var(--dk-bg-header);color:var(--dk-text-on-header);border-bottom:var(--dk-header-line,1px solid var(--dk-border));box-sizing:border-box;}',
    '/* sticky固定（要件4-6）: 正本の sticky top-0 z-40 を踏襲。sticky:false でこのクラスを外す。 */',
    '.dk-header-sticky{position:sticky;top:0;z-index:40;}',
    '.dk-header-logo{height:28px;display:block;}',
    '/* ロゴ読み込み失敗時の代替表示（altテキスト・要件1-4）: 本文基準16px以上（要件8-1） */',
    '.dk-header-logo-alt{font-size:16px;font-weight:700;color:var(--dk-text-on-header);white-space:nowrap;}',
    '/* 画面タイトル: 18px以上・bold */',
    '.dk-header-title{font-size:18px;font-weight:700;color:var(--dk-text-on-header);white-space:nowrap;}',
    '/* パンくずリスト: 14px以上（要件8-2）・現在地は強調 */',
    '.dk-header-crumbs{font-size:14px;color:var(--dk-text-on-header);opacity:.72;}',
    '.dk-header-crumb-sep{margin:0 8px;}',
    '.dk-header-crumb-current{font-weight:700;}',
    '/* ツールバー部品（タスク6.2・要件4-2, 4-3, 4-6）: 見た目の正本は 260808_ep001.html の */',
    '/* sticky top-[58px] の行（白背景・下境界線・px-6 py-2・gap-4）。 */',
    '.dk-toolbar{display:flex;align-items:center;gap:16px;padding:8px 24px;background:var(--dk-bg-toolbar);border-bottom:1px solid var(--dk-border);box-sizing:border-box;}',
    '/* sticky固定（要件4-6）: top はヘッダー高さ（58px）を既定とし、opts.stickyTop のインラインstyleで上書き可 */',
    '.dk-toolbar-sticky{position:sticky;top:58px;z-index:30;}',
    '/* セグメントタブ（要件4-2, 4-3): 正本規約（h 34px・端のみ角R・ボタンはくっつく）を踏襲し */',
    '/* フォントは14px以上（要件8-2）。選択中は --dk-btn-bg 背景＋ --dk-btn-text 文字＋bold、非選択は透明。 */',
    '.dk-toolbar-tabs{display:flex;border:1px solid var(--dk-border);border-radius:6px;overflow:hidden;}',
    '.dk-toolbar-tab{font:inherit;font-size:14px;line-height:1;padding:0 14px;height:34px;display:flex;align-items:center;background:transparent;color:var(--dk-text-body);border:none;cursor:pointer;white-space:nowrap;}',
    '.dk-toolbar-tab+.dk-toolbar-tab{border-left:1px solid var(--dk-border);}',
    '.dk-toolbar-tab-active{background:var(--dk-btn-bg);color:var(--dk-btn-text);font-weight:700;}',
    '/* 期間選択（要件4-2）: ラベル・区切りは14px以上（要件8-2）。入力欄は正本規約の h 34px */',
    '.dk-toolbar-period{display:flex;align-items:center;gap:8px;}',
    '.dk-toolbar-period-label{font-size:14px;font-weight:700;color:var(--dk-text-sub);white-space:nowrap;}',
    '.dk-toolbar-period-sep{font-size:14px;color:var(--dk-text-sub);}',
    '.dk-toolbar-date{width:132px;height:34px;padding:0 12px;box-sizing:border-box;cursor:pointer;}',
    '/* 適用ボタン: dk-btn（テーマ変数参照）に正本規約の高さを合わせる */',
    '.dk-toolbar-apply{height:34px;padding:0 18px;}',
    '/* 期間バリデーションのエラー表示（タスク6.4・要件4-9）: 期間選択（dk-calendar-anchor）の直下に */',
    '/* 絶対配置で出す。色は --dk-alert-danger・14px以上（要件8-2）。⚠アイコンはJS側で先頭に付ける。 */',
    '.dk-toolbar-error{position:absolute;top:100%;left:0;margin-top:4px;font-size:14px;font-weight:700;color:var(--dk-alert-danger);white-space:nowrap;z-index:40;}',
    '/* カレンダーポップアップ（タスク6.3・要件4-5, 4-8）: MUI DateCalendar を参照基準にした自前実装。 */',
    '/* ツールバー内（コンテナ内部）に絶対配置で表示する（コンテナ外DOMに置かない・要件9-7）。 */',
    '/* 文字は14px以上（要件8-2）・色は全て var(--dk-*) 経由（要件7-6）。 */',
    '.dk-calendar-anchor{position:relative;}',
    '.dk-calendar{position:absolute;top:38px;left:0;z-index:50;width:252px;padding:10px;background:var(--dk-bg-card);border:1px solid var(--dk-border);border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,.14);box-sizing:border-box;}',
    '/* 月ヘッダー: ‹ › ボタンで前月/翌月移動・月表示は中央 */',
    '.dk-calendar-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;}',
    '.dk-calendar-month{font-size:14px;font-weight:700;color:var(--dk-text-primary);text-align:center;flex:1;}',
    '.dk-calendar-nav{font:inherit;font-size:16px;line-height:1;width:28px;height:28px;background:transparent;color:var(--dk-text-body);border:none;border-radius:6px;cursor:pointer;}',
    '.dk-calendar-nav:hover{background:var(--dk-bg-page);}',
    '/* 曜日行（日〜土）: 14px以上（要件8-2） */',
    '.dk-calendar-week{display:grid;grid-template-columns:repeat(7,1fr);margin-bottom:2px;}',
    '.dk-calendar-dow{font-size:14px;font-weight:700;color:var(--dk-text-sub);text-align:center;padding:2px 0;}',
    '/* 日グリッド: 今日は枠線・選択日は塗りつぶし（--dk-btn-bg 背景＋ --dk-btn-text 文字） */',
    '.dk-calendar-days{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;}',
    '.dk-calendar-day{font:inherit;font-size:14px;line-height:1;height:30px;background:transparent;color:var(--dk-text-body);border:1px solid transparent;border-radius:6px;cursor:pointer;text-align:center;padding:0;}',
    '.dk-calendar-day:hover{background:var(--dk-bg-page);}',
    '.dk-calendar-day-today{border-color:var(--dk-accent);}',
    '.dk-calendar-day-selected{background:var(--dk-btn-bg);color:var(--dk-btn-text);font-weight:700;}',
    '.dk-calendar-day-selected:hover{background:var(--dk-btn-bg);}',
    '.dk-calendar-day-empty{visibility:hidden;}',
    '/* アラート部品（タスク7.1・要件5-1, 5-2, 5-4, 8-3）: 見た目の正本は 260808_ep001.html の */',
    '/* アラート・お知らせカード（バッジ bold・rounded・minWidth 60px＋本文・行区切り線）。 */',
    '/* レベル色（--dk-alert-*）はフォールバック判定が必要なためJS側でインライン適用する。 */',
    '/* v7改（ユーザー指摘）: アラートの外枠線は付けない（行区切り線と左帯だけで区切る） */',
    '.dk-alert{background:var(--dk-bg-card);border:none;border-radius:var(--dk-radius);box-shadow:var(--dk-shadow);padding:4px 12px;}',
    '/* 項目行: レベル別の左帯（border-left・色はJS側で適用）＋行区切り線。行自体は角丸なし */',
    '.dk-alert-item{display:flex;align-items:flex-start;gap:10px;padding:10px 10px 10px 12px;border-bottom:1px solid var(--dk-border);}',
    '.dk-alert-item:last-child{border-bottom:none;}',
    '/* onSelect 登録時のみクリック可能の見た目にする（未登録時は普通の表示・要件5-8） */',
    '.dk-alert-item-clickable{cursor:pointer;}',
    '.dk-alert-item-clickable:hover{background:var(--dk-bg-page);}',
    '/* レベルバッジ: 正本規約（bold・rounded・minWidth 60px相当）踏襲・14px以上（要件8-2） */',
    '.dk-alert-badge{display:inline-block;font-size:14px;font-weight:700;line-height:1.5;padding:2px 8px;border-radius:999px;min-width:60px;text-align:center;white-space:nowrap;flex-shrink:0;box-sizing:border-box;}',
    '/* 本文: 16px以上（要件8-1） */',
    '.dk-alert-text{font-size:16px;color:var(--dk-text-body);line-height:1.5;}',
    '/* 展開/折りたたみ操作（タスク7.2・要件5-3, 5-6）: 14px以上（要件8-2）・ */',
    '/* 色はテーマ変数経由（--dk-text-primary / --dk-border / --dk-bg-page）。 */',
    '.dk-alert-toggle{display:block;width:100%;font-size:14px;font-weight:700;line-height:1.5;padding:8px 10px;margin:0;background:transparent;border:none;border-top:1px solid var(--dk-border);color:var(--dk-text-primary);text-align:center;cursor:pointer;font-family:inherit;}',
    '.dk-alert-toggle:hover{background:var(--dk-bg-page);}',
    '/* グラフ部品（タスク9.1・要件6-10, 6-13, 8-2, 8-4）: viewBox方式で幅はコンテナに追従。 */',
    '/* アニメーション・グラデーション・影は使わない（TKKデザインガイドライン「脱AI」）。 */',
    '.dk-chart{position:relative;}',
    '.dk-chart-svg{width:100%;height:auto;display:block;}',
    // line/smooth のホバー検出層は十字カーソル（タスク14.2・要件11-5）
    '.dk-chart-svg.dk-chart-hoverable{cursor:crosshair;}',
    '/* 空データ表示（要件6-10）: 本文基準16px以上（要件8-1） */',
    '.dk-chart-empty{font-size:16px;color:var(--dk-text-sub);text-align:center;padding:40px 16px;}',
    '/* 軸ラベル・単位表記（要件8-2）: 14px以上。色はJS側でテーマ色をインライン適用する */',
    '.dk-chart-axis-label{font-size:14px;}',
    '/* ホバー値表示の帯（タスク9.6・要件6-6, 6-11）: グラフ描画領域の上に常設する固定高さ34pxの帯。 */',
    '/* ツールチップ方式（カーソル追従）は使わない＝レイアウトが揺れない（正本 hover-readout 準拠）。 */',
    '/* 文字は14px以上（要件8-2）・色はテーマ変数経由（要件7-6）。 */',
    '.dk-chart-readout{height:34px;min-height:34px;box-sizing:border-box;background:var(--dk-bg-page);border:1px solid var(--dk-border);padding:5px 12px;margin-bottom:6px;font-size:14px;color:var(--dk-text-body);line-height:1.5;display:flex;flex-wrap:nowrap;white-space:nowrap;overflow:hidden;align-items:center;gap:4px 14px;}',
    '.dk-ro-head{font-weight:700;color:var(--dk-text-primary);margin-right:8px;flex-shrink:0;}',
    '.dk-ro-empty{color:var(--dk-text-sub);font-weight:400;}',
    '.dk-ro-item{white-space:nowrap;}',
    '/* 系列色チップ（色以外にマーカー・線種でも系列判別できるため補助表現・要件8-3） */',
    '.dk-ro-chip{display:inline-block;width:10px;height:10px;margin-right:5px;border-radius:2px;vertical-align:middle;}',
    '.dk-ro-name{font-weight:700;}',
    '/* 値はテーマの本文色（v10改・dark 等でも帯の背景に対して確実に読める） */',
    '.dk-ro-value{font-weight:700;color:var(--dk-text-body);}',
    '/* 凡例と系列トグル（タスク9.7・要件6-8, 6-9）: 正本 260808_ep001.html の .sbar-btn 様式。 */',
    '/* 文字は14px以上（要件8-2）。表示中の系列色（枠線・文字・淡い塗り）はJS側でインライン適用する。 */',
    '.dk-chart-legend{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;}',
    '.dk-chart-legend-item{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:14px;font-weight:700;line-height:1;padding:6px 10px;background:var(--dk-bg-card);border:1px solid var(--dk-border);border-radius:6px;cursor:pointer;color:var(--dk-text-body);}',
    '/* マーカー形状のSVGミニアイコン（色以外の系列判別手段・要件8-3） */',
    '.dk-chart-legend-marker{display:block;flex-shrink:0;}',
    '/* 非表示系列: グレー＋打ち消し線（正本 .sbar-btn 非アクティブ様式・要件6-9） */',
    '.dk-chart-legend-hidden{color:var(--dk-text-sub);background:var(--dk-bg-page);border-color:var(--dk-border);text-decoration:line-through;}',
    '/* テーマ切替UI（Theme_Switcher・タスク10.1・要件3-1, 3-3, 3-7）: */',
    '/* ラベルは dk-form-label、ドロップダウンは dk-select を流用し、横並びの1行にまとめる。 */',
    '.dk-theme-switcher{display:inline-flex;align-items:center;gap:8px;}',
    '/* dk-form-label は block＋下マージン前提のため、横並び用に上書きする（14px以上は維持・要件8-2） */',
    '.dk-theme-switcher .dk-form-label{display:inline;margin-bottom:0;white-space:nowrap;}',
    '/* セグメントタブ共通様式（タスク15.2・要件12-3, 16-1）: EP-001 規約 */',
    '/* （選択中: --dk-text-primary 背景＋白文字＋bold・高さ34px・端のみ角R・ボタンはくっつく）。 */',
    '/* Toolbar タブは既存クラス（--dk-btn-bg 系）を維持し、ここは Chart_Type_Switcher / periodSwitcher が使う。 */',
    '.dk-segmented{display:inline-flex;border:1px solid var(--dk-border);border-radius:6px;overflow:hidden;background:var(--dk-bg-card);}',
    '.dk-segmented-btn{font:inherit;font-size:14px;line-height:1;padding:0 14px;height:34px;display:flex;align-items:center;background:transparent;color:var(--dk-text-body);border:none;cursor:pointer;white-space:nowrap;}',
    '.dk-segmented-btn+.dk-segmented-btn{border-left:1px solid var(--dk-border);}',
    '/* 選択中の文字色は --dk-bg-card（白系）: hex直書き禁止の規約に合わせ、暗テーマでも背反しないトークンを使う */',
    '.dk-segmented-active{background:var(--dk-text-primary);color:var(--dk-bg-card);font-weight:700;}',
    '/* グラフ上部の帯（タスク15.3・要件12-3）: hover-readout と Chart_Type_Switcher の横並び行。 */',
    '/* 内訳系（readoutなし）は右寄せで switcher だけを置く。 */',
    '.dk-chart-head{display:flex;align-items:stretch;gap:8px;margin-bottom:6px;}',
    '.dk-chart-head .dk-chart-readout{flex:1;min-width:0;margin-bottom:0;}',
    '.dk-chart-head-end{justify-content:flex-end;}',
    '/* グラフ群（Chart_Group・タスク16.2・要件13-5〜13-7）: Main 1＋Mini 複数のレイアウト。 */',
    '/* Mini カードは EP-001 の V3Card 相当（タイトル・現在値・ミニグラフ）。 */',
    '/* ホバーのクリック可能表示（枠線色変化＋ポインター）は dk-clickable の規約（タスク5.4）を共用する。 */',
    '.dk-chart-group{display:flex;flex-direction:column;gap:12px;}',
    '.dk-chart-group-main-title{font-size:18px;font-weight:700;color:var(--dk-text-primary);margin-bottom:6px;}',
    '.dk-chart-group-minis{display:flex;flex-wrap:wrap;gap:12px;}',
    '.dk-chart-group-mini{flex:1 1 180px;min-width:160px;box-sizing:border-box;background:var(--dk-bg-card);border:1px solid var(--dk-border);border-radius:var(--dk-radius);padding:10px 12px;}',
    '/* タイトル14px・現在値18px（要件8-1, 8-2の基準フォント以上） */',
    '.dk-chart-group-mini-title{font-size:14px;font-weight:700;color:var(--dk-text-primary);margin-bottom:2px;}',
    '/* R24（タスク37.1・要件24-1）: min-height:1.5em（18px×1.5≒27px・1行分）で値なし時も高さを常に確保する。 */',
    '/* 非表示は visibility:hidden（hideMiniValue）で行い、要素はDOMに残して高さを占有し続ける */',
    '/* ＝ミニグラフの縦位置は不動（要件24-3を構造的に満たす）。旧 :empty::before のNBSPハックは廃止。 */',
    '/* v8改（ユーザー指摘）: ミニ数値は readout 帯と同じ控えめなサイズ（14px）にする */',
    '.dk-chart-group-mini-value{font-size:14px;font-weight:700;color:var(--dk-text-body);margin-bottom:6px;min-height:1.5em;}',
    '/* fontFamily 拡張（タスク17.2・要件14-3）: 全部品のルート相当と SVG text 要素が */',
    '/* --dk-font-family を参照する。テーマの ui.fontFamily 省略時は既定 sans スタックが */',
    '/* :root へ書き出される（buildCssVars）。font:inherit を使う部品（dk-input/dk-btn 等）を */',
    '/* 上書きするため、このルールはスタイルシート末尾（同一詳細度の後勝ち）に置く。 */',
    '.dk-kpi,.dk-card,.dk-table,.dk-badge,.dk-header,.dk-toolbar,.dk-alert,.dk-chart,.dk-chart-group,.dk-theme-switcher,.dk-calendar,.dk-segmented,.dk-input,.dk-select,.dk-btn,.dk-form-label{font-family:var(--dk-font-family,sans-serif);}',
    '.dk-chart-svg text{font-family:var(--dk-font-family,sans-serif);}',
  ].join('\n');

  /**
   * キット共通スタイルを <style id="dk-styles"> として doc.head へ注入する。
   * 既に注入済み（同idの style が存在）なら何もしない＝1回だけ注入される。
   * 呼び出しはブラウザ初期化ブロックの機能検出通過後に限る（要件9-4）。
   */
  function injectStylesIn(doc) {
    if (doc.getElementById('dk-styles')) return;
    var style = doc.createElement('style');
    style.id = 'dk-styles';
    style.textContent = DK_STYLE_CSS;
    doc.head.appendChild(style);
  }

  /**
   * KPIカードの数値表示フォーマット（純関数）。
   * 数値は整数部を3桁カンマ区切りにする（正本規約・小数部と負号は保持）。
   * 文字列（「8月」等の非数値表示）はそのまま、null/undefined は空文字にする。
   */
  function formatKpiValue(v) {
    if (typeof v === 'number' && isFinite(v)) {
      var parts = String(v).split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return parts.join('.');
    }
    return (v === null || v === undefined) ? '' : String(v);
  }

  /**
   * onClick 受け口の共通処理: dk-clickable クラスを付与しクリックで
   * 利用側コールバックを例外隔離付きで呼ぶ。ホバー規約の見た目は
   * タスク5.4で定義するため、ここではクラス付与とリスナー配線のみ行う。
   */
  function wireOnClick(elm, onClick, inst, componentName) {
    if (typeof onClick !== 'function') return;
    elm.classList.add('dk-clickable');
    var handler = function () { safeCallback(onClick, undefined, componentName); };
    elm.addEventListener('click', handler);
    inst.addCleanup(function () { elm.removeEventListener('click', handler); });
  }

  /**
   * KPIカード部品（要件7-1, 7-8）。
   * ラベル・数値・単位の3要素で構成し、unit 省略時はラベルと数値のみ表示する。
   * 数値は3桁カンマ区切り。色は .dk-kpi 系クラス（CSS変数参照）から取得する。
   */
  function createKpiIn(state, el, opts) {
    return createComponentIn(state, el, 'kpi', opts, function (container, o, resolved, inst) {
      var doc = container.ownerDocument;
      var root = doc.createElement('div');
      root.className = 'dk-kpi';

      var label = doc.createElement('div');
      label.className = 'dk-kpi-label';
      label.textContent = (o.label === null || o.label === undefined) ? '' : String(o.label);
      root.appendChild(label);

      var row = doc.createElement('div');
      row.className = 'dk-kpi-row';
      var value = doc.createElement('span');
      value.className = 'dk-kpi-value';
      value.textContent = formatKpiValue(o.value);
      // Category_Color（タスク40.1・要件27-3）: color 指定時のみ数値の文字色を
      // インラインで上書きする（省略時は従来の --dk-text-primary・
      // 再描画のたびにこの renderFn を通るためテーマ切替後も指定色を維持する）
      if (isNonEmptyString(o.color)) value.style.color = o.color;
      row.appendChild(value);
      // 単位省略時はラベルと数値のみ（要件7-8）
      if (o.unit !== null && o.unit !== undefined && o.unit !== '') {
        var unit = doc.createElement('span');
        unit.className = 'dk-kpi-unit';
        unit.textContent = String(o.unit);
        row.appendChild(unit);
      }
      root.appendChild(row);

      wireOnClick(root, o.onClick, inst, 'kpi');
      container.appendChild(root);
    });
  }

  /**
   * カード部品（要件7-2）。
   * 白背景（--dk-bg-card）・影（--dk-shadow）・角丸（--dk-radius）のコンテナ。
   * 戻り値インスタンスの inst.body（カード内部の div）へ子部品を mount できる。
   * body 要素はクロージャで保持し、テーマ切替等の再描画でも同一要素を
   * 使い回す＝mount 済みの子部品が再描画で消えない。
   */
  function createCardIn(state, el, opts) {
    var bodyEl = null;
    return createComponentIn(state, el, 'card', opts, function (container, o, resolved, inst) {
      var doc = container.ownerDocument;
      var card = doc.createElement('div');
      card.className = 'dk-card';

      if (o.title !== null && o.title !== undefined && o.title !== '') {
        var title = doc.createElement('div');
        title.className = 'dk-card-title';
        title.textContent = String(o.title);
        // Category_Color（タスク40.1・要件27-3）: titleColor 指定時のみ見出しの
        // 文字色をインラインで上書きする（省略時は従来の --dk-text-primary）
        if (isNonEmptyString(o.titleColor)) title.style.color = o.titleColor;
        card.appendChild(title);
      }

      if (!bodyEl) {
        bodyEl = doc.createElement('div');
        bodyEl.className = 'dk-card-body';
      }
      card.appendChild(bodyEl);

      wireOnClick(card, o.onClick, inst, 'card');
      container.appendChild(card);
      inst.body = bodyEl;
    });
  }

  /**
   * テーブル部品（要件7-3）。
   * ヘッダー行はテーマ色（--dk-bg-table-header・文字は --dk-text-on-header で
   * 適切なコントラスト色）。columns は文字列または {key, label} の配列、
   * rows は配列の配列（列順）またはオブジェクトの配列（key 参照）を受け付ける。
   */
  function createTableIn(state, el, opts) {
    return createComponentIn(state, el, 'table', opts, function (container, o) {
      var doc = container.ownerDocument;
      var columns = Array.isArray(o.columns) ? o.columns : [];
      var rows = Array.isArray(o.rows) ? o.rows : [];
      // 列定義の正規化: 文字列 → {key: 文字列, label: 文字列}
      var cols = [];
      for (var i = 0; i < columns.length; i++) {
        var c = columns[i];
        if (c !== null && typeof c === 'object') {
          cols.push({ key: c.key, label: (c.label === null || c.label === undefined) ? c.key : c.label });
        } else {
          cols.push({ key: c, label: c });
        }
      }

      var table = doc.createElement('table');
      table.className = 'dk-table';
      var thead = doc.createElement('thead');
      var headRow = doc.createElement('tr');
      for (var h = 0; h < cols.length; h++) {
        var th = doc.createElement('th');
        th.textContent = String(cols[h].label);
        headRow.appendChild(th);
      }
      thead.appendChild(headRow);
      table.appendChild(thead);

      var tbody = doc.createElement('tbody');
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        var tr = doc.createElement('tr');
        for (var ci = 0; ci < cols.length; ci++) {
          var td = doc.createElement('td');
          var v;
          if (Array.isArray(row)) {
            v = row[ci];
          } else if (row !== null && typeof row === 'object') {
            v = row[cols[ci].key];
          } else {
            v = row;
          }
          td.textContent = (v === null || v === undefined) ? '' : String(v);
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      container.appendChild(table);
    });
  }

  // バッジの4状態の定義（要件7-4）。
  // 背景色はUIパレットのキーへ対応付ける（CSSクラス側で var(--dk-*) 参照）。
  // 'info' はUIパレットに専用色がないため textPrimary（全同梱テーマで濃紺系）を
  // 情報色として使う。名前はステータス名テキスト併記（要件8-3）の既定表示。
  var BADGE_STATUS = {
    success: { uiKey: 'alertOk', name: '成功' },
    warn: { uiKey: 'alertWarn', name: '警告' },
    error: { uiKey: 'alertDanger', name: 'エラー' },
    info: { uiKey: 'textPrimary', name: '情報' },
  };

  /**
   * バッジの文字色を選ぶ: 背景色（hex）とのコントラスト比が高い方
   * （白 / 濃灰）を返す。hex以外（rgb()等）でパースできない場合は白を既定とする。
   * コントラスト比4.5:1（要件8-6）をテーマの背景色に合わせて動的に確保する。
   */
  function pickBadgeTextColor(bgHex) {
    var WHITE = '#ffffff', DARK = '#1f2937';
    try {
      return contrastRatio(bgHex, WHITE) >= contrastRatio(bgHex, DARK) ? WHITE : DARK;
    } catch (e) {
      return WHITE;
    }
  }

  /**
   * バッジ部品（要件7-4, 8-3）。
   * success / warn / error / info の4状態を背景色で区別し、ステータス名
   * または label テキストを必ず表示する（色だけに頼らない・要件8-3）。
   * 背景はCSSクラス（var(--dk-*) 参照）、文字色のみ解決済みパレットから
   * コントラストの高い方をインラインで適用し、テーマ切替の再描画通知で
   * 更新される（design.md「インライン色を持つ部品は再描画通知で更新」）。
   */
  function createBadgeIn(state, el, opts) {
    return createComponentIn(state, el, 'badge', opts, function (container, o, resolved) {
      var def = BADGE_STATUS[o.status];
      if (!def) {
        throw new Error(
          '[DashboardKit] badge: status は success / warn / error / info の' +
          'いずれかで指定してください: ' + o.status
        );
      }
      var doc = container.ownerDocument;
      var span = doc.createElement('span');
      span.className = 'dk-badge dk-badge-' + o.status;
      // ステータス名またはlabelテキストを必ず表示（要件8-3・色だけに頼らない）
      span.textContent = (o.label !== null && o.label !== undefined && o.label !== '')
        ? String(o.label) : def.name;
      var bg = (resolved && resolved.ui) ? resolved.ui[def.uiKey] : null;
      span.style.color = pickBadgeTextColor(bg);
      container.appendChild(span);
    });
  }

  // ======================================================================
  // ヘッダー部品（Header_Component・タスク6.1・要件4-1, 4-6, 1-4）
  //
  // 見た目の正本: 260808_ep001.html の <header className="sticky top-0 z-40 ...">
  // （高さ58px・ロゴ h-28px・パンくずは › 区切り・現在地のみ強調）。
  //
  // sticky の構造（要件4-6）:
  // - position: sticky はコンテナ要素（el）ではなく、el 内部に生成する
  //   .dk-header の div に適用する（マウント形式の共通契約上、部品が
  //   el 自体のスタイルを書き換えてはならないため・要件9-7）
  // - el が通常フローの要素（body 直下の div 等）なら、内部 div の sticky が
  //   スクロール祖先に対して効き、el には .dk-header の高さがそのまま出る
  // - el 自体に overflow 指定がある等で sticky が効かない配置の場合の
  //   対処（el 自体を sticky にする）は利用ガイド（タスク12.1）で説明する
  // ======================================================================

  /**
   * ヘッダー部品（要件4-1, 4-6, 1-4）。
   *
   * opts:
   * - logo:        ロゴ画像URL（省略可。省略時はタイトルとパンくずのみ表示）
   * - title:       画面タイトル（18px以上・bold）
   * - breadcrumbs: パンくず配列（例: ['ダッシュボード', '物量予測']）。
   *                › 区切りで並べ、最後の項目（現在地）のみ強調表示する
   * - sticky:      画面上部への固定（既定 true・要件4-6）。false で無効化
   *
   * ロゴ画像の読み込み失敗時（要件1-4）:
   * - onerror で altテキスト（タイトル文字列）の表示へ切り替える
   * - 失敗したURLを console.error へ出力する
   * - 未捕捉例外は発生させない（表示の継続を優先する）
   */
  function createHeaderIn(state, el, opts) {
    return createComponentIn(state, el, 'header', opts, function (container, o, resolved, inst) {
      var doc = container.ownerDocument;
      var root = doc.createElement('div');
      // sticky固定は既定で有効（要件4-6）。sticky: false でクラスを付けない
      root.className = 'dk-header' + (o.sticky === false ? '' : ' dk-header-sticky');

      // --- 表示領域1: ロゴ（省略可・要件4-1） ---
      if (o.logo !== null && o.logo !== undefined && o.logo !== '') {
        var logoUrl = String(o.logo);
        // 代替表示のテキスト: タイトルがあればタイトル、なければ「ロゴ」
        var altText = (o.title !== null && o.title !== undefined && o.title !== '')
          ? String(o.title) : 'ロゴ';
        var img = doc.createElement('img');
        img.className = 'dk-header-logo';
        img.alt = altText;
        img.src = logoUrl;
        var onLogoError = function () {
          // 読み込み失敗: altテキスト表示へ切替え＋失敗URLを console.error（要件1-4）
          console.error('[DashboardKit] header: ロゴ画像の読み込みに失敗しました: ' + logoUrl);
          var alt = doc.createElement('span');
          alt.className = 'dk-header-logo-alt';
          alt.textContent = altText;
          if (img.parentNode) img.parentNode.replaceChild(alt, img);
        };
        img.addEventListener('error', onLogoError);
        inst.addCleanup(function () { img.removeEventListener('error', onLogoError); });
        root.appendChild(img);
      }

      // --- 表示領域2: 画面タイトル（要件4-1） ---
      if (o.title !== null && o.title !== undefined && o.title !== '') {
        var title = doc.createElement('div');
        title.className = 'dk-header-title';
        title.textContent = String(o.title);
        root.appendChild(title);
      }

      // --- 表示領域3: パンくずリスト（要件4-1・正本の › 区切りを踏襲） ---
      var crumbs = Array.isArray(o.breadcrumbs) ? o.breadcrumbs : [];
      if (crumbs.length > 0) {
        var nav = doc.createElement('nav');
        nav.className = 'dk-header-crumbs';
        for (var i = 0; i < crumbs.length; i++) {
          if (i > 0) {
            var sep = doc.createElement('span');
            sep.className = 'dk-header-crumb-sep';
            sep.textContent = '›';
            nav.appendChild(sep);
          }
          var item = doc.createElement('span');
          // 最後の項目（現在地）のみ強調（正本: text-white font-medium）
          if (i === crumbs.length - 1) item.className = 'dk-header-crumb-current';
          item.textContent = String(crumbs[i]);
          nav.appendChild(item);
        }
        root.appendChild(nav);
      }

      container.appendChild(root);
    });
  }

  // ======================================================================
  // ツールバー部品（Toolbar_Component・タスク6.2・要件4-2, 4-3, 4-4, 4-6, 4-7）
  //
  // 見た目の正本: 260808_ep001.html の sticky top-[58px] の行
  // （白背景・下境界線・セグメントタブ h34px・選択中は濃背景＋白文字bold）。
  //
  // 内部状態の方針:
  // - 選択中タブ・期間の値は部品内部状態としてクロージャで保持する。
  //   テーマ切替や update() による再描画でも状態が維持される（要件4-3）
  // - タブのクリックは全再描画せず、ボタンのクラス切替だけで排他を保つ
  //   （選択中は常に1つ・要件4-3）
  //
  // 後続タスクへの接続点:
  // - 期間入力欄のクリックは openCalendar フックで受ける（カレンダー
  //   ポップアップはタスク6.3で実装。ここでは受け口のみ）
  // - 適用時の期間バリデーション（エラー表示）はタスク6.4で validateApply
  //   フックとして組み込む（ここでは onApply をそのまま呼ぶ）
  // ======================================================================

  /**
   * セグメントタブ共通関数（タスク15.2・要件12-3, 16-1）。
   * Toolbar のタブ・Chart_Type_Switcher・periodSwitcher が共用する。
   * 排他選択（選択中は常に1つ）・data-tab-id 属性・リスナーの
   * クリーンアップ登録をここに集約する。
   *
   * opts:
   * - items:    [{id, label}]（label 省略時は id を表示）
   * - active:   初期選択のid
   * - onSelect: 選択時コールバック（選択後に id を渡す）
   * - classes:  CSSクラスの上書き { wrap, btn, active }。
   *             省略時は EP-001 規約の dk-segmented 系
   *             （選択中: --dk-text-primary 背景＋白文字＋bold・高さ34px）。
   *             Toolbar は既存の dk-toolbar-tab 系を渡して見た目を維持する
   *
   * 戻り値: { el, setActive(id), getActive() }
   */
  function segmented(doc, inst, opts) {
    var o = (opts !== null && typeof opts === 'object') ? opts : {};
    var classes = (o.classes !== null && typeof o.classes === 'object') ? o.classes : {};
    var wrapCls = classes.wrap || 'dk-segmented';
    var btnCls = classes.btn || 'dk-segmented-btn';
    var activeCls = classes.active || 'dk-segmented-active';
    var items = Array.isArray(o.items) ? o.items : [];
    var activeId = o.active;

    var wrap = doc.createElement('div');
    wrap.className = wrapCls;
    var buttons = [];

    /** 排他切替: クラスの付け替えだけで選択中を常に1つに保つ */
    function setActive(id) {
      activeId = id;
      for (var bi = 0; bi < buttons.length; bi++) {
        var btn = buttons[bi];
        if (btn.getAttribute('data-tab-id') === id) {
          btn.classList.add(activeCls);
        } else {
          btn.classList.remove(activeCls);
        }
      }
    }

    items.forEach(function (item) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = btnCls + (item.id === activeId ? ' ' + activeCls : '');
      btn.setAttribute('data-tab-id', item.id);
      btn.textContent = (item.label === null || item.label === undefined)
        ? String(item.id) : String(item.label);
      var onClick = function () {
        setActive(item.id);
        if (typeof o.onSelect === 'function') o.onSelect(item.id);
      };
      btn.addEventListener('click', onClick);
      inst.addCleanup(function () { btn.removeEventListener('click', onClick); });
      buttons.push(btn);
      wrap.appendChild(btn);
    });

    return {
      el: wrap,
      setActive: setActive,
      getActive: function () { return activeId; },
    };
  }

  /**
   * ツールバー部品（要件4-2, 4-3, 4-4, 4-6, 4-7）。
   *
   * opts:
   * - tabs:      セグメントタブの配列 [{id, label}]（要件4-2）
   * - activeTab: 初期選択タブのid（省略時は先頭タブ）。以降の選択状態は
   *              部品内部で管理する（要件4-3）
   * - period:    期間選択の初期値 { from, to }（YYYY-MM-DD）。
   *              false を指定すると期間UI一式を描画せず、コールバック引数
   *              からも from/to をキーごと除外する（要件4-7）
   * - onApply:   適用ボタンのコールバック（要件4-4）。
   *              { tab, from, to }（period: false 時は { tab } のみ）を渡す。
   *              利用側の例外は safeCallback で隔離する
   * - sticky:    画面上部への固定（既定 true・要件4-6）。false で無効化
   * - stickyTop: sticky 時の top（数値px）。省略時はヘッダー高さの58px（CSS既定）
   */
  function createToolbarIn(state, el, opts) {
    // --- 部品内部状態（クロージャ保持・再描画/テーマ切替でも維持・要件4-3） ---
    var selectedTab = null;                 // 選択中タブのid
    var periodValues = null;                // { from, to } または false（期間UIなし）
    var stateInitialized = false;

    return createComponentIn(state, el, 'toolbar', opts, function (container, o, resolved, inst) {
      var doc = container.ownerDocument;
      var tabs = Array.isArray(o.tabs) ? o.tabs : [];

      // --- 初回のみ opts から内部状態を初期化する（以降はクロージャの値が正） ---
      if (!stateInitialized) {
        stateInitialized = true;
        // activeTab が tabs に存在すればそれ、なければ先頭タブを選択（選択中は常に1つ）
        selectedTab = tabs.length > 0 ? tabs[0].id : null;
        for (var ti = 0; ti < tabs.length; ti++) {
          if (tabs[ti].id === o.activeTab) { selectedTab = o.activeTab; break; }
        }
        if (o.period === false) {
          periodValues = false;              // 期間選択を除外（要件4-7）
        } else {
          var p = (o.period !== null && typeof o.period === 'object') ? o.period : {};
          periodValues = {
            from: isNonEmptyString(p.from) ? p.from : '',
            to: isNonEmptyString(p.to) ? p.to : '',
          };
        }
      }

      var root = doc.createElement('div');
      // sticky固定は既定で有効（要件4-6）。sticky: false でクラスを付けない
      root.className = 'dk-toolbar' + (o.sticky === false ? '' : ' dk-toolbar-sticky');
      // top の既定はCSSの58px（ヘッダー高さ）。stickyTop の数値指定で上書き可
      if (o.sticky !== false && typeof o.stickyTop === 'number' && isFinite(o.stickyTop)) {
        root.style.top = o.stickyTop + 'px';
      }

      // --- セグメントタブ（要件4-2, 4-3） ---
      // 実装は共通関数 segmented() に集約する（タスク15.2）。
      // クラスは既存の dk-toolbar-tab 系を渡して v1 の見た目
      // （選択中: --dk-btn-bg 背景＋--dk-btn-text 文字）を維持する。
      if (tabs.length > 0) {
        var seg = segmented(doc, inst, {
          items: tabs,
          active: selectedTab,
          classes: {
            wrap: 'dk-toolbar-tabs',
            btn: 'dk-toolbar-tab',
            active: 'dk-toolbar-tab-active',
          },
          onSelect: function (tabId) {
            selectedTab = tabId;
            // 期間UIなし（period: false）のときはタブ選択で即 onApply を通知する
            // （v5改・EP-001 のタブ挙動: 検証対象の期間が無いのに適用ボタンを
            //  待たせる理由がないため。期間ありは従来どおり適用ボタン経由）
            if (periodValues === false) {
              safeCallback(o.onApply, { tab: tabId }, 'toolbar');
            }
          },
        });
        root.appendChild(seg.el);
      }

      // --- 期間選択の入力欄（要件4-2）。period: false なら一式描画しない（要件4-7） ---
      // 期間バリデーションのエラー表示ヘルパー（タスク6.4・要件4-9）。
      // period: false のときは期間UIごと存在しないため null のまま（呼ばれない）。
      var showPeriodError = null;
      var clearPeriodError = null;
      if (periodValues !== false) {
        // ==============================================================
        // カレンダーポップアップ（タスク6.3・要件4-5, 4-8）
        // MUI DateCalendar を参照基準にした自前実装。
        // - ツールバー内（期間ブロック内部）に絶対配置で表示する
        //   （コンテナ外DOMに置かない・要件9-7）
        // - 日付計算は parseYmd と整合する自前ロジック（daysInMonthOf /
        //   dayOfWeekOf / formatYmd）。Date は「今日」の取得のみに使う
        // - document への外クリック/Escキーのリスナーは inst.addCleanup で
        //   解除登録する（リスナー追加はDOM変更ではないため要件9-7に反しない）
        // ==============================================================
        var dateInputs = {};                  // { from: input要素, to: input要素 }
        var calPop = null;                    // 開いているカレンダーのルート要素
        var calWhich = null;                  // カレンダーの対象 'from' | 'to'
        var calY = 0, calMo = 0;              // 表示中の年・月

        /** カレンダーを閉じる（未表示なら何もしない・冪等） */
        function closeCalendar() {
          if (calPop && calPop.parentNode) calPop.parentNode.removeChild(calPop);
          calPop = null;
          calWhich = null;
        }

        // 外クリック（カレンダー外の mousedown）と Esc キーで閉じる。
        // document へのリスナーは部品の再描画・destroy 時に必ず解除する。
        var onDocMouseDown = function (e) {
          if (!calPop) return;
          // カレンダー内部のクリックは閉じない（日付・‹›の操作を妨げない）
          if (calPop.contains(e.target)) return;
          closeCalendar();
        };
        var onDocKeyDown = function (e) {
          if (calPop && (e.key === 'Escape' || e.key === 'Esc')) closeCalendar();
        };
        doc.addEventListener('mousedown', onDocMouseDown);
        doc.addEventListener('keydown', onDocKeyDown);
        inst.addCleanup(function () {
          doc.removeEventListener('mousedown', onDocMouseDown);
          doc.removeEventListener('keydown', onDocKeyDown);
          closeCalendar();
        });

        /** 日付クリック: 対象入力欄と内部状態 periodValues へ反映して閉じる（要件4-8） */
        function pickDate(y, mo, d) {
          var ymd = formatYmd(y, mo, d);
          periodValues[calWhich] = ymd;
          if (dateInputs[calWhich]) dateInputs[calWhich].value = ymd;
          closeCalendar();
        }

        /**
         * カレンダーの中身（月ヘッダー・曜日行・日グリッド）を calPop へ描画する。
         * 前月/翌月移動はこの関数の再実行で月を差し替える。
         * カレンダー内部要素のリスナーはポップアップ削除と共に破棄されるため
         * 個別の解除登録は不要（document へのリスナーだけ addCleanup 対象）。
         */
        function renderCalendarBody() {
          while (calPop.firstChild) calPop.removeChild(calPop.firstChild);

          // --- 月ヘッダー: ‹ 前月 / 月表示（中央） / › 翌月 ---
          var head = doc.createElement('div');
          head.className = 'dk-calendar-head';
          var prev = doc.createElement('button');
          prev.type = 'button';
          prev.className = 'dk-calendar-nav';
          prev.textContent = '‹';
          prev.setAttribute('aria-label', '前の月');
          prev.addEventListener('click', function () {
            calMo -= 1;
            if (calMo < 1) { calMo = 12; calY -= 1; }
            renderCalendarBody();
          });
          var month = doc.createElement('div');
          month.className = 'dk-calendar-month';
          month.textContent = calY + '年' + calMo + '月';
          var next = doc.createElement('button');
          next.type = 'button';
          next.className = 'dk-calendar-nav';
          next.textContent = '›';
          next.setAttribute('aria-label', '次の月');
          next.addEventListener('click', function () {
            calMo += 1;
            if (calMo > 12) { calMo = 1; calY += 1; }
            renderCalendarBody();
          });
          head.appendChild(prev);
          head.appendChild(month);
          head.appendChild(next);
          calPop.appendChild(head);

          // --- 曜日行（日〜土・14px以上は .dk-calendar-dow のCSSで担保） ---
          var week = doc.createElement('div');
          week.className = 'dk-calendar-week';
          var dows = ['日', '月', '火', '水', '木', '金', '土'];
          for (var w = 0; w < 7; w++) {
            var dow = doc.createElement('div');
            dow.className = 'dk-calendar-dow';
            dow.textContent = dows[w];
            week.appendChild(dow);
          }
          calPop.appendChild(week);

          // --- 日グリッド: 今日は枠線・選択日は塗りつぶし ---
          var days = doc.createElement('div');
          days.className = 'dk-calendar-days';
          var firstDow = dayOfWeekOf(calY, calMo, 1);
          var dim = daysInMonthOf(calY, calMo);
          var selectedNum = parseYmd(periodValues[calWhich]);   // 不正・空なら null
          // 「今日」の取得のみ Date を使う（表示上の枠線のためだけ）
          var now = new Date();
          var todayNum = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
          // 1日の曜日まで空セルで埋めて開始位置を合わせる
          for (var e = 0; e < firstDow; e++) {
            var empty = doc.createElement('button');
            empty.type = 'button';
            empty.className = 'dk-calendar-day dk-calendar-day-empty';
            empty.disabled = true;
            days.appendChild(empty);
          }
          for (var d = 1; d <= dim; d++) {
            var dayNum = calY * 10000 + calMo * 100 + d;
            var btn = doc.createElement('button');
            btn.type = 'button';
            btn.className = 'dk-calendar-day' +
              (dayNum === todayNum ? ' dk-calendar-day-today' : '') +
              (selectedNum !== null && dayNum === selectedNum ? ' dk-calendar-day-selected' : '');
            btn.textContent = String(d);
            btn.setAttribute('data-date', formatYmd(calY, calMo, d));
            btn.addEventListener('click', (function (dd) {
              return function () { pickDate(calY, calMo, dd); };
            })(d));
            days.appendChild(btn);
          }
          calPop.appendChild(days);
        }

        /**
         * カレンダーを開く（要件4-5）。
         * 開いた状態でもう一方の入力欄がクリックされたら、閉じてそちらの
         * 対象で開き直す（同じ入力欄の再クリックも開き直しで統一）。
         * 初期表示月: 入力欄に有効な日付があればその月、なければ現在月。
         */
        var openCalendar = function (which, inputEl) {
          closeCalendar();
          calWhich = which;
          var parsed = parseYmd(periodValues[which]);
          if (parsed !== null) {
            calY = Math.floor(parsed / 10000);
            calMo = Math.floor((parsed % 10000) / 100);
          } else {
            var now = new Date();
            calY = now.getFullYear();
            calMo = now.getMonth() + 1;
          }
          calPop = doc.createElement('div');
          calPop.className = 'dk-calendar';
          calPop.setAttribute('data-calendar-for', which);
          // クリックされた入力欄の直下に出す（期間ブロック基準の絶対配置）
          if (typeof inputEl.offsetLeft === 'number') {
            calPop.style.left = inputEl.offsetLeft + 'px';
          }
          renderCalendarBody();
          period.appendChild(calPop);
        };

        /** 期間入力欄を1つ生成する（dk-inputクラス・readonly・YYYY-MM-DD表示） */
        function makeDateField(which) {
          var input = doc.createElement('input');
          input.type = 'text';
          input.className = 'dk-input dk-toolbar-date';
          input.readOnly = true;              // 直接入力させずカレンダーで選ぶ（タスク6.3）
          input.value = periodValues[which];
          input.setAttribute('data-period', which);
          input.placeholder = 'YYYY-MM-DD';
          dateInputs[which] = input;
          var onFieldClick = function () { openCalendar(which, input); };
          input.addEventListener('click', onFieldClick);
          inst.addCleanup(function () { input.removeEventListener('click', onFieldClick); });
          return input;
        }

        var period = doc.createElement('div');
        period.className = 'dk-toolbar-period dk-calendar-anchor';
        var label = doc.createElement('span');
        label.className = 'dk-toolbar-period-label';
        label.textContent = '期間';
        period.appendChild(label);
        period.appendChild(makeDateField('from'));
        var sep = doc.createElement('span');
        sep.className = 'dk-toolbar-period-sep';
        sep.textContent = '〜';
        period.appendChild(sep);
        period.appendChild(makeDateField('to'));
        root.appendChild(period);

        // ==============================================================
        // 期間バリデーションのエラー表示（タスク6.4・要件4-9）
        // 期間選択ブロック（dk-calendar-anchor・position:relative）の直下に
        // 絶対配置で表示する。⚠アイコン＋validatePeriod の message を出し、
        // 色は .dk-toolbar-error のCSS（--dk-alert-danger・14px）で担保する。
        // ==============================================================
        var periodErrorEl = null;

        /** エラー表示を消す（未表示なら何もしない・冪等） */
        clearPeriodError = function () {
          if (periodErrorEl && periodErrorEl.parentNode) {
            periodErrorEl.parentNode.removeChild(periodErrorEl);
          }
          periodErrorEl = null;
        };

        /** エラー表示を出す（既存表示は差し替え）。message は validatePeriod の日本語文言 */
        showPeriodError = function (message) {
          clearPeriodError();
          periodErrorEl = doc.createElement('div');
          periodErrorEl.className = 'dk-toolbar-error';
          var icon = doc.createElement('span');
          icon.className = 'dk-toolbar-error-icon';
          icon.textContent = '⚠';
          icon.setAttribute('aria-hidden', 'true');
          periodErrorEl.appendChild(icon);
          periodErrorEl.appendChild(doc.createTextNode(' ' + message));
          period.appendChild(periodErrorEl);
        };
      }

      // --- 適用ボタン（要件4-4） ---
      // クリックで選択中タブid・開始日・終了日を利用側へコールバック通知する。
      // period: false の場合は { tab } のみ（from/to をキーごと含めない・要件4-7）。
      // period 有効時は validatePeriod で検証し（タスク6.4・要件4-9）、
      // 不正なら onApply を呼ばずエラー表示、正常ならエラーを消して通知する。
      var apply = doc.createElement('button');
      apply.type = 'button';
      apply.className = 'dk-btn dk-toolbar-apply';
      apply.textContent = '適用';
      var onApplyClick = function () {
        var payload = { tab: selectedTab };
        if (periodValues !== false) {
          // 適用クリックのたびに再検証する（要件4-9・design.md「Error Handling」期間不正）
          var check = validatePeriod(periodValues.from, periodValues.to);
          if (!check.valid) {
            showPeriodError(check.message);   // ⚠＋文言を期間選択の直下に表示
            return;                            // コールバックは呼ばない
          }
          clearPeriodError();                  // 正常なら前回のエラー表示を消す
          payload.from = periodValues.from;
          payload.to = periodValues.to;
        }
        safeCallback(o.onApply, payload, 'toolbar');
      };
      apply.addEventListener('click', onApplyClick);
      inst.addCleanup(function () { apply.removeEventListener('click', onApplyClick); });
      root.appendChild(apply);

      container.appendChild(root);
    });
  }

  // ======================================================================
  // アラート部品（Alert_Component・タスク7.1, 7.2・要件5-1〜5-8, 8-3）
  //
  // 見た目の正本: 260808_ep001.html のアラート・お知らせ
  // （レベルバッジ bold・rounded・minWidth 60px＋本文・行区切り線）。
  //
  // 実装方針:
  // - 3レベル（danger=警告 / warn=注意 / ok=正常）の定義表 ALERT_LEVELS で
  //   UIパレットのキーと日本語ラベル（非色表現・要件5-2, 8-3)を対応付ける
  // - レベル色は適用中テーマの解決済みUIパレット（alertDanger/alertWarn/alertOk）
  //   から取得する（要件5-4）。実行時にキーがない・空の場合は既定テーマ
  //   （BUILTIN_THEMES[0]）の同レベル色でフォールバックして表示を継続する
  //   （要件5-7）。フォールバック判定が必要なため、レベル色は var(--dk-*) では
  //   なくインライン適用とし、テーマ切替の再描画通知で更新される
  //   （design.md「インライン色を持つ部品は再描画通知で更新」と同方針）
  // - 折りたたみ・展開（タスク7.2・要件5-3, 5-6）: 最大表示件数 maxVisible
  //   （既定5件・利用側から変更可能）を超えたら maxVisible 件のみ表示し、
  //   「他 N 件を表示 ▼」の展開操作を提示する。展開で全件表示＋「折りたたむ ▲」
  //   を提示し、折りたたみで元の件数へ戻る。展開状態は createAlertIn の
  //   クロージャ変数（expanded）で保持するため、テーマ切替の再描画
  //   （renderFn 再実行）でも維持される（createComponentIn の契約どおり）
  // ======================================================================

  // アラートの3レベル定義（要件5-1）。
  // uiKey: UIパレットの色キー / name: 非色表現の日本語ラベル（要件5-2, 8-3）
  var ALERT_LEVELS = {
    danger: { uiKey: 'alertDanger', name: '警告' },
    warn: { uiKey: 'alertWarn', name: '注意' },
    ok: { uiKey: 'alertOk', name: '正常' },
  };

  /**
   * アラートのレベル色を解決する（要件5-4, 5-7）。
   * 適用中テーマの解決済みUIパレットから取得し、キーがない・空の場合は
   * 既定テーマ（同梱1番目 = BUILTIN_THEMES[0]）の同レベル色でフォールバックする。
   */
  function resolveAlertLevelColor(resolved, uiKey) {
    var v = (resolved && resolved.ui) ? resolved.ui[uiKey] : null;
    if (isNonEmptyString(v)) return v;
    return BUILTIN_THEMES[0].ui[uiKey];
  }

  /**
   * アラート部品（要件5-1, 5-2, 5-4, 5-5, 5-7, 5-8, 8-3）。
   *
   * opts:
   * - items:      アラート項目の配列 [{id, level, text}]。
   *               level は 'danger'（警告）| 'warn'（注意）| 'ok'（正常）の
   *               いずれか1つを各項目に割り当てる（要件5-1）。
   *               不正な level は部品名を含むエラーを throw する
   * - maxVisible: 最大表示件数（既定5件・利用側から変更可能・要件5-3）。
   *               件数がこれを超えたら maxVisible 件のみ表示し
   *               「他 N 件を表示 ▼」の展開操作を提示する。展開で全件表示＋
   *               「折りたたむ ▲」を提示、折りたたみで元の件数へ戻る（要件5-6）。
   *               件数が maxVisible 以下の場合は展開操作を表示しない
   * - onSelect:   項目クリック時のコールバック（要件5-5）。
   *               { id, level } を1回通知する（例外は safeCallback で隔離）。
   *               未登録時はクリックしても何もしない（エラーなし・表示維持・要件5-8）
   */
  function createAlertIn(state, el, opts) {
    // 展開/折りたたみ状態（タスク7.2・要件5-6）。renderFn の外側のクロージャで
    // 保持するため、テーマ切替・update() の再描画（renderFn 再実行）でも維持される
    var expanded = false;

    return createComponentIn(state, el, 'alert', opts, function (container, o, resolved, inst) {
      var doc = container.ownerDocument;
      var items = Array.isArray(o.items) ? o.items : [];
      var hasOnSelect = typeof o.onSelect === 'function';

      // --- 最大表示件数の解決（要件5-3）: 既定5件・利用側から opts.maxVisible で変更可能。 ---
      // 1以上の有限数以外（未指定・0・負数・非数値）は既定値に落とす
      var maxVisible = (typeof o.maxVisible === 'number' && isFinite(o.maxVisible) && o.maxVisible >= 1)
        ? Math.floor(o.maxVisible) : 5;

      // --- レベル検証は表示前に全件行う（要件5-1）。 ---
      // 折りたたみで隠れている項目の不正が展開時まで発覚しないのを防ぐ
      for (var v = 0; v < items.length; v++) {
        if (!ALERT_LEVELS[(items[v] || {}).level]) {
          throw new Error(
            '[DashboardKit] alert: items[' + v + '].level は danger / warn / ok の' +
            'いずれかで指定してください: ' + (items[v] || {}).level
          );
        }
      }

      // 折りたたみ中は maxVisible 件のみ・展開中は全件表示する（要件5-3, 5-6）
      var overflow = items.length > maxVisible;
      var visibleCount = (overflow && !expanded) ? maxVisible : items.length;

      var root = doc.createElement('div');
      root.className = 'dk-alert';
      var list = doc.createElement('div');
      list.className = 'dk-alert-list';

      for (var i = 0; i < visibleCount; i++) {
        var item = items[i] || {};
        var def = ALERT_LEVELS[item.level];
        // レベル色の解決（テーマ取得＋未定義時は既定テーマへフォールバック・要件5-4, 5-7）
        var color = resolveAlertLevelColor(resolved, def.uiKey);

        var row = doc.createElement('div');
        row.className = 'dk-alert-item' + (hasOnSelect ? ' dk-alert-item-clickable' : '');
        row.setAttribute('data-alert-id', String(item.id));
        row.setAttribute('data-alert-level', item.level);
        // レベル別の左帯で色による区別を付ける（テキストラベルと必ず併用・要件8-3）
        // v7改（ユーザー指摘）: 行左の色帯（border-left）は付けない。
        // レベルの判別はバッジの色＋日本語ラベルで足りる
        // --- レベルバッジ: 日本語ラベル（「警告」「注意」「正常」）を必ず併記（要件5-2, 8-3） ---
        var badge = doc.createElement('span');
        badge.className = 'dk-alert-badge';
        badge.textContent = def.name;
        badge.style.backgroundColor = color;
        // 文字色（v7改・ユーザー指示）: ダークテーマ（暗いページ背景）以外は
        // 白文字で統一する。ダークテーマのみ従来の自動判定（白/濃灰）を使う
        badge.style.color = isDarkBg(resolved.ui.bgPage)
          ? pickBadgeTextColor(color) : '#ffffff';
        row.appendChild(badge);

        // --- 本文テキスト（16px以上は .dk-alert-text のCSSで担保・要件8-1） ---
        var text = doc.createElement('span');
        text.className = 'dk-alert-text';
        text.textContent = (item.text === null || item.text === undefined)
          ? '' : String(item.text);
        row.appendChild(text);

        // --- クリックで {id, level} を1回通知（要件5-5）。 ---
        // onSelect 未登録時はリスナー自体を付けない＝クリックしてもエラーなしで
        // 表示状態を維持する（要件5-8）
        if (hasOnSelect) {
          (function (id, level) {
            var onRowClick = function () {
              safeCallback(o.onSelect, { id: id, level: level }, 'alert');
            };
            row.addEventListener('click', onRowClick);
            inst.addCleanup(function () { row.removeEventListener('click', onRowClick); });
          })(item.id, item.level);
        }

        list.appendChild(row);
      }

      root.appendChild(list);

      // --- 展開/折りたたみ操作（タスク7.2・要件5-3, 5-6） ---
      // 件数が maxVisible を超える場合のみ表示する（以下なら操作自体を出さない）。
      // 折りたたみ中: 「他 N 件を表示 ▼」（N = 非表示の残り件数）
      // 展開中:      「折りたたむ ▲」
      // クリックでクロージャの expanded を反転し inst.update() で再描画する
      if (overflow) {
        var toggle = doc.createElement('button');
        toggle.type = 'button';
        toggle.className = 'dk-alert-toggle';
        toggle.textContent = expanded
          ? '折りたたむ ▲'
          : '他 ' + (items.length - maxVisible) + ' 件を表示 ▼';
        var onToggleClick = function () {
          expanded = !expanded;
          inst.update();   // opts はそのまま・expanded の変化だけを反映して再描画
        };
        toggle.addEventListener('click', onToggleClick);
        inst.addCleanup(function () { toggle.removeEventListener('click', onToggleClick); });
        root.appendChild(toggle);
      }

      container.appendChild(root);
    });
  }

  // ======================================================================
  // グラフ部品（Chart_Component）: SVG描画基盤と空データ表示（タスク9.1）
  //
  // - 全図種（line/smooth/bar/pie/sankey）を document.createElementNS による
  //   自前SVG生成で描画する。外部グラフライブラリ非依存（要件6-13）
  // - viewBox 方式（.dk-chart-svg の width:100% / height:auto）で
  //   幅はコンテナに追従する
  // - 共通仕様: 線幅は既定2.6px・最小2px（要件8-4）。描画アニメーション・
  //   グラデーション・影・立体表現は使わない（TKKデザインガイドライン「脱AI」）
  // - 空データ（系列0個・全系列が空配列・全要素null）はSVGを生成せず
  //   「表示するデータがありません」を表示する（要件6-10）
  // - 見た目の正本: TKK/TKK様検討/260808_ep001.html の LineChart
  //   （padL 56 / padR 16 / padT 18 / padB 24・nice数列 1/2/2.5/5×10^n・
  //    0起点の等間隔4分割）を踏襲する
  //
  // ■ チャート描画コンテキスト（ctx）— 後続タスク9.3〜9.7の共通内部構造
  //   各typeの描画関数（CHART_DRAWERS）は createChartIn が組み立てる ctx を
  //   受け取る。系列色・線種・マーカーは resolveSeriesStyle(series, i,
  //   ctx.resolved.chart) で解決すること（要件6-4, 6-12）。
  //     ctx = {
  //       doc,          // ownerDocument（コンテナ由来・要件9-7）
  //       opts,         // 現在のオプション（type / labels / series / unit ...）
  //       resolved,     // 適用中テーマの解決済みパレット { ui, chart }
  //                     //   （state.resolved 参照。テーマ切替は再描画で反映）
  //       W, H,         // viewBox の論理寸法（px基準）
  //       padL, padR, padT, padB,   // 描画領域の余白
  //       plotW, plotH, // 描画領域（軸の内側）のサイズ
  //       maxV,         // Y軸の上端値（nice数列で丸めた 0起点4分割の最大値）
  //       tickStep,     // Y軸目盛りの間隔（= maxV / 4）
  //       x(i),         // データindex → x座標（px）へのスケール変換
  //       y(v),         // データ値 → y座標（px）へのスケール変換
  //       lineWidth,    // 解決済みの線幅（既定2.6・最小2・要件8-4）
  //     }
  // ======================================================================

  var SVG_NS = 'http://www.w3.org/2000/svg';

  // 線幅の共通仕様（要件8-4）: 既定2.6px・最小2px
  var CHART_LINE_WIDTH_DEFAULT = 2.6;
  var CHART_LINE_WIDTH_MIN = 2;

  /** 指定線幅を共通仕様（既定2.6px・最小2px）に解決する純関数 */
  function resolveLineWidth(w) {
    if (typeof w !== 'number' || !isFinite(w) || w <= 0) return CHART_LINE_WIDTH_DEFAULT;
    return Math.max(w, CHART_LINE_WIDTH_MIN);
  }

  // サイズバリアント（Size_Variant・タスク16.1・要件13-1）の3種
  var CHART_SIZES = ['large', 'medium', 'mini'];

  /**
   * size オプションを Size_Variant に解決する純関数（要件13-1）。
   * 省略時は 'large'。不正値はサイレント失敗させず部品名を含むエラーを
   * throw する（type / switcher の検証と同方針）。
   */
  function resolveChartSize(size) {
    if (size === null || size === undefined) return 'large';
    if (CHART_SIZES.indexOf(size) !== -1) return size;
    throw new Error(
      '[DashboardKit] chart: size は ' + CHART_SIZES.join(' / ') +
      ' で指定してください（指定「' + size + '」）'
    );
  }

  /**
   * 空データ判定（要件6-10・純関数）。次のいずれかで true を返す:
   * - opts が無い / series が配列でない / 系列0個
   * - 全系列が空配列（values が無い・長さ0）
   * - 全系列の全要素が null（undefined も「値なし」として同様に扱う）
   * pie 形式の系列（{name, value}）は value を1要素の values とみなして判定する。
   * sankey（{nodes, links}）はリンクが0本、または全リンクの value が
   * null/undefined の場合に空とみなす。
   */
  function isEmptyChartData(opts) {
    if (!opts || typeof opts !== 'object') return true;

    // sankey は系列でなくノード＋リンクの構造データ
    if (opts.type === 'sankey') {
      var links = opts.links;
      if (!Array.isArray(links) || links.length === 0) return true;
      for (var li = 0; li < links.length; li++) {
        var lk = links[li];
        if (lk && lk.value !== null && lk.value !== undefined) return false;
      }
      return true;
    }

    var series = opts.series;
    if (!Array.isArray(series) || series.length === 0) return true;   // 系列0個

    for (var i = 0; i < series.length; i++) {
      var s = series[i];
      if (!s || typeof s !== 'object') continue;
      // pie 形式（{name, value}）は value を1要素の values とみなす
      var values = Array.isArray(s.values)
        ? s.values
        : (Object.prototype.hasOwnProperty.call(s, 'value') ? [s.value] : []);
      for (var j = 0; j < values.length; j++) {
        // 有効なデータ点が1つでもあれば空でない
        if (values[j] !== null && values[j] !== undefined) return false;
      }
    }
    return true;   // 全系列が空配列 または 全要素null
  }

  /**
   * SVG要素の生成ヘルパー（要件6-13）。
   * document.createElementNS で SVG名前空間の要素を作り、attrs の
   * キー/値をそのまま属性として設定する（値は文字列化）。
   * 外部SVGライブラリの代替となる、本キット唯一のSVG生成窓口。
   */
  function svgEl(doc, tag, attrs) {
    var elm = doc.createElementNS(SVG_NS, tag);
    if (attrs && typeof attrs === 'object') {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k) &&
            attrs[k] !== null && attrs[k] !== undefined) {
          elm.setAttribute(k, String(attrs[k]));
        }
      }
    }
    return elm;
  }

  /**
   * Y軸目盛りのnice数列丸め（純関数・正本 niceStep の移植）。
   * z を 1 / 2 / 2.5 / 5 ×10^n のいずれかへ切り上げて返す。
   */
  function niceStep(z) {
    var p = Math.pow(10, Math.floor(Math.log10(z || 1)));
    var n = (z || 1) / p;
    var s = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return s * p;
  }

  /**
   * Y軸スケールの算出（純関数）。データ最大値から 0起点・等間隔4分割の
   * nice数列目盛りを決める（正本の rawMax*1.08 → tickStep*4 方式）。
   * 戻り値: { maxV, tickStep, ticks: [0, step, 2step, 3step, 4step] }
   */
  function computeYScale(rawMax) {
    var m = (typeof rawMax === 'number' && isFinite(rawMax) && rawMax > 0) ? rawMax : 1;
    var tickStep = niceStep((m * 1.08) / 4);
    var maxV = tickStep * 4;
    var ticks = [];
    for (var t = 0; t <= 4; t++) ticks.push(tickStep * t);
    return { maxV: maxV, tickStep: tickStep, ticks: ticks };
  }

  /** 系列データからY軸の最大値を求める（null/undefined は無視） */
  function seriesMaxValue(series) {
    var max = 0;
    if (Array.isArray(series)) {
      for (var i = 0; i < series.length; i++) {
        var values = (series[i] && Array.isArray(series[i].values)) ? series[i].values : [];
        for (var j = 0; j < values.length; j++) {
          var v = values[j];
          if (typeof v === 'number' && isFinite(v) && v > max) max = v;
        }
      }
    }
    return max;
  }

  /**
   * 軸目盛り値の表示フォーマット（純関数）。
   * 整数部3桁カンマ区切り（KPIカードと同じ formatKpiValue を利用）。
   */
  function formatAxisValue(v) {
    return formatKpiValue(v);
  }

  /**
   * 値表示の整形（タスク30.1・要件22-1〜22-3・Series_Unit）。
   * 数値整形（3桁カンマ区切り＝formatKpiValue）に単位を付けて返す純関数。
   * 単位の解決: 系列に unit があればそれを、なければグラフ全体の unit
   * （chartUnit）を付ける。どちらも無ければ数値のみ。
   * readout・Mini_Value・Hover_Dot に伴う値表示はすべてこの関数を通す
   * （表示ロジック側に単位分岐を持たせない）。
   */
  function formatValue(value, series, chartUnit) {
    var su = (series && typeof series === 'object') ? series.unit : undefined;
    var unit = (su !== null && su !== undefined && su !== '')
      ? String(su)
      : ((chartUnit !== null && chartUnit !== undefined && chartUnit !== '')
        ? String(chartUnit) : '');
    return formatAxisValue(value) + unit;
  }

  /**
   * チャート描画コンテキスト（ctx）を組み立てる（ファイル冒頭コメントの構造）。
   * 座標スケール x(i)/y(v) はここで閉じ込め、後続タスクの描画関数は
   * ctx 経由でのみ座標変換する。
   */
  /**
   * グラフ高さ指定のクランプ（純関数・タスク38.1・要件25-1〜25-3）。
   * 数値なら 160〜800 に収めて返し、非数・NaN・無限大は null を返す
   * （呼び出し側が Size_Variant の既定高さへフォールバックする）。
   */
  function clampHeight(height) {
    if (typeof height !== 'number' || !isFinite(height)) return null;
    return Math.min(800, Math.max(160, height));
  }

  function createChartContext(doc, opts, resolved, containerWidth) {
    // --- 実寸 viewBox（タスク23.1・要件8-7） ---
    // 幅 W はコンテナ実幅から決定し、フォント14px指定が表示実寸14pxになる
    // ようにする。実幅が取得できない環境（jsdom は clientWidth=0）は従来の
    // 760 にフォールバックし、既存テストの互換を維持する。
    var cw = (typeof containerWidth === 'number' && isFinite(containerWidth))
      ? containerWidth : 0;
    var W = (cw && cw > 0) ? cw : 760;
    var mini = resolveChartSize(opts.size) === 'mini';
    var chartType = opts.type || 'line';
    // 高さ H: large/medium は 300。mini は H=110・余白縮小でスパークライン比率。
    // 円・ドーナツ・レーダーは「高さが半径の制約」になっていたため 420 に拡大する
    // （v4改・要件23-4「もっと大きく」: 半径係数を上げても plotH=258 が上限だった）
    var tall = !mini &&
      (chartType === 'pie' || chartType === 'donut' || chartType === 'radar');
    // height オプション（タスク38.1・要件25-1〜25-4）: 指定時は 160〜800 に
    // クランプして採用する。mini（chartGroup のスロット）には適用しない
    var hOpt = mini ? null : clampHeight(opts.height);
    var H = mini ? 110 : (hOpt !== null ? hOpt : (tall ? 420 : 300));
    // mini の padT は 20（v8改: 右上の単位ラベル「kg」等が viewBox 上端で
    // 切れないための余白。旧10では 14px 文字の上半分が欠けていた）
    var padL = mini ? 34 : 56, padR = 16,
        padT = mini ? 20 : 18, padB = mini ? 22 : 24;  // 正本 LineChart の余白
    var plotW = W - padL - padR;
    var plotH = H - padT - padB;
    var labels = Array.isArray(opts.labels) ? opts.labels : [];
    var N = labels.length;
    // 目標線（v6・target オプション）: 目標値が上端からはみ出さないよう
    // Y軸スケールの計算に目標値も含める
    var targetVal = (opts.target && typeof opts.target.value === 'number' &&
                     isFinite(opts.target.value) && opts.target.value > 0)
      ? opts.target.value : 0;
    var yScale = computeYScale(Math.max(seriesMaxValue(opts.series), targetVal));

    // --- Time_Axis（タスク29.1・要件19-1〜19-6） ---
    // timeAxis: true かつ type が line/smooth のときのみ有効化する
    // （bar 等のカテゴリ系は指定されてもカテゴリ軸のまま・警告なし）。
    // labels に非ISO日付が混在する場合は timeAxis を無効化してカテゴリ軸へ
    // フォールバックし、timeAxisInvalid を立てる（console.warn は
    // createChartIn がインスタンスにつき1回だけ出力する）。
    var timeAxis = false;
    var timeAxisInvalid = false;
    var dayOffsets = null;
    var dayTotal = 0;
    var timeMin = null;       // min日の { y, mo, d }（週末判定・軸ラベル生成用）
    var timeMinDay = 0;       // min日の day number（Today_Mark の日付位置用）
    if (opts.timeAxis && (chartType === 'line' || chartType === 'smooth')) {
      var offs = dateOffsets(labels);
      if (offs === null) {
        timeAxisInvalid = true;
      } else {
        timeAxis = true;
        dayOffsets = offs.offsets;
        dayTotal = offs.total;
        var minLabel = parseYmd(labels[dayOffsets.indexOf(0)]);
        timeMin = {
          y: Math.floor(minLabel / 10000),
          mo: Math.floor(minLabel / 100) % 100,
          d: minLabel % 100,
        };
        timeMinDay = dayNumberOf(timeMin.y, timeMin.mo, timeMin.d);
      }
    }
    // 日数オフセット → x座標（位置写像 x = padL + オフセット / (D−1) × plotW）。
    // 全1日（D<=1）は中央に置く（カテゴリ軸の1点と同じ扱い）
    var xOfDay = function (dayOffset) {
      return dayTotal <= 1 ? padL + plotW / 2
                           : padL + plotW * dayOffset / (dayTotal - 1);
    };

    return {
      doc: doc,
      opts: opts,
      resolved: resolved,
      W: W, H: H,
      padL: padL, padR: padR, padT: padT, padB: padB,
      plotW: plotW, plotH: plotH,
      maxV: yScale.maxV,
      tickStep: yScale.tickStep,
      // データindex → x座標。ラベル1個のときは中央に置く（正本と同じ）。
      // Time_Axis 有効時は実施日の日付位置へ写像する（要件19-1, 19-2）
      x: timeAxis
        ? function (i) { return xOfDay(dayOffsets[i]); }
        : function (i) {
            return N <= 1 ? padL + plotW / 2 : padL + plotW * i / (N - 1);
          },
      // Time_Axis 用の追加情報（週末帯・Today_Mark・軸ラベル・最寄り点が参照）
      timeAxis: timeAxis,
      timeAxisInvalid: timeAxisInvalid,
      dayOffsets: dayOffsets,
      dayTotal: dayTotal,
      timeMin: timeMin,
      timeMinDay: timeMinDay,
      xDay: xOfDay,
      // データ値 → y座標（0起点・maxV が上端）
      y: function (v) {
        return padT + plotH * (1 - v / yScale.maxV);
      },
      lineWidth: resolveLineWidth(opts.lineWidth),
      // Size_Variant（タスク16.1・要件13-1〜13-4）: 軸ラベル・マーカー・
      // hover-readout の有効化を描画関数がこの値で分岐する
      size: resolveChartSize(opts.size),
    };
  }

  /**
   * 軸・グリッド線・軸ラベルの共通描画（要件8-2: 軸ラベル14px以上）。
   * line/smooth/bar が共通で使う（pie/sankey は軸を持たないため呼ばない）。
   * グリッド線・ラベル色はテーマの解決済みパレットからインラインで
   * 適用する（テーマ切替は再描画通知で反映・design.md 準拠）。
   */
  function drawAxesAndGrid(svg, ctx) {
    var doc = ctx.doc;
    var ui = ctx.resolved.ui;
    var labels = Array.isArray(ctx.opts.labels) ? ctx.opts.labels : [];
    var N = labels.length;
    var i;
    // mini（タスク16.1・要件13-4）: Y軸は最大値と0の2値・X軸は先頭/末尾のみ
    var mini = ctx.size === 'mini';

    // --- Y軸: グリッド線（横）＋目盛りラベル（0起点・等間隔4分割） ---
    // mini は両端（0 と最大値）の2目盛りだけを描く（スパークライン形式）
    for (var tk = 0; tk <= 4; tk++) {
      if (mini && tk !== 0 && tk !== 4) continue;
      var val = ctx.tickStep * tk;
      var yy = ctx.y(val);
      svg.appendChild(svgEl(doc, 'line', {
        x1: ctx.padL, y1: yy, x2: ctx.W - ctx.padR, y2: yy,
        stroke: ui.border, 'stroke-width': 1,
      }));
      var ylab = svgEl(doc, 'text', {
        x: ctx.padL - 8, y: yy + 4,
        'text-anchor': 'end', 'font-size': 14, fill: ui.textSub,
        'class': 'dk-chart-axis-label',
      });
      ylab.textContent = formatAxisValue(val);
      svg.appendChild(ylab);
    }

    // --- 単位表記（右上・要件8-2: 14px以上） ---
    if (ctx.opts.unit) {
      var unitEl = svgEl(doc, 'text', {
        x: ctx.W - ctx.padR, y: ctx.padT - 4,
        'text-anchor': 'end', 'font-size': 14, fill: ui.textSub,
        'class': 'dk-chart-axis-label',
      });
      unitEl.textContent = String(ctx.opts.unit);
      svg.appendChild(unitEl);
    }

    // --- mini のX軸ラベル: 先頭・中央・末尾の3値（v8改・EP-001 V3Chart 準拠） ---
    // EP-001 のミニは flex justify-between の3値ラベルで、先頭はプロット左端
    // から左揃え・末尾はプロット右端で右揃え・中央は中央寄せ。文字位置を
    // データ点位置でなく「プロットの端」に固定することで、軸線と文字の
    // 対応が常に揃う（ユーザー指摘「端の文字が縦線と合っていない」の解消）
    if (mini) {
      if (N > 0) {
        var fl = svgEl(doc, 'text', {
          x: ctx.padL, y: ctx.H - ctx.padB + 16,
          'text-anchor': 'start', 'font-size': 14, fill: ui.textSub,
          'class': 'dk-chart-axis-label',
        });
        // ISO日付は「M/D」へ短縮（タスク23.3・要件11-12・表示のみ）
        fl.textContent = String(shortDateLabel(labels[0]));
        svg.appendChild(fl);
      }
      if (N > 2) {
        var ml = svgEl(doc, 'text', {
          x: ctx.padL + ctx.plotW / 2, y: ctx.H - ctx.padB + 16,
          'text-anchor': 'middle', 'font-size': 14, fill: ui.textSub,
          'class': 'dk-chart-axis-label',
        });
        ml.textContent = String(shortDateLabel(labels[Math.floor((N - 1) / 2)]));
        svg.appendChild(ml);
      }
      if (N > 1) {
        var ll = svgEl(doc, 'text', {
          x: ctx.W - ctx.padR, y: ctx.H - ctx.padB + 16,
          'text-anchor': 'end', 'font-size': 14, fill: ui.textSub,
          'class': 'dk-chart-axis-label',
        });
        ll.textContent = String(shortDateLabel(labels[N - 1]));
        svg.appendChild(ll);
      }
      return;   // mini は日目盛り線も打たない
    }

    // --- Time_Axis のX軸ラベル（タスク29.1・要件19-1） ---
    // 間引きを点数 N ではなく日数 D に適用し、min日から k 日おきの
    // 日付ラベルを日付位置に描く（データの有無に関わらず暦日で刻む）。
    // shortDateLabel の M/D 短縮はそのまま通す。間引きなし（k=1）の
    // ときは各日の位置に短い目盛り線も打つ（カテゴリ軸と同じ振る舞い）
    if (ctx.timeAxis) {
      var D = ctx.dayTotal;
      var tstep = axisLabelStep(ctx.plotW, D);
      var ty = ctx.timeMin.y, tmo = ctx.timeMin.mo, tdd = ctx.timeMin.d;
      for (var td = 0; td < D; td++) {
        if (td % tstep === 0) {
          var tlab = svgEl(doc, 'text', {
            x: ctx.xDay(td), y: ctx.H - ctx.padB + 16,
            'text-anchor': 'middle', 'font-size': 14, fill: ui.textSub,
            'class': 'dk-chart-axis-label',
          });
          tlab.textContent = String(shortDateLabel(formatYmd(ty, tmo, tdd)));
          svg.appendChild(tlab);
        }
        if (tstep === 1) {
          svg.appendChild(svgEl(doc, 'line', {
            x1: ctx.xDay(td), y1: ctx.padT + ctx.plotH,
            x2: ctx.xDay(td), y2: ctx.padT + ctx.plotH + 4,
            stroke: ui.border, 'stroke-width': 1,
          }));
        }
        // 翌日へ進める（Date を使わない暦めくり・daysInMonthOf 準拠）
        tdd++;
        if (tdd > daysInMonthOf(ty, tmo)) {
          tdd = 1;
          tmo++;
          if (tmo > 12) { tmo = 1; ty++; }
        }
      }
      return;
    }

    // --- X軸ラベル（間引き: axisLabelStep・タスク14.3・要件11-7）＋日目盛り ---
    // 25点未満は間引きなし・25点以上は k おき（先頭 i=0 は必ず表示される）
    var step = axisLabelStep(ctx.plotW, N);
    for (i = 0; i < N; i += step) {
      var xlab = svgEl(doc, 'text', {
        x: ctx.x(i), y: ctx.H - ctx.padB + 16,
        'text-anchor': 'middle', 'font-size': 14, fill: ui.textSub,
        'class': 'dk-chart-axis-label',
      });
      // ISO日付は「M/D」へ短縮（タスク23.3・要件11-12）。labels 配列は変更せず、
      // readout 見出し・Today_Mark・週末帯判定はフル日付のまま使う
      xlab.textContent = String(shortDateLabel(labels[i]));
      svg.appendChild(xlab);
    }
    // 間引きなし表示のときは各データ点位置に短い目盛り線を打つ
    if (step === 1) {
      for (i = 0; i < N; i++) {
        svg.appendChild(svgEl(doc, 'line', {
          x1: ctx.x(i), y1: ctx.padT + ctx.plotH,
          x2: ctx.x(i), y2: ctx.padT + ctx.plotH + 4,
          stroke: ui.border, 'stroke-width': 1,
        }));
      }
    }
  }

  // ======================================================================
  // 折れ線（line）・曲線（smooth）の描画（タスク9.3・要件6-1, 6-2, 6-4, 6-5）
  //
  // - line: データ点を直線（Lコマンド）で結ぶ。null値は線を分断し、
  //   次の非null点から別の M コマンドで再開する（nullを0に落とさない・要件6-1）
  // - smooth: 単調3次補間 monotonePath（タスク2.8）による曲線。null は
  //   そのまま monotonePath へ渡して分断させる（要件6-2）
  // - 系列スタイルは resolveSeriesStyle（タスク2.6）で解決（要件6-4）。
  //   破線は stroke-dasharray、実線は属性なし（要件6-5）
  // - マーカー: 正本 260808_ep001.html の Marker 形状セット
  //   （circle / diamond / triangle / square / triangleDown）を移植。
  //   データ点数が多い場合は省略する（正本の見た目優先・潰れ防止）
  // - 後続タスク9.6（hover-readout）/ 9.7（凡例）から系列ごとの要素へ
  //   アクセスしやすいよう、系列 <g> と <path> に data-series-index、
  //   各マーカーに data-index（データ点番号）を付与する
  // ======================================================================

  // マーカー半径（正本の通常マーカー r=2.5 を線幅2.6に合わせ微調整）
  var CHART_MARKER_RADIUS = 3;
  // 破線（予測系列）のパターン。隙間を広めに取り主張しすぎない（TKKガイドライン準拠）
  var CHART_DASH_PATTERN = '6 4';

  // ==== v2（タスク14）: EP-001忠実再現の定数（正本 260808_ep001.html の値） ====
  // 1系列あたりこの点数以上でX軸ラベル間引き＋常時マーカー非表示（要件11-7）
  var CHART_DENSE_POINTS = 25;
  // X軸ラベル1個あたりの最小幅(px)。間引き間隔の算出に使う（要件11-7）
  var CHART_AXIS_LABEL_MIN_W = 60;
  // Area_Fill グラデーションの上端/下端の不透明度（要件11-1・正本値）
  var CHART_AREA_OPACITY_TOP = 0.12;
  var CHART_AREA_OPACITY_BOTTOM = 0.008;
  // 週末帯の既定色（要件11-8・正本値: 土=薄青・日=薄赤・ライト系テーマ用）
  var CHART_WEEKEND_COLORS = { sat: '#eef4fb', sun: '#fbf3f4' };
  // 週末帯のダーク系テーマ用既定色（タスク23.2・要件11-11・半透明帯で背景に馴染ませる）
  var CHART_WEEKEND_COLORS_DARK = {
    sat: 'rgba(63,143,191,0.10)',
    sun: 'rgba(224,108,95,0.10)',
  };
  // 今日マーカーの既定色（要件11-9・正本値）
  var CHART_TODAY_COLOR = '#dd6b20';
  // gradient id の衝突回避用の連番（インスタンス識別子・要件11-1）
  var chartUidSeq = 0;

  /**
   * X軸ラベルの間引き間隔を求める純関数（要件11-7）。
   * - N が CHART_DENSE_POINTS（25）未満なら間引きなし（1を返す）
   * - 25以上: 最大表示数 = floor(plotW ÷ 最小ラベル幅60px) から
   *   k = ceil(N ÷ 最大表示数) を返す（先頭ラベルは呼び出し側で必ず表示）
   */
  function axisLabelStep(plotW, N) {
    if (typeof N !== 'number' || !isFinite(N) || N < CHART_DENSE_POINTS) return 1;
    var maxLabels = Math.max(1, Math.floor(plotW / CHART_AXIS_LABEL_MIN_W));
    return Math.max(1, Math.ceil(N / maxLabels));
  }

  /**
   * Area_Fill の面パス文字列を生成する純関数（要件11-1）。
   * 線パス（pathOf: linePath / monotonePath）に「最終点→下端→先頭点→閉路」を
   * 足して面を作る。null による分断がある場合は有効区間ごとに面を生成する。
   * 2点未満の区間は面を作らない。全区間が2点未満なら '' を返す。
   */
  function areaPathOf(pathOf, points, bottomY) {
    var runs = [];
    var cur = [];
    for (var i = 0; i < points.length; i++) {
      if (points[i] === null) {
        if (cur.length) { runs.push(cur); cur = []; }
      } else {
        cur.push(points[i]);
      }
    }
    if (cur.length) runs.push(cur);

    var d = '';
    for (var r = 0; r < runs.length; r++) {
      var run = runs[r];
      if (run.length < 2) continue;   // 1点だけの区間は面にならない
      d += pathOf(run) +
        'L' + run[run.length - 1].x + ',' + bottomY +
        'L' + run[0].x + ',' + bottomY + 'Z';
    }
    return d;
  }

  /**
   * 週末帯用の曜日配列を解決する純関数（要件11-8）。
   * - dows が配列で渡されていればそのまま使う（利用側の明示指定を優先）
   * - labels が全て ISO 日付（YYYY-MM-DD）なら dayOfWeekOf で曜日を自動判定する
   * - どちらでもなければ null（週末帯は描画しない）
   */
  function resolveChartDows(labels, dows) {
    if (Array.isArray(dows)) return dows;
    if (!Array.isArray(labels) || labels.length === 0) return null;
    var DOWJ = ['日', '月', '火', '水', '木', '金', '土'];
    var out = [];
    for (var i = 0; i < labels.length; i++) {
      var n = parseYmd(labels[i]);
      if (n === null) return null;   // 1つでもISO日付でなければ自動判定しない
      var y = Math.floor(n / 10000);
      var mo = Math.floor(n / 100) % 100;
      var d = n % 100;
      out.push(DOWJ[dayOfWeekOf(y, mo, d)]);
    }
    return out;
  }

  /**
   * 系列の値配列を座標点配列へ変換する（純関数・座標変換は ctx.x/ctx.y のみ使用）。
   * null/undefined の値は null のまま保持し、線の分断を表す（0に落とさない）。
   */
  function seriesToPoints(ctx, values) {
    var pts = [];
    for (var i = 0; i < values.length; i++) {
      var v = values[i];
      pts.push((v === null || v === undefined || typeof v !== 'number' || !isFinite(v))
        ? null
        : { x: ctx.x(i), y: ctx.y(v) });
    }
    return pts;
  }

  /**
   * 折れ線パス文字列の生成（純関数・要件6-1）。
   * 連続する非null点を L コマンドで結び、null で分断して次の非null点から
   * 別の M コマンドで再開する。全点 null や空配列は '' を返す。
   */
  function linePath(points) {
    var d = '';
    var pen = false;   // 直前の点から線が続いているか
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      if (p === null) { pen = false; continue; }
      d += (pen ? 'L' : 'M') + p.x + ',' + p.y;
      pen = true;
    }
    return d;
  }

  /**
   * マーカー1個のSVG要素を生成する（正本 Marker の形状セットを移植）。
   * circle=円 / diamond=菱形 / triangle=三角 / square=四角 / triangleDown=下三角。
   * 未知の形状は circle にフォールバックする（正本と同じ既定）。
   */
  function markerEl(doc, shape, cx, cy, r, fill) {
    if (shape === 'diamond') {
      return svgEl(doc, 'polygon', {
        points: cx + ',' + (cy - r) + ' ' + (cx + r) + ',' + cy + ' ' +
                cx + ',' + (cy + r) + ' ' + (cx - r) + ',' + cy,
        fill: fill,
      });
    }
    if (shape === 'triangle') {
      return svgEl(doc, 'polygon', {
        points: cx + ',' + (cy - r) + ' ' + (cx + r * 0.87) + ',' + (cy + r * 0.5) + ' ' +
                (cx - r * 0.87) + ',' + (cy + r * 0.5),
        fill: fill,
      });
    }
    if (shape === 'square') {
      return svgEl(doc, 'rect', {
        x: cx - r * 0.75, y: cy - r * 0.75, width: r * 1.5, height: r * 1.5,
        fill: fill,
      });
    }
    if (shape === 'triangleDown') {
      return svgEl(doc, 'polygon', {
        points: cx + ',' + (cy + r) + ' ' + (cx + r * 0.87) + ',' + (cy - r * 0.5) + ' ' +
                (cx - r * 0.87) + ',' + (cy - r * 0.5),
        fill: fill,
      });
    }
    return svgEl(doc, 'circle', { cx: cx, cy: cy, r: r, fill: fill });
  }

  /**
   * 週末帯（Weekend_Band）の描画（タスク14.4・要件11-8）。
   * opts.weekendBand が truthy のときのみ、土日インデックスの
   * [i−0.5, i+0.5] 区間（端はプロット境界でクランプ・正本と同じ）へ
   * 背景帯を描画する。曜日は resolveChartDows で解決し、判定できない
   * 場合は何も描画しない。色は opts.weekendColors { sat, sun } で上書き可。
   */
  function drawWeekendBand(svg, ctx) {
    if (!ctx.opts.weekendBand) return;   // 指定時のみ描画（既定は非表示）
    var labels = Array.isArray(ctx.opts.labels) ? ctx.opts.labels : [];
    var N = labels.length;
    if (N === 0) return;
    var wc = (ctx.opts.weekendColors && typeof ctx.opts.weekendColors === 'object')
      ? ctx.opts.weekendColors : {};
    // 既定色のテーマ対応（タスク23.2・要件11-10, 11-11）:
    // weekendColors 指定時はそれを優先。未指定時は bgCard の輝度で
    // ライト用（正本値）/ ダーク用（半透明帯）を自動選択する。
    // bgCard が hex でない場合は isDarkBg がライト扱いを返す（正本値へフォールバック）
    var defaults = isDarkBg(ctx.resolved.ui.bgCard)
      ? CHART_WEEKEND_COLORS_DARK : CHART_WEEKEND_COLORS;

    // --- Time_Axis の週末帯（タスク29.1・要件19-4） ---
    // 実カレンダーの min〜max 全日を走査し、土日を曜日から判定して
    // 1日分の幅 plotW / (D−1) の等幅帯を日付位置の中央に描く
    // （全週末で同一幅・Property 22）。端の日の帯は帯半分だけ
    // プロット境界の外へ出るが、等幅を優先する（設計 R19 準拠）。
    if (ctx.timeAxis) {
      var D = ctx.dayTotal;
      var unit = D <= 1 ? ctx.plotW : ctx.plotW / (D - 1);
      var dow0 = dayOfWeekOf(ctx.timeMin.y, ctx.timeMin.mo, ctx.timeMin.d);
      for (var td = 0; td < D; td++) {
        var dow = (dow0 + td) % 7;   // 0=日曜〜6=土曜
        if (dow !== 0 && dow !== 6) continue;
        svg.appendChild(svgEl(ctx.doc, 'rect', {
          x: ctx.xDay(td) - unit / 2, y: ctx.padT,
          width: unit, height: ctx.plotH,
          fill: dow === 6 ? (wc.sat || defaults.sat)
                          : (wc.sun || defaults.sun),
          'class': 'dk-chart-weekend-band',
          'data-day': td,
        }));
      }
      return;
    }

    // --- カテゴリ軸の週末帯（従来・タスク14.4・要件11-8） ---
    var dows = resolveChartDows(labels, ctx.opts.dows);
    if (!dows) return;
    for (var i = 0; i < N; i++) {
      var d = dows[i];
      if (d !== '土' && d !== '日') continue;
      var x0 = i === 0 ? ctx.padL : (ctx.x(i - 1) + ctx.x(i)) / 2;
      var x1 = i === N - 1 ? (ctx.W - ctx.padR) : (ctx.x(i) + ctx.x(i + 1)) / 2;
      svg.appendChild(svgEl(ctx.doc, 'rect', {
        x: x0, y: ctx.padT,
        width: Math.max(0, x1 - x0), height: ctx.plotH,
        fill: d === '土' ? (wc.sat || defaults.sat)
                         : (wc.sun || defaults.sun),
        'class': 'dk-chart-weekend-band',
        'data-index': i,
      }));
    }
  }

  /**
   * 今日マーカー（Today_Mark）の描画（タスク14.4・要件11-9）。
   * opts.today（labels 内の値）指定時のみ、該当X位置へ縦の破線
   * （2px dashed・既定色 #dd6b20・opts.todayColor で上書き可）と
   * 「今日」ラベルを描画する。labels に無い値なら何も描画しない。
   */
  function drawTodayMark(svg, ctx) {
    var today = ctx.opts.today;
    if (today === null || today === undefined) return;   // 指定時のみ描画
    var labels = Array.isArray(ctx.opts.labels) ? ctx.opts.labels : [];
    var tx;
    if (ctx.timeAxis) {
      // Time_Axis: 日付位置基準（タスク29.1・要件19-5）。
      // labels に無い日（トレーニングしていない日）でも、表示期間内なら
      // その日付の実位置へ描く。期間外・ISO日付でない値は描かない
      var tn = parseYmd(today);
      if (tn === null) return;
      var toff = dayNumberOf(Math.floor(tn / 10000), Math.floor(tn / 100) % 100,
                             tn % 100) - ctx.timeMinDay;
      if (toff < 0 || toff > ctx.dayTotal - 1) return;
      tx = ctx.xDay(toff);
    } else {
      var i = labels.indexOf(today);
      if (i < 0) return;
      tx = ctx.x(i);
    }
    var color = ctx.opts.todayColor || CHART_TODAY_COLOR;
    svg.appendChild(svgEl(ctx.doc, 'line', {
      x1: tx, y1: ctx.padT, x2: tx, y2: ctx.padT + ctx.plotH,
      stroke: color, 'stroke-width': 2, 'stroke-dasharray': '3,3',
      'class': 'dk-chart-today',
    }));
    // 「今日」テキストはミニでは出さない（v8改・右上の単位ラベルと重なって
    // どちらも読めなくなるため。ミニは破線だけで示す）
    if (ctx.size === 'mini') return;
    var label = svgEl(ctx.doc, 'text', {
      x: tx, y: ctx.padT - 4,
      'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: color,
      'class': 'dk-chart-today-label',
    });
    label.textContent = '今日';
    svg.appendChild(label);
  }

  /**
   * 折れ線・曲線の共通描画。pathOf にパス生成関数（linePath / monotonePath）を
   * 差し替えることで line / smooth の両typeを実現する。
   *
   * 描画構造（9.6 / 9.7 からのアクセス用）:
   *   <g class="dk-chart-series" data-series-index="i">
   *     <path class="dk-chart-line" data-series-index="i" .../>
   *     <circle|polygon|rect class="dk-chart-marker" data-index="点番号" .../>
   *   </g>
   */
  function drawLineSeries(svg, ctx, pathOf) {
    // 描画順は正本準拠（design.md R11）:
    // 週末帯 → グリッド → 面（Area_Fill） → 線・マーカー → Crosshair/Hover_Dot層 → 今日マーカー
    drawWeekendBand(svg, ctx);
    drawAxesAndGrid(svg, ctx);

    var doc = ctx.doc;
    var series = Array.isArray(ctx.opts.series) ? ctx.opts.series : [];

    // --- Area_Fill（タスク14.1・要件11-1, 11-2） ---
    // 系列ごとに縦方向 linearGradient（上端0.12→下端0.008）を defs へ生成し、
    // 線パス＋下端閉路の面パスを線より先に（＝下に）描画する。
    // gradient id は「インスタンス識別子＋系列インデックス」で衝突を回避する。
    // 系列オプション area: false で無効化（省略時は有効・line/smooth のみ対象）。
    var defs = null;
    for (var ai = 0; ai < series.length; ai++) {
      var as = series[ai];
      if (!as || typeof as !== 'object' || as.area === false) continue;
      var apts = seriesToPoints(ctx, Array.isArray(as.values) ? as.values : []);
      var ad = areaPathOf(pathOf, apts, ctx.padT + ctx.plotH);
      if (!ad) continue;
      var astyle = resolveSeriesStyle(as, ai, ctx.resolved.chart);
      var gid = (ctx.uid || 'dk') + '-area-' + ai;
      if (!defs) {
        defs = svgEl(doc, 'defs');
        svg.appendChild(defs);
      }
      var grad = svgEl(doc, 'linearGradient', {
        id: gid, x1: 0, y1: 0, x2: 0, y2: 1,   // 縦方向（上→下）
      });
      grad.appendChild(svgEl(doc, 'stop', {
        offset: '0%', 'stop-color': astyle.color, 'stop-opacity': CHART_AREA_OPACITY_TOP,
      }));
      grad.appendChild(svgEl(doc, 'stop', {
        offset: '100%', 'stop-color': astyle.color, 'stop-opacity': CHART_AREA_OPACITY_BOTTOM,
      }));
      defs.appendChild(grad);
      svg.appendChild(svgEl(doc, 'path', {
        d: ad, fill: 'url(#' + gid + ')', stroke: 'none',
        'class': 'dk-chart-area', 'data-series-index': ai,
      }));
    }

    for (var si = 0; si < series.length; si++) {
      var s = series[si];
      if (!s || typeof s !== 'object') continue;
      var values = Array.isArray(s.values) ? s.values : [];

      // 系列スタイル解決: 色・線種・マーカーをグラフパレットから取得（要件6-4, 6-12）
      var style = resolveSeriesStyle(s, si, ctx.resolved.chart);

      var g = svgEl(doc, 'g', {
        'class': 'dk-chart-series',
        'data-series-index': si,
      });

      // --- 線: null分断済みの座標点からパスを生成 ---
      var pts = seriesToPoints(ctx, values);
      var d = pathOf(pts);
      if (d) {
        var path = svgEl(doc, 'path', {
          d: d,
          fill: 'none',
          stroke: style.color,
          'stroke-width': ctx.lineWidth,          // 既定2.6px・最小2px（要件8-4）
          'stroke-linejoin': 'round',
          'stroke-linecap': 'round',
          'class': 'dk-chart-line',
          'data-series-index': si,
        });
        // 線種: 破線は stroke-dasharray、実線は属性なし（要件6-5）
        if (style.dash === 'dashed') {
          path.setAttribute('stroke-dasharray', CHART_DASH_PATTERN);
        } else if (style.dash !== 'solid') {
          // 正本流のカスタムパターン指定（例 '6,6'）はそのまま使う
          path.setAttribute('stroke-dasharray', style.dash);
        }
        g.appendChild(path);
      }

      // --- マーカー: 各データ点に系列のマーカー形状を描画 ---
      // 25点以上の密な系列は常時マーカーを非表示にする（タスク14.3・要件11-7）。
      // mini は点数によらず常時マーカーなし（タスク16.1・要件13-4）。
      // データ点の位置は Hover_Dot（タスク14.2）で提示する
      var validCount = 0;
      for (var c = 0; c < pts.length; c++) {
        if (pts[c] !== null) validCount++;
      }
      if (ctx.size !== 'mini' && validCount < CHART_DENSE_POINTS) {
        for (var i = 0; i < pts.length; i++) {
          var p = pts[i];
          if (p === null) continue;
          var mk = markerEl(doc, style.marker, p.x, p.y, CHART_MARKER_RADIUS, style.color);
          mk.setAttribute('class', 'dk-chart-marker');
          mk.setAttribute('data-index', String(i));
          g.appendChild(mk);
        }
      }

      svg.appendChild(g);
    }

    // --- Crosshair・Hover_Dot を入れる層（タスク14.2・要件11-3, 11-4） ---
    // 中身は attachHoverReadout の mousemove / mouseleave が差し替える。
    // 線・マーカーより上、今日マーカーより下に置く（正本の描画順）
    svg.appendChild(svgEl(doc, 'g', { 'class': 'dk-chart-hover-layer' }));

    // --- 今日マーカー（タスク14.4・要件11-9）: 最前面 ---
    drawTodayMark(svg, ctx);

    // --- 目標線（v6）: 目標値の横破線＋右端ラベル ---
    drawTargetLine(svg, ctx);
  }

  /**
   * 目標線の描画（v6・「目標に対しての達成度を見せたい」）。
   * opts.target = { value, label } 指定時のみ、目標値の高さに横破線と
   * 右端上にラベル（省略時「目標 値」）を描く。色は既定 #dd6b20（今日マーカーと
   * 同系のオレンジ・targetColor で上書き可）。line/smooth のみ対象
   */
  function drawTargetLine(svg, ctx) {
    var t = ctx.opts.target;
    if (!t || typeof t.value !== 'number' || !isFinite(t.value) || t.value <= 0) return;
    var mini = ctx.size === 'mini';
    var doc = ctx.doc;
    var color = isNonEmptyString(ctx.opts.targetColor) ? ctx.opts.targetColor : '#dd6b20';
    var y = ctx.y(t.value);
    svg.appendChild(svgEl(doc, 'line', {
      x1: ctx.padL, y1: y, x2: ctx.W - ctx.padR, y2: y,
      stroke: color, 'stroke-width': mini ? 1.5 : 2, 'stroke-dasharray': '6,4',
      'class': 'dk-chart-target',
    }));
    // ラベルはミニでは出さない（v8改・線だけで目標水準を示す）
    if (mini) return;
    var label = svgEl(doc, 'text', {
      x: ctx.W - ctx.padR, y: y - 6,
      'text-anchor': 'end', 'font-size': 14, 'font-weight': 700,
      fill: color, 'class': 'dk-chart-target-label',
    });
    label.textContent = isNonEmptyString(t.label)
      ? t.label : ('目標 ' + formatAxisValue(t.value));
    svg.appendChild(label);
  }

  // ======================================================================
  // 棒（bar）・円（pie）グラフの描画（タスク9.4・要件6-3, 8-5）
  //
  // - bar: 系列数×カテゴリ数のグループ棒。棒色は系列色（resolveSeriesStyle）・
  //   角丸なし（rx/ry属性を付けない・TKKガイドライン準拠）。null値の棒は
  //   描画しない（0に落とさない）。軸・グリッドは drawAxesAndGrid を流用し、
  //   X座標はバンドスケール（各カテゴリの帯中央）へ差し替えて棒と
  //   X軸ラベルの位置を揃える
  // - pie: 扇形パス（M中心 L外周始点 A円弧 Z）を値の割合の中心角で生成。
  //   ラベル（名称＋値）は扇形の外側に常時表示し、ホバー依存にしない
  //   （要件8-5）。外周→ラベルへの短い引き出し線を添える。
  //   単一データ（100%）は円弧コマンドで全円を表現できないため
  //   circle 要素で描く
  // ======================================================================

  // 棒グラフ: カテゴリ帯に対するグループ棒全体の幅の割合（残りは帯間の余白）
  // タスク33.1（要件23-2）: EP-001 の棒グラフ表現に合わせ 0.7 → 0.72 へ。
  // グループ内の棒どうしには 2px の隙間を入れる（棒の輪郭を出しベタ並びを解消）
  var CHART_BAR_GROUP_RATIO = 0.72;
  var CHART_BAR_GAP = 2;
  // 円グラフ: 半径（描画領域の短辺に対する割合）・引き出し線の長さ・ラベルまでの隙間
  // タスク33.1（要件23-4）: 固定の plotH×0.4 をやめ min(plotW, plotH)×0.42 へ。
  // 実寸 viewBox（v3）によりコンテナ実幅に比例して円が大きくなる
  // 内訳系・棒の tint 混色率（タスク40.1・要件27-5: 「少し濃すぎる」指摘で
  // 0.22 → 0.35 へ引き上げ・トーンを明るく）。1箇所で調整できるよう定数化
  var CHART_TINT_BASE = 0.35;
  var CHART_TINT_STEP = 0.18;   // 系列色数を超えた2周目以降の追加混色率
  var CHART_PIE_RADIUS_RATIO = 0.42;
  var CHART_PIE_LEADER_LEN = 8;
  var CHART_PIE_LABEL_GAP = 4;

  /** 棒グラフの描画（タスク9.4・要件6-3） */
  function drawBarChart(svg, ctx) {
    var doc = ctx.doc;
    var labels = Array.isArray(ctx.opts.labels) ? ctx.opts.labels : [];
    var N = labels.length;
    var series = Array.isArray(ctx.opts.series) ? ctx.opts.series : [];

    // X座標をバンドスケール（各カテゴリの帯中央）へ差し替える。
    // drawAxesAndGrid も ctx.x を使うため、棒とX軸ラベルの位置が揃う。
    // ctx は描画のたびに createChartContext で作り直されるので上書きしてよい
    var slot = N > 0 ? ctx.plotW / N : ctx.plotW;
    ctx.x = function (i) { return ctx.padL + slot * (i + 0.5); };

    // 軸・グリッドは折れ線と共通の描画を流用する
    drawAxesAndGrid(svg, ctx);

    var groupW = slot * CHART_BAR_GROUP_RATIO;   // カテゴリ内のグループ棒全体の幅
    // グループ内の棒間に 2px の隙間を入れる（タスク33.1・要件23-2）。
    // 系列数が多く隙間で棒幅が潰れる場合は隙間なしへフォールバックする
    var gap = series.length > 1 ? CHART_BAR_GAP : 0;
    var barW = series.length > 0
      ? (groupW - gap * (series.length - 1)) / series.length : groupW;
    if (barW <= 0) {
      gap = 0;
      barW = series.length > 0 ? groupW / series.length : groupW;
    }
    var baseY = ctx.padT + ctx.plotH;            // 値0の位置（X軸の高さ）

    // --- 棒の塗り（タスク33.1・要件23-3） ---
    // 系列色の全面ベタ塗りを避け、内訳系（pie/donut/stackbar）と同一の
    // tint 処理（白/ダークテーマは bgCard を CHART_TINT_BASE 混色）の落ち着いたトーンで塗る。
    // line/smooth の線・マーカーは系列色のまま（この関数は bar のみ）
    var tintMix = isDarkBg(ctx.resolved.ui.bgCard) ? ctx.resolved.ui.bgCard : '#ffffff';

    for (var si = 0; si < series.length; si++) {
      var s = series[si];
      if (!s || typeof s !== 'object') continue;
      var values = Array.isArray(s.values) ? s.values : [];

      // 系列スタイル解決: 棒色は系列色（要件6-4）
      var style = resolveSeriesStyle(s, si, ctx.resolved.chart);

      var g = svgEl(doc, 'g', {
        'class': 'dk-chart-series',
        'data-series-index': si,
      });

      for (var i = 0; i < N; i++) {
        var v = values[i];
        // null/undefined・数値でない値は棒を描画しない（0に落とさない・要件6-3）
        if (v === null || v === undefined || typeof v !== 'number' || !isFinite(v)) continue;
        var y = ctx.y(v);
        // 角丸なし: rx/ry 属性は付けない（TKKガイドライン準拠）
        g.appendChild(svgEl(doc, 'rect', {
          x: ctx.x(i) - groupW / 2 + (barW + gap) * si,
          y: y,
          width: barW,
          height: Math.max(baseY - y, 0),
          fill: tintColor(style.color, tintMix, CHART_TINT_BASE),
          'class': 'dk-chart-bar',
          'data-index': i,
        }));
      }
      svg.appendChild(g);
    }
  }

  /**
   * 扇形1個のパス文字列を生成する純関数。
   * 中心角の割合で M中心 L外周始点 A円弧 Z のパスを組み立てる。
   * a0/a1 はラジアン（12時方向 = -π/2 起点・時計回り）。
   * 中心角がπ（180°）を超える扇形は large-arc-flag を立てる。
   */
  function pieSectorPath(cx, cy, r, a0, a1) {
    var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    var x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    var largeArc = (a1 - a0) > Math.PI ? 1 : 0;
    return 'M' + cx + ',' + cy +
           'L' + x0 + ',' + y0 +
           'A' + r + ',' + r + ' 0 ' + largeArc + ',1 ' + x1 + ',' + y1 +
           'Z';
  }

  /**
   * 円環（ドーナツ）の1セグメントのSVGパス生成（タスク15.1・要件12-1）。
   * 外周を時計回り→内周を反時計回りに戻る閉路で、中央空洞のある扇形を作る。
   */
  function donutSectorPath(cx, cy, rOuter, rInner, a0, a1) {
    var c0 = Math.cos(a0), s0 = Math.sin(a0);
    var c1 = Math.cos(a1), s1 = Math.sin(a1);
    var largeArc = (a1 - a0) > Math.PI ? 1 : 0;
    return 'M' + (cx + rOuter * c0) + ',' + (cy + rOuter * s0) +
           'A' + rOuter + ',' + rOuter + ' 0 ' + largeArc + ',1 ' +
                 (cx + rOuter * c1) + ',' + (cy + rOuter * s1) +
           'L' + (cx + rInner * c1) + ',' + (cy + rInner * s1) +
           'A' + rInner + ',' + rInner + ' 0 ' + largeArc + ',0 ' +
                 (cx + rInner * c0) + ',' + (cy + rInner * s0) +
           'Z';
  }

  /**
   * 円系グラフの共通描画（タスク9.4, 15.1・要件6-3, 8-5, 12-1）。
   * innerRatio = 0 で pie（中実の扇形）、0より大きい値で donut（円環）。
   * ラベル（名称＋値）は両者とも扇形外側に常時表示する（ホバー依存にしない）。
   */
  function drawPieLikeChart(svg, ctx, innerRatio) {
    var doc = ctx.doc;
    var ui = ctx.resolved.ui;
    var series = Array.isArray(ctx.opts.series) ? ctx.opts.series : [];

    // 有効データ（数値かつ0より大きい value）のみ扇形にする
    var entries = [];
    var total = 0;
    for (var si = 0; si < series.length; si++) {
      var s = series[si];
      if (!s || typeof s !== 'object') continue;
      var v = s.value;
      if (typeof v !== 'number' || !isFinite(v) || v <= 0) continue;
      entries.push({ index: si, name: s.name, value: v, series: s });
      total += v;
    }
    // 合計0（全件0や無効値のみ）は扇形を描かない。
    // 全null は isEmptyChartData が先に弾くが、値0のみのケースをここで守る
    if (entries.length === 0 || total <= 0) return;

    var cx = ctx.W / 2, cy = ctx.H / 2;             // W/H中央に配置（軸なし）
    // 半径は描画領域の短辺 min(plotW, plotH) の 0.42（タスク33.1・要件23-4）。
    // 実寸 viewBox によりコンテナ実幅に比例し、外側ラベル領域も短辺基準で確保する
    var r = Math.min(ctx.plotW, ctx.plotH) * CHART_PIE_RADIUS_RATIO;
    var rInner = r * innerRatio;                    // donut の内半径（pie は0）

    // --- 内訳系の tint（タスク23.4・要件12-7, 12-8） ---
    // 系列色に白（ダークテーマでは bgCard）を混色した落ち着いたトーンで塗る。
    // 2周目以降（セグメント数 > 系列色数）は混色比を +0.18 ずつ上げ、
    // 追加の明度差で隣接セグメントの判別を保つ。
    var tintMix = isDarkBg(ui.bgCard) ? ui.bgCard : '#ffffff';
    var tintColorCount = (ctx.resolved.chart && Array.isArray(ctx.resolved.chart.colors) &&
                          ctx.resolved.chart.colors.length > 0)
      ? ctx.resolved.chart.colors.length : 1;

    var angle = -Math.PI / 2;                       // 12時方向から時計回り
    for (var ei = 0; ei < entries.length; ei++) {
      var e = entries[ei];
      var style = resolveSeriesStyle(e.series, e.index, ctx.resolved.chart);
      var segColor = tintColor(style.color, tintMix,
        CHART_TINT_BASE + CHART_TINT_STEP * Math.floor(ei / tintColorCount));
      var a0 = angle;
      var a1 = angle + (e.value / total) * Math.PI * 2;
      angle = a1;

      var g = svgEl(doc, 'g', {
        'class': 'dk-chart-series',
        'data-series-index': e.index,
      });

      // --- 扇形本体。単一データ（100%）は circle 要素で全円/全円環を描く ---
      var shape;
      if (entries.length === 1) {
        if (rInner > 0) {
          // 全円環: 中間半径の円を「線の太さ = 環の厚み」で描く（塗りなし）
          shape = svgEl(doc, 'circle', {
            cx: cx, cy: cy, r: (r + rInner) / 2,
            fill: 'none', stroke: segColor, 'stroke-width': r - rInner,
            'class': 'dk-chart-pie-sector',
            'data-series-index': e.index,
          });
        } else {
          shape = svgEl(doc, 'circle', {
            cx: cx, cy: cy, r: r,
            fill: segColor,
            'class': 'dk-chart-pie-sector',
            'data-series-index': e.index,
          });
        }
      } else {
        shape = svgEl(doc, 'path', {
          d: rInner > 0
            ? donutSectorPath(cx, cy, r, rInner, a0, a1)
            : pieSectorPath(cx, cy, r, a0, a1),
          fill: segColor,
          'class': 'dk-chart-pie-sector',
          'data-series-index': e.index,
        });
      }
      g.appendChild(shape);

      // --- ラベル（名称＋値）: 扇形の外側に常時表示（ホバー依存にしない・要件8-5） ---
      var mid = (a0 + a1) / 2;                      // 扇形の中心角方向
      var cosM = Math.cos(mid), sinM = Math.sin(mid);
      // 引き出し線: 扇形外周 → 少し外側（ラベルとの対応を分かりやすくする）
      var lx1 = cx + (r + CHART_PIE_LEADER_LEN) * cosM;
      var ly1 = cy + (r + CHART_PIE_LEADER_LEN) * sinM;
      g.appendChild(svgEl(doc, 'line', {
        x1: cx + r * cosM, y1: cy + r * sinM, x2: lx1, y2: ly1,
        stroke: ui.textSub, 'stroke-width': 1,
        'class': 'dk-chart-pie-leader',
      }));
      // ラベル本体（14px以上・要件8-2, 8-5）。左右どちらの半円かで寄せを変える
      var label = svgEl(doc, 'text', {
        x: lx1 + (cosM >= 0 ? CHART_PIE_LABEL_GAP : -CHART_PIE_LABEL_GAP),
        y: ly1 + 4,
        'text-anchor': cosM >= 0 ? 'start' : 'end',
        'font-size': 14,
        fill: ui.textBody,
        'class': 'dk-chart-pie-label',
        'data-series-index': e.index,
      });
      label.textContent = String(e.name) + ' ' + formatAxisValue(e.value);
      g.appendChild(label);

      svg.appendChild(g);
    }

    // --- centerLabel（タスク15.1・要件12-1）: donut の空洞中央に合計値等を表示 ---
    // pie（innerRatio=0）には空洞がないため適用しない
    if (rInner > 0 && ctx.opts.centerLabel !== null && ctx.opts.centerLabel !== undefined &&
        ctx.opts.centerLabel !== '') {
      var center = svgEl(doc, 'text', {
        x: cx, y: cy + 6,
        'text-anchor': 'middle', 'font-size': 16, 'font-weight': 700,
        fill: ui.textPrimary,
        'class': 'dk-chart-donut-center',
      });
      center.textContent = String(ctx.opts.centerLabel);
      svg.appendChild(center);
    }
  }

  /** 円グラフの描画（タスク9.4・要件6-3, 8-5） */
  function drawPieChart(svg, ctx) {
    drawPieLikeChart(svg, ctx, 0);
  }

  // donut の内半径比（design.md R12: 内半径 = 外半径 × 0.6）
  var CHART_DONUT_INNER_RATIO = 0.6;

  /** ドーナツグラフの描画（タスク15.1・要件12-1） */
  function drawDonutChart(svg, ctx) {
    drawPieLikeChart(svg, ctx, CHART_DONUT_INNER_RATIO);
  }

  // ======================================================================
  // 分割バー（stackbar・タスク15.1・要件12-2）
  //
  // 横一本のバー（高さ既定40px）を value 比で分割した rect 群。
  // 各セグメントは系列色・境界はカード背景色の1px線。
  // ラベルが入る幅のセグメントには「名称 値」を内側に表示し、
  // 狭いセグメントはバー下の凡例行のみで示す（design.md R12）。
  // ======================================================================

  var CHART_STACKBAR_HEIGHT = 40;       // バーの高さ既定値（px）
  var CHART_STACKBAR_CHAR_W = 8;        // 14pxフォントのラベル幅概算（px/文字）
  // 引き出し線ラベル（v5改）: セグメント縁→縦線→横ジョグ→縦線→テキスト
  var CHART_STACKBAR_LEAD_V1 = 12;      // セグメント縁からの縦線の長さ（px）
  var CHART_STACKBAR_LEAD_V2 = 8;       // 横ジョグ後の縦線の長さ（px）
  var CHART_STACKBAR_LABEL_GAP = 12;    // 同じ側のラベルどうしの最小間隔（px）

  /** 分割バーの描画（タスク15.1・要件12-2） */
  function drawStackBarChart(svg, ctx) {
    var doc = ctx.doc;
    var ui = ctx.resolved.ui;
    var series = Array.isArray(ctx.opts.series) ? ctx.opts.series : [];

    // 有効データ（数値かつ0より大きい value）のみセグメントにする（pie と同じ規則）
    var entries = [];
    var total = 0;
    for (var si = 0; si < series.length; si++) {
      var s = series[si];
      if (!s || typeof s !== 'object') continue;
      var v = s.value;
      if (typeof v !== 'number' || !isFinite(v) || v <= 0) continue;
      entries.push({ index: si, name: s.name, value: v, series: s });
      total += v;
    }
    if (entries.length === 0 || total <= 0) return;

    // バーの位置: 描画領域の横幅いっぱい・縦は中央
    // （v5改: 上下交互の引き出し線ラベルの場所を両側に確保する）
    var barH = (typeof ctx.opts.barHeight === 'number' && isFinite(ctx.opts.barHeight) &&
                ctx.opts.barHeight > 0) ? ctx.opts.barHeight : CHART_STACKBAR_HEIGHT;
    var barX = ctx.padL;
    var barW = ctx.plotW;
    var barY = ctx.padT + Math.max(0, (ctx.plotH - barH) / 2);

    // --- 内訳系の tint（タスク23.4・要件12-7, 12-8・drawPieLikeChart と同規則） ---
    var tintMix = isDarkBg(ui.bgCard) ? ui.bgCard : '#ffffff';
    var tintColorCount = (ctx.resolved.chart && Array.isArray(ctx.resolved.chart.colors) &&
                          ctx.resolved.chart.colors.length > 0)
      ? ctx.resolved.chart.colors.length : 1;
    function stackTintOf(style, ei) {
      return tintColor(style.color, tintMix,
        CHART_TINT_BASE + CHART_TINT_STEP * Math.floor(ei / tintColorCount));
    }

    var x = barX;
    var segMeta = [];   // 引き出し線ラベル用（セグメント中央X・tint色）
    for (var ei = 0; ei < entries.length; ei++) {
      var e = entries[ei];
      var style = resolveSeriesStyle(e.series, e.index, ctx.resolved.chart);
      var segColor = stackTintOf(style, ei);
      var segW = barW * (e.value / total);

      var g = svgEl(doc, 'g', {
        'class': 'dk-chart-series',
        'data-series-index': e.index,
      });

      // セグメント本体: 系列色・境界はカード背景色の1px線（要件12-2）
      g.appendChild(svgEl(doc, 'rect', {
        x: x, y: barY, width: segW, height: barH,
        fill: segColor,
        stroke: ui.bgCard, 'stroke-width': 1,
        'class': 'dk-chart-stackbar-seg',
        'data-series-index': e.index,
      }));

      svg.appendChild(g);
      segMeta.push({ entry: e, cx: x + segW / 2, color: segColor });
      x += segW;
    }

    // --- 引き出し線ラベル（v5改・EP-001方式の凡例置き換え） ---
    // 各セグメント中央から上下交互に引き出し線を出し、線の先に「名称 値」を置く。
    // 同じ側（上/下）ではラベルを左から順に配置し、前のラベルと重なる場合は
    // 右へずらして横ジョグ付きの折れ線でつなぐ（お互いが被らないレイアウト）。
    var prevRight = { above: -Infinity, below: -Infinity };
    for (var pi = 0; pi < segMeta.length; pi++) {
      var m = segMeta[pi];
      var above = (pi % 2 === 0);                       // 偶数=上・奇数=下の交互
      var side = above ? 'above' : 'below';
      var text = String(m.entry.name) + ' ' + formatAxisValue(m.entry.value);
      var labelW = text.length * CHART_STACKBAR_CHAR_W;
      // 同じ側の直前ラベルと重ならないX位置（必要なら右へずらす）
      var labelX = Math.max(
        m.cx, prevRight[side] + CHART_STACKBAR_LABEL_GAP + labelW / 2);
      // 右端からはみ出す場合はプロット右端に収める（先頭側は既に確定済み）
      labelX = Math.min(labelX, barX + barW - labelW / 2);
      prevRight[side] = labelX + labelW / 2;

      var edgeY = above ? barY : barY + barH;
      var midY = edgeY + (above ? -CHART_STACKBAR_LEAD_V1 : CHART_STACKBAR_LEAD_V1);
      var endY = midY + (above ? -CHART_STACKBAR_LEAD_V2 : CHART_STACKBAR_LEAD_V2);
      var textY = above ? endY - 6 : endY + 16;

      // 折れ線: セグメント縁 → 縦 → 横ジョグ → 縦（ずれがない時は直線に見える）
      var lead = svgEl(doc, 'polyline', {
        points: m.cx + ',' + edgeY + ' ' + m.cx + ',' + midY + ' ' +
                labelX + ',' + midY + ' ' + labelX + ',' + endY,
        fill: 'none', stroke: ui.textSub, 'stroke-width': 1,
        'class': 'dk-chart-stackbar-leader',
        'data-series-index': m.entry.index,
      });
      svg.appendChild(lead);

      var label = svgEl(doc, 'text', {
        x: labelX, y: textY,
        'text-anchor': 'middle', 'font-size': 14,
        fill: ui.textBody,
        'class': 'dk-chart-stackbar-label',
        'data-series-index': m.entry.index,
      });
      label.textContent = text;
      svg.appendChild(label);
    }

  }

  // ======================================================================
  // レーダーチャート（radar・タスク31.1・要件17-1〜17-7）
  //
  // データ形状が axes+values で推移系・内訳系と異なるため、どちらの
  // Chart_Type_Switcher 群にも属さない独立種別とする（design.md R17）。
  // 凡例トグル・テーマ切替の再描画は既存機構をそのまま通す（radar 固有なし）。
  // ======================================================================

  var CHART_RADAR_RADIUS_RATIO = 0.72;  // 半径 = min(plotW, plotH)/2 × 0.72（軸ラベル領域を外周に確保）
  var CHART_RADAR_LINE_WIDTH = 2.6;     // 多角形の線の太さ既定値（px）
  // 塗りの不透明度（要件17-2 の 0.2〜0.5 の範囲内）。タスク40.1（濃すぎ指摘）で
  // 0.25 → 0.20 へ引き下げ（要件17-2 の下限を守るため設計指示の 0.18 は採らない）
  var CHART_RADAR_FILL_OPACITY = 0.2;
  var CHART_RADAR_TICKS = [0.25, 0.5, 0.75, 1];  // 同心目盛りの段（25/50/75/100%）
  var CHART_RADAR_LABEL_GAP = 16;       // 軸ラベルの外周からの距離（px）

  /**
   * レーダーの頂点座標計算（純関数・タスク31.1・要件17-1）。
   * 各軸を等角度（360°/軸数・12時方向開始・時計回り）で放射状に配置し、
   * 系列の値ごとに 値/max × 半径 の位置を返す。
   * - 数値でない値（null/undefined 等）と負値は 0（中心）に置く
   * - max を超える値は外周（半径 r）で頭打ちにする（プロット領域を守る）
   * 戻り値: [{x, y}, ...]（長さ = axesCount）
   */
  function radarPoints(values, max, axesCount, cx, cy, r) {
    var m = (typeof max === 'number' && isFinite(max) && max > 0) ? max : 1;
    var pts = [];
    for (var i = 0; i < axesCount; i++) {
      var raw = Array.isArray(values) ? values[i] : undefined;
      var v = (typeof raw === 'number' && isFinite(raw) && raw > 0) ? raw : 0;
      var ratio = Math.min(v / m, 1);
      var ang = -Math.PI / 2 + (Math.PI * 2 * i) / axesCount;
      pts.push({
        x: cx + r * ratio * Math.cos(ang),
        y: cy + r * ratio * Math.sin(ang),
      });
    }
    return pts;
  }

  /** ポリゴンの points 属性文字列を組み立てる（radar 内部ヘルパー） */
  function radarPointsAttr(pts) {
    var out = [];
    for (var i = 0; i < pts.length; i++) out.push(pts[i].x + ',' + pts[i].y);
    return out.join(' ');
  }

  /**
   * レーダーチャートの描画（タスク31.1・要件17-1〜17-4）。
   * 呼び出し前提: axes は3つ以上（createChartIn が検証・要件17-7）。
   * 描画順: 同心目盛り → max値ラベル → 軸スポーク＋軸ラベル → 系列多角形（定義順）。
   */
  function drawRadarChart(svg, ctx) {
    var doc = ctx.doc;
    var ui = ctx.resolved.ui;
    var axes = Array.isArray(ctx.opts.axes) ? ctx.opts.axes : [];
    var n = axes.length;
    var series = Array.isArray(ctx.opts.series) ? ctx.opts.series : [];
    var cx = ctx.W / 2, cy = ctx.H / 2;   // 軸を持たないため W/H 中央（pie と同じ）
    var r = Math.min(ctx.plotW, ctx.plotH) / 2 * CHART_RADAR_RADIUS_RATIO;

    // 目盛り最大値: 省略時は全系列の最大値（それも無ければ 1 でゼロ除算回避）
    var max = (typeof ctx.opts.max === 'number' && isFinite(ctx.opts.max) && ctx.opts.max > 0)
      ? ctx.opts.max : seriesMaxValue(series);
    if (max <= 0) max = 1;

    // --- 同心の正多角形目盛り線（25/50/75/100% の4段・要件17-3） ---
    for (var t = 0; t < CHART_RADAR_TICKS.length; t++) {
      var ringR = r * CHART_RADAR_TICKS[t];
      var ring = [];
      for (var ri = 0; ri < n; ri++) {
        var ra = -Math.PI / 2 + (Math.PI * 2 * ri) / n;
        ring.push({ x: cx + ringR * Math.cos(ra), y: cy + ringR * Math.sin(ra) });
      }
      svg.appendChild(svgEl(doc, 'polygon', {
        points: radarPointsAttr(ring),
        fill: 'none', stroke: ui.border, 'stroke-width': 1,
        'class': 'dk-chart-radar-grid',
      }));
    }

    // --- 100% 位置（12時方向の外周）に max 値のラベル（要件17-3） ---
    var maxLabel = svgEl(doc, 'text', {
      x: cx + 6, y: cy - r + 12,
      'font-size': 14, fill: ui.textSub,
      'class': 'dk-chart-radar-max',
    });
    maxLabel.textContent = formatAxisValue(max);
    svg.appendChild(maxLabel);

    // --- 軸スポーク＋軸ラベル（外周の外側・14px以上・要件8-2, 17-3） ---
    for (var ai = 0; ai < n; ai++) {
      var ang = -Math.PI / 2 + (Math.PI * 2 * ai) / n;
      var cosA = Math.cos(ang), sinA = Math.sin(ang);
      svg.appendChild(svgEl(doc, 'line', {
        x1: cx, y1: cy, x2: cx + r * cosA, y2: cy + r * sinA,
        stroke: ui.border, 'stroke-width': 1,
        'class': 'dk-chart-radar-axis',
      }));
      // ラベル寄せ: 左右の半円で start/end・真上/真下付近は中央寄せ
      var axisLabel = svgEl(doc, 'text', {
        x: cx + (r + CHART_RADAR_LABEL_GAP) * cosA,
        y: cy + (r + CHART_RADAR_LABEL_GAP) * sinA + 5,
        'text-anchor': Math.abs(cosA) < 0.3 ? 'middle' : (cosA > 0 ? 'start' : 'end'),
        'font-size': 14, fill: ui.textBody,
        'class': 'dk-chart-radar-axis-label',
        'data-axis-index': ai,
      });
      axisLabel.textContent = String(axes[ai]);
      svg.appendChild(axisLabel);
    }

    // --- 系列多角形（定義順に重ねる・要件17-1, 17-2, 17-4） ---
    // 非表示系列は createChartIn が null 化して渡す（既存凡例機構・要件17-5）。
    // 系列色は Chart_Palette から定義順（series index）に解決する（要件17-4）
    for (var si = 0; si < series.length; si++) {
      var s = series[si];
      if (!s || typeof s !== 'object') continue;
      var style = resolveSeriesStyle(s, si, ctx.resolved.chart);
      var g = svgEl(doc, 'g', {
        'class': 'dk-chart-series',
        'data-series-index': si,
      });
      // 系列色の線（既定2.6px）＋系列色塗り・不透明度0.25。
      // 複数系列が重なっても下の系列が透ける（要件17-2）
      g.appendChild(svgEl(doc, 'polygon', {
        points: radarPointsAttr(radarPoints(s.values, max, n, cx, cy, r)),
        fill: style.color, 'fill-opacity': CHART_RADAR_FILL_OPACITY,
        stroke: style.color, 'stroke-width': CHART_RADAR_LINE_WIDTH,
        'stroke-linejoin': 'round',
        'class': 'dk-chart-radar-polygon',
        'data-series-index': si,
      }));
      svg.appendChild(g);
    }
  }

  // ======================================================================
  // サンキー（sankey）ダイアグラム（タスク9.5・要件6-3）
  // ======================================================================

  var CHART_SANKEY_NODE_W = 12;     // ノード縦棒の幅（px）
  var CHART_SANKEY_NODE_GAP = 10;   // 列内のノード間の隙間（px）
  var CHART_SANKEY_PAD = 8;         // 描画領域の外周余白（px）
  var CHART_SANKEY_LABEL_GAP = 6;   // ノードとラベルの間隔（px）

  /**
   * サンキーレイアウト計算（純関数・タスク9.5・要件6-3）。
   * ノードの列（深さ）・列内順序・y座標を決める。描画はしない。
   *
   * 規則（design.md「SVG描画エンジン」サンキーの項）:
   * - 深さ: 入次数0のノード=列0。それ以外は from の最大深さ+1（最長経路）
   * - 列内順序: 通過量（value合計）の降順。同値は nodes の定義順を保つ
   * - 通過量: 流入value合計と流出value合計の大きい方
   *   （源流ノードは流出のみ・終端ノードは流入のみが通過量になる）
   * - 高さ: 通過量に比例。倍率は「どの列も height に収まる」最小の列基準で決める
   * - v1では交差最小化はしない。リンク帯の上下順は相手ノードのy昇順で積む
   *
   * 入力:
   *   nodes: [{ id, label }]
   *   links: [{ from, to, value }]
   *   geom:  { height: 描画領域の高さpx, nodeGap: 列内隙間px（省略時10） }
   * 出力:
   *   {
   *     depthCount: 列数,
   *     nodes: [{ id, label, depth, value, y, height, colorIndex }],  // 描画順（列0→列内順）
   *     links: [{ from, to, value, height, sy, ty }],  // 入力順。sy/ty=各ノード上端からのオフセット
   *   }
   * 不正リンク（存在しないノードid参照）・ノードid重複・循環は
   * 部品名（chart）を含むエラーを throw する。
   */
  function computeSankeyLayout(nodes, links, geom) {
    if (!Array.isArray(nodes) || nodes.length === 0) {
      throw new Error('[DashboardKit] chart: sankey の nodes は1件以上の配列で指定してください');
    }
    if (!Array.isArray(links)) {
      throw new Error('[DashboardKit] chart: sankey の links は配列で指定してください');
    }
    var height = (geom && typeof geom.height === 'number' && isFinite(geom.height) && geom.height > 0)
      ? geom.height : null;
    if (height === null) {
      throw new Error('[DashboardKit] chart: sankey のレイアウト高さ geom.height は正の数値で指定してください');
    }
    var nodeGap = (geom && typeof geom.nodeGap === 'number' && isFinite(geom.nodeGap) && geom.nodeGap >= 0)
      ? geom.nodeGap : CHART_SANKEY_NODE_GAP;

    // --- ノード表の組み立て（定義順 defIndex を保持） ---
    var byId = {};      // id文字列 → 作業用ノード
    var order = [];     // 定義順のid文字列一覧
    for (var ni = 0; ni < nodes.length; ni++) {
      var nd = nodes[ni];
      if (!nd || typeof nd !== 'object' || nd.id === null || nd.id === undefined || nd.id === '') {
        throw new Error('[DashboardKit] chart: sankey のノードには id を指定してください（' + ni + '番目）');
      }
      var key = String(nd.id);
      if (Object.prototype.hasOwnProperty.call(byId, key)) {
        throw new Error('[DashboardKit] chart: sankey のノードid「' + key + '」が重複しています');
      }
      byId[key] = {
        id: nd.id,
        label: (nd.label !== null && nd.label !== undefined) ? nd.label : String(nd.id),
        defIndex: ni,
        inSum: 0, outSum: 0, inDeg: 0, depth: 0,
        outLinks: [], inLinks: [],
      };
      order.push(key);
    }

    // --- リンク検証（不正リンク=存在しないノードid参照はエラー）と流量の集計 ---
    var workLinks = [];
    for (var li = 0; li < links.length; li++) {
      var lk = links[li];
      if (!lk || typeof lk !== 'object') continue;   // 無効な要素は読み飛ばす
      var fromKey = String(lk.from);
      var toKey = String(lk.to);
      if (!Object.prototype.hasOwnProperty.call(byId, fromKey)) {
        throw new Error('[DashboardKit] chart: sankey のリンクが存在しないノードid「' + lk.from + '」を参照しています（from）');
      }
      if (!Object.prototype.hasOwnProperty.call(byId, toKey)) {
        throw new Error('[DashboardKit] chart: sankey のリンクが存在しないノードid「' + lk.to + '」を参照しています（to）');
      }
      // value は正の有限数のみ有効。それ以外は流量0として扱う（0に落とさない棒/線と違い、帯は太さ0=非描画）
      var v = (typeof lk.value === 'number' && isFinite(lk.value) && lk.value > 0) ? lk.value : 0;
      var wl = { from: lk.from, to: lk.to, value: v, height: 0, sy: 0, ty: 0, fromKey: fromKey, toKey: toKey };
      workLinks.push(wl);
      byId[fromKey].outSum += v;
      byId[fromKey].outLinks.push(wl);
      byId[toKey].inSum += v;
      byId[toKey].inLinks.push(wl);
      byId[toKey].inDeg += 1;
    }

    // --- 深さ（列）の決定: 入次数0=列0、以降は from の最大深さ+1（Kahnのトポロジカル順） ---
    var queue = [];
    var qi;
    for (qi = 0; qi < order.length; qi++) {
      if (byId[order[qi]].inDeg === 0) queue.push(order[qi]);
    }
    var processed = 0;
    var head = 0;
    while (head < queue.length) {
      var curKey = queue[head++];
      processed++;
      var cur = byId[curKey];
      for (var oi = 0; oi < cur.outLinks.length; oi++) {
        var tgt = byId[cur.outLinks[oi].toKey];
        if (cur.depth + 1 > tgt.depth) tgt.depth = cur.depth + 1;
        tgt.inDeg -= 1;
        if (tgt.inDeg === 0) queue.push(cur.outLinks[oi].toKey);
      }
    }
    if (processed < order.length) {
      throw new Error('[DashboardKit] chart: sankey のリンクに循環があるため列配置を決定できません');
    }

    // --- 通過量（value合計）: 流入合計と流出合計の大きい方 ---
    var depthCount = 0;
    for (qi = 0; qi < order.length; qi++) {
      var n = byId[order[qi]];
      n.value = Math.max(n.inSum, n.outSum);
      if (n.depth + 1 > depthCount) depthCount = n.depth + 1;
    }

    // --- 列ごとにまとめ、列内は通過量降順（同値は定義順）に並べる ---
    var columns = [];
    var d;
    for (d = 0; d < depthCount; d++) columns.push([]);
    for (qi = 0; qi < order.length; qi++) {
      var nn = byId[order[qi]];
      columns[nn.depth].push(nn);
    }
    for (d = 0; d < depthCount; d++) {
      columns[d].sort(function (a, b) {
        return (b.value - a.value) || (a.defIndex - b.defIndex);
      });
    }

    // --- 高さ倍率: どの列も height に収まる最小の倍率（合計0の列は除外） ---
    var scale = Infinity;
    for (d = 0; d < depthCount; d++) {
      var colSum = 0;
      for (var ci = 0; ci < columns[d].length; ci++) colSum += columns[d][ci].value;
      if (colSum > 0) {
        var avail = height - nodeGap * (columns[d].length - 1);
        if (avail < 0) avail = 0;
        var cand = avail / colSum;
        if (cand < scale) scale = cand;
      }
    }
    if (!isFinite(scale)) scale = 0;   // 全列が合計0（isEmptyChartData が先に弾くが防御）

    // --- y座標の割り当て（列内で上から積む）と系列色の登場順（colorIndex）の採番 ---
    var layoutNodes = [];
    var colorIndex = 0;
    for (d = 0; d < depthCount; d++) {
      var cursor = 0;
      for (var ki = 0; ki < columns[d].length; ki++) {
        var node = columns[d][ki];
        node.height = node.value * scale;
        node.y = cursor;
        cursor += node.height + nodeGap;
        node.colorIndex = colorIndex++;
        layoutNodes.push({
          id: node.id, label: node.label, depth: node.depth,
          value: node.value, y: node.y, height: node.height,
          colorIndex: node.colorIndex,
        });
      }
    }

    // --- リンク帯のノード内オフセット: 相手ノードのy昇順で上から積む（v1の単純規則） ---
    for (qi = 0; qi < order.length; qi++) {
      var owner = byId[order[qi]];
      var outs = owner.outLinks.slice().sort(function (a, b) {
        return byId[a.toKey].y - byId[b.toKey].y;
      });
      var off = 0;
      var wi;
      for (wi = 0; wi < outs.length; wi++) {
        outs[wi].height = outs[wi].value * scale;
        outs[wi].sy = off;
        off += outs[wi].height;
      }
      var ins = owner.inLinks.slice().sort(function (a, b) {
        return byId[a.fromKey].y - byId[b.fromKey].y;
      });
      off = 0;
      for (wi = 0; wi < ins.length; wi++) {
        ins[wi].ty = off;
        off += ins[wi].value * scale;
      }
    }

    // 出力リンクは入力順のまま（作業用キーは外す）
    var outLinks = [];
    for (var mi = 0; mi < workLinks.length; mi++) {
      var w = workLinks[mi];
      outLinks.push({ from: w.from, to: w.to, value: w.value, height: w.height, sy: w.sy, ty: w.ty });
    }

    return { depthCount: depthCount, nodes: layoutNodes, links: outLinks };
  }

  /**
   * サンキーの描画（タスク9.5・要件6-3）。軸なし（drawAxesAndGrid は呼ばない）。
   * - ノード: 各列の縦棒rect（幅12px・高さは通過量に比例・色は系列色を登場順に割り当て）
   * - リンク: 3次ベジェの帯path。太さはvalueに比例、帯色は起点ノードの系列色のrgba(透明度50%)版
   * - ラベル: label＋値を14px以上でノードの横に常時表示（要件8-2, 8-5）
   */
  function drawSankeyChart(svg, ctx) {
    var doc = ctx.doc;
    var ui = ctx.resolved.ui;
    var pad = CHART_SANKEY_PAD;
    var nodeW = CHART_SANKEY_NODE_W;
    var layout = computeSankeyLayout(ctx.opts.nodes, ctx.opts.links, {
      height: ctx.H - pad * 2,
      nodeGap: CHART_SANKEY_NODE_GAP,
    });
    var D = layout.depthCount;

    // 列のx座標（左右にpadを取り等間隔。1列だけなら中央）
    function colX(depth) {
      if (D <= 1) return (ctx.W - nodeW) / 2;
      return pad + (ctx.W - pad * 2 - nodeW) * depth / (D - 1);
    }

    // idからレイアウト済みノードを引く索引
    var byId = {};
    for (var i = 0; i < layout.nodes.length; i++) {
      byId[String(layout.nodes[i].id)] = layout.nodes[i];
    }

    // --- リンク帯（ノードの下層になるよう先に描く） ---
    for (var li = 0; li < layout.links.length; li++) {
      var lk = layout.links[li];
      if (lk.height <= 0) continue;   // 流量0の帯は太さが無いので描かない
      var s = byId[String(lk.from)];
      var t = byId[String(lk.to)];
      var sx = colX(s.depth) + nodeW;   // 起点ノードの右端
      var tx = colX(t.depth);           // 終点ノードの左端
      var sy0 = pad + s.y + lk.sy, sy1 = sy0 + lk.height;
      var ty0 = pad + t.y + lk.ty, ty1 = ty0 + lk.height;
      var mx = (sx + tx) / 2;           // 3次ベジェの制御点x（中間）

      // 帯色: 起点ノードの系列色（登場順）の透明度50%版（rgba化）
      var linkStyle = resolveSeriesStyle(null, s.colorIndex, ctx.resolved.chart);
      var rgb = hexToRgb(linkStyle.color);
      var attrs = {
        d: 'M' + sx + ',' + sy0 +
           'C' + mx + ',' + sy0 + ' ' + mx + ',' + ty0 + ' ' + tx + ',' + ty0 +
           'L' + tx + ',' + ty1 +
           'C' + mx + ',' + ty1 + ' ' + mx + ',' + sy1 + ' ' + sx + ',' + sy1 +
           'Z',
        'class': 'dk-chart-sankey-link',
        'data-from': lk.from,
        'data-to': lk.to,
      };
      if (rgb) {
        attrs.fill = 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.5)';
      } else {
        // hex以外の色定義（独立モードで rgb() 等を書いた場合）は fill-opacity で50%にする
        attrs.fill = linkStyle.color;
        attrs['fill-opacity'] = 0.5;
      }
      svg.appendChild(svgEl(doc, 'path', attrs));
    }

    // --- ノード縦棒＋ラベル ---
    for (var niL = 0; niL < layout.nodes.length; niL++) {
      var nd = layout.nodes[niL];
      var x = colX(nd.depth);
      var y = pad + nd.y;
      var nodeStyle = resolveSeriesStyle(null, nd.colorIndex, ctx.resolved.chart);

      svg.appendChild(svgEl(doc, 'rect', {
        x: x, y: y, width: nodeW, height: nd.height,
        fill: nodeStyle.color,
        'class': 'dk-chart-sankey-node',
        'data-node-id': nd.id,
      }));

      // ラベル（label＋値・14px以上）。最終列だけ左側に置いて右へのはみ出しを防ぐ
      var lastCol = D > 1 && nd.depth === D - 1;
      var label = svgEl(doc, 'text', {
        x: lastCol ? x - CHART_SANKEY_LABEL_GAP : x + nodeW + CHART_SANKEY_LABEL_GAP,
        y: y + nd.height / 2 + 5,
        'text-anchor': lastCol ? 'end' : 'start',
        'font-size': 14,
        fill: ui.textBody,
        'class': 'dk-chart-sankey-label',
        'data-node-id': nd.id,
      });
      label.textContent = String(nd.label) + ' ' + formatAxisValue(nd.value);
      svg.appendChild(label);
    }
  }

  // ======================================================================
  // ホバー値表示（hover-readout・タスク9.6・要件6-6, 6-11）
  //
  // 正本 TKK/TKK様検討/260808_ep001.html の hover-readout を移植:
  // - グラフ描画領域の「上」に固定高さ34pxの帯（.dk-chart-readout）を常設する
  //   （line/smooth/bar のみ。pie/sankey はラベル常時表示のため不要）
  // - SVG上の mousemove でカーソルX座標に最も近いデータindexを逆算し、
  //   そのindexの「ラベル＋全系列の系列名:値」を帯に表示する（要件6-6）
  // - mouseleave で値表示を消しプレースホルダーへ戻す（要件6-11）
  // - ツールチップ方式（カーソル追従の浮き）は採らない＝レイアウトが揺れない
  // ======================================================================

  // 未ホバー時のプレースホルダー文言
  var CHART_READOUT_PLACEHOLDER = '線にカーソルを合わせると表示';

  /**
   * viewBox X座標から最も近いデータindexを逆算する純関数（要件6-6）。
   * ctx.x(i) = padL + plotW * i / (N-1) の逆算:
   *   i = round((vx - padL) / plotW * (N-1))
   * を [0, N-1] にクランプして返す。N<=1 のときは常に 0（正本の idxAt と同方式）。
   */
  function nearestChartIndex(vx, padL, plotW, N) {
    if (typeof N !== 'number' || !isFinite(N) || N <= 1) return 0;
    var i = Math.round((vx - padL) / plotW * (N - 1));
    return Math.max(0, Math.min(N - 1, i));
  }

  /**
   * Time_Axis 用の最寄り点計算（純関数・タスク29.1・要件19-6）。
   * 実施日（labels）は日付位置に不等間隔で並ぶため逆算はできない。
   * 全実施日のX座標とカーソルXの距離を走査し、最も近い実施日の
   * labels index を返す（点数は高々数十のため線形走査で十分）。
   * 消費側（Crosshair・Hover_Dot・readout）はこの index をそのまま使う。
   */
  function nearestTimeAxisIndex(vx, padL, plotW, offsets, total) {
    if (!Array.isArray(offsets) || offsets.length === 0) return 0;
    var best = 0;
    var bestDist = Infinity;
    for (var i = 0; i < offsets.length; i++) {
      var x = total <= 1 ? padL + plotW / 2
                         : padL + plotW * offsets[i] / (total - 1);
      var dd = Math.abs(x - vx);
      if (dd < bestDist) { bestDist = dd; best = i; }
    }
    return best;
  }

  /** readout帯の子要素を全て取り除く（帯自体は残す＝常設・要件6-6） */
  function clearReadout(readout) {
    while (readout.firstChild) readout.removeChild(readout.firstChild);
  }

  /** readout帯をプレースホルダー表示に戻す（要件6-11）。text で文言を変更できる */
  function showReadoutPlaceholder(doc, readout, text) {
    clearReadout(readout);
    var empty = doc.createElement('span');
    empty.className = 'dk-ro-empty';
    empty.textContent = isNonEmptyString(text) ? text : CHART_READOUT_PLACEHOLDER;
    readout.appendChild(empty);
  }

  /**
   * readout帯へ「ラベル＋全系列の系列名:値」を表示する（要件6-6）。
   * - 見出し: labels[index]（太字・テーマの textPrimary 色）
   * - 各系列: 系列色チップ＋系列名＋値（値は系列色・太字で表示）。
   *   該当indexの値が null/undefined の系列は表示しない（正本と同じ）
   * - 単位は formatValue で解決する（系列 unit 優先・なければ opts.unit・R22）
   */
  /**
   * readout の系列1件分（色チップ＋系列名＋値）を生成する共通ヘルパー。
   * showReadoutAt（全系列表示）と showReadoutNearest（medium 簡略表示・
   * タスク16.1）が共用する。
   */
  function buildReadoutItem(doc, ctx, s, si, v) {
    var style = resolveSeriesStyle(s, si, ctx.resolved.chart);
    var item = doc.createElement('span');
    item.className = 'dk-ro-item';

    // 系列色チップ（どの線の値かを色で対応付ける補助表現）
    var chip = doc.createElement('span');
    chip.className = 'dk-ro-chip';
    chip.style.background = style.color;
    item.appendChild(chip);

    // 系列名（v10改・ユーザー指摘「50kg がどの色か分からない」）:
    // 色は名前側に付けて「色→系列名→値」の対応を読みやすくする。
    // textContent で挿入＝データ由来文字列をHTMLとして解釈しない
    var nameEl = doc.createElement('span');
    nameEl.className = 'dk-ro-name';
    nameEl.style.color = style.color;
    nameEl.textContent = String(s.name || '') + ' ';
    item.appendChild(nameEl);

    // 値（v10改）: 系列色でなくテーマの本文色で表示する。dark 等どのテーマでも
    // 帯の背景（--dk-bg-page）に対して確実に読める（系列との対応はチップ＋
    // 系列名の色が担う）。単位は formatValue が解決する（要件22-2, 22-3）
    var valueEl = doc.createElement('span');
    valueEl.className = 'dk-ro-value';
    valueEl.textContent = formatValue(v, s, ctx.opts.unit);
    item.appendChild(valueEl);
    return item;
  }

  function showReadoutAt(doc, readout, ctx, index) {
    clearReadout(readout);

    var labels = Array.isArray(ctx.opts.labels) ? ctx.opts.labels : [];
    var head = doc.createElement('span');
    head.className = 'dk-ro-head';
    head.textContent = labels[index] !== undefined ? String(labels[index]) : '';
    readout.appendChild(head);

    var series = Array.isArray(ctx.opts.series) ? ctx.opts.series : [];
    for (var si = 0; si < series.length; si++) {
      var s = series[si];
      if (!s || !Array.isArray(s.values)) continue;
      var v = s.values[index];
      if (v === null || v === undefined) continue;   // 値なしの系列は出さない
      readout.appendChild(buildReadoutItem(doc, ctx, s, si, v));
    }
  }

  /**
   * カーソルに最も近い系列のindexを返す（タスク16.1・要件13-3）。
   * 最寄りデータ点 index における各系列のY座標とカーソルY座標（viewBox系）の
   * 距離が最小の系列を選ぶ。値が null の系列は候補から外す。
   * 候補がなければ -1 を返す。
   */
  function nearestSeriesAt(ctx, index, vy) {
    var series = Array.isArray(ctx.opts.series) ? ctx.opts.series : [];
    var best = -1;
    var bestDist = Infinity;
    for (var si = 0; si < series.length; si++) {
      var s = series[si];
      if (!s || !Array.isArray(s.values)) continue;
      var v = s.values[index];
      if (typeof v !== 'number' || !isFinite(v)) continue;
      var d = Math.abs(ctx.y(v) - vy);
      if (d < bestDist) { bestDist = d; best = si; }
    }
    return best;
  }

  /**
   * medium（中）サイズの簡略ホバー値表示（タスク16.1・要件13-3）。
   * ラベル見出し＋カーソルに最も近い系列1本の「系列名＋値」のみを表示する。
   */
  function showReadoutNearest(doc, readout, ctx, index, vy) {
    var si = nearestSeriesAt(ctx, index, vy);
    if (si === -1) {
      // 該当indexに値のある系列がない → プレースホルダーへ戻す
      showReadoutPlaceholder(doc, readout);
      return;
    }
    clearReadout(readout);

    var labels = Array.isArray(ctx.opts.labels) ? ctx.opts.labels : [];
    var head = doc.createElement('span');
    head.className = 'dk-ro-head';
    head.textContent = labels[index] !== undefined ? String(labels[index]) : '';
    readout.appendChild(head);

    var s = ctx.opts.series[si];
    readout.appendChild(buildReadoutItem(doc, ctx, s, si, s.values[index]));
  }

  /**
   * Crosshair・Hover_Dot 層の中身を消去する（タスク14.2・要件11-6）。
   * 層要素（.dk-chart-hover-layer）は line/smooth 描画時のみ存在する。
   * 無い場合（bar 等）は何もしない。戻り値は層要素（無ければ null）。
   */
  function clearHoverLayer(svg) {
    var layer = svg.querySelector('g.dk-chart-hover-layer');
    if (!layer) return null;
    while (layer.firstChild) layer.removeChild(layer.firstChild);
    return layer;
  }

  /**
   * Crosshair と Hover_Dot の描画（タスク14.2・要件11-3, 11-4）。
   * 最寄りデータ点 index は hover-readout と同じ nearestChartIndex の
   * 結果を受け取る（最寄り点計算の1箇所集約）。
   * - Crosshair: 最寄り点X位置の縦破線（破線4,3・1px・色 --dk-text-sub 相当）
   * - Hover_Dot: 値が null でない各系列のデータ点上に
   *   系列色塗り・白2px縁取り・直径9px（r=4.5）の円
   */
  /**
   * Crosshair の縦破線要素を生成する（タスク32.1で showHoverLayerAt から抽出）。
   * ホバー時（showHoverLayerAt）と外部日付指定（inst.showCrosshairAt・R21）が
   * 同一の描画コードを共用する。
   */
  function crosshairLineEl(ctx, cx) {
    return svgEl(ctx.doc, 'line', {
      x1: cx, y1: ctx.padT, x2: cx, y2: ctx.padT + ctx.plotH,
      stroke: ctx.resolved.ui.textSub, 'stroke-width': 1, 'stroke-dasharray': '4,3',
      'class': 'dk-chart-crosshair',
    });
  }

  /**
   * labels から dateLabel と文字列一致する index を返す（なければ -1）。
   * ホバー連動（タスク32.1・R21）の日付→index 解決に使う純関数。
   */
  function indexOfLabel(labels, dateLabel) {
    if (!Array.isArray(labels)) return -1;
    var key = String(dateLabel);
    for (var i = 0; i < labels.length; i++) {
      if (String(labels[i]) === key) return i;
    }
    return -1;
  }

  function showHoverLayerAt(svg, ctx, index) {
    var layer = clearHoverLayer(svg);
    if (!layer) return;
    var doc = ctx.doc;
    var cx = ctx.x(index);

    layer.appendChild(crosshairLineEl(ctx, cx));

    var series = Array.isArray(ctx.opts.series) ? ctx.opts.series : [];
    for (var si = 0; si < series.length; si++) {
      var s = series[si];
      if (!s || !Array.isArray(s.values)) continue;
      var v = s.values[index];
      if (v === null || v === undefined || typeof v !== 'number' || !isFinite(v)) continue;
      var style = resolveSeriesStyle(s, si, ctx.resolved.chart);
      layer.appendChild(svgEl(doc, 'circle', {
        cx: cx, cy: ctx.y(v), r: 4.5,
        fill: style.color, stroke: '#ffffff', 'stroke-width': 2,
        'class': 'dk-chart-hover-dot', 'data-series-index': si,
      }));
    }
  }

  /**
   * readout帯の生成とSVGへのイベント配線（タスク9.6）。
   * 戻り値の帯要素を呼び出し側（createChartIn）が SVG の前に挿入する。
   *
   * 座標変換（正本の方式を踏襲）:
   *   getBoundingClientRect と viewBox 幅の比率で clientX → viewBox X座標へ
   *   変換し、ctx.x の逆算（nearestChartIndex）で最近傍indexを求める。
   * リスナーは inst.addCleanup で解除登録する（再描画・destroy 時に自動解除）。
   */
  function attachHoverReadout(svg, ctx, inst) {
    var doc = ctx.doc;
    // Size_Variant による分岐（タスク16.1・要件13-2〜13-4）:
    // - large: 帯あり・全項目表示
    // - medium: 帯あり・簡略表示（最寄り系列の名称と値のみ）
    // - mini: 帯なし（null を返す）。Crosshair・Hover_Dot の配線だけ行う
    var mini = ctx.size === 'mini';
    var medium = ctx.size === 'medium';
    var readout = null;
    if (!mini) {
      readout = doc.createElement('div');
      readout.className = 'dk-chart-readout';
      showReadoutPlaceholder(doc, readout);
    }

    var labels = Array.isArray(ctx.opts.labels) ? ctx.opts.labels : [];
    var N = labels.length;

    // mousemove: カーソルX座標 → viewBox座標 → 最近傍index → 値表示（要件6-6）
    var onMove = function (e) {
      var rect = svg.getBoundingClientRect();
      if (!rect || !rect.width) return;   // レイアウト未確定時は何もしない
      var vx = (e.clientX - rect.left) * (ctx.W / rect.width);
      // 最寄り点計算の2方式分岐（タスク29.1・要件19-6）:
      // インデックス等間隔（従来）／日付位置（Time_Axis）。
      // 消費側（Crosshair・Hover_Dot・readout）は index を受けるだけで無改修
      var index = ctx.timeAxis
        ? nearestTimeAxisIndex(vx, ctx.padL, ctx.plotW, ctx.dayOffsets, ctx.dayTotal)
        : nearestChartIndex(vx, ctx.padL, ctx.plotW, N);
      if (readout) {
        if (medium) {
          // medium はカーソルY座標から最寄り系列を選び簡略表示（要件13-3）
          var vy = rect.height ? (e.clientY - rect.top) * (ctx.H / rect.height) : 0;
          showReadoutNearest(doc, readout, ctx, index, vy);
        } else {
          showReadoutAt(doc, readout, ctx, index);
        }
      }
      // Crosshair・Hover_Dot も同じ index で更新する（タスク14.2・最寄り点計算の共有）
      showHoverLayerAt(svg, ctx, index);
      // 内部オプション onHover（タスク32.1・要件21-1, 21-2）:
      // 最寄り実施日のフル日付ラベルを通知する（chartGroup が Mini 連動に使う）
      if (typeof ctx.opts.onHover === 'function') {
        ctx.opts.onHover(labels[index] !== undefined ? String(labels[index]) : null);
      }
    };
    // mouseleave: SVG領域外へ出たら値表示・Crosshair・Hover_Dot を
    // すべて消去する（要件6-11, 11-6）
    var onLeave = function () {
      if (readout) showReadoutPlaceholder(doc, readout);
      clearHoverLayer(svg);
      // 領域外へ出たことを null で通知する（タスク32.1・要件21-4）
      if (typeof ctx.opts.onHover === 'function') {
        ctx.opts.onHover(null);
      }
    };

    svg.addEventListener('mousemove', onMove);
    svg.addEventListener('mouseleave', onLeave);
    inst.addCleanup(function () {
      svg.removeEventListener('mousemove', onMove);
      svg.removeEventListener('mouseleave', onLeave);
    });

    // 日付クリック（タスク39.1・要件26-1〜26-4）: onDateClick 登録時のみ配線する
    // （未登録は click リスナー自体を付けない＝no-op・エラーなし）。
    // クリックX座標に最も近い「データのある日付」を最寄り点計算
    // （Time_Axis 分岐込み・ホバーと同一）で求め、labels のフル日付を1回通知する
    if (typeof ctx.opts.onDateClick === 'function') {
      var onClick = function (e) {
        var rect = svg.getBoundingClientRect();
        if (!rect || !rect.width) return;
        var vx = (e.clientX - rect.left) * (ctx.W / rect.width);
        var index = ctx.timeAxis
          ? nearestTimeAxisIndex(vx, ctx.padL, ctx.plotW, ctx.dayOffsets, ctx.dayTotal)
          : nearestChartIndex(vx, ctx.padL, ctx.plotW, N);
        if (labels[index] !== undefined) {
          // コールバック内の例外は隔離する（既存方針・要件9系）
          safeCallback(ctx.opts.onDateClick, String(labels[index]), 'chart');
        }
      };
      svg.addEventListener('click', onClick);
      inst.addCleanup(function () {
        svg.removeEventListener('click', onClick);
      });
    }

    return readout;
  }

  // 内訳系・レーダーのセグメントホバー用プレースホルダー文言（v5改）
  var CHART_SEGMENT_PLACEHOLDER = 'グラフにカーソルを合わせると表示';

  /**
   * 内訳系（pie/donut/stackbar）とレーダーのセグメントホバー（v5改）。
   * マウスオーバーで該当セグメントを強調（他を減光）し、readout 帯に
   * 「名称 値（構成比%）」（radar は「系列名＋全軸の値」）を表示する。
   * mini は帯を付けない（null を返す）。リスナーは inst.addCleanup で解除登録する。
   */
  function attachSegmentHover(svg, ctx, inst) {
    if (ctx.size === 'mini') return null;
    var doc = ctx.doc;
    var type = ctx.opts.type;
    var selector = type === 'radar' ? 'polygon.dk-chart-radar-polygon'
      : (type === 'stackbar' ? 'rect.dk-chart-stackbar-seg' : '.dk-chart-pie-sector');
    var readout = doc.createElement('div');
    readout.className = 'dk-chart-readout';
    showReadoutPlaceholder(doc, readout, CHART_SEGMENT_PLACEHOLDER);

    // 構成比の分母（pie/donut/stackbar・有効データのみ・描画側と同じ規則）
    var series = Array.isArray(ctx.opts.series) ? ctx.opts.series : [];
    var total = 0;
    if (type !== 'radar') {
      for (var ti = 0; ti < series.length; ti++) {
        var sv = series[ti] && series[ti].value;
        if (typeof sv === 'number' && isFinite(sv) && sv > 0) total += sv;
      }
    }

    function resetHighlight() {
      var segs = svg.querySelectorAll(selector);
      for (var i = 0; i < segs.length; i++) segs[i].removeAttribute('opacity');
    }

    function showSegment(target) {
      var segs = svg.querySelectorAll(selector);
      for (var i = 0; i < segs.length; i++) {
        segs[i].setAttribute('opacity', segs[i] === target ? '1' : '0.45');
      }
      var s = series[Number(target.getAttribute('data-series-index'))];
      if (!s) return;
      clearReadout(readout);
      var head = doc.createElement('span');
      head.className = 'dk-ro-head';
      head.textContent = String(s.name || '');
      readout.appendChild(head);
      var value = doc.createElement('span');
      value.className = 'dk-ro-value';
      if (type === 'radar') {
        // 系列の全軸の値を「軸 値」で並べる（要件8-5: ホバーは補助・常時表示は維持）
        var axes = Array.isArray(ctx.opts.axes) ? ctx.opts.axes : [];
        var parts = [];
        for (var a = 0; a < axes.length; a++) {
          var v = Array.isArray(s.values) ? s.values[a] : null;
          parts.push(String(axes[a]) + ' ' +
            (v === null || v === undefined ? '—' : formatAxisValue(v)));
        }
        value.textContent = parts.join('・');
      } else {
        var pct = total > 0 ? Math.round((s.value / total) * 1000) / 10 : 0;
        value.textContent = formatValue(s.value, s, ctx.opts.unit) + '（' + pct + '%）';
      }
      readout.appendChild(value);
    }

    var onMove = function (e) {
      var t = (e.target && typeof e.target.closest === 'function')
        ? e.target.closest(selector) : null;
      if (t) {
        showSegment(t);
      } else {
        resetHighlight();
        showReadoutPlaceholder(doc, readout, CHART_SEGMENT_PLACEHOLDER);
      }
    };
    var onLeave = function () {
      resetHighlight();
      showReadoutPlaceholder(doc, readout, CHART_SEGMENT_PLACEHOLDER);
    };
    svg.addEventListener('mousemove', onMove);
    svg.addEventListener('mouseleave', onLeave);
    inst.addCleanup(function () {
      svg.removeEventListener('mousemove', onMove);
      svg.removeEventListener('mouseleave', onLeave);
    });
    return readout;
  }

  /**
   * 凡例と系列トグルの生成（タスク9.7・要件6-8, 6-9）。
   * 正本 260808_ep001.html の .sbar-btn 様式:
   * - 表示中: 系列色の枠線＋系列色の文字＋系列色の淡い塗り
   * - 非表示: グレー＋打ち消し線（CSSクラス .dk-chart-legend-hidden）
   * 各項目は「マーカー形状のSVGミニアイコン＋系列名」で構成し、
   * 色以外の判別手段（マーカー形状）を常に併記する（要件8-3）。
   *
   * 凡例は元の全系列（非表示含む）から作る＝非表示系列も凡例には残り、
   * 再クリックで復帰できる。スタイル解決は元の系列indexで行うため、
   * 非表示にしても他系列の色は変わらない（要件6-9）。
   * クリックリスナーは inst.addCleanup で解除登録する。
   */
  function buildChartLegend(doc, opts, resolved, hiddenSet, inst, onToggle) {
    var legend = doc.createElement('div');
    legend.className = 'dk-chart-legend';
    var series = Array.isArray(opts.series) ? opts.series : [];

    // bar は棒の塗りが tint 後の値（タスク33.1・要件23-3）のため、凡例の
    // マーカーチップも同じ tint 値で塗り、画面上の棒の色と一致させる。
    // 枠線・文字は視認性（コントラスト）維持のため系列色のまま
    var isBar = (opts.type === 'bar');
    var chipMix = isDarkBg(resolved.ui.bgCard) ? resolved.ui.bgCard : '#ffffff';

    for (var si = 0; si < series.length; si++) {
      // クロージャで si を固定するため即時関数で包む
      (function (si) {
        var s = series[si];
        if (!s || typeof s !== 'object') return;
        var style = resolveSeriesStyle(s, si, resolved.chart);
        // 表示/非表示状態のキーは系列名（タスク15.3・種別・テーマ切替を跨いで維持）
        var key = String(s.name || '');
        var hidden = !!hiddenSet[key];

        var btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'dk-chart-legend-item' + (hidden ? ' dk-chart-legend-hidden' : '');
        btn.setAttribute('data-series-index', String(si));
        if (!hidden) {
          // 表示中の系列は系列色を枠線・文字・淡い塗り（8%）でインライン適用する
          // （系列ごとに色が違うためCSS変数でなくJS側で適用・正本のアクティブ様式）
          btn.style.borderColor = style.color;
          btn.style.color = style.color;
          var rgb = hexToRgb(style.color);
          if (rgb) {
            btn.style.background = 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.08)';
          }
        }

        // マーカー形状のSVGミニアイコン（非表示中は文字色＝グレーに追従させる）
        var icon = svgEl(doc, 'svg', {
          viewBox: '0 0 14 14', width: 14, height: 14,
          'class': 'dk-chart-legend-marker',
        });
        icon.appendChild(markerEl(
          doc, style.marker, 7, 7, 5,
          hidden ? 'currentColor'
                 : (isBar ? tintColor(style.color, chipMix, CHART_TINT_BASE) : style.color)));
        btn.appendChild(icon);

        // 系列名（textContent で挿入＝データ由来文字列をHTMLとして解釈しない）
        var name = doc.createElement('span');
        name.textContent = String(s.name || '');
        btn.appendChild(name);

        var handler = function () { onToggle(key); };
        btn.addEventListener('click', handler);
        inst.addCleanup(function () { btn.removeEventListener('click', handler); });

        legend.appendChild(btn);
      })(si);
    }
    return legend;
  }

  // ======================================================================
  // 各typeの描画関数レジストリ
  //
  // 契約: drawFn(svg, ctx) — createChartIn が生成したSVGルート要素と
  // チャート描画コンテキストを受け取り、SVG子要素を追加する。
  // ======================================================================
  var CHART_DRAWERS = {
    // 折れ線: データ点を直線（Lコマンド）で結ぶ（タスク9.3・要件6-1）
    line: function (svg, ctx) { drawLineSeries(svg, ctx, linePath); },
    // 曲線: 単調3次補間（monotonePath・Fritsch–Carlson）で結ぶ（タスク9.3・要件6-2）
    smooth: function (svg, ctx) { drawLineSeries(svg, ctx, monotonePath); },
    // 棒: 系列数×カテゴリ数のグループ棒（タスク9.4・要件6-3）
    bar: drawBarChart,
    // 円: 扇形パス＋外側常時ラベル（タスク9.4・要件6-3, 8-5）
    pie: drawPieChart,
    // ドーナツ: 内半径0.6の円環＋centerLabel（タスク15.1・要件12-1）
    donut: drawDonutChart,
    // 分割バー: 横一本バーのvalue比分割（タスク15.1・要件12-2）
    stackbar: drawStackBarChart,
    // サンキー: 列配置ノード＋3次ベジェ帯リンク（タスク9.5・要件6-3）
    sankey: drawSankeyChart,
    // レーダー: 放射状軸の閉多角形＋同心目盛り（タスク31.1・要件17-1〜17-7）
    radar: drawRadarChart,
  };

  // ======================================================================
  // グラフ種別の群（Chart_Type_Switcher・タスク15.3・要件12-3〜12-6）
  //
  // 推移系（trend）と内訳系（breakdown）はデータ形状が異なるため、
  // switcher / setType が提供する切替は同じ群の中だけとする（design.md R12）。
  // ======================================================================
  var CHART_TYPE_GROUPS = {
    trend: ['line', 'smooth', 'bar'],
    breakdown: ['pie', 'donut', 'stackbar'],
  };
  // セグメントタブに表示する種別ラベル（正本 EP-001 の表記）
  var CHART_TYPE_LABELS = {
    line: '折れ線', smooth: '曲線', bar: '棒',
    pie: '円', donut: 'ドーナツ', stackbar: '分割バー',
  };

  /** 種別が属する群（'trend' | 'breakdown'）を返す。どちらでもなければ null */
  function chartTypeGroupOf(type) {
    if (CHART_TYPE_GROUPS.trend.indexOf(type) !== -1) return 'trend';
    if (CHART_TYPE_GROUPS.breakdown.indexOf(type) !== -1) return 'breakdown';
    return null;
  }

  /**
   * グラフ部品（要件6-10, 6-13, 8-2, 8-4）。
   * 部品共通基盤（createComponentIn・タスク5.1）の上に実装する:
   * テーマ切替時は _onThemeChange → 再描画で新パレットのインライン色が反映される。
   *
   * 描画の流れ:
   * 1. 空データ判定（isEmptyChartData）→ 空なら SVG を生成せず
   *    .dk-chart-empty のテキスト表示のみ（要件6-10）
   * 2. type 検証（未知typeは部品名を含むエラーを throw・コンテナ検証と同方針）
   * 3. チャート描画コンテキスト（ctx）を組み立て、viewBox 方式のSVGルートを生成
   *    （.dk-chart-svg の width:100% でコンテナ幅に追従）
   * 4. CHART_DRAWERS[type] へ描画を委譲（タスク9.3〜9.5で実装）
   */
  function createChartIn(state, el, opts) {
    // 系列の表示/非表示状態（タスク9.7, 15.3・要件6-7, 6-9, 12-6）:
    // createChartIn のクロージャで保持する。キーは系列名・値は true=非表示。
    // 系列名をキーにすることで、テーマ切替（_onThemeChange → render）・
    // update()・setType() のいずれで再描画されても状態が維持される。
    var hiddenSet = {};
    // 現在のグラフ種別（タスク15.3・setType の群判定に使う）。renderFn で更新する
    var currentType = null;
    // インスタンス識別子（タスク14.1・要件11-1）: Area_Fill の gradient id を
    // 「インスタンス識別子＋系列インデックス」で構成し、同一ページに複数の
    // グラフがあっても id が衝突しないようにする
    var uid = 'dkc' + (++chartUidSeq);
    // Time_Axis フォールバックの警告済みフラグ（タスク29.1・要件19-1）:
    // テーマ切替等の再描画で警告が繰り返されないよう、インスタンスにつき1回にする
    var warnedTimeAxis = false;
    // 外部日付指定の Crosshair 用に最新の描画結果（svg・ctx）を保持する
    // （タスク32.1・R21）。再描画のたびに差し替え、SVG非生成時は null に戻す
    var hoverApi = null;
    var inst = createComponentIn(state, el, 'chart', opts, function (container, o, resolved, inst) {
      var doc = container.ownerDocument;
      var root = doc.createElement('div');
      root.className = 'dk-chart';
      hoverApi = null;   // 空データ等でSVGを作らない場合は古い参照を残さない

      // --- 空データ（要件6-10）: SVGを生成せずメッセージ表示 ---
      if (isEmptyChartData(o)) {
        var empty = doc.createElement('div');
        empty.className = 'dk-chart-empty';
        empty.textContent = '表示するデータがありません';
        root.appendChild(empty);
        container.appendChild(root);
        return;
      }

      // --- type 検証: 未知typeはサイレント失敗させず部品名を含むエラー ---
      var type = o.type || 'line';
      if (!Object.prototype.hasOwnProperty.call(CHART_DRAWERS, type)) {
        throw new Error(
          '[DashboardKit] chart: 未対応のグラフ種別「' + type + '」です' +
          '（対応: ' + Object.keys(CHART_DRAWERS).join(' / ') + '）'
        );
      }
      currentType = type;   // setType の群判定用（タスク15.3）

      // --- radar の非描画条件（タスク31.1・要件17-7）: 軸数 < 3 ---
      // 全系列のデータ点0件は先頭の isEmptyChartData が
      // 「表示するデータがありません」で処理済み。ここでは軸数不足のみ扱う
      if (type === 'radar' && (!Array.isArray(o.axes) || o.axes.length < 3)) {
        var fewAxes = doc.createElement('div');
        fewAxes.className = 'dk-chart-empty';
        fewAxes.textContent = '評価軸が3未満です';
        root.appendChild(fewAxes);
        container.appendChild(root);
        return;
      }

      // --- Size_Variant 検証（タスク16.1・要件13-1）: 'large' | 'medium' | 'mini' ---
      var size = resolveChartSize(o.size);
      // サイズをクラス名でも識別できるようにする（CSS・テストのフック）
      if (size !== 'large') root.className += ' dk-chart-' + size;

      // --- switcher 検証（タスク15.3・要件12-3）: 'trend' | 'breakdown' | false ---
      // 指定群と現在typeの群が食い違う構成ミスは黙って無視せずエラーにする
      // mini は Chart_Type_Switcher 非表示（design.md R13 の機能表）:
      // 指定されてもエラーにせず無視する
      var switcherGroup = null;
      if (size === 'mini') {
        // 何もしない（switcher は常に非表示）
      } else if (o.switcher === 'trend' || o.switcher === 'breakdown') {
        switcherGroup = o.switcher;
        if (chartTypeGroupOf(type) !== switcherGroup) {
          throw new Error(
            '[DashboardKit] chart: switcher「' + switcherGroup + '」と type「' + type +
            '」の群が一致しません（' + switcherGroup + ': ' +
            CHART_TYPE_GROUPS[switcherGroup].join(' / ') + '）'
          );
        }
      } else if (o.switcher !== undefined && o.switcher !== null && o.switcher !== false) {
        throw new Error(
          '[DashboardKit] chart: switcher は \'trend\' / \'breakdown\' / false で指定してください'
        );
      }

      // --- 凡例対象の判定と非表示系列の除外（タスク9.7・要件6-8, 6-9） ---
      // 凡例は line/smooth/bar のみ（pie はラベル常時表示のため凡例任意＝出さない・
      // sankey は系列構造でないため対象外）。
      // 非表示系列は series 配列から抜かず null に置き換える＝系列indexと色の
      // 対応を維持したまま、描画関数の既存の null スキップで描画から除外される。
      var legendable = (type === 'line' || type === 'smooth' || type === 'bar');
      // radar も凡例トグルの対象にする（タスク31.1・要件17-5・既存機構をそのまま通す）。
      // ただし軸チャート用の hover-readout は持たないため legendable とは分ける
      var legendToggle = legendable || type === 'radar';
      var drawOpts = o;
      if (legendToggle && Array.isArray(o.series)) {
        var anyHidden = false;
        var filtered = o.series.map(function (s) {
          if (s && typeof s === 'object' && hiddenSet[String(s.name || '')]) {
            anyHidden = true;
            return null;
          }
          return s;
        });
        if (anyHidden) {
          // opts の浅いコピーに filtered series を差し込む（元 opts は変更しない）
          drawOpts = {};
          for (var k in o) {
            if (Object.prototype.hasOwnProperty.call(o, k)) drawOpts[k] = o[k];
          }
          drawOpts.series = filtered;
        }
      }

      // --- SVG生成基盤（要件6-13）: viewBox方式・幅はコンテナ追従 ---
      // 実寸 viewBox（タスク23.1）: コンテナ実幅を渡して W を決める
      var ctx = createChartContext(doc, drawOpts, resolved, container.clientWidth);
      ctx.uid = uid;   // Area_Fill の gradient id 用（タスク14.1）
      // Time_Axis の非ISO混在フォールバック警告（タスク29.1・要件19-1・1回だけ）
      if (ctx.timeAxisInvalid && !warnedTimeAxis) {
        warnedTimeAxis = true;
        console.warn(
          '[DashboardKit] chart: timeAxis は labels が全て ISO日付（YYYY-MM-DD）の' +
          'ときのみ有効です。カテゴリ軸で描画します'
        );
      }
      // line/smooth はホバー検出層（このSVG）に cursor: crosshair を
      // 適用する（タスク14.2・要件11-5）
      var hoverable = (type === 'line' || type === 'smooth');
      var svg = svgEl(doc, 'svg', {
        viewBox: '0 0 ' + ctx.W + ' ' + ctx.H,
        'class': 'dk-chart-svg' + (hoverable ? ' dk-chart-hoverable' : ''),
      });
      CHART_DRAWERS[type](svg, ctx);
      // showCrosshairAt / clearCrosshair が参照する最新の描画結果（タスク32.1）
      hoverApi = { svg: svg, ctx: ctx };

      // --- Chart_Type_Switcher（タスク15.3・要件12-3, 12-4, 12-5） ---
      // 群内の種別を並べたセグメントタブ。選択で inst.setType() を呼ぶ。
      // 見た目は Toolbar と共通の segmented()（EP-001 規約）に集約する。
      var switcherEl = null;
      if (switcherGroup) {
        var seg = segmented(doc, inst, {
          items: CHART_TYPE_GROUPS[switcherGroup].map(function (t) {
            return { id: t, label: CHART_TYPE_LABELS[t] };
          }),
          active: type,
          onSelect: function (t) {
            if (t === currentType) return;
            // 内部オプション onTypeChange（タスク23.5・要件13-8）:
            // 指定時はユーザー操作起点の種別切替を委譲する（chartGroup が
            // group.setType へつなぎ、Mini 含む全スロットへ反映する）。
            // group.setType 起点の再描画は inst.setType 経由のため呼ばれない
            if (typeof o.onTypeChange === 'function') {
              o.onTypeChange(t);
            } else {
              inst.setType(t);
            }
          },
        });
        switcherEl = seg.el;
      }

      // --- ホバー値表示の帯（タスク9.6・要件6-6, 6-11） ---
      // 軸を持つ line/smooth/bar のみ、描画領域の上に常設する。
      // pie/donut/stackbar/sankey は値・名称を常時ラベル表示しているため帯は付けない。
      // ctx.opts は非表示系列を null 化した drawOpts なので、
      // readout にも非表示系列は表示されない（タスク9.7）。
      // switcher 表示時は readout の右端（内訳系はグラフ上部の右寄せ）に置く（要件12-3）。
      if (legendable) {
        // mini は帯なし（readout が null）でも Crosshair・Hover_Dot の
        // 配線は行う（タスク16.1・design.md R13 の機能表）
        var readout = attachHoverReadout(svg, ctx, inst);
        if (readout && switcherEl) {
          var head = doc.createElement('div');
          head.className = 'dk-chart-head';
          head.appendChild(readout);
          head.appendChild(switcherEl);
          root.appendChild(head);
        } else if (readout) {
          root.appendChild(readout);
        }
      } else if (type === 'pie' || type === 'donut' || type === 'stackbar' ||
                 type === 'radar') {
        // 内訳系・レーダーのセグメントホバー（v5改）: 強調＋readout 帯を付ける
        var segReadout = attachSegmentHover(svg, ctx, inst);
        if (segReadout && switcherEl) {
          var segHead = doc.createElement('div');
          segHead.className = 'dk-chart-head';
          segHead.appendChild(segReadout);
          segHead.appendChild(switcherEl);
          root.appendChild(segHead);
        } else if (segReadout) {
          root.appendChild(segReadout);
        } else if (switcherEl) {
          var segHeadEnd = doc.createElement('div');
          segHeadEnd.className = 'dk-chart-head dk-chart-head-end';
          segHeadEnd.appendChild(switcherEl);
          root.appendChild(segHeadEnd);
        }
      } else if (switcherEl) {
        var headEnd = doc.createElement('div');
        headEnd.className = 'dk-chart-head dk-chart-head-end';
        headEnd.appendChild(switcherEl);
        root.appendChild(headEnd);
      }

      root.appendChild(svg);

      // --- 凡例と系列トグル（タスク9.7・要件6-8, 6-9） ---
      // opts.legend === false で非表示（既定は表示・要件6-8）。
      // 凡例は元の全系列（o.series）から作り、クリックで hiddenSet を
      // トグルして再描画する（クロージャの hiddenSet は再描画後も維持）。
      // mini は凡例なし（タスク16.1・要件13-4）
      if (legendToggle && size !== 'mini' && o.legend !== false) {
        root.appendChild(buildChartLegend(doc, o, resolved, hiddenSet, inst, function (key) {
          hiddenSet[key] = !hiddenSet[key];
          inst.update();   // 引数なし＝オプション据え置きで再描画
        }));
      }

      container.appendChild(root);
    });

    /**
     * グラフ種別の切替（タスク15.3・要件12-4, 12-5, 12-6）。
     * データと系列の表示/非表示状態（hiddenSet・系列名キー）を維持したまま
     * 同一群内の種別へ再描画する。群を跨ぐ切替（推移系⇔内訳系）は
     * データ形状が異なるため提供せず、エラーを throw する。
     */
    inst.setType = function (type) {
      var fromGroup = chartTypeGroupOf(currentType);
      var toGroup = chartTypeGroupOf(type);
      if (!toGroup || !fromGroup || toGroup !== fromGroup) {
        throw new Error(
          '[DashboardKit] chart: setType は同一群内の種別のみ切替できます' +
          '（現在「' + currentType + '」' +
          (fromGroup ? '・切替可能: ' + CHART_TYPE_GROUPS[fromGroup].join(' / ') : '') +
          '・指定「' + type + '」）'
        );
      }
      // update() の浅いマージで type だけ差し替え再描画する。
      // hiddenSet はクロージャ保持のため表示/非表示状態は引き継がれる（要件12-6）
      inst.update({ type: type });
    };

    /**
     * 外部から日付指定で Crosshair を表示する（タスク32.1・要件21-1）。
     * chartGroup のホバー連動（Main → Mini）が呼ぶ内部メソッド:
     * - labels に該当日がある → 既存のホバー描画（Crosshair＋Hover_Dot）を再利用
     * - 該当日がなくても Time_Axis なら日付位置に Crosshair の線だけ引く
     * - カテゴリ軸で該当ラベルがなければ何もしない
     */
    inst.showCrosshairAt = function (dateLabel) {
      if (!hoverApi || dateLabel === null || dateLabel === undefined) return;
      var hctx = hoverApi.ctx;
      var idx = indexOfLabel(hctx.opts.labels, dateLabel);
      if (idx !== -1) {
        showHoverLayerAt(hoverApi.svg, hctx, idx);
        return;
      }
      if (!hctx.timeAxis) return;   // カテゴリ軸で該当日なし → 何もしない
      // Time_Axis: 日付を min日からのオフセットへ変換し、範囲内なら線だけ引く
      var n = parseYmd(String(dateLabel));
      if (n === null) return;
      var off = dayNumberOf(Math.floor(n / 10000), Math.floor(n / 100) % 100, n % 100)
        - hctx.timeMinDay;
      if (off < 0 || off > hctx.dayTotal - 1) return;   // 描画範囲外の日付
      var layer = clearHoverLayer(hoverApi.svg);
      if (!layer) return;
      layer.appendChild(crosshairLineEl(hctx, hctx.xDay(off)));
    };

    /** showCrosshairAt で表示した Crosshair を消去する（タスク32.1・要件21-4） */
    inst.clearCrosshair = function () {
      if (hoverApi) clearHoverLayer(hoverApi.svg);
    };

    return inst;
  }

  // ======================================================================
  // グラフ群（Chart_Group・タスク16.2・要件13-5, 13-6, 13-7, 16-4）
  //
  // Main スロット1つ（size 'large'）＋ Mini スロット複数（miniSize）で構成し、
  // Mini クリックで Main と当該 Mini のデータ割り当てを交換する。
  // 設計判断（design.md R13・DOM は動かさない）: 入れ替えは「スロット →
  // dataset id」の割り当て表の交換であり、DOM 要素・スロット位置は固定のまま。
  // 移動先 Size_Variant での再描画が通常の inst.update() と同じコードパスになる。
  // ======================================================================

  /**
   * スロット割り当ての交換（純関数・タスク16.2・要件13-6）。
   * assignment は「スロット → dataset id」の配列（[0] = Main スロット）。
   * Main と指定 Mini スロットの id を交換した新しい配列を返す
   * （入力配列は変更しない）。同じ miniIndex で2回適用すると元に戻る
   * （対合性・Property 16）。
   */
  function swapAssign(assignment, miniIndex) {
    if (!Array.isArray(assignment)) {
      throw new Error('[DashboardKit] chartGroup: assignment は配列で指定してください');
    }
    if (typeof miniIndex !== 'number' || !isFinite(miniIndex) ||
        miniIndex !== Math.floor(miniIndex) ||
        miniIndex < 1 || miniIndex >= assignment.length) {
      throw new Error(
        '[DashboardKit] chartGroup: miniIndex は 1〜' + (assignment.length - 1) +
        ' の整数で指定してください（指定「' + miniIndex + '」）'
      );
    }
    var next = assignment.slice();
    next[0] = assignment[miniIndex];
    next[miniIndex] = assignment[0];
    return next;
  }

  /** dataset 定義から系列1本目の最新値（末尾側の非null値）を返す。無ければ null */
  function latestDatasetValue(ds) {
    var series = (ds && Array.isArray(ds.series)) ? ds.series : [];
    var first = series[0];
    var values = (first && Array.isArray(first.values)) ? first.values : [];
    for (var i = values.length - 1; i >= 0; i--) {
      var v = values[i];
      if (v !== null && v !== undefined) return v;
    }
    return null;
  }

  /**
   * グラフ群（Chart_Group）を生成する（タスク16.2・要件13-5〜13-7, 16-4）。
   *
   * opts:
   * - datasets: [{ id, title, labels, series, unit? }] 表示対象データの一覧
   * - mainId: 初期の Main_Chart 表示対象（省略時は datasets の1番目）
   * - miniSize: Mini スロットの Size_Variant（'mini' 既定・'medium' 可）
   * - type: グループ共有のグラフ種別（推移系・省略時 'line'）
   * - switcher: Main_Chart の Chart_Type_Switcher（省略時 false）
   * - onSwap: 入れ替え完了時に1回だけ { mainId, miniId } で通知
   * - weekendBand / dows / weekendColors / today / todayColor:
   *   全スロットのグラフへ透過する（要件11-8, 11-9・省略時は従来どおり非表示）
   *
   * グループ固有の設定（グラフ種別・Aggregation_Period）はこのインスタンスが
   * 各自保持し、グローバル状態を持たない（要件16-4）。
   */
  function createChartGroupIn(state, el, opts) {
    // --- コンテナ検証: 部品共通基盤と同方針（タスク5.1） ---
    if (!el || typeof el !== 'object' || el.nodeType !== 1) {
      throw new Error(
        '[DashboardKit] chartGroup: 第1引数にはコンテナのDOM要素（Container_Element）を指定してください'
      );
    }
    var o = (opts !== null && typeof opts === 'object') ? opts : {};

    // --- datasets 検証と内部コピー（呼び出し側のオブジェクトは変更しない） ---
    var src = Array.isArray(o.datasets) ? o.datasets : [];
    if (src.length === 0) {
      throw new Error('[DashboardKit] chartGroup: datasets を1件以上指定してください');
    }
    var datasets = [];   // 内部保持の dataset 一覧（定義順）
    var byId = {};       // dataset id → 内部 dataset
    for (var di = 0; di < src.length; di++) {
      var d = src[di];
      var id = (d && d.id !== undefined && d.id !== null) ? String(d.id) : '';
      if (!id || Object.prototype.hasOwnProperty.call(byId, id)) {
        throw new Error(
          '[DashboardKit] chartGroup: datasets[' + di + '] の id が未指定または重複しています'
        );
      }
      var ds = {
        id: id,
        title: (d.title === undefined || d.title === null) ? '' : String(d.title),
        labels: Array.isArray(d.labels) ? d.labels : [],
        series: Array.isArray(d.series) ? d.series : [],
        unit: d.unit,
        target: d.target,   // 目標線（v6・dataset ごとの目標値。省略可）
      };
      datasets.push(ds);
      byId[id] = ds;
    }

    // --- mainId / miniSize / type の解決 ---
    var mainId = (o.mainId === undefined || o.mainId === null)
      ? datasets[0].id : String(o.mainId);
    if (!Object.prototype.hasOwnProperty.call(byId, mainId)) {
      throw new Error(
        '[DashboardKit] chartGroup: mainId「' + mainId + '」は datasets に存在しません'
      );
    }
    var miniSize = (o.miniSize === undefined || o.miniSize === null) ? 'mini' : o.miniSize;
    if (miniSize !== 'mini' && miniSize !== 'medium') {
      throw new Error(
        '[DashboardKit] chartGroup: miniSize は \'mini\' / \'medium\' で指定してください' +
        '（指定「' + miniSize + '」）'
      );
    }
    // グループ固有の状態（要件16-4）: このクロージャが各自保持する
    var groupType = o.type || 'line';
    var groupPeriod = null;
    var destroyed = false;

    // --- 割り当て表: [0]=Main、以降は定義順から Main を除いた Mini ---
    var assignment = [mainId];
    for (var ai = 0; ai < datasets.length; ai++) {
      if (datasets[ai].id !== mainId) assignment.push(datasets[ai].id);
    }

    // --- DOM骨格（スロットのDOM要素・位置は固定・入れ替えはデータ割り当てのみ） ---
    var doc = el.ownerDocument;
    var root = doc.createElement('div');
    root.className = 'dk-chart-group';

    // Main スロット: タイトル＋グラフ（size 'large'）
    var mainSlot = doc.createElement('div');
    mainSlot.className = 'dk-chart-group-main';
    var mainTitle = doc.createElement('div');
    mainTitle.className = 'dk-chart-group-main-title';
    mainSlot.appendChild(mainTitle);
    var mainChartEl = doc.createElement('div');
    mainSlot.appendChild(mainChartEl);
    root.appendChild(mainSlot);

    // Mini スロット列: カード（タイトル・現在値・ミニグラフ）× (n-1)
    var minisWrap = doc.createElement('div');
    minisWrap.className = 'dk-chart-group-minis';
    root.appendChild(minisWrap);
    el.appendChild(root);

    /**
     * スロットのグラフに渡す opts を dataset から組み立てる。
     * 週末帯・今日マーカー系のオプション（weekendBand / dows / weekendColors /
     * today / todayColor）は chartGroup の opts から全スロットへ透過する
     * （未指定なら undefined のまま＝従来どおり非表示・要件11-8, 11-9）。
     */
    function chartOptsOf(ds, size, withSwitcher) {
      return {
        type: groupType,
        size: size,
        switcher: withSwitcher ? (o.switcher || false) : false,
        // Main スロットのみ（タスク23.5・要件13-8）: Chart_Type_Switcher の
        // ユーザー操作を group.setType へ委譲し、全スロットの種別を同期する。
        // group（var 宣言）はこのコールバック実行時には代入済み
        onTypeChange: withSwitcher
          ? function (t) { group.setType(t); } : undefined,
        // Main スロットのみ（タスク32.1・要件21-1〜21-4）: Main のホバー通知を
        // 受けて全 Mini を連動させる。Mini 自身のホバーはグループへ通知しない
        // （連動は Main → Mini の一方向のみ）
        onHover: withSwitcher
          ? function (dateLabel) { syncMinisHover(dateLabel); } : undefined,
        // Main スロットのみ（タスク39.1・要件26-4）: 日付クリックを透過する。
        // Main チャートのインスタンスは固定（入れ替えはデータ差し替えのみ）の
        // ため、swap 後も Main 位置のグラフに配線されたままになる
        onDateClick: withSwitcher ? o.onDateClick : undefined,
        labels: ds.labels,
        series: ds.series,
        unit: ds.unit,
        target: ds.target,   // 目標線（v6・mini では描画されない）
        // Time_Axis は全スロットへ透過する（タスク32.1・R21: Mini の labels に
        // 該当日がなくても日付位置に Crosshair を引くために必要）
        timeAxis: o.timeAxis,
        weekendBand: o.weekendBand,
        dows: o.dows,
        weekendColors: o.weekendColors,
        today: o.today,
        todayColor: o.todayColor,
      };
    }

    // --- Main スロットのグラフインスタンス（生成は1回・以後は update で再描画） ---
    mainTitle.textContent = byId[mainId].title;
    var mainChart = createChartIn(state, mainChartEl, chartOptsOf(byId[mainId], 'large', true));

    // --- Mini スロット群（EP-001 の V3Card 相当: タイトル・現在値・ミニグラフ） ---
    // クリックで入れ替え（要件13-6）。ホバーのクリック可能表示（枠線色変化＋
    // ポインターカーソル）は dk-clickable のホバー規約（タスク5.4）を共用する
    var minis = [];        // スロット index 1.. に対応（[0] は使わない）
    var cleanups = [];     // destroy 時に解除するリスナー
    for (var mi = 1; mi < assignment.length; mi++) {
      (function (slotIndex) {
        var mds = byId[assignment[slotIndex]];
        var card = doc.createElement('div');
        card.className = 'dk-chart-group-mini dk-clickable';
        // キーボード操作でも入れ替えできるようにする（アクセシビリティ）
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');

        var title = doc.createElement('div');
        title.className = 'dk-chart-group-mini-title';
        title.textContent = mds.title;
        card.appendChild(title);

        var value = doc.createElement('div');
        value.className = 'dk-chart-group-mini-value';
        card.appendChild(value);

        var chartEl = doc.createElement('div');
        card.appendChild(chartEl);
        minisWrap.appendChild(card);

        // グラフ生成はここでは行わない（下の第2パスで一括生成する）。
        // 実寸 viewBox（タスク23.1）: カードを1枚ずつ追加しながら生成すると
        // グリッド確定前の clientWidth を拾い、mini ごとに viewBox 幅が
        // ばらつくため、全カード配置後の実幅で描画する
        var slot = { card: card, title: title, value: value, chartEl: chartEl, chart: null };
        minis[slotIndex] = slot;
        refreshMiniMeta(slot, mds);

        var onClick = function () { doSwap(slotIndex); };
        var onKeyDown = function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            doSwap(slotIndex);
          }
        };
        card.addEventListener('click', onClick);
        card.addEventListener('keydown', onKeyDown);
        cleanups.push(function () {
          card.removeEventListener('click', onClick);
          card.removeEventListener('keydown', onKeyDown);
        });
      })(mi);
    }

    // --- 第2パス: 全カード配置後にグラフを一括生成する（タスク23.1） ---
    // グリッドの列幅が確定した状態の clientWidth で viewBox を決めるため、
    // どの mini も同じ実幅・同じ表示実寸フォントで描画される
    for (var mj = 1; mj < assignment.length; mj++) {
      var mslot = minis[mj];
      mslot.chart = createChartIn(
        state, mslot.chartEl, chartOptsOf(byId[assignment[mj]], miniSize, false));
    }

    /**
     * Mini_Value を非表示にする（タスク37.1・要件24-2）。
     * textContent = '' で消すと要素高さが 0 になりミニグラフが上へ詰まるため、
     * visibility:hidden で文字だけ隠す（要素はDOMに残り min-height 分の高さを
     * 占有し続ける＝グラフ描画位置は不動・要件24-3）。
     * refreshMiniMeta とホバー連動（R21・syncMinisHover）は必ずこの関数を通す。
     */
    function hideMiniValue(slot) {
      slot.value.style.visibility = 'hidden';
    }

    /** Mini_Value を表示する（タスク37.1）。値テキストを設定し visibility を戻す。 */
    function showMiniValue(slot, text) {
      slot.value.textContent = text;
      slot.value.style.visibility = '';
    }

    /** Mini カードのタイトル・現在値（系列1本目の最新値）を更新する */
    function refreshMiniMeta(slot, ds) {
      slot.title.textContent = ds.title;
      var latest = latestDatasetValue(ds);
      // 単位は formatValue が解決する（系列1本目の unit 優先・なければ dataset の unit・要件22-2, 22-3）
      var firstSeries = (ds && Array.isArray(ds.series)) ? ds.series[0] : null;
      if (latest === null) hideMiniValue(slot);
      else showMiniValue(slot, formatValue(latest, firstSeries, ds.unit));
    }

    /**
     * Main のホバー通知を受けて全 Mini を連動させる（タスク32.1・要件21-1〜21-4）。
     * - dateLabel あり: 各 Mini に Crosshair を表示し、Mini_Value をホバー日の
     *   当該データ値へ更新する（値なしの Mini は数値を非表示にする）
     * - null: 全 Mini の Crosshair を消去し、Mini_Value を最新値表示へ戻す
     * 割り当て（assignment）とスロットの chart 参照は呼び出し時点のものを
     * 使うため、入れ替え（swap）後もそのまま正しく連動する。
     */
    function syncMinisHover(dateLabel) {
      if (destroyed) return;
      for (var i = 1; i < assignment.length; i++) {
        var slot = minis[i];
        if (!slot || !slot.chart) continue;
        var ds = byId[assignment[i]];
        if (dateLabel === null || dateLabel === undefined) {
          slot.chart.clearCrosshair();
          refreshMiniMeta(slot, ds);   // 最新値表示へ戻す（要件21-4）
        } else {
          slot.chart.showCrosshairAt(dateLabel);
          // Mini_Value をホバー日の値へ更新する（要件21-2）。
          // ホバー日に値が存在しない Mini は数値を非表示にする（要件21-3）
          var idx = indexOfLabel(ds.labels, dateLabel);
          var first = Array.isArray(ds.series) ? ds.series[0] : null;
          var v = (idx !== -1 && first && Array.isArray(first.values))
            ? first.values[idx] : null;
          // 非表示/表示は hideMiniValue / showMiniValue に集約（タスク37.1・R24）
          if (v === null || v === undefined) hideMiniValue(slot);
          else showMiniValue(slot, formatValue(v, first, ds.unit));
        }
      }
    }

    /** スロットの表示を現在の割り当てで再描画する（通常の update と同じコードパス） */
    function renderSlot(slotIndex) {
      var ds = byId[assignment[slotIndex]];
      if (slotIndex === 0) {
        mainTitle.textContent = ds.title;
        mainChart.update({
          labels: ds.labels, series: ds.series, unit: ds.unit, target: ds.target,
        });
      } else {
        var slot = minis[slotIndex];
        refreshMiniMeta(slot, ds);
        slot.chart.update({
          labels: ds.labels, series: ds.series, unit: ds.unit, target: ds.target,
        });
      }
    }

    /**
     * 入れ替えの実行（要件13-6, 13-7）。割り当てを swapAssign（純関数）で交換し、
     * Main と当該 Mini の両スロットを各スロットの Size_Variant で再描画する。
     * 完了後に onSwap を1回だけ呼ぶ（コールバック例外は safeCallback で隔離）。
     */
    function doSwap(slotIndex) {
      if (destroyed) return;
      assignment = swapAssign(assignment, slotIndex);
      renderSlot(0);
      renderSlot(slotIndex);
      safeCallback(
        o.onSwap,
        { mainId: assignment[0], miniId: assignment[slotIndex] },
        'chartGroup'
      );
    }

    // --- グループAPI（design.md R13） ---
    var group = {
      /** 描画先コンテナ要素 */
      el: el,

      /** Mini クリックと同じ入れ替えを API から実行する。Main 指定時は何もしない */
      swap: function (datasetId) {
        if (destroyed) return;
        var idx = assignment.indexOf(String(datasetId));
        if (idx === -1) {
          throw new Error(
            '[DashboardKit] chartGroup: swap の dataset id「' + datasetId +
            '」は datasets に存在しません'
          );
        }
        if (idx === 0) return;   // 既に Main（入れ替え不要・onSwap も呼ばない）
        doSwap(idx);
      },

      /** グループ内の種別を一括変更する（各グラフの表示/非表示状態は維持・要件16-4） */
      setType: function (type) {
        if (destroyed) return;
        mainChart.setType(type);
        for (var i = 1; i < assignment.length; i++) {
          minis[i].chart.setType(type);
        }
        groupType = type;   // 以後の renderSlot 系にも反映（chartOptsOf 参照）
      },

      /**
       * グループ固有の Aggregation_Period を保持する（要件16-4）。
       * 集計はキットの責務外（design.md）: Host_Page が periodId を見て
       * 再集計し group.update() で渡す。ここでは状態の保持のみ行う。
       */
      setPeriod: function (periodId) {
        if (destroyed) return;
        groupPeriod = periodId;
      },

      /** 保持中の Aggregation_Period 識別子を返す（未設定は null） */
      getPeriod: function () {
        return groupPeriod;
      },

      /** dataset のデータ差し替え（期間再集計後の反映用）。表示中スロットは再描画する */
      update: function (datasetId, data) {
        if (destroyed) return;
        var id = String(datasetId);
        var ds = byId[id];
        if (!ds) {
          throw new Error(
            '[DashboardKit] chartGroup: update の dataset id「' + datasetId +
            '」は datasets に存在しません'
          );
        }
        if (data !== null && typeof data === 'object') {
          if (data.labels !== undefined) ds.labels = Array.isArray(data.labels) ? data.labels : [];
          if (data.series !== undefined) ds.series = Array.isArray(data.series) ? data.series : [];
          if (data.unit !== undefined) ds.unit = data.unit;
          if (data.target !== undefined) ds.target = data.target;   // 目標線（v6）
        }
        var idx = assignment.indexOf(id);
        if (idx !== -1) renderSlot(idx);
      },

      /** 破棄: 全スロットのグラフを destroy しリスナー解除・コンテナ内を空にする */
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        mainChart.destroy();
        for (var i = 1; i < assignment.length; i++) {
          minis[i].chart.destroy();
        }
        while (cleanups.length > 0) {
          try { cleanups.pop()(); } catch (err) {
            console.error('[DashboardKit] chartGroup のクリーンアップ中にエラーが発生しました:', err);
          }
        }
        while (el.firstChild) el.removeChild(el.firstChild);
      },
    };
    return group;
  }

  // ======================================================================
  // テーマ切替UI（Theme_Switcher・タスク10.1・要件3-1, 3-3, 3-7）
  //
  // 登録済み全テーマをドロップダウン候補として表示し、選択で applyThemeIn を
  // 呼ぶだけの薄い部品。部品共通基盤（createComponentIn・タスク5.1）の上に乗る。
  //
  // 要件3-7（Theme_Switcher の表示無効化）は「利用側HTMLがこの生成APIを
  // 呼ばない」ことで満たす: この部品はキットが自動で表示することは一切なく、
  // DK.themeSwitcher() を呼んだコンテナ内にだけ生成される。テーマ切替API
  // （DK.applyTheme）は部品の有無と無関係に常時利用できる。
  // ======================================================================

  /**
   * テーマ切替UI部品を生成する（タスク10.1・要件3-1, 3-3, 3-7）。
   *
   * - 候補: 登録済み全テーマ（listThemes・登録順）を select.dk-select の
   *   option として表示する（要件3-1）
   * - 選択状態: 現在の適用中テーマ（state.activeThemeId）を選択状態にする。
   *   テーマ切替はこの部品経由でも DK.applyTheme() 直呼び等の他経由でも、
   *   applyThemeIn が全インスタンスへ再描画通知（_onThemeChange）を出すため、
   *   この部品も再描画され選択状態が自動で追従する
   * - 適用: change で applyThemeIn を呼ぶだけ。処理は同期のため
   *   「選択から1秒以内の反映」（要件3-3）は構造的に満たす
   * - opts.label: ラベル文字の変更（省略時「テーマ」）。dk-form-label
   *   （14px・要件8-2）で表示する
   */
  function createThemeSwitcherIn(state, el, opts) {
    return createComponentIn(state, el, 'themeSwitcher', opts, function (container, o, resolved, inst) {
      var doc = container.ownerDocument;

      // ラベルとセレクトを label 要素でまとめる（ラベルクリックでセレクトへフォーカス）
      var root = doc.createElement('label');
      root.className = 'dk-theme-switcher';

      var labelText = doc.createElement('span');
      labelText.className = 'dk-form-label';
      labelText.textContent = (o.label === null || o.label === undefined || o.label === '')
        ? 'テーマ' : String(o.label);
      root.appendChild(labelText);

      var select = doc.createElement('select');
      select.className = 'dk-select';

      // 登録済み全テーマを登録順で候補にする（要件3-1）
      var themes = listThemes(state);
      for (var i = 0; i < themes.length; i++) {
        var option = doc.createElement('option');
        option.value = themes[i].id;
        option.textContent = themes[i].label;
        // 現在の適用中テーマを選択状態にする
        if (themes[i].id === state.activeThemeId) option.selected = true;
        select.appendChild(option);
      }

      // 選択でテーマ適用（要件3-3）。applyThemeIn の再描画通知でこの部品自身も
      // 再描画されるため、値の読み取りはリスナー冒頭で済ませる
      var handler = function () {
        applyThemeIn(state, select.value, doc);
      };
      select.addEventListener('change', handler);
      inst.addCleanup(function () { select.removeEventListener('change', handler); });

      root.appendChild(select);
      container.appendChild(root);
    });
  }

  // ======================================================================
  // パレットウインドウ（Palette_Panel・タスク41.1・要件29-1〜29-6）
  //
  // グラフ・部品のデザイン（色）をその場で調整する編集パネル。
  // 編集は「複製編集方式」: 元テーマの登録内容は変更せず、表示中テーマの
  // 解決済み定義を複製 → 変更反映 → 「{元id}-edited」として登録・適用する。
  // ======================================================================

  /**
   * Palette_Panel の色編集対象（v7改: UIパレットの色項目18個すべて・日本語名）。
   * shadow / radius / fontFamily / headerLine / cardBorder は色単体でないため
   * パネルの編集対象外（Theme_CSV では入出力できる）
   */
  var PALETTE_PANEL_UI_ITEMS = [
    ['bgPage', 'ページ背景'], ['bgCard', 'カード背景'],
    ['bgHeader', 'ヘッダー背景'], ['bgToolbar', 'ツールバー背景'],
    ['bgTableHeader', '表ヘッダー背景'], ['textPrimary', '見出し文字'],
    ['textBody', '本文文字'], ['textSub', '補足文字'],
    ['textOnHeader', 'ヘッダー上の文字'], ['border', '境界線'],
    ['accent', '差し色'], ['alertDanger', '警告（赤系）'],
    ['alertWarn', '注意（黄系）'], ['alertOk', '正常（緑系）'],
    ['btnBg', 'ボタン背景'], ['btnText', 'ボタン文字'],
    ['inputBg', '入力欄背景'], ['inputBorder', '入力欄枠線'],
  ];

  // ホバーハイライト（v7）: パレット行にカーソルを乗せている間、該当のCSS変数を
  // この色に差し替えて「画面のどこに効いているか」を点灯表示する
  var PALETTE_PANEL_HIGHLIGHT = '#ff3b8d';

  /** input[type=color] は6桁hexのみ受け付けるため、それ以外は黒に丸める */
  function toColorInputValue(v) {
    return (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v))
      ? v.toLowerCase() : '#000000';
  }

  /** '#rrggbb' → 'rgba(r,g,b,.12)'（系列色変更時の Area_Fill 追従用） */
  function hexToFill(hex) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',.12)';
  }

  /**
   * Theme_CSV の meta,id / meta,label をファイル名で書き換える（v9・ユーザー指示
   * 「CSVを読み込んだ時はCSVの名前で新規にしてほしい」）。
   * 既存テーマ（CSV内の元id）を上書きせず、ファイル名の新テーマとして登録できる。
   * 戻り値: { csv: 書き換え後CSV, id: 新テーマid }
   */
  function renameThemeCsv(csvText, fileName) {
    var base = String(fileName === null || fileName === undefined ? '' : fileName)
      .replace(/\.[^.]*$/, '')          // 拡張子を外す
      .replace(/^dk-theme-/, '')        // 書き出し時の接頭辞は外す（往復で増殖させない）
      .replace(/[",\r\n]/g, ' ')        // CSVを壊す文字は空白へ
      .trim();
    if (!base) base = 'imported-theme';
    var csv = String(csvText).split(/\r?\n/).map(function (line) {
      if (line.indexOf('meta,id,') === 0) return 'meta,id,' + base;
      if (line.indexOf('meta,label,') === 0) return 'meta,label,' + base;
      return line;
    }).join('\n');
    return { csv: csv, id: base };
  }

  function createPalettePanelIn(state, el, opts) {
    // ホバーハイライトの復元関数（パネル全体で1つ・再描画をまたいで保持する）
    var pendingRestore = null;
    var panelInst = null;

    /**
     * 解決済みパレットを一時的にハイライト色へ差し替えて全部品を再描画する
     * （v7・グラフのSVG線色やアラートバッジ等のインライン色も点灯させるため）。
     * mutate で state.resolved を書き換え、restore で元に戻す。
     * パネル自身は再描画しない（ホバー中の行DOMを壊さない＝ループ防止）
     */
    function rerenderOthers(state2) {
      state2.instances.forEach(function (other) {
        if (other === panelInst) return;
        if (other && typeof other._onThemeChange === 'function') {
          try { other._onThemeChange(); } catch (err) {
            console.error('[DashboardKit] palettePanel のハイライト再描画中にエラー:', err);
          }
        }
      });
    }

    return createComponentIn(state, el, 'palettePanel', opts, function (container, o, resolved, inst) {
      var doc = container.ownerDocument;
      panelInst = inst;
      // 再描画をまたいでハイライトが残らないよう、描画のたびに必ず復元する
      if (pendingRestore) { pendingRestore(); pendingRestore = null; }
      var root = doc.createElement('div');
      root.className = 'dk-palette-panel';

      var title = doc.createElement('div');
      title.className = 'dk-palette-panel-title';
      title.textContent = (o.title === null || o.title === undefined || o.title === '')
        ? 'デザイン調整' : String(o.title);
      root.appendChild(title);

      // --- テーマ切替 select（要件29-2・Theme_Switcher と同じ挙動） ---
      var select = doc.createElement('select');
      select.className = 'dk-select';
      var themes = listThemes(state);
      for (var ti = 0; ti < themes.length; ti++) {
        var op = doc.createElement('option');
        op.value = themes[ti].id;
        op.textContent = themes[ti].label;
        if (themes[ti].id === state.activeThemeId) op.selected = true;
        select.appendChild(op);
      }
      var onSelectTheme = function () { applyThemeIn(state, select.value, doc); };
      select.addEventListener('change', onSelectTheme);
      inst.addCleanup(function () { select.removeEventListener('change', onSelectTheme); });
      root.appendChild(select);

      // エラー表示（CSV読み込み失敗等・要件29-5）: パネル内に欠落項目名を出す
      var errEl = doc.createElement('div');
      errEl.className = 'dk-palette-panel-error';
      errEl.hidden = true;
      function showPanelError(message) {
        errEl.textContent = message;
        errEl.hidden = false;
      }

      // --- 複製編集（要件29-3）: 元テーマの登録内容は変更しない ---
      function applyEdit(mutate) {
        var cur = getThemeIn(state);
        if (!cur) return;
        var baseId = cur.id.replace(/-edited$/, '');
        var baseLabel = cur.label.replace(/（編集中）$/, '');
        // getThemeIn は毎回新しいコピーを返す＝そのまま編集して安全。
        // chart は解決済み（独立化）なので、UI色の編集でグラフ色は変わらない
        var def = {
          id: baseId + '-edited',
          label: baseLabel + '（編集中）',
          ui: cur.ui,
          chart: cur.chart,
        };
        mutate(def);
        registerThemeIn(state, def);   // 同一 -edited は上書き（要件29-3）
        applyThemeIn(state, def.id, doc);
      }

      function clearHighlight() {
        if (pendingRestore) { pendingRestore(); pendingRestore = null; }
      }

      /**
       * 色編集の1行（項目名ラベル＋色番号hex入力＋ input[type=color]・要件29-1）。
       * - ホバー: 適用箇所をハイライト色で点灯（v7）
       * - ピッカーのドラッグ中: リアルタイムで画面へ反映（v10・rAFで間引き）
       * - 確定（change / hex欄のEnter・blur）: 複製編集としてテーマ登録・適用
       * setLive(v) は resolved を直接差し替えて他部品を再描画するプレビュー関数
       */
      function colorRow(labelText, value, onChange, cssVar, setLive) {
        var row = doc.createElement('label');
        row.className = 'dk-palette-panel-row';
        var span = doc.createElement('span');
        span.textContent = labelText;
        row.appendChild(span);
        var hex = doc.createElement('input');
        hex.type = 'text';
        hex.className = 'dk-palette-panel-hex';
        hex.value = toColorInputValue(value);
        hex.setAttribute('aria-label', labelText + ' の色番号');
        row.appendChild(hex);
        var input = doc.createElement('input');
        input.type = 'color';
        input.value = toColorInputValue(value);
        row.appendChild(input);

        // ライブプレビュー（rAFで間引き・全グラフ再描画をドラッグ毎に走らせない）
        var win = doc.defaultView;
        var rafPending = false;
        var lastLive = null;
        function livePreview(v) {
          if (typeof setLive !== 'function') return;
          lastLive = v;
          if (rafPending) return;
          rafPending = true;
          var raf = (win && win.requestAnimationFrame)
            ? win.requestAnimationFrame.bind(win)
            : function (fn) { setTimeout(fn, 16); };
          raf(function () {
            rafPending = false;
            setLive(lastLive);
            if (isNonEmptyString(cssVar)) {
              doc.documentElement.style.setProperty(cssVar, lastLive);
            }
            rerenderOthers(state);
          });
        }
        /** hex文字列を正規化（#省略・3桁 → #rrggbb）。不正は null */
        function normalizeHex(s) {
          var t = String(s || '').trim().replace(/^#?/, '#');
          if (/^#[0-9a-fA-F]{3}$/.test(t)) {
            t = '#' + t[1] + t[1] + t[2] + t[2] + t[3] + t[3];
          }
          return /^#[0-9a-fA-F]{6}$/.test(t) ? t.toLowerCase() : null;
        }
        function commitHex() {
          var v = normalizeHex(hex.value);
          if (v === null) { hex.value = input.value; return; }   // 不正は元へ戻す
          clearHighlight();
          onChange(v);
        }

        row.addEventListener('mouseenter', function () {
          clearHighlight();
          var restores = [];
          if (isNonEmptyString(cssVar)) {
            var rootStyle = doc.documentElement.style;
            var prev = rootStyle.getPropertyValue(cssVar);
            rootStyle.setProperty(cssVar, PALETTE_PANEL_HIGHLIGHT);
            restores.push(function () { rootStyle.setProperty(cssVar, prev); });
          }
          if (typeof setLive === 'function') {
            var undo = setLive(PALETTE_PANEL_HIGHLIGHT);   // undo を返す
            if (typeof undo === 'function') restores.push(undo);
            rerenderOthers(state);
          }
          pendingRestore = function () {
            for (var ri = 0; ri < restores.length; ri++) restores[ri]();
            if (typeof setLive === 'function') rerenderOthers(state);
          };
        });
        row.addEventListener('mouseleave', clearHighlight);
        // ドラッグ中のリアルタイム反映（v10）: ハイライトを解いてから流す
        input.addEventListener('input', function () {
          if (pendingRestore) { pendingRestore = null; }   // 点灯は破棄（上書き）
          hex.value = input.value;
          livePreview(input.value);
        });
        // 確定: 複製編集としてテーマ登録・適用（パネルも再描画される）
        input.addEventListener('change', function () {
          clearHighlight();
          onChange(input.value);
        });
        hex.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); commitHex(); }
        });
        hex.addEventListener('blur', function () {
          var v = normalizeHex(hex.value);
          if (v !== null && v !== input.value) commitHex();
          else hex.value = input.value;   // 変更なし・不正はピッカーの値へ戻す
        });
        return row;
      }

      function sectionLabel(text) {
        var s = doc.createElement('div');
        s.className = 'dk-palette-panel-section';
        s.textContent = text;
        return s;
      }

      // --- UI_Palette の色項目18個（v7改・要件29-1） ---
      root.appendChild(sectionLabel('画面の色（行にカーソルで該当箇所を点灯）'));
      PALETTE_PANEL_UI_ITEMS.forEach(function (item) {
        var key = item[0];
        root.appendChild(colorRow(item[1], resolved.ui[key], function (v) {
          applyEdit(function (def) { def.ui[key] = v; });
        }, cssVarName(key), function (v) {
          // resolved を直接差し替える（点灯とライブプレビューの共用・v10）。
          // インライン色（アラートバッジ等）にも効く
          var ui = state.resolved.ui;
          var prev = ui[key];
          if (prev === v) return null;
          ui[key] = v;
          return function () { ui[key] = prev; };
        }));
      });

      // --- グラフ系列6色（要件29-1）: fills も透明度12%版で追従させる ---
      root.appendChild(sectionLabel('グラフ系列色（行にカーソルで該当系列を点灯）'));
      resolved.chart.colors.forEach(function (c, i) {
        root.appendChild(colorRow('系列' + (i + 1), c, function (v) {
          applyEdit(function (def) {
            def.chart.colors[i] = v;
            if (Array.isArray(def.chart.fills) && def.chart.fills.length > i) {
              def.chart.fills[i] = hexToFill(v);
            }
          });
        }, '--dk-chart-' + (i + 1), function (v) {
          // グラフのSVGはインライン色のため、系列色と塗りを差し替えて再描画する
          // （点灯とライブプレビューの共用・v10）
          var chart = state.resolved.chart;
          var prevC = chart.colors[i];
          if (prevC === v) return null;
          var hasFill = Array.isArray(chart.fills) && chart.fills.length > i;
          var prevF = hasFill ? chart.fills[i] : null;
          chart.colors[i] = v;
          if (hasFill) chart.fills[i] = hexToFill(v);
          return function () {
            chart.colors[i] = prevC;
            if (hasFill) chart.fills[i] = prevF;
          };
        }));
      });

      // --- Theme_CSV 入出力（要件29-5） ---
      var btns = doc.createElement('div');
      btns.className = 'dk-palette-panel-btns';
      var btnDl = doc.createElement('button');
      btnDl.className = 'dk-btn';
      btnDl.type = 'button';
      btnDl.textContent = 'CSV保存';
      btnDl.addEventListener('click', function () {
        try {
          var csv = exportThemeCsvIn(state, state.activeThemeId);
          var win = doc.defaultView;
          var blob = new win.Blob([csv], { type: 'text/csv;charset=utf-8' });
          var a = doc.createElement('a');
          a.href = win.URL.createObjectURL(blob);
          a.download = 'dk-theme-' + state.activeThemeId + '.csv';
          doc.body.appendChild(a);
          a.click();
          doc.body.removeChild(a);
          win.URL.revokeObjectURL(a.href);
          errEl.hidden = true;
        } catch (err) {
          showPanelError('CSVの書き出しに失敗しました: ' + (err && err.message ? err.message : err));
        }
      });
      btns.appendChild(btnDl);

      var btnUp = doc.createElement('button');
      btnUp.className = 'dk-btn';
      btnUp.type = 'button';
      btnUp.textContent = 'CSV読み込み';
      var fileInput = doc.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = '.csv,text/csv';
      fileInput.style.display = 'none';
      btnUp.addEventListener('click', function () { fileInput.click(); });
      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (!file) return;
        var win = doc.defaultView;
        var reader = new win.FileReader();
        reader.onerror = function () {
          showPanelError('ファイルを読み込めませんでした: ' + file.name);
        };
        reader.onload = function () {
          try {
            // v9: CSVファイル名を id/label にした新テーマとして登録する
            // （CSV内の元idのテーマを上書きしない）。検証は registerTheme と同一
            var renamed = renameThemeCsv(String(reader.result), file.name);
            importThemeCsvIn(state, renamed.csv);
            applyThemeIn(state, renamed.id, doc);
            errEl.hidden = true;
          } catch (err) {
            // 欠落項目名を含むエラーをパネル内に表示し、表示中テーマは維持する
            showPanelError('CSVの読み込みに失敗しました: ' +
              (err && err.message ? err.message : err));
          }
        };
        reader.readAsText(file);
      });
      btns.appendChild(btnUp);
      btns.appendChild(fileInput);
      root.appendChild(btns);

      // 保存方法の注記（v12・ユーザー指摘「いじっても保存されない」）:
      // 編集は複製テーマとして即時適用されるが、ページ再読み込みで消える
      // （localStorage 不使用の設計）。残す手段を明示する
      var persistNote = doc.createElement('div');
      persistNote.className = 'dk-palette-panel-note';
      persistNote.textContent =
        '※色の変更はこの画面を開いている間だけ有効です（再読み込みで元に戻ります）。' +
        '残すには「CSV保存」でファイルに書き出し、次回「CSV読み込み」で戻してください。' +
        'ページの標準テーマにする方法はガイド（DASHBOARD-KIT-GUIDE.md 3.6）参照。';
      root.appendChild(persistNote);
      root.appendChild(errEl);

      container.appendChild(root);
    });
  }

  // ======================================================================
  // 期間集計切替UI（Aggregation_Period・タスク19.1・要件16-1〜16-5）
  //
  // Chart_Type_Switcher と同一のセグメントタブ形式（segmented() 共用・要件16-1）。
  // 集計はキットの責務外（design.md R16）: 選択時に onSelect で期間識別子を
  // 1回通知するだけで、Host_Page が再集計したデータを inst.update() /
  // group.update() で渡すと再描画される（要件16-2, 16-3）。
  // 選択状態はこのインスタンスがクロージャで各自保持し、グローバル状態を
  // 持たない（要件16-4, 16-5）。テーマ切替の再描画でも選択は維持される。
  // ======================================================================

  /** 既定の Aggregation_Period 3種（design.md R16・要件16-1） */
  var DK_DEFAULT_PERIODS = [
    { id: '1m', label: '1ヶ月' },
    { id: '6m', label: '半年' },
    { id: '1y', label: '1年' },
  ];

  /**
   * 期間集計切替UI部品を生成する（タスク19.1）。
   *
   * opts:
   * - periods:  [{id, label}]（省略時は既定の 1m/6m/1y の3種）
   * - active:   初期選択の期間id（periods に無ければ先頭を選択）
   * - onSelect: 選択時コールバック（期間識別子を1回渡す・要件16-2）。
   *             利用側の例外は safeCallback で隔離する
   */
  function createPeriodSwitcherIn(state, el, opts) {
    // --- 部品内部状態（クロージャ保持・テーマ切替再描画でも選択維持・要件16-4, 16-5） ---
    var activePeriod = null;
    var stateInitialized = false;

    return createComponentIn(state, el, 'periodSwitcher', opts, function (container, o, resolved, inst) {
      var doc = container.ownerDocument;
      var periods = (Array.isArray(o.periods) && o.periods.length > 0)
        ? o.periods : DK_DEFAULT_PERIODS;

      // --- 初回のみ opts から初期選択を決める（以降はクロージャの値が正） ---
      if (!stateInitialized) {
        stateInitialized = true;
        // active が periods に存在すればそれ、なければ先頭（選択中は常に1つ）
        activePeriod = periods[0].id;
        for (var pi = 0; pi < periods.length; pi++) {
          if (periods[pi].id === o.active) { activePeriod = o.active; break; }
        }
      }

      // --- セグメントタブ（実装は segmented() に集約・EP-001 規約の dk-segmented 系） ---
      var seg = segmented(doc, inst, {
        items: periods,
        active: activePeriod,
        onSelect: function (periodId) {
          activePeriod = periodId;
          // 集計はキットの責務外: 期間識別子の通知のみ（要件16-2, 16-3）
          safeCallback(o.onSelect, periodId, 'periodSwitcher');
        },
      });
      container.appendChild(seg.el);
    });
  }

  // ======================================================================
  // 同梱テーマ3種（タスク4.5・要件3-2）
  //
  // 同梱テーマ5種を宣言的データとして1箇所にまとめる
  // （テーマ定義のJSファイル記述形式の実例・要件3-5）。
  // 登録順（要件14-4）: seiryoku・pastel・corporate（TKKダッシュボード由来）・
  // dark・newspaper（GymDashboard 由来・タスク17）。
  // 色定義の正本: .kiro/steering/tkk-palette-guide.md（パレットA/B/C）。
  // ガイドに直接ない項目（bgToolbar 等）は正本 TKK/TKK様検討/260808_ep001.html の
  // 各 body.palette-A/B/C の CSS変数から補完した。
  //
  // コントラスト調整の記録（要件8-6・4.5:1未達だった箇所のみ明度を調整）:
  // - pastel.btnBg: 正本Bのソフトブルー #4a7dc4 は白文字とのコントラスト比が
  //   約4.2:1で4.5:1未満のため、同系色のまま明度を下げて #3f6eb0 に調整
  // - corporate.bgPage: 正本Cの青罫紙地 #00479D は textPrimary #1a365d（暗×暗）と
  //   構造的に4.5:1を満たせない（正本は地面上の文字を白へ切替える二重テキスト構造
  //   だが、本キットのUIパレットは単一テキスト色）。正本Cの行ラベル色 #edf2f7 へ
  //   調整し、コーポレート青の性格は bgHeader / bgTableHeader / btnText で保持する
  // ======================================================================
  var BUILTIN_THEMES = [
    {
      // パレットA: 青緑モノトーン（彩度高め・白ベース・影控えめ・角R小さめ）
      id: 'seiryoku',
      label: '青緑モノトーン',
      ui: {
        bgPage: '#fafcff',
        bgCard: '#ffffff',
        bgHeader: '#ffffff',
        bgToolbar: '#ffffff',                       // 正本 body.palette-A --bg-toolbar
        bgTableHeader: '#eef2f8',
        textPrimary: '#1a365d',
        textBody: '#334155',
        textSub: '#64748b',                         // A案は text-slate 系の上書きなし（Tailwind slate-500）
        textOnHeader: '#1a365d',
        border: '#e4eaf2',
        shadow: '0 2px 12px rgba(0,71,157,.05)',    // 正本 --card-shadow
        radius: '6px',                              // 正本Aの .rounded-lg = 6px
        accent: '#0d9488',                          // 差し色ティール
        alertDanger: '#dc2626',                     // PAL_A_MAP 乖離
        alertWarn: '#f59e0b',                       // PAL_A_MAP 注意
        alertOk: '#10b981',                         // PAL_A_MAP 傾向
        btnBg: '#1d4ed8',                           // A案セグメント: ブライト深青
        btnText: '#ffffff',
        inputBg: '#ffffff',
        inputBorder: '#e4eaf2',                     // 入力欄境界は --border-light に合わせる
        // EP-001 忠実化（タスク40.1・要件27-1, 27-2）: ヘッダー下端の濃青ライン＋
        // カードの薄枠線（EP-001 実物のカード面の締まりを再現）
        headerLine: '4px solid #00479D',
        cardBorder: '1px solid #eef2f8',
      },
      // 独立モード（v6忠実化・EP-001 PAL_A_MAP の実値）:
      // A案は「深いネイビー〜シアンの家族＋実績エメラルド」で統一する。
      // リッチ深青 #1e40af・ビビッドシアン #06b6d4・エメラルド #10b981・
      // ロイヤル青 #2563eb・ブライトティール #14b8a6・前年グレー #94a3b8
      chart: {
        colors: ['#1e40af', '#06b6d4', '#10b981', '#2563eb', '#14b8a6', '#94a3b8'],
        dashes: ['solid'],
        fills: [
          'rgba(30,64,175,.12)', 'rgba(6,182,212,.12)', 'rgba(16,185,129,.12)',
          'rgba(37,99,235,.12)', 'rgba(20,184,166,.12)', 'rgba(148,163,184,.12)',
        ],
        markers: ['circle', 'diamond', 'triangle', 'square', 'triangleDown'],
      },
    },
    {
      // パレットB: パステルライト（淡い青塗りヘッダー・影なし・角R大きめ）
      id: 'pastel',
      label: 'パステルライト',
      ui: {
        bgPage: '#f2f6fb',
        bgCard: '#ffffff',
        bgHeader: '#dbe6f2',
        bgToolbar: '#ffffff',                       // 正本 body.palette-B --bg-toolbar
        bgTableHeader: '#c8d9ee',
        textPrimary: '#1a365d',
        textBody: '#334155',
        textSub: '#6b7a95',                         // B案 text-slate-500 の淡青寄せ
        textOnHeader: '#1a365d',
        border: '#d6e0ec',
        shadow: 'none',                             // B案はカード影なし
        radius: '24px',                             // 正本Bの .rounded-lg = 24px
        accent: '#d97706',                          // 差し色琥珀
        // v6忠実化（EP-001 PAL_B_MAP アラート専用トークンの実値）:
        // コーラル（rose-300）・アンバー（amber-300）・ミント（green-300）の
        // 淡いパステル。バッジ文字色は pickBadgeTextColor が濃灰を自動選択する
        alertDanger: '#fca5a5',
        alertWarn: '#fcd34d',
        alertOk: '#86efac',
        // コントラスト調整: 正本 #4a7dc4 は白文字と約4.2:1 → 明度を下げ #3f6eb0（約5.2:1）
        btnBg: '#3f6eb0',
        btnText: '#ffffff',
        inputBg: '#ffffff',
        inputBorder: '#d6e0ec',
        // v6忠実化: B案ヘッダーの下端線（1px #c8d9ee）とカードの淡青枠線 #e6eef7
        headerLine: '1px solid #c8d9ee',
        cardBorder: '1px solid #e6eef7',
      },
      // 独立モード（v6忠実化・EP-001 PAL_B_MAP の実値）:
      // 「ソフト青主軸＋パステル副系列・実績はパステルローズ差し色」。
      // ソフトブルー #4a7dc4・パステルバイオレット #a78bfa・パステルローズ #e8a3b8・
      // パステルライラック #c8b5e0・パステルピンク #d4a3c5・パステルピーチ #f0c19a。
      // 旧タスク25.2 のコントラスト3:1調整色は正本再現を優先して廃止
      // （ユーザー指示 2026-07-14「EP-001を徹底的に再現・円グラフもその色調に」）
      chart: {
        colors: ['#4a7dc4', '#a78bfa', '#e8a3b8', '#c8b5e0', '#d4a3c5', '#f0c19a'],
        dashes: ['solid'],
        fills: [
          'rgba(74,125,196,.12)', 'rgba(167,139,250,.12)', 'rgba(232,163,184,.12)',
          'rgba(200,181,224,.12)', 'rgba(212,163,197,.12)', 'rgba(240,193,154,.12)',
        ],
        markers: ['circle', 'diamond', 'triangle', 'square', 'triangleDown'],
      },
    },
    {
      // パレットC: コーポレート青×緑（濃紺ヘッダー・白カード＋強め影・差し色深緑）
      id: 'corporate',
      label: 'コーポレート青×緑',
      ui: {
        // コントラスト調整: 正本Cの青罫紙地 #00479D → 行ラベル色 #edf2f7（冒頭コメント参照）
        bgPage: '#edf2f7',
        bgCard: '#ffffff',
        bgHeader: '#00479D',                        // コーポレート青
        bgToolbar: '#ffffff',                       // 正本 body.palette-C --bg-toolbar
        bgTableHeader: '#00479D',
        textPrimary: '#1a365d',
        textBody: '#334155',
        textSub: '#475569',                         // C案 text-slate-500 の濃いめグレー
        textOnHeader: '#ffffff',
        border: '#e2e8f0',
        shadow: '0 8px 28px rgba(0,71,157,.09)',    // 正本 --card-shadow
        radius: '14px',                             // 正本Cの .rounded-lg = 14px
        accent: '#059669',                          // 差し色深緑
        alertDanger: '#ef4444',                     // PAL_C_MAP 乖離
        alertWarn: '#fbbf24',                       // PAL_C_MAP 注意
        alertOk: '#10b981',                         // PAL_C_MAP 傾向
        btnBg: '#ffffff',                           // C案: アクティブは白ボタン＋コーポレート青文字
        btnText: '#00479D',
        inputBg: '#ffffff',
        inputBorder: '#e2e8f0',
      },
      // 継承モード: accent #059669 からの導出を既定動作の実例とする（chart 省略で inherit）
      chart: 'inherit',
    },
    {
      // dark: ダークグリーン系（タスク17.1・要件14-1）。
      // 色の正本: GymDashboard/gym-clean.html の :root。
      // コントラスト調整の記録（要件8-6・全「テキスト×背景」4.5:1 以上を実測検証済み）:
      // - alertDanger: gym-clean に赤系がないため、系統のくすみ赤 #e06c5f を採用
      //   （bgToolbar #131c16 上のエラーテキストで 5.38:1・4.5:1 以上）
      // - btnText: 白文字は btnBg #3fbf5f と 2.38:1 で未達のため、
      //   最暗背景色 #0d1410 を採用（7.85:1）。gym-clean の .btn-g:hover と同じ構図
      id: 'dark',
      label: 'ダークグリーン',
      ui: {
        bgPage: '#0d1410',                          // --bg
        bgCard: '#131c16',                          // --bg-card
        bgHeader: '#131c16',                        // --bg-card（topbar の地）
        bgToolbar: '#131c16',                       // 同上
        bgTableHeader: '#16321f',                   // --green-dark（table.tbl th の地）
        textPrimary: '#dfe9e2',                     // --text
        textBody: '#dfe9e2',                        // --text
        textSub: '#8aa394',                         // --text-dim（暗背景でも 6.43:1）
        textOnHeader: '#dfe9e2',                    // --text
        border: '#24372a',                          // --border
        shadow: 'none',                             // gym-clean は境界線のみで影なし
        radius: '10px',                             // gym-clean の .card = 10px
        accent: '#3fbf5f',                          // --green（主色）
        alertDanger: '#e06c5f',                     // 系統のくすみ赤（冒頭コメント参照）
        alertWarn: '#e0a93f',                       // --accent（琥珀）
        alertOk: '#3fbf5f',                         // --good
        btnBg: '#3fbf5f',                           // 主色（.btn-g:hover の塗り）
        btnText: '#0d1410',                         // 最暗背景色（冒頭コメント参照）
        inputBg: '#1a261d',                         // --bg-bar（.form-control の地）
        inputBorder: '#24372a',                     // --border
      },
      // 独立モード（design.md R14）: 継承導出のクランプ帯域（L 40〜50%）は暗背景では
      // 沈むため、主色 #3fbf5f・琥珀 #e0a93f・青 #3f8fbf（--ok）を軸に明示定義する。
      // 全6色とも bgCard #131c16 とのコントラスト比 3:1 以上を実測検証済み
      // （最小は #3f8fbf の 4.89:1）。4色目以降は gym-clean 系統のくすみトーンで補完:
      // #c9762f（--warn・5.07:1）・#b48fd9（薄紫・6.53:1）・#8aa394（--text-dim・6.43:1）
      chart: {
        colors: ['#3fbf5f', '#e0a93f', '#3f8fbf', '#c9762f', '#b48fd9', '#8aa394'],
        dashes: ['solid'],
        fills: [
          'rgba(63,191,95,.12)', 'rgba(224,169,63,.12)', 'rgba(63,143,191,.12)',
          'rgba(201,118,47,.12)', 'rgba(180,143,217,.12)', 'rgba(138,163,148,.12)',
        ],
        markers: ['circle', 'diamond', 'triangle', 'square', 'triangleDown'],
      },
    },
    {
      // newspaper: 墨と古紙のモノトーン系（タスク17.2・要件14-2, 14-3）。
      // 色の正本: GymDashboard/gym-news.html の :root（外報電抄テイスト）。
      // fontFamily は UI_Palette の任意項目（このテーマだけ明朝体スタックを指定・
      // 他テーマは無指定＝既定 sans のまま・登録検証の必須項目ではない）
      id: 'newspaper',
      label: '新聞紙',
      ui: {
        bgPage: '#f5f0e8',                          // --bg（古紙）
        bgCard: '#fbf8f1',                          // --bg-card（紙面）
        bgHeader: '#f5f0e8',                        // 題字帯（.topbar）は古紙の地
        bgToolbar: '#fbf8f1',                       // 紙面と同じ地（古紙トーンの統一）
        bgTableHeader: '#efe7d7',                   // --bg-bar（罫線系の淡色・墨文字で14.16:1）
        textPrimary: '#1a1a1a',                     // --text（墨）
        textBody: '#1a1a1a',                        // --text（墨）
        textSub: '#6b5b4b',                         // --text-dim（仮名色・古紙上でも 5.74:1）
        textOnHeader: '#1a1a1a',                    // 題字は墨文字
        border: '#c8b89a',                          // --border（罫線）
        shadow: 'none',                             // gym-news はカード影なし
        radius: '4px',                              // gym-news の袖ボタン・入力・数値箱 = 4px
        accent: '#8b0000',                          // 主アクセント＝臙脂
        alertDanger: '#8b0000',                     // 臙脂（紙面上で 9.44:1）
        alertWarn: '#92400e',                       // --warn（焦茶・6.68:1）
        alertOk: '#5b6b2b',                         // --good（若竹・5.53:1）
        btnBg: '#8b0000',                           // 臙脂＋白文字（10.01:1）
        btnText: '#ffffff',
        inputBg: '#ffffff',                         // gym-news .form-control = #fff
        inputBorder: '#c8b89a',                     // --border
        // 明朝体スタック（要件14-3）: --dk-font-family として書き出され全部品が参照する
        fontFamily: "'Noto Serif JP','Yu Mincho','游明朝',serif",
      },
      // 独立モード（design.md R14）: 臙脂 #8b0000 を軸に墨/セピア系で明示定義する。
      // 全6色とも bgCard #fbf8f1 とのコントラスト比 3:1 以上を実測検証済み
      // （最小は #5b6b2b の 5.53:1）。墨 #1a1a1a・仮名色 #6b5b4b・藍 #1d4e89（--ok）・
      // 焦茶 #92400e（--warn）・若竹 #5b6b2b（--good）で新聞紙の彩度を抑える
      chart: {
        colors: ['#8b0000', '#1a1a1a', '#6b5b4b', '#1d4e89', '#92400e', '#5b6b2b'],
        dashes: ['solid'],
        fills: [
          'rgba(139,0,0,.12)', 'rgba(26,26,26,.12)', 'rgba(107,91,75,.12)',
          'rgba(29,78,137,.12)', 'rgba(146,64,14,.12)', 'rgba(91,107,43,.12)',
        ],
        markers: ['circle', 'diamond', 'triangle', 'square', 'triangleDown'],
      },
    },
  ];

  // ======================================================================
  // テーマCSV入出力と getTheme（タスク24.1・要件18-3〜18-6）
  //
  // Theme_CSV: ヘッダー行 `section,key,value` の3列CSV
  // （design.md「テーマCSV入出力（R18）」準拠）。
  // themeToCsv / csvToTheme は純関数として定義し、Node で直接テストできる。
  // ======================================================================

  /**
   * CSVの1フィールドをエスケープする純関数。
   * カンマ・引用符・改行を含む値は `"..."` で包み、値中の `"` は `""` にする。
   */
  function csvEscape(value) {
    var s = String(value);
    if (/[",\n\r]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  /**
   * 引用符エスケープ対応の軽量CSVパース（純関数）。
   * テキストを1文字ずつ走査し、行ごとのフィールド配列の配列を返す。
   * `"..."` 内のカンマ・改行はフィールドの一部、`""` は `"` 1文字として扱う。
   * 改行コードは \n / \r\n の両方を受け付ける。
   */
  function parseCsvRows(text) {
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var s = String(text);
    var i = 0;
    while (i < s.length) {
      var ch = s.charAt(i);
      if (inQuotes) {
        if (ch === '"') {
          if (s.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"') { inQuotes = true; i++; continue; }
      if (ch === ',') { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    // 最終行（末尾改行なし）の取りこぼしを防ぐ
    if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
    return rows;
  }

  /**
   * 配列値（カンマ結合済み文字列）を要素配列へ戻す純関数。
   * fills の `rgba(139,0,0,.12)` のように括弧内へカンマを含む要素があるため、
   * 括弧の深さ0のカンマだけを区切りとして扱う（往復同一性の要・要件18-6）。
   */
  function splitCsvArrayValue(value) {
    var out = [];
    var buf = '';
    var depth = 0;
    var s = String(value);
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { out.push(buf); buf = ''; continue; }
      buf += ch;
    }
    out.push(buf);
    return out;
  }

  /**
   * テーマ定義 → Theme_CSV 文字列（純関数・要件18-3）。
   * 入力はまず validateTheme で正規化し（不正定義は欠落項目名を含むエラー）、
   * 正規化結果を section,key,value の3列で書き出す。
   * - meta: id・label
   * - ui: UIパレット全項目＋（定義がある場合のみ）fontFamily
   * - chart: 継承モードは `chart,mode,inherit` の1行、独立モードは
   *   colors/dashes/fills/markers の4行（配列はカンマ結合して引用符で包む）
   */
  function themeToCsv(themeDef) {
    var t = validateTheme(themeDef);
    var lines = ['section,key,value'];
    lines.push('meta,id,' + csvEscape(t.id));
    lines.push('meta,label,' + csvEscape(t.label));
    for (var i = 0; i < UI_PALETTE_KEYS.length; i++) {
      var key = UI_PALETTE_KEYS[i];
      lines.push('ui,' + key + ',' + csvEscape(t.ui[key]));
    }
    // 任意項目（UI_OPTIONAL_KEYS）: 定義がある場合のみ行を出す
    for (var oc = 0; oc < UI_OPTIONAL_KEYS.length; oc++) {
      var okey = UI_OPTIONAL_KEYS[oc];
      if (isNonEmptyString(t.ui[okey])) {
        lines.push('ui,' + okey + ',' + csvEscape(t.ui[okey]));
      }
    }
    if (t.chart === 'inherit') {
      lines.push('chart,mode,inherit');
    } else {
      // v12改（ユーザー指摘「1つの枠に複数の色があって分かりにくい」）:
      // 系列色と薄塗りは1行1色（color1〜colorN / fill1〜fillN）で書き出す。
      // dashes / markers は編集頻度が低いため従来どおりカンマ結合の1行のまま
      for (var ci = 0; ci < t.chart.colors.length; ci++) {
        lines.push('chart,color' + (ci + 1) + ',' + csvEscape(t.chart.colors[ci]));
      }
      for (var fi = 0; fi < t.chart.fills.length; fi++) {
        lines.push('chart,fill' + (fi + 1) + ',' + csvEscape(t.chart.fills[fi]));
      }
      lines.push('chart,dashes,' + csvEscape(t.chart.dashes.join(',')));
      lines.push('chart,markers,' + csvEscape(t.chart.markers.join(',')));
    }
    return lines.join('\n');
  }

  /**
   * Theme_CSV 文字列 → テーマ定義（純関数・要件18-4, 18-5, 18-6）。
   * 3列CSVからテーマ定義を復元し、registerTheme と同一の検証（validateTheme）を
   * 適用した正規化済み定義を返す。必須項目の欠落は欠落項目名を含むエラーを
   * throw する。themeToCsv の出力を渡すと元の正規化結果と deepEqual になる。
   */
  function csvToTheme(csvText) {
    if (!isNonEmptyString(csvText)) {
      throw new Error('[DashboardKit] Theme_CSV の文字列を指定してください');
    }
    var rows = parseCsvRows(csvText);
    // 空行（フィールド1つ・空文字のみ）は読み飛ばす
    var body = [];
    for (var r = 0; r < rows.length; r++) {
      if (!(rows[r].length === 1 && rows[r][0] === '')) body.push(rows[r]);
    }
    if (body.length === 0 || body[0].length !== 3 ||
        body[0][0] !== 'section' || body[0][1] !== 'key' || body[0][2] !== 'value') {
      throw new Error(
        '[DashboardKit] Theme_CSV のヘッダー行が不正です（1行目は section,key,value）'
      );
    }
    var def = { ui: {} };
    var chartArrays = {};
    var chartMode = null;
    for (var i = 1; i < body.length; i++) {
      var row = body[i];
      if (row.length !== 3) {
        throw new Error('[DashboardKit] Theme_CSV の ' + (i + 1) + ' 行目が3列ではありません');
      }
      var section = row[0], key = row[1], value = row[2];
      if (section === 'meta') {
        if (key === 'id') def.id = value;
        else if (key === 'label') def.label = value;
      } else if (section === 'ui') {
        def.ui[key] = value;
      } else if (section === 'chart') {
        var idxMatch = /^(color|fill)(\d+)$/.exec(key);
        if (key === 'mode') {
          chartMode = value;
        } else if (idxMatch) {
          // v12改: 1行1色形式（color1〜colorN / fill1〜fillN）
          var arrKey = idxMatch[1] === 'color' ? 'colors' : 'fills';
          if (!chartArrays[arrKey]) chartArrays[arrKey] = [];
          chartArrays[arrKey][Number(idxMatch[2]) - 1] = value;
        } else {
          // 旧形式（カンマ結合の1行）も引き続き読める（後方互換）
          chartArrays[key] = splitCsvArrayValue(value);
        }
      }
      // 未知の section は将来拡張の余地として読み飛ばす
    }
    if (chartMode === 'inherit') {
      def.chart = 'inherit';
    } else if (Object.keys(chartArrays).length > 0) {
      // v12改（同僚の編集を楽にする補完）: colors だけ書けば動くようにする。
      // fills 省略時は各色の透明度12%版を自動生成、dashes / markers 省略時は既定
      if (Array.isArray(chartArrays.colors) && chartArrays.colors.length > 0) {
        if (!chartArrays.fills) {
          chartArrays.fills = chartArrays.colors.map(function (c) {
            return /^#[0-9a-fA-F]{6}$/.test(String(c)) ? hexToFill(c) : String(c);
          });
        }
        if (!chartArrays.dashes) chartArrays.dashes = ['solid'];
        if (!chartArrays.markers) {
          chartArrays.markers = ['circle', 'diamond', 'triangle', 'square', 'triangleDown'];
        }
      }
      def.chart = chartArrays;
    }
    // chart 行なしは validateTheme の既定解決（inherit）に委ねる
    return validateTheme(def);
  }

  /**
   * 登録済みテーマから Theme_CSV を書き出すコア処理（要件18-3）。
   * 未登録idは登録済みid一覧を含むエラーを throw する。
   * ブラウザでは DK.exportThemeCsv がこれを配線する。
   */
  function exportThemeCsvIn(state, themeId) {
    var theme = state.themes.get(themeId);
    if (!theme) {
      var ids = [];
      state.themes.forEach(function (t) { ids.push(t.id); });
      throw new Error(
        '[DashboardKit] テーマ「' + themeId + '」は登録されていないため書き出せません' +
        '（登録済み: ' + (ids.length ? ids.join(', ') : 'なし') + '）'
      );
    }
    return themeToCsv(theme);
  }

  /**
   * Theme_CSV からテーマを復元して登録するコア処理（要件18-4, 18-5）。
   * 検証は registerTheme と同一（validateTheme）。欠落時は欠落項目名を含む
   * エラーを throw し、その場合の登録済み状態は不変。
   * ブラウザでは DK.importThemeCsv がこれを配線する。
   */
  function importThemeCsvIn(state, csvText) {
    return registerThemeIn(state, csvToTheme(csvText));
  }

  /**
   * 適用中テーマの解決済み定義を返すコア処理（design.md「パレット図示ページ」）。
   * 継承モードのテーマも deriveChartPalette 実行後の chart を含む
   * { id, label, ui, chart } を返す（state.resolved は applyThemeIn が作成済み）。
   * 毎回新しいコピーを返し、内部状態への参照を外へ漏らさない。
   * テーマ未適用（初期化前）は null を返す。
   * ブラウザでは DK.getTheme がこれを配線する。
   */
  function getThemeIn(state) {
    if (!state.activeThemeId || !state.resolved) return null;
    var theme = state.themes.get(state.activeThemeId);
    var ui = {};
    for (var key in state.resolved.ui) {
      if (Object.prototype.hasOwnProperty.call(state.resolved.ui, key)) {
        ui[key] = state.resolved.ui[key];
      }
    }
    return {
      id: state.activeThemeId,
      label: theme ? theme.label : '',
      ui: ui,
      chart: {
        colors: state.resolved.chart.colors.slice(),
        dashes: state.resolved.chart.dashes.slice(),
        fills: state.resolved.chart.fills.slice(),
        markers: state.resolved.chart.markers.slice(),
      },
    };
  }

  // ======================================================================
  // Node実行時のみ内部純関数をエクスポート（ブラウザでは何もしない）
  // ======================================================================
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      validateTheme: validateTheme,
      deriveChartPalette: deriveChartPalette,
      contrastRatio: contrastRatio,
      resolveSeriesStyle: resolveSeriesStyle,
      monotonePath: monotonePath,
      validatePeriod: validatePeriod,
      // カレンダー用の日付純関数（タスク6.3）
      daysInMonthOf: daysInMonthOf,
      formatYmd: formatYmd,
      dayOfWeekOf: dayOfWeekOf,
      // 内部状態管理（DKState・タスク4.1）
      createDKState: createDKState,
      registerThemeIn: registerThemeIn,
      listThemes: listThemes,
      // テーマ適用とCSSカスタムプロパティ公開（タスク4.2）
      cssVarName: cssVarName,
      resolveThemePalettes: resolveThemePalettes,
      buildCssVars: buildCssVars,
      applyThemeIn: applyThemeIn,
      onThemeChangeIn: onThemeChangeIn,
      // マウント形式の部品共通基盤（タスク5.1）
      createComponentIn: createComponentIn,
      safeCallback: safeCallback,
      // 基本部品: KPIカード・カード・テーブル・バッジ（タスク5.3）
      injectStylesIn: injectStylesIn,
      // フォーム用CSSクラスとホバー規約・基準フォント（タスク5.4）。
      // CSS文字列の検証テスト（test/form-styles.test.js）で参照する
      DK_STYLE_CSS: DK_STYLE_CSS,
      formatKpiValue: formatKpiValue,
      createKpiIn: createKpiIn,
      createCardIn: createCardIn,
      createTableIn: createTableIn,
      createBadgeIn: createBadgeIn,
      // ヘッダー部品（タスク6.1）
      createHeaderIn: createHeaderIn,
      // ツールバー部品（タスク6.2）
      createToolbarIn: createToolbarIn,
      // アラート部品（タスク7.1）
      createAlertIn: createAlertIn,
      // グラフ部品: SVG描画基盤と空データ表示（タスク9.1）
      isEmptyChartData: isEmptyChartData,
      svgEl: svgEl,
      niceStep: niceStep,
      computeYScale: computeYScale,
      resolveLineWidth: resolveLineWidth,
      createChartIn: createChartIn,
      // 折れ線・曲線グラフ（タスク9.3）
      seriesToPoints: seriesToPoints,
      linePath: linePath,
      markerEl: markerEl,
      // サンキーのレイアウト計算（タスク9.5）
      computeSankeyLayout: computeSankeyLayout,
      // ホバー値表示（タスク9.6）
      nearestChartIndex: nearestChartIndex,
      // 系列ごとの単位の値整形（タスク30.1・Series_Unit）
      formatValue: formatValue,
      // レーダーの頂点座標計算（タスク31.1・Radar_Chart）
      radarPoints: radarPoints,
      // グラフ種別の追加と切替（タスク15）:
      // セグメントタブ共通関数（15.2）・円環パス（15.1）・種別群判定（15.3）
      segmented: segmented,
      donutSectorPath: donutSectorPath,
      chartTypeGroupOf: chartTypeGroupOf,
      // グラフ表現のEP-001忠実再現（タスク14）:
      // X軸ラベル間引きの純関数（14.3）・Area_Fill 面パス（14.1）・
      // 週末帯の曜日解決（14.4）
      axisLabelStep: axisLabelStep,
      areaPathOf: areaPathOf,
      resolveChartDows: resolveChartDows,
      // グラフ表示調整（タスク23・v3）:
      // 背景輝度判定（23.2）・ISO日付短縮（23.3）・内訳系の混色（23.4）
      isDarkBg: isDarkBg,
      shortDateLabel: shortDateLabel,
      tintColor: tintColor,
      // カレンダー連続日付軸（Time_Axis・タスク29.1・v4）:
      // 日付→オフセット変換の純関数と日付位置の最寄り点計算
      dateOffsets: dateOffsets,
      nearestTimeAxisIndex: nearestTimeAxisIndex,
      // グラフ高さ指定（タスク38.1・v5）: 160〜800 のクランプ純関数
      clampHeight: clampHeight,
      // tint 定数（タスク40.1・v5）: テストが期待値計算に参照する
      CHART_TINT_BASE: CHART_TINT_BASE,
      CHART_TINT_STEP: CHART_TINT_STEP,
      CHART_RADAR_FILL_OPACITY: CHART_RADAR_FILL_OPACITY,
      // 大・中・ミニグラフ構成と入れ替え（タスク16）:
      // サイズバリアント解決（16.1）・割り当て交換の純関数とグラフ群（16.2）
      resolveChartSize: resolveChartSize,
      swapAssign: swapAssign,
      createChartGroupIn: createChartGroupIn,
      // テーマ切替UI（Theme_Switcher・タスク10.1）
      createThemeSwitcherIn: createThemeSwitcherIn,
      // パレットウインドウ（Palette_Panel・タスク41.1・v5）
      createPalettePanelIn: createPalettePanelIn,
      // 期間集計切替UI（Aggregation_Period・タスク19.1）
      createPeriodSwitcherIn: createPeriodSwitcherIn,
      DK_DEFAULT_PERIODS: DK_DEFAULT_PERIODS,
      // 同梱テーマ5種（タスク4.5・17.1〜17.3）。コントラスト検証テストで参照する
      BUILTIN_THEMES: BUILTIN_THEMES,
      // fontFamily 省略時の既定 sans スタック（タスク17.2）。追加テーマのテストで参照する
      DK_DEFAULT_FONT_FAMILY: DK_DEFAULT_FONT_FAMILY,
      // テーマCSV入出力と getTheme（タスク24.1・v3）
      csvEscape: csvEscape,
      parseCsvRows: parseCsvRows,
      splitCsvArrayValue: splitCsvArrayValue,
      themeToCsv: themeToCsv,
      csvToTheme: csvToTheme,
      exportThemeCsvIn: exportThemeCsvIn,
      importThemeCsvIn: importThemeCsvIn,
      getThemeIn: getThemeIn,
    };
    return; // Nodeではブラウザ初期化を行わない
  }

  // ======================================================================
  // ブラウザ初期化
  //
  // エラー処理方針（design.md「Error Handling」準拠）:
  // - 初期化処理全体を try/catch で包み、未捕捉例外を利用側HTML（Host_Page）の
  //   スクリプト実行へ伝播させない（要件1-4）
  // - 依存ファイル（ロゴ画像等）の読み込み失敗は、各部品の onerror で
  //   代替表示＋ console.error（失敗URL付き）とする（タスク6.1で実装）
  // ======================================================================
  try {
    // --- ブラウザ機能検出（要件9-4） ---
    // 必要機能が1つでも欠ける場合は、部品生成・スタイル適用・DOM変更を
    // 一切行わず、不足機能名を含む警告を1回だけコンソールへ出力する。
    // （二重読み込みガードにより window.DK が残るため、警告が2回出ることはない）
    var missing = [];

    // CSSカスタムプロパティ（--dk-* の配布経路。これが無いとテーマ機構が成立しない）
    if (!(typeof CSS !== 'undefined' && typeof CSS.supports === 'function' &&
          CSS.supports('--a', '0'))) {
      missing.push('CSSカスタムプロパティ（CSS.supports）');
    }
    // CustomEvent（dk:ready / dk:themechange の通知手段）
    if (typeof window.CustomEvent !== 'function') {
      missing.push('CustomEvent');
    }
    // SVG生成（グラフ部品の描画基盤）
    if (!(typeof document !== 'undefined' &&
          typeof document.createElementNS === 'function')) {
      missing.push('SVG生成（document.createElementNS）');
    }

    if (missing.length > 0) {
      console.warn(
        '[DashboardKit] 非対応環境のため初期化を中止しました。不足機能: ' +
        missing.join(' / ')
      );
      // 非対応の目印のみ置く。部品APIは一切公開しない。
      window.DK = { supported: false, missing: missing };
      return;
    }

    // --- 公開オブジェクト（window.DK） ---
    var DK = {
      version: '0.1.0',
      supported: true,
      // 初期化完了フラグ（要件1-5）。全部品・テーマ機構が利用可能になったら true。
      ready: false,
    };
    window.DK = DK;

    // --- 内部状態（DKState）を生成 ---
    // 登録テーマMap（登録順保持）・activeThemeId・resolved・部品インスタンスSet
    var state = createDKState();

    // --- テーマ機構の公開API（タスク4.1） ---

    /**
     * テーマ登録（要件3-1, 3-5, 3-6, 3-9）。
     * 検証エラー時は throw し、登録済み状態は不変。同一idの再登録は上書き。
     */
    DK.registerTheme = function (themeDef) {
      registerThemeIn(state, themeDef);
    };

    /** 登録済みテーマの一覧 [{id, label}] を登録順で返す（要件3-1） */
    DK.themes = function () {
      return listThemes(state);
    };

    /**
     * テーマ適用（タスク4.2・要件3-3, 3-4, 7-9, 9-2, 9-3）。
     * CSSカスタムプロパティ更新＋全部品への再描画通知＋イベント発火。
     * 未登録テーマidは理由を含むエラーを throw する。
     */
    DK.applyTheme = function (themeId) {
      applyThemeIn(state, themeId, document);
    };

    /**
     * テーマ変更イベント購読の糖衣（タスク4.2・要件3-4, 9-5）。
     * document の 'dk:themechange' を購読し、購読解除関数を返す。
     * 使い方: const off = DK.onThemeChange(e => console.log(e.detail.themeId));
     */
    DK.onThemeChange = function (fn) {
      return onThemeChangeIn(document, fn);
    };

    // --- テーマCSV入出力と getTheme（タスク24.1・要件18-3〜18-6） ---

    /**
     * テーマCSV書き出し（要件18-3）。
     * 登録済みテーマの定義を Theme_CSV 文字列として返す。未登録idはエラー。
     */
    DK.exportThemeCsv = function (themeId) {
      return exportThemeCsvIn(state, themeId);
    };

    /**
     * テーマCSV読み込み（要件18-4, 18-5）。
     * Theme_CSV からテーマ定義を復元し、registerTheme と同一の検証で登録する。
     * 必須項目の欠落は欠落項目名を含むエラーを throw し、テーマを登録しない。
     */
    DK.importThemeCsv = function (csvText) {
      importThemeCsvIn(state, csvText);
    };

    /**
     * 適用中テーマの解決済み定義 { id, label, ui, chart } を返す（タスク24.1）。
     * 継承モードのテーマでも deriveChartPalette 実行後の chart を含む
     * （Palette_Map_Page の hex 値一覧表がこれを参照する）。
     */
    DK.getTheme = function () {
      return getThemeIn(state);
    };

    // --- 同梱テーマ3種の登録と初期テーマの自動適用（タスク4.5・要件3-2, 3-8） ---

    // 同梱テーマを登録順（seiryoku → pastel → corporate → dark → newspaper・要件14-4）で登録する。
    // 「同梱1番目」= BUILTIN_THEMES[0]（seiryoku）が初期テーマの既定になる。
    for (var bi = 0; bi < BUILTIN_THEMES.length; bi++) {
      registerThemeIn(state, BUILTIN_THEMES[bi]);
    }

    // 初期テーマの決定（要件3-8）:
    // <script data-dk-theme="..." src="dashboard-kit.js"> の data 属性があればそれ、
    // なければ同梱1番目（seiryoku）を適用する。
    // document.currentScript は同期読み込み中のみ有効なため、この場で読む。
    var initialThemeId = BUILTIN_THEMES[0].id;
    var currentScript = document.currentScript;
    if (currentScript) {
      var requested = currentScript.getAttribute('data-dk-theme');
      if (requested) {
        if (state.themes.has(requested)) {
          initialThemeId = requested;
        } else {
          // 未登録idの指定は定義ミスの可能性が高いので、既定にフォールバックしつつ知らせる
          console.warn(
            '[DashboardKit] data-dk-theme「' + requested + '」は同梱テーマに存在しないため、' +
            '既定の「' + initialThemeId + '」を適用します（同梱: ' +
            BUILTIN_THEMES.map(function (t) { return t.id; }).join(', ') + '）'
          );
        }
      }
    }
    applyThemeIn(state, initialThemeId, document);

    // --- キット共通スタイルの注入（タスク5.3・1回だけ） ---
    // 機能検出を通過した対応環境でのみ実行される（非対応環境は上の return 済み
    // ＝要件9-4「DOM変更なし」を維持）。
    injectStylesIn(document);

    // --- 基本部品の公開API（タスク5.3・要件7-1〜7-4, 7-6, 7-8, 8-3） ---

    /** KPIカード: ラベル・数値・単位の3要素（unit 省略時はラベルと数値のみ） */
    DK.kpi = function (el, opts) {
      return createKpiIn(state, el, opts);
    };

    /** カード: 白背景・影・角丸のコンテナ。戻り値の inst.body へ子部品を mount できる */
    DK.card = function (el, opts) {
      return createCardIn(state, el, opts);
    };

    /** テーブル: テーマ色（--dk-bg-table-header）のヘッダー行を持つ表 */
    DK.table = function (el, opts) {
      return createTableIn(state, el, opts);
    };

    /** バッジ: success/warn/error/info の4状態＋ステータス名テキスト併記 */
    DK.badge = function (el, opts) {
      return createBadgeIn(state, el, opts);
    };

    // --- ヘッダー部品の公開API（タスク6.1・要件4-1, 4-6, 1-4） ---

    /** ヘッダー: ロゴ・画面タイトル・パンくずの3表示領域＋sticky固定（既定true） */
    DK.header = function (el, opts) {
      return createHeaderIn(state, el, opts);
    };

    // --- ツールバー部品の公開API（タスク6.2・要件4-2, 4-3, 4-4, 4-6, 4-7） ---

    /** ツールバー: セグメントタブ・期間選択・適用ボタン＋sticky固定（既定true） */
    DK.toolbar = function (el, opts) {
      return createToolbarIn(state, el, opts);
    };

    // --- アラート部品の公開API（タスク7.1・要件5-1, 5-2, 5-4, 5-5, 5-7, 5-8, 8-3） ---

    /** アラート一覧: 3レベル（警告/注意/正常）＋日本語ラベル併記＋クリックで {id, level} 通知 */
    DK.alert = function (el, opts) {
      return createAlertIn(state, el, opts);
    };

    // --- グラフ部品の公開API（タスク9.1・要件6-10, 6-13, 8-2, 8-4） ---

    /**
     * グラフ: type: 'line'|'smooth'|'bar'|'pie'|'donut'|'stackbar'|'sankey' の
     * 自前SVG描画。空データ（系列0個・全系列空配列・全要素null）はSVGを生成せず
     * 「表示するデータがありません」を表示する。
     * v2: switcher: 'trend'|'breakdown' で種別切替タブを表示（タスク15.3）。
     * 戻り値インスタンスの setType(type) で同一群内の種別へ切替できる。
     */
    DK.chart = function (el, opts) {
      return createChartIn(state, el, opts);
    };

    // --- グラフ群の公開API（タスク16.2・要件13-5〜13-7, 16-4） ---

    /**
     * グラフ群（Chart_Group）: Main_Chart 1つ＋Mini_Chart 複数の構成。
     * Mini クリックでデータ割り当てを交換し、各スロットの Size_Variant で
     * 再描画する（DOM 要素・スロット位置は固定）。入れ替え完了後に
     * onSwap({mainId, miniId}) を1回だけ通知する。
     * 戻り値: { swap, setType, setPeriod, getPeriod, update, destroy }
     */
    DK.chartGroup = function (el, opts) {
      return createChartGroupIn(state, el, opts);
    };

    // --- テーマ切替UIの公開API（タスク10.1・要件3-1, 3-3, 3-7） ---

    /**
     * テーマ切替UI（Theme_Switcher）: 登録済み全テーマのドロップダウン。
     * 選択でテーマを即時適用し、他経由の切替にも選択状態が追従する。
     * この生成APIを呼ばなければ表示されない（要件3-7）。
     * opts.label でラベル文字を変更できる（省略時「テーマ」）。
     */
    DK.themeSwitcher = function (el, opts) {
      return createThemeSwitcherIn(state, el, opts);
    };

    /**
     * パレットウインドウ（Palette_Panel・タスク41.1・要件29-1〜29-6）:
     * テーマ切替・UI主要8色＋グラフ6色の編集（複製編集方式・元テーマ不変）・
     * Theme_CSV の保存/読み込みをまとめた調整パネル
     */
    DK.palettePanel = function (el, opts) {
      return createPalettePanelIn(state, el, opts);
    };

    // --- 期間集計切替UIの公開API（タスク19.1・要件16-1〜16-5） ---

    /**
     * 期間集計切替UI（Aggregation_Period）: 1ヶ月/半年/1年（既定）のセグメントタブ。
     * 選択時に onSelect で期間識別子を1回通知する。集計はキットの責務外で、
     * Host_Page が再集計データを inst.update() / group.update() で渡すと再描画される。
     */
    DK.periodSwitcher = function (el, opts) {
      return createPeriodSwitcherIn(state, el, opts);
    };

    // --- 初期化完了の通知（要件1-5） ---
    // 同期読み込みのため script タグ直後に window.DK が利用可能。
    // 加えて DK.ready フラグと document への dk:ready イベントの両方を提供する。
    DK.ready = true;
    document.dispatchEvent(new CustomEvent('dk:ready'));
  } catch (err) {
    // 初期化中の例外は Host_Page へ伝播させず、原因特定できる内容を出力する
    console.error('[DashboardKit] 初期化中にエラーが発生しました:', err);
  }
})();
