/* Aplikasi Utama Static WebGIS & Dashboard OSPAN Kelompok 17 — Raja Ampat */
(function () {
  "use strict";

  const D = window.RAJA_DATA;
  const CFG = window.RAJA_CONFIG;
  const NARR = window.RAJA_NARR;
  const C = D.calc.calc;
  const MONTHS_ID = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  // ---- Utilitas Tema (Light / Dark) & Plotly Theme Sync ----
  function currentTheme() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta && (meta.content === "dark" || meta.content === "light")) return meta.content;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function themeColors() {
    const dark = currentTheme() === "dark";
    return {
      dark,
      bg: dark ? "#11202d" : "#fcfbf8",
      paper: "rgba(0,0,0,0)",
      ink: dark ? "#e8eff5" : "#132330",
      muted: dark ? "#97acb9" : "#4a5c6a",
      grid: dark ? "rgba(255,255,255,0.09)" : "rgba(19,35,48,0.09)",
      accent: dark ? "#2dd4bf" : "#0d7377",
      itide: dark ? "#60a5fa" : "#1d5b8c",
      amber: dark ? "#fbbf24" : "#b46612",
      bleach: dark ? "#fb7185" : "#c2412b",
    };
  }

  function baseLayout(extra) {
    const tc = themeColors();
    return Object.assign({
      paper_bgcolor: tc.paper,
      plot_bgcolor: tc.paper,
      font: { family: '"Plus Jakarta Sans", system-ui, sans-serif', size: 12, color: tc.ink },
      margin: { t: 28, r: 22, b: 44, l: 54 },
      xaxis: { gridcolor: tc.grid, zerolinecolor: tc.grid, automargin: true },
      yaxis: { gridcolor: tc.grid, zerolinecolor: tc.grid, automargin: true },
      legend: { orientation: "h", y: 1.12, x: 0, bgcolor: "rgba(0,0,0,0)" },
      hovermode: "closest",
    }, extra || {});
  }

  const PLOT_CFG = { responsive: true, displayModeBar: false };

  function syncSliderVisual(el) {
    if (!el) return;
    el.style.setProperty("--attr-min", el.min || 0);
    el.style.setProperty("--attr-max", el.max || 100);
    el.style.setProperty("--control-value", el.value);
  }

  function formatNum(v, dec) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Number(v).toLocaleString("id-ID", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  // ---- Sistem Tab & beforematch (panduan tabs) ----
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'));
  let map1Init = false;
  let map2Init = false;
  let map1Obj = null;
  let map2Obj = null;

  function activateTab(targetTab, focusTab) {
    const idx = tabs.indexOf(targetTab);
    if (idx < 0) return;
    tabs.forEach((t, i) => {
      const sel = i === idx;
      t.setAttribute("aria-selected", sel ? "true" : "false");
      if (sel) t.scrollIntoView({ block: "nearest", inline: "nearest" });
      const p = panels[i];
      if (sel) {
        p.removeAttribute("hidden");
        p.setAttribute("tabindex", "0");
      } else {
        p.setAttribute("hidden", "until-found");
        p.removeAttribute("tabindex");
      }
    });
    if (focusTab) targetTab.focus();
    document.dispatchEvent(new CustomEvent("study-tab",{detail:idx}));
    // Resize Plotly & Leaflet ketika panel menjadi terlihat
    requestAnimationFrame(() => {
      if (idx === 1) {
        if(window.L) initOrRefreshMap1(); else offlineMap();
        drawMicroCanvases();
        renderTransect();
      } else if (idx === 2) {
        if(window.L) initOrRefreshMap2(); else offlineStations();
        renderStationCharts();
      } else if (idx === 4) {
        renderPanel5Charts();
      } else if (idx === 5) {
        updateCalcA();
        updateCalcB();
      } else if (idx === 6) {
        renderPanel7();
      }
      document.querySelectorAll(".js-plotly-plot").forEach((el) => {
        if (!el.closest('[hidden]')) Plotly.Plots.resize(el);
      });
    });
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => activateTab(tab, false));
    tab.addEventListener("keydown", (e) => {
      let next = null;
      if (e.key === "ArrowRight") next = tabs[(idx + 1) % tabs.length];
      else if (e.key === "ArrowLeft") next = tabs[(idx - 1 + tabs.length) % tabs.length];
      else if (e.key === "Home") next = tabs[0];
      else if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        activateTab(next, true);
      }
    });
  });

  panels.forEach((panel, idx) => {
    panel.addEventListener("beforematch", () => activateTab(tabs[idx], false));
  });

  // ---- Toggle Tema Terang / Gelap ----
  const themeBtn = document.getElementById("theme-toggle");
  function setTheme(next) {
    document.querySelector('meta[name="color-scheme"]').content = next;
    try { localStorage.setItem("raja_theme", next); } catch (_) {}
    redrawAllChartsOnThemeChange();
  }
  themeBtn.addEventListener("click", () => {
    setTheme(currentTheme() === "dark" ? "light" : "dark");
  });
  window.addEventListener("storage", (e) => {
    if (e.key === "raja_theme" && e.newValue) {
      document.querySelector('meta[name="color-scheme"]').content = e.newValue;
      redrawAllChartsOnThemeChange();
    }
  });

  function redrawAllChartsOnThemeChange() {
    renderSummaryChart();
    renderB1Diagram(b1Mode);
    if (map1Init) {
      renderTransect();
      updateLegendCanvas();
    }
    if (!panels[2].hasAttribute("hidden")) renderStationCharts();
    if (!panels[4].hasAttribute("hidden")) renderPanel5Charts();
    if (!panels[5].hasAttribute("hidden")) { updateCalcA(); updateCalcB(); }
    if (!panels[6].hasAttribute("hidden")) renderPanel7();
  }

  // ---- Helper Tabel Responsif ----
  function buildTable(headers, rows, numericCols) {
    const numSet = new Set(numericCols || []);
    const thead = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>`;
    const tbody = `<tbody>${rows.map((r) => `<tr>${r.map((cell, ci) => {
      if (ci === 0) return `<th>${cell}</th>`;
      const cls = numSet.has(ci) ? ' class="n"' : "";
      return `<td data-label="${headers[ci]}"${cls}>${cell}</td>`;
    }).join("")}</tr>`).join("")}</tbody>`;
    return `<table>${thead}${tbody}</table>`;
  }

  // ============================================================================
  // PANEL 1: RINGKASAN PEMANGKU KEPENTINGAN & SKETSA MEKANISME FISIS B1
  // ============================================================================
  let b1Mode = "A";

  function renderB1Diagram(mode) {
    b1Mode = mode;
    document.getElementById("b1-btn-a").setAttribute("aria-pressed", mode === "A" ? "true" : "false");
    document.getElementById("b1-btn-b").setAttribute("aria-pressed", mode === "B" ? "true" : "false");
    const tc = themeColors();
    const cMix = tc.accent;
    const cItide = tc.itide;
    const cHot = tc.bleach;
    const cAmb = tc.amber;
    const isA = mode === "A";

    const svg = `
      <svg class="b1-svg" viewBox="0 0 720 250" role="img" aria-label="Sketsa mekanisme fisis B1 Selat Dampier">
        <rect x="0" y="0" width="720" height="250" fill="${tc.dark ? '#0f1d29' : '#ebe8df'}"></rect>
        <!-- Laut permukaan -->
        <rect x="0" y="34" width="720" height="216" fill="${tc.dark ? '#132a3e' : '#dbe9f1'}"></rect>
        <!-- Lapisan Termoklin -->
        <rect x="0" y="138" width="720" height="30" fill="${cItide}" fill-opacity="0.16"></rect>
        <line x1="0" y1="138" x2="720" y2="138" stroke="${cItide}" stroke-dasharray="5 4" stroke-width="1.3"></line>
        <text x="14" y="156" font-size="11" fill="${tc.ink}" font-family="IBM Plex Mono, monospace">Termoklin z20 ≈ ${formatNum(C.strat.z20_mean_m, 0)} m (air sejuk di bawah)</text>
        <!-- Profil Topografi Ambang Selat Dampier -->
        <path d="M0,250 L0,195 L180,190 L285,96 L360,82 L440,104 L550,196 L720,205 L720,250 Z" fill="${tc.dark ? '#23303b' : '#9b9182'}"></path>
        <text x="360" y="114" text-anchor="middle" font-size="11.5" font-weight="700" fill="#ffffff">Ambang Curam Selat Dampier (γ_M2 ≈ ${formatNum(C.itide.gamma_m2_sill_med, 1)} superkritis)</text>

        ${isA ? `
          <!-- Jalur A: Pengadukan & Internal Tide -->
          <path d="M120,62 Q230,62 315,72" fill="none" stroke="${cMix}" stroke-width="3" marker-end="url(#arrA)"></path>
          <path d="M330,145 L350,86 L375,132 L395,72" fill="none" stroke="${cMix}" stroke-width="2.5"></path>
          <circle cx="356" cy="64" r="24" fill="${cMix}" fill-opacity="0.22" stroke="${cMix}" stroke-width="2" stroke-dasharray="4 3"></circle>
          <text x="356" y="54" text-anchor="middle" font-size="11.5" font-weight="700" fill="${cMix}">Jalur A: Pengaduk (h/U³ = ${formatNum(C.simpson_hunter.sh_sill_mean, 2)})</text>
          <text x="356" y="70" text-anchor="middle" font-size="10.5" fill="${tc.ink}">U_max s/d ${formatNum(C.tide.sill_U_max_ms, 2)} m/s → potensi pengadukan</text>
          <rect x="490" y="42" width="214" height="58" rx="6" fill="${tc.bg}" stroke="${cMix}" stroke-width="1.5"></rect>
          <text x="502" y="61" font-size="11.5" font-weight="700" fill="${cMix}">KANDIDAT REFUGIA KARANG</text>
          <text x="502" y="78" font-size="11" fill="${tc.ink}">DHW 2024: ${formatNum(C.dhw_peaks.mean_2024_mix, 2)} °C-minggu</text>
          <text x="502" y="93" font-size="10.5" fill="${tc.muted}">Lebih rendah ${formatNum(C.corr.dhw_reduction_mix_vs_lag, 2)} vs laguna</text>
        ` : `
          <!-- Jalur B: Adveksi Hangat & Laguna Berlapis -->
          <path d="M70,58 L250,58" fill="none" stroke="${cHot}" stroke-width="3.5"></path>
          <path d="M470,58 L645,58" fill="none" stroke="${cHot}" stroke-width="3.5"></path>
          <rect x="16" y="42" width="225" height="58" rx="6" fill="${tc.bg}" stroke="${cAmb}" stroke-width="1.5"></rect>
          <text x="28" y="60" font-size="11.5" font-weight="700" fill="${cAmb}">Alur Dalam Advektif (h ≈ ${formatNum(D.calc.regimes[1].h_mean_m, 0)} m)</text>
          <text x="28" y="76" font-size="10.5" fill="${tc.ink}">U ≈ ${formatNum(D.calc.regimes[1].U_max_mean_ms, 2)} m/s, tapi h/U³ = ${formatNum(C.simpson_hunter.sh_adv_mean, 2)}</text>
          <text x="28" y="91" font-size="10.5" fill="${tc.muted}">Adveksi horizontal perlu diuji</text>

          <rect x="468" y="42" width="236" height="58" rx="6" fill="${tc.bg}" stroke="${cHot}" stroke-width="1.5"></rect>
          <text x="480" y="60" font-size="11.5" font-weight="700" fill="${cHot}">Laguna Terlindung (h/U³ = ${formatNum(C.simpson_hunter.sh_lagoon_mean, 2)})</text>
          <text x="480" y="76" font-size="10.5" fill="${tc.ink}">Berlapis kuat → tanpa pendinginan vertikal</text>
          <text x="480" y="91" font-size="10.5" fill="${cHot}">DHW 2024 memuncak ${formatNum(C.dhw_peaks.mean_2024_lag, 2)} °C-minggu</text>
        `}
        <text x="14" y="23" font-size="11" font-weight="600" fill="${tc.muted}">Permukaan Laut (Skala vertikal diperbesar; f ≈ ${C.strat.f_05S_s1} s⁻¹ di 0,5° LS → Ekman diabaikan)</text>
      </svg>`;
    document.getElementById("b1-svg-container").innerHTML = svg;
    document.getElementById("b1-caption").textContent = isA
      ? `Jalur A (melindungi): kombinasi geser dasar (log₁₀(h/U³) rata-rata ${formatNum(C.simpson_hunter.sh_sill_mean, 2)}) dan pecahnya internal tide M2 di lereng superkritis (γ = ${formatNum(C.itide.gamma_m2_sill_med, 2)}) berpotensi mengaduk air termoklin; efek pendinginan belum diukur langsung.`
      : `Jalur B (tidak melindungi): arus kencang di saluran dalam (${formatNum(D.calc.regimes[1].h_mean_m, 0)} m) belum terbukti mencampur termoklin ke permukaan, sedangkan laguna berarus lemah (${formatNum(D.calc.regimes[2].U_max_mean_ms, 2)} m/s) menumpuk panas hingga ${formatNum(C.dhw_peaks.mean_2024_lag, 2)} °C-minggu.`;
  }

  document.getElementById("b1-btn-a").addEventListener("click", () => renderB1Diagram("A"));
  document.getElementById("b1-btn-b").addEventListener("click", () => renderB1Diagram("B"));

  function renderSummaryChart() {
    const tc = themeColors();
    const stMix = D.timeseries.stations.dampier_east;
    const stLag = D.timeseries.stations.sheltered_bay;
    Plotly.react("sum-dhw-chart", [
      { x: stLag.dates_dhw_2024, y: stLag.dhw_2024, name: "Laguna Terlindung (2024)", line: { color: tc.bleach, width: 2 } },
      { x: stMix.dates_dhw_2024, y: stMix.dhw_2024, name: "Ambang Timur Dampier (2024)", line: { color: tc.accent, width: 2.2 } },
      { x: stLag.dates_dhw_2016, y: stLag.dhw_2016, name: "Laguna Terlindung (2016)", line: { color: tc.amber, width: 1.6, dash: "dot" } },
      { x: stMix.dates_dhw_2016, y: stMix.dhw_2016, name: "Ambang Timur (2016)", line: { color: tc.itide, width: 1.6, dash: "dash" } },
    ], baseLayout({
      margin: { t: 20, r: 16, b: 36, l: 48 },
      yaxis: { title: "DHW (°C-minggu)", gridcolor: tc.grid },
      xaxis: { gridcolor: tc.grid },
    }), PLOT_CFG);
  }

  function initPanel1() {
    const brief = NARR.buildBrief(D.calc);
    document.getElementById("brief-prose").innerHTML = brief.html;
    const badge = document.getElementById("word-count-badge");
    badge.textContent = `${brief.words} kata · Bebas rumus`;
    badge.className = brief.words <= 300 ? "badge ok" : "badge warn";

    const kpis = [
      { val: `${formatNum(C.simpson_hunter.area_mixed_pct, 1)}%`, lbl: `Estimasi zona berpotensi teraduk (basis U maks.)` },
      { val: `${formatNum(C.tide.sill_U_max_ms, 2)} m/s`, lbl: `Arus pasut puncak ambang Selat Dampier` },
      { val: `+${formatNum(C.corr.r_dhw24_sh, 3)}`, lbl: `Korelasi DHW 2024 vs log₁₀(h/U³)` },
      { val: `−${formatNum(C.corr.dhw_reduction_mix_vs_lag, 2)} °C-mgg`, lbl: `Selisih DHW ambang dan laguna` },
    ];
    document.getElementById("kpi-grid").innerHTML = kpis.map((k) =>
      `<div class="kpi-card"><div class="kpi-val">${k.val}</div><div class="kpi-label">${k.lbl}</div></div>`
    ).join("");

    const zRows = D.calc.zone_ranking.map((z) => [
      z.zone,
      formatNum(z.score_mean, 1),
      formatNum(z.sh_mean, 2),
      formatNum(z.dhw24_mean, 2),
      z.priority,
    ]);
    document.getElementById("zone-table-wrap").innerHTML = buildTable(
      ["Kawasan Kajian", "Skor Refugia", "log₁₀(h/U³)", "DHW 2024", "Rekomendasi"],
      zRows,
      [1, 2, 3]
    );
    renderB1Diagram("A");
    renderSummaryChart();
  }

  // ============================================================================
  // PANEL 2: WEBGIS LEAFLET + CANVAS RASTER + TRANSEK + SKALA PULAU
  // ============================================================================
  const G = D.grids;
  let rasterOverlay = null;
  let vectorLayerGroup = null;
  let contourLayerGroup = null;
  let markerLayerGroup = null;
  let transectLayerGroup = null;
  let legendCtrl = null;
  let playTimer = null;

  const LAYER_META = {
    refugia: {
      title: "Skor Prioritas Refugia Termal (0–100)",
      unit: "skor",
      min: 0, max: 95,
      palette: "teal",
      animated: false,
      desc: "Indeks komposit BLUD UPTD (45% Simpson–Hunter, 25% kekritisan internal tide γ, 30% ketahanan DHW 2016 & 2024). Nilai tinggi menandai kandidat Zona Inti.",
    },
    sh_max: {
      title: "Kriteria Simpson–Hunter log₁₀(h/U_max³)",
      unit: "log₁₀(m⁻²s³)",
      min: 0.5, max: 5.5,
      palette: "sh",
      animated: false,
      desc: "Nilai < 2,7 (biru-teal) menandai zona teraduk vertikal kuat; nilai > 3,2 (merah bata) menandai kolom berlapis yang rentan pemanasan permukaan.",
    },
    gamma_m2: {
      title: "Kekritisan Internal Tide M2 (γ = s/c)",
      unit: "rasio",
      min: 0, max: 6.0,
      palette: "itide",
      animated: false,
      desc: "γ < 0,8 subkritis; 0,8–1,5 kritis (pembangkitan berkas sinar); γ > 1,5 superkritis (pemantulan & pecah turbulen di lereng ambang).",
    },
    gamma_k1: {
      title: "Kekritisan Internal Tide K1 (γ = s/c)",
      unit: "rasio",
      min: 0, max: 10.0,
      palette: "itide",
      animated: false,
      desc: "Konstituen diurnal K1 memiliki kemiringan karakteristik lebih landai dibanding M2 sehingga lebih luas bersifat superkritis di lereng Selat Dampier.",
    },
    h: {
      title: "Kedalaman Batimetri BATNAS (~185 m)",
      unit: "m",
      min: 0, max: 1200,
      palette: "bathy",
      animated: false,
      desc: "Kedalaman di bawah Mean Sea Level (MSL) hasil agregasi BATNAS v1.5 (croprajaampat.tif). Ambang Dampier dan Selat Sagawin tampak dangkal di antara cekungan dalam.",
    },
    mur_sst: {
      title: "NASA MUR SST v4.1 Bulanan",
      unit: "°C",
      min: 27.5, max: 31.2,
      palette: "thermal",
      animated: true,
      desc: "Suhu permukaan laut bulanan NASA MUR SST (0,01° diringkas ke kisi animasi 2 km). Gunakan penggeser bulan untuk membandingkan musim timur vs puncak panas.",
    },
    mur_anom: {
      title: "Anomali MUR SST vs Klimatologi 2015–2025",
      unit: "°C",
      min: -1.5, max: 1.5,
      palette: "anom",
      animated: true,
      desc: "Penyimpangan SST terhadap rata-rata 11 tahun bulan yang sama. Anomali negatif menunjukkan pendinginan relatif, tetapi mekanismenya perlu diuji.",
    },
    mur_diff: {
      title: "Selisih NASA MUR SST 1 km (2024 − 2016)",
      unit: "°C",
      min: -1.2, max: 1.2,
      palette: "anom",
      animated: true,
      desc: "Selisih suhu permukaan laut lokal 1 km antara gelombang panas 2024 dan El Niño 2016 per bulan (langsung dari nasa_mur_sst_1km_2016/2024.nc).",
    },
    dhw: {
      title: "NOAA Coral Reef Watch DHW (Lokal 2016 & 2024)",
      unit: "°C-minggu",
      min: 0, max: 14,
      palette: "dhw",
      animated: true,
      desc: "Akumulasi stres panas karang bulanan (≥ 4 °C-minggu berisiko pemutihan). Data lokal penuh 2016 (maks 5,3) & 2024 (maks 15,3 °C-minggu).",
    },
    glorys_t100: {
      title: "CMEMS GLORYS12 3D — Suhu Termoklin 100 m",
      unit: "°C",
      min: 20.0, max: 27.5,
      palette: "thermal",
      animated: true,
      desc: "Suhu bawah permukaan kedalaman 100 m dari CMEMS GLORYS12 3D penuh (2016 & 2024) yang menunjukkan ketersediaan reservoir air sejuk di dekat ambang.",
    },
    glorys_spd0: {
      title: "CMEMS GLORYS12 3D — Arus Latar Permukaan (uo, vo)",
      unit: "m/s",
      min: 0.0, max: 0.8,
      palette: "itide",
      animated: true,
      desc: "Kecepatan & vektor arus latar 3D GLORYS12 (0 m, bulanan 2016 & 2024). Menunjukkan arus latar regional; tanda adveksi dihitung pada modul analisis aktual.",
    },
    glorys_seabed: {
      title: "CMEMS GLORYS12 3D — Suhu Lapisan Dasar (Seabed)",
      unit: "°C",
      min: 4.0, max: 29.0,
      palette: "thermal",
      animated: false,
      desc: "Suhu rata-rata tahunan pada level kedalaman terdalam (seabed) CMEMS GLORYS12 3D — kontras tajam antara ambang dangkal hangat & cekungan dalam dingin.",
    },
    ekman_w: {
      title: "Laju Upwelling Ekman Formal ASCAT (2024/Klim.)",
      unit: "m/hari",
      min: -15, max: 15,
      palette: "anom",
      animated: true,
      desc: "Nilai formal dari tegangan angin ASCAT (2016–2022) dibagi ρ₀|f|L. Nilainya membesar tak realistis mendekati 0° karena kegagalan keseimbangan Ekman ekuator.",
    },
  };

  function samplePalette(name, t) {
    t = Math.max(0, Math.min(1, t));
    const stops = {
      teal: [[245, 241, 230], [233, 196, 106], [42, 157, 143], [13, 115, 119], [10, 58, 68]],
      sh: [[13, 115, 119], [66, 179, 173], [244, 211, 94], [230, 126, 34], [194, 65, 43]],
      itide: [[238, 244, 248], [139, 189, 224], [29, 91, 140], [180, 102, 18], [194, 65, 43]],
      bathy: [[199, 233, 242], [116, 185, 216], [43, 123, 176], [19, 66, 117], [8, 28, 58]],
      thermal: [[33, 102, 172], [103, 169, 207], [247, 247, 247], [239, 138, 98], [178, 24, 43]],
      anom: [[33, 102, 172], [146, 197, 222], [247, 247, 247], [244, 165, 130], [178, 24, 43]],
      dhw: [[246, 244, 238], [253, 219, 117], [240, 140, 46], [210, 56, 38], [128, 0, 38]],
    }[name];
    const scaled = t * (stops.length - 1);
    const i0 = Math.min(stops.length - 2, Math.floor(scaled));
    const f = scaled - i0;
    const a = stops[i0], b = stops[i0 + 1];
    return [
      Math.round(a[0] + (b[0] - a[0]) * f),
      Math.round(a[1] + (b[1] - a[1]) * f),
      Math.round(a[2] + (b[2] - a[2]) * f),
    ];
  }

  function getActiveField() {
    const key = document.getElementById("map-layer").value;
    const yr = document.getElementById("map-year").value;
    const mo = Number(document.getElementById("map-month").value);
    const meta = LAYER_META[key];
    document.getElementById("map-year-wrap").style.display =
      (key === "mur_sst" || key === "mur_anom" || key === "dhw" || key === "glorys_t100" || key === "glorys_spd0" || key === "glorys_seabed")
        ? "block" : "none";
    document.getElementById("map-time-wrap").style.display = meta.animated ? "block" : "none";
    document.getElementById("map-month-label").textContent = MONTHS_ID[mo];
    document.getElementById("map-layer-desc").textContent = meta.desc;

    if (!meta.animated) {
      if (key === "glorys_seabed") {
        return { arr: yr === "2016" ? G.glorys_seabed_16 : G.glorys_seabed_24, ny: G.ny, nx: G.nx, lat: G.lat, lon: G.lon, meta, key };
      }
      return { arr: G[key], ny: G.ny, nx: G.nx, lat: G.lat, lon: G.lon, meta, key };
    }
    let arr = null;
    if (key === "mur_sst") arr = yr === "2016" ? G.mur_sst_2016_m[mo] : G.mur_sst_2024_m[mo];
    else if (key === "mur_anom") arr = yr === "2016" ? G.mur_anom_2016_m[mo] : G.mur_anom_2024_m[mo];
    else if (key === "mur_diff") arr = G.mur_diff_24_16_m[mo];
    else if (key === "dhw") arr = yr === "2016" ? G.dhw_2016_m[mo] : G.dhw_2024_m[mo];
    else if (key === "glorys_t100") arr = yr === "2016" ? G.glorys_t100_2016_m[mo] : G.glorys_t100_2024_m[mo];
    else if (key === "glorys_spd0") arr = yr === "2016" ? G.glorys_spd0_2016_m[mo] : G.glorys_spd0_2024_m[mo];
    else if (key === "ekman_w") arr = G.ascat_upw_2024_m[mo];
    return { arr, ny: G.ny_m, nx: G.nx_m, lat: G.lat_m, lon: G.lon_m, meta, key };
  }


  function offlineMap(){
    const f=getActiveField(), z=Array.from({length:f.ny},(_,j)=>f.arr.slice(j*f.nx,(j+1)*f.nx));
    const colors=Array.from({length:11},(_,i)=>[i/10,'rgb('+samplePalette(f.meta.palette,i/10).join(',')+')']);
    Plotly.react('map',[{type:'heatmap',x:f.lon,y:f.lat,z:z,zmin:f.meta.min,zmax:f.meta.max,colorscale:colors,colorbar:{title:f.meta.unit},hoverongaps:false,hovertemplate:'%{x:.3f}° BT · %{y:.3f}° lintang<br>%{z:.3f} '+f.meta.unit+'<extra></extra>'}],baseLayout({title:{text:'Peta data · basemap tidak tersedia',font:{size:13}},xaxis:{title:'Bujur (° BT)'},yaxis:{title:'Lintang (°)',scaleanchor:'x'},margin:{t:35,l:55,r:15,b:45}}),{responsive:true,displayModeBar:true});
  }
  function offlineStations(){
    const a=D.calc.stations;Plotly.react('map2',[{type:'scatter',mode:'markers+text',x:a.map(s=>s.lon),y:a.map(s=>s.lat),text:a.map(s=>s.name),textposition:'top center',marker:{size:9,color:'#157e8c'},customdata:a.map(s=>s.id)}],baseLayout({xaxis:{title:'Bujur (° BT)',range:[130,131.2]},yaxis:{title:'Lintang (°)',range:[-1,0]},margin:{l:45,r:15,t:20,b:40}}),PLOT_CFG).then(el=>{el.removeAllListeners('plotly_click');el.on('plotly_click',e=>{document.getElementById('st-select').value=e.points[0].customdata;renderStationCharts();});});
  }

  function renderRasterCanvas() {
    if (!map1Obj) { if(!window.L) offlineMap(); return; }
    const f = getActiveField();
    const cvs = document.createElement("canvas");
    cvs.width = f.nx;
    cvs.height = f.ny;
    const ctx = cvs.getContext("2d");
    const img = ctx.createImageData(f.nx, f.ny);
    const { min, max, palette } = f.meta;
    for (let j = 0; j < f.ny; j++) {
      // Canvas y=0 adalah utara (lat maks), sedangkan array j=0 adalah selatan (lat min)
      const srcRow = f.ny - 1 - j;
      for (let i = 0; i < f.nx; i++) {
        const val = f.arr[srcRow * f.nx + i];
        const p = (j * f.nx + i) * 4;
        if (val === null || val === undefined) {
          img.data[p + 3] = 0;
        } else {
          const [r, g, b] = samplePalette(palette, (val - min) / (max - min));
          img.data[p] = r;
          img.data[p + 1] = g;
          img.data[p + 2] = b;
          img.data[p + 3] = 218;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    const bounds = [[-1.0, 130.0], [0.0, 131.2]];
    const dataUrl = cvs.toDataURL();
    if (rasterOverlay) map1Obj.removeLayer(rasterOverlay);
    rasterOverlay = L.imageOverlay(dataUrl, bounds, { opacity: 0.9, interactive: false }).addTo(map1Obj);
    updateLegendCanvas(f.meta);
    drawMapVectors(f.key);
  }

  function updateLegendCanvas(meta) {
    if (!legendCtrl) return;
    const m = meta || getActiveField().meta;
    const el = legendCtrl.getContainer();
    el.innerHTML = `<div><strong>${m.title}</strong> (${m.unit})</div><canvas width="190" height="12"></canvas><div class="legend-ticks"><span>${formatNum(m.min, 1)}</span><span>${formatNum((m.min + m.max) / 2, 1)}</span><span>${formatNum(m.max, 1)}</span></div>`;
    const c = el.querySelector("canvas");
    const ctx = c.getContext("2d");
    for (let x = 0; x < 190; x++) {
      const [r, g, b] = samplePalette(m.palette, x / 189);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, 0, 1, 12);
    }
  }

  function drawMapVectors(activeKey) {
    if (!vectorLayerGroup) return;
    vectorLayerGroup.clearLayers();
    if (!document.getElementById("chk-vectors").checked) return;

    if (activeKey === "glorys_spd0" || activeKey === "glorys_t100") {
      // Tampilkan vektor arus latar 3D GLORYS12 (uo, vo)
      const gv = G.glorys_vec;
      const yr = document.getElementById("map-year").value;
      const mo = Number(document.getElementById("map-month").value);
      const uArr = yr === "2016" ? gv.uo_2016_m[mo] : gv.uo_2024_m[mo];
      const vArr = yr === "2016" ? gv.vo_2016_m[mo] : gv.vo_2024_m[mo];
      const nyg = gv.lat.length, nxg = gv.lon.length;
      for (let j = 0; j < nyg; j++) {
        for (let i = 0; i < nxg; i++) {
          const u = uArr[j * nxg + i], v = vArr[j * nxg + i];
          if (u === null || v === null) continue;
          const la = gv.lat[j], lo = gv.lon[i];
          const scale = 0.14;
          L.polyline([[la, lo], [la + v * scale, lo + u * scale]], { color: "#111827", weight: 1.9, opacity: 0.88 }).addTo(vectorLayerGroup);
          L.circleMarker([la + v * scale, lo + u * scale], { radius: 2.3, color: "#0d7377", fillOpacity: 1, stroke: false }).addTo(vectorLayerGroup);
        }
      }
      return;
    }

    if (activeKey === "ekman_w") {
      // Tampilkan vektor angin CCMP 8x8 penuh
      const wv = G.wind_vectors;
      const mo = Number(document.getElementById("map-month").value);
      const uArr = wv.ccmp_u_m[mo];
      const vArr = wv.ccmp_v_m[mo];
      const nyw = wv.ccmp_lat.length, nxw = wv.ccmp_lon.length;
      for (let j = 0; j < nyw; j++) {
        for (let i = 0; i < nxw; i++) {
          const la = wv.ccmp_lat[j], lo = wv.ccmp_lon[i];
          if (la < -1.05 || la > 0.05 || lo < 129.95 || lo > 131.25) continue;
          const u = uArr[j * nxw + i], v = vArr[j * nxw + i];
          if (u === null || v === null) continue;
          const scale = 0.018;
          L.polyline([[la, lo], [la + v * scale, lo + u * scale]], { color: "#111827", weight: 1.8, opacity: 0.85 }).addTo(vectorLayerGroup);
          L.circleMarker([la + v * scale, lo + u * scale], { radius: 2.2, color: "#111827", fillOpacity: 1, stroke: false }).addTo(vectorLayerGroup);
        }
      }
      return;
    }

    // Vektor kecepatan arus pasut M2 TPXO10 (stride 2 agar bersih)
    const tv = G.tpxo_vec;
    const ny = tv.lat.length, nx = tv.lon.length;
    for (let j = 0; j < ny; j += 2) {
      for (let i = 0; i < nx; i += 2) {
        const idx = j * nx + i;
        const u = tv.u_m2[idx], v = tv.v_m2[idx], um = tv.U_max[idx];
        if (u === null || v === null || um < 0.12) continue;
        const la = tv.lat[j], lo = tv.lon[i];
        const scale = 0.045;
        L.polyline([[la, lo], [la + v * scale, lo + u * scale]], { color: "#0e2433", weight: 1.5, opacity: 0.82 }).addTo(vectorLayerGroup);
        L.circleMarker([la + v * scale, lo + u * scale], { radius: 2, color: "#0e2433", fillOpacity: 0.9, stroke: false }).addTo(vectorLayerGroup);
      }
    }
  }

  function initOrRefreshMap1() {
    if (!map1Init) {
      map1Init = true;
      map1Obj = L.map("map", { center: [-0.52, 130.6], zoom: 10, minZoom: 9, maxZoom: 13 });
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
        attribution: "Tiles &copy; Esri &middot; Data: BATNAS, TPXO10, NASA MUR, NOAA CRW, CMEMS GLORYS12, Argo",
        maxZoom: 16,
      }).addTo(map1Obj);

      contourLayerGroup = L.layerGroup().addTo(map1Obj);
      vectorLayerGroup = L.layerGroup().addTo(map1Obj);
      transectLayerGroup = L.layerGroup().addTo(map1Obj);
      markerLayerGroup = L.layerGroup().addTo(map1Obj);

      // Gambar kontur isobath BATNAS vektor
      (G.contours || []).forEach((c) => {
        L.polyline(c.coords, {
          color: c.depth_m <= 100 ? "#0f4c5c" : "#334e68",
          weight: c.depth_m === 100 ? 1.3 : 0.9,
          opacity: 0.55,
          dashArray: c.depth_m >= 500 ? "3 4" : null,
        }).bindTooltip(`Isobath ${c.depth_m} m`).addTo(contourLayerGroup);
      });

      // Garis transek Selat Dampier
      const tr = D.calc.transect;
      const trCoords = tr.lat.map((la, i) => [la, tr.lon[i]]);
      L.polyline(trCoords, { color: "#c2412b", weight: 2.8, dashArray: "6 4" })
        .bindTooltip("Transek Melintang Selat Dampier").addTo(transectLayerGroup);

      // Marker Stasiun Analisis & PAAM Waisai + Float Argo
      D.calc.stations.forEach((st) => {
        L.circleMarker([st.lat, st.lon], {
          radius: 7, color: "#ffffff", weight: 2, fillColor: "#0d7377", fillOpacity: 0.95,
        }).bindPopup(`<strong>${st.name}</strong><br>${st.role}<br>h = ${st.h_m} m · U_max = ${st.U_max} m/s · log₁₀(h/U³) = ${st.sh_max}<br>DHW 2024 = ${st.dhw_2024_max} °C-mgg`)
          .on("click", () => {
            document.getElementById("st-select").value = st.id;
          })
          .addTo(markerLayerGroup);
      });

      L.circleMarker([-0.4326, 130.803], {
        radius: 6, color: "#ffffff", weight: 2, fillColor: "#b46612", fillOpacity: 0.95,
      }).bindPopup("<strong>PAAM Waisai (TPXO10)</strong><br>15 konstituen harmonik · F = " + formatNum(C.tide.formzahl, 3)).addTo(markerLayerGroup);

      D.calc.argo_points.forEach((ap) => {
        if (ap.lat < -1.1 || ap.lat > 0.2 || ap.lon < 129.8 || ap.lon > 131.4) return;
        L.circleMarker([ap.lat, ap.lon], {
          radius: 4.2, color: "#1d5b8c", weight: 1.5, fillColor: ap.year === 2024 ? "#fbbf24" : "#60a5fa", fillOpacity: 0.85,
        }).bindTooltip(`${ap.id} (${ap.date}, ${ap.season})`).addTo(markerLayerGroup);
      });

      legendCtrl = L.control({ position: "bottomleft" });
      legendCtrl.onAdd = () => L.DomUtil.create("div", "leaflet-legend");
      legendCtrl.addTo(map1Obj);

      map1Obj.on("mousemove", (e) => {
        const la = e.latlng.lat, lo = e.latlng.lng;
        const f = getActiveField();
        if (la < -1 || la > 0 || lo < 130 || lo > 131.2) {
          document.getElementById("cursor-readout").textContent = `${la.toFixed(3)}° LU/LS, ${lo.toFixed(3)}° BT (di luar kotak kajian)`;
          return;
        }
        const j = Math.max(0, Math.min(f.ny - 1, Math.round((la - f.lat[0]) / (f.lat[1] - f.lat[0]))));
        const i = Math.max(0, Math.min(f.nx - 1, Math.round((lo - f.lon[0]) / (f.lon[1] - f.lon[0]))));
        const val = f.arr[j * f.nx + i];
        const j1 = Math.max(0, Math.min(G.ny - 1, Math.round((la - G.lat[0]) / 0.01)));
        const i1 = Math.max(0, Math.min(G.nx - 1, Math.round((lo - G.lon[0]) / 0.01)));
        const hVal = G.h[j1 * G.nx + i1];
        const shVal = G.sh_max[j1 * G.nx + i1];
        document.getElementById("cursor-readout").innerHTML = val === null
          ? `<span class="mono">${Math.abs(la).toFixed(3)}° LS, ${lo.toFixed(3)}° BT</span><br>Daratan / Pulau (masking BATNAS)`
          : `<span class="mono">${Math.abs(la).toFixed(3)}° LS, ${lo.toFixed(3)}° BT</span><br><strong>${f.meta.title.split(" ")[0]}: ${formatNum(val, 2)} ${f.meta.unit}</strong> · h=${formatNum(hVal, 0)} m · χ=${formatNum(shVal, 2)}`;
      });

      renderRasterCanvas();
    } else {
      map1Obj.invalidateSize();
    }
  }

  document.getElementById("map-layer").addEventListener("change", renderRasterCanvas);
  document.getElementById("map-year").addEventListener("change", renderRasterCanvas);
  document.getElementById("map-month").addEventListener("input", (e) => {
    syncSliderVisual(e.target);
    renderRasterCanvas();
  });
  document.getElementById("chk-contours").addEventListener("change", (e) => {
    if (!map1Obj) return;
    if (e.target.checked) contourLayerGroup.addTo(map1Obj); else map1Obj.removeLayer(contourLayerGroup);
  });
  document.getElementById("chk-vectors").addEventListener("change", () => drawMapVectors(document.getElementById("map-layer").value));
  document.getElementById("chk-transect").addEventListener("change", (e) => {
    if (!map1Obj) return;
    if (e.target.checked) transectLayerGroup.addTo(map1Obj); else map1Obj.removeLayer(transectLayerGroup);
  });
  document.getElementById("chk-markers").addEventListener("change", (e) => {
    if (!map1Obj) return;
    if (e.target.checked) markerLayerGroup.addTo(map1Obj); else map1Obj.removeLayer(markerLayerGroup);
  });
  document.getElementById("map-play").addEventListener("click", () => {
    const sl = document.getElementById("map-month");
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
      return;
    }
    playTimer = setInterval(() => {
      sl.value = (Number(sl.value) + 1) % 12;
      syncSliderVisual(sl);
      renderRasterCanvas();
    }, 650);
  });

  function renderTransect() {
    const tc = themeColors();
    const tr = D.calc.transect;
    Plotly.react("transect-chart", [
      { x: tr.dist_km, y: tr.h_m.map((v) => (v === null ? 0 : -v)), name: "Dasar Laut (−h, m)", fill: "tozeroy", line: { color: "#4a5568", width: 2 }, yaxis: "y" },
      { x: tr.dist_km, y: tr.sh_max, name: "log₁₀(h/U³)", line: { color: tc.accent, width: 2.3 }, yaxis: "y2" },
      { x: tr.dist_km, y: tr.gamma_m2, name: "Kekritisan γ_M2", line: { color: tc.amber, width: 2, dash: "dash" }, yaxis: "y2" },
    ], baseLayout({
      margin: { t: 28, r: 54, b: 44, l: 54 },
      xaxis: { title: "Jarak Sepanjang Transek Selat Dampier (km)", gridcolor: tc.grid },
      yaxis: { title: "Elevasi / Kedalaman (m)", gridcolor: tc.grid },
      yaxis2: { title: "log₁₀(h/U³) & γ_M2", overlaying: "y", side: "right", showgrid: false },
    }), PLOT_CFG);
  }

  function drawMicroCanvases() {
    const mr = G.micro_res;
    const drawMicro = (cid, arr, ny, nx, vmin, vmax, pal, landVal) => {
      const c = document.getElementById(cid);
      c.width = nx; c.height = ny;
      const ctx = c.getContext("2d");
      const img = ctx.createImageData(nx, ny);
      for (let j = 0; j < ny; j++) {
        const sr = ny - 1 - j;
        for (let i = 0; i < nx; i++) {
          const val = arr[sr * nx + i];
          const p = (j * nx + i) * 4;
          if (val === null || val === landVal) {
            img.data[p] = 104; img.data[p + 1] = 98; img.data[p + 2] = 86; img.data[p + 3] = 255;
          } else {
            const [r, g, b] = samplePalette(pal, (val - vmin) / (vmax - vmin));
            img.data[p] = r; img.data[p + 1] = g; img.data[p + 2] = b; img.data[p + 3] = 255;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    };
    drawMicro("micro-batnas", mr.batnas.h, mr.batnas.shape[0], mr.batnas.shape[1], 0, 450, "bathy", -1);
    drawMicro("micro-mur", mr.mur.sst_p24, mr.mur.shape[0], mr.mur.shape[1], 29.4, 30.8, "thermal", null);
    drawMicro("micro-dhw", mr.dhw.dhw_p24, mr.dhw.shape[0], mr.dhw.shape[1], 2, 14, "dhw", null);
    if (mr.glorys && document.getElementById("micro-glorys")) {
      drawMicro("micro-glorys", mr.glorys.sst_mean, mr.glorys.shape[0], mr.glorys.shape[1], 29.0, 30.4, "thermal", null);
    }

    document.getElementById("res-table-wrap").innerHTML = buildTable(
      ["Dataset", "Resolusi", "Piksel per Pulau Mansuar", "Kecukupan Skala 1 Pulau"],
      D.calc.res_audit.map((r) => [r.dataset, `${formatNum(r.km, 2)} km`, formatNum(r.pts_per_mansuar, 1), r.status]),
      [1, 2]
    );
  }

  // ============================================================================
  // PANEL 3: STASIUN, HARMONIK, SPEKTRUM, LAG-KORELASI & PROFIL N^2
  // ============================================================================
  let stMode = "series";

  function initPanel3() {
    const sel = document.getElementById("st-select");
    sel.innerHTML = D.calc.stations.map((s) => `<option value="${s.id}">${s.name}</option>`).join("");
    sel.addEventListener("change", renderStationCharts);
    document.querySelectorAll(".st-mode-btn").forEach((b) => {
      b.addEventListener("click", () => {
        stMode = b.dataset.mode;
        document.querySelectorAll(".st-mode-btn").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
        renderStationCharts();
      });
    });
  }

  function initOrRefreshMap2() {
    if (!map2Init) {
      map2Init = true;
      map2Obj = L.map("map2", { center: [-0.45, 130.65], zoom: 9 });
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
        attribution: "Tiles &copy; Esri",
        maxZoom: 16,
      }).addTo(map2Obj);
      D.calc.stations.forEach((s) => {
        L.circleMarker([s.lat, s.lon], { radius: 8, color: "#fff", weight: 2, fillColor: "#0d7377", fillOpacity: 0.95 })
          .bindTooltip(s.name)
          .on("click", () => {
            document.getElementById("st-select").value = s.id;
            renderStationCharts();
          }).addTo(map2Obj);
      });
      L.circleMarker([-0.4326, 130.803], { radius: 6, color: "#fff", weight: 2, fillColor: "#b46612", fillOpacity: 0.95 })
        .bindTooltip("PAAM Waisai (Pasut Harmonik)").on("click", () => {
          stMode = "tide";
          document.querySelectorAll(".st-mode-btn").forEach((x) => x.setAttribute("aria-pressed", x.dataset.mode === "tide" ? "true" : "false"));
          renderStationCharts();
        }).addTo(map2Obj);
    } else {
      map2Obj.invalidateSize();
    }
  }

  function renderStationCharts() {
    const tc = themeColors();
    const id = document.getElementById("st-select").value || "dampier_east";
    const stObj = D.calc.stations.find((s) => s.id === id);
    const ts = D.timeseries.stations[id];
    document.getElementById("st-meta").innerHTML = `
      <strong>${stObj.role}</strong><br>
      Koordinat: <span class="mono">${Math.abs(stObj.lat).toFixed(2)}° LS, ${stObj.lon.toFixed(2)}° BT</span><br>
      Kedalaman BATNAS: <strong>${formatNum(stObj.h_m, 1)} m</strong> · U_max: <strong>${formatNum(stObj.U_max, 2)} m/s</strong><br>
      log₁₀(h/U³): <strong>${formatNum(stObj.sh_max, 2)}</strong> · DHW 2016: <strong>${formatNum(stObj.dhw_2016_max, 2)}</strong> · DHW 2024: <strong>${formatNum(stObj.dhw_2024_max, 2)}</strong>
    `;

    if (stMode === "series") {
      Plotly.react("st-chart-main", [
        { x: ts.dates_2024, y: ts.sst_2024, name: "MUR SST 2024 Mentah (°C)", line: { color: tc.bleach, width: 1.5 } },
        { x: ts.dates_2024, y: ts.sst_2024_lp30, name: "Filter Lolos-Rendah >30 hari", line: { color: tc.ink, width: 2.2 } },
        { x: ts.dates_2016, y: ts.sst_2016, name: "MUR SST 2016 Mentah", line: { color: tc.itide, width: 1.4, dash: "dot" } },
      ], baseLayout({ yaxis: { title: "SST (°C)", gridcolor: tc.grid }, xaxis: { title: "Tanggal", gridcolor: tc.grid } }), PLOT_CFG);

      Plotly.react("st-chart-sub", [
        { x: ts.dates_2024, y: ts.sst_2024_bp14, name: "Filter Pita 10–20 hari (Sinyal Purnama–Perbani)", line: { color: tc.accent, width: 1.8 } },
        { x: ts.dates_2024, y: ts.sst_2024_res, name: "Residu SST (Mentah − LP30)", line: { color: tc.amber, width: 1, opacity: 0.65 } },
        { x: ts.dates_dhw_2024, y: ts.dhw_2024, name: "DHW 2024 (°C-minggu)", yaxis: "y2", line: { color: tc.bleach, width: 1.7 } },
      ], baseLayout({
        margin: { t: 24, r: 52, b: 40, l: 52 },
        yaxis: { title: "Anomali Pita/Residu (°C)", gridcolor: tc.grid },
        yaxis2: { title: "DHW (°C-mgg)", overlaying: "y", side: "right", showgrid: false },
      }), PLOT_CFG);
    } else if (stMode === "tide") {
      const td = D.profiles.tide_ts;
      const cs = D.profiles.waisai_constituents.slice(0, 10);
      Plotly.react("st-chart-main", [
        { x: td.hourly_t_hr.map((h) => h / 24), y: td.hourly_eta_m, name: "Elevasi Pasut Waisai η (m)", line: { color: tc.itide, width: 1.8 } },
        { x: td.hourly_t_hr.map((h) => h / 24), y: td.hourly_u_ms, name: "Arus Ambang Dampier U (m/s)", yaxis: "y2", line: { color: tc.accent, width: 1.5 } },
      ], baseLayout({
        margin: { t: 26, r: 54, b: 44, l: 54 },
        xaxis: { title: "Hari (Siklus Purnama–Perbani 15 Hari · Formzahl F = " + formatNum(C.tide.formzahl, 3) + ")", gridcolor: tc.grid },
        yaxis: { title: "Elevasi η (m)", gridcolor: tc.grid },
        yaxis2: { title: "Kecepatan U (m/s)", overlaying: "y", side: "right", showgrid: false },
      }), PLOT_CFG);

      Plotly.react("st-chart-sub", [
        { x: cs.map((c) => c.name), y: cs.map((c) => c.amp_m), type: "bar", name: "Amplitudo Konstituen TPXO10 PAAM Waisai (m)", marker: { color: tc.accent } },
      ], baseLayout({
        margin: { t: 24, r: 20, b: 40, l: 52 },
        yaxis: { title: "Amplitudo (m)", gridcolor: tc.grid },
      }), PLOT_CFG);
    } else if (stMode === "spec") {
      const td = D.profiles.tide_ts;
      Plotly.react("st-chart-main", [
        { x: ts.spec_period_d, y: ts.spec_psd_sst, name: "PSD Residu SST 2024 (°C²/hari⁻¹)", line: { color: tc.bleach, width: 2 } },
        { x: td.spec_period_d, y: td.spec_psd_u3, name: "PSD Energi Pengaduk Pasut U³", yaxis: "y2", line: { color: tc.accent, width: 2, dash: "dash" } },
      ], baseLayout({
        margin: { t: 26, r: 54, b: 44, l: 54 },
        xaxis: { title: "Periode (hari)", type: "log", gridcolor: tc.grid },
        yaxis: { title: "Densitas Spektral SST", gridcolor: tc.grid },
        yaxis2: { title: "PSD U³ Pasut", overlaying: "y", side: "right", showgrid: false },
        shapes: [{ type: "line", x0: 14.77, x1: 14.77, y0: 0, y1: 1, yref: "paper", line: { color: tc.amber, dash: "dot", width: 1.5 } }],
      }), PLOT_CFG);

      Plotly.react("st-chart-sub", [
        { x: ts.lags_days, y: ts.lag_r_u3_sst, name: "Lag-korelasi U³ Pasut vs Residu SST 2024", line: { color: tc.accent, width: 2.2 } },
        { x: ts.lags_days, y: ts.lag_r_tau_sst, name: "Lag-korelasi Angin CCMP τ vs Residu SST 2016", line: { color: tc.itide, width: 1.8 } },
      ], baseLayout({
        margin: { t: 24, r: 20, b: 40, l: 52 },
        xaxis: { title: "Jeda Waktu (hari; + = suhu mengikuti pengadukan)", gridcolor: tc.grid },
        yaxis: { title: "Korelasi r", range: [-0.45, 0.45], gridcolor: tc.grid },
      }), PLOT_CFG);
    } else if (stMode === "profile") {
      const vp = D.profiles.vertical;
      const seaTracesT = Object.entries(vp.seasonal).map(([s, obj], idx) => ({
        x: obj.T, y: obj.z, name: `Argo 2016 ${s} (n=${obj.n_profiles}, z20=${formatNum(obj.z20_m, 0)}m)`,
        line: { width: 1.8, color: [tc.itide, tc.amber, tc.accent, tc.bleach][idx % 4] },
      }));
      seaTracesT.push({
        x: vp.profile_2024.T, y: vp.profile_2024.z,
        name: `Argo 2024 Expanded (n=${vp.profile_2024.n_profiles}, z20=${formatNum(vp.profile_2024.z20_m, 0)}m)`,
        line: { color: tc.ink, width: 2.6 },
      });
      if (vp.glorys_2024) {
        seaTracesT.push({
          x: vp.glorys_2024.T, y: vp.glorys_2024.z,
          name: `GLORYS12 3D 2024 (z20=${formatNum(vp.glorys_2024.z20_m, 0)}m)`,
          line: { color: tc.bleach, width: 2.1, dash: "dash" },
        });
        seaTracesT.push({
          x: vp.glorys_2016.T, y: vp.glorys_2016.z,
          name: `GLORYS12 3D 2016 (z20=${formatNum(vp.glorys_2016.z20_m, 0)}m)`,
          line: { color: tc.muted, width: 1.8, dash: "dot" },
        });
      }

      Plotly.react("st-chart-main", seaTracesT, baseLayout({
        xaxis: { title: "Suhu Potensial (°C)", gridcolor: tc.grid },
        yaxis: { title: "Kedalaman (m)", autorange: "reversed", gridcolor: tc.grid },
      }), PLOT_CFG);

      const seaTracesN2 = [
        { x: vp.mean_2016.N2.map((v) => v * 1e4), y: vp.mean_2016.z, name: `N² Argo 2016 (n=${vp.mean_2016.n_profiles})`, line: { width: 2, color: tc.itide } },
        { x: vp.profile_2024.N2.map((v) => v * 1e4), y: vp.profile_2024.z, name: `N² Argo 2024 Expanded (n=${vp.profile_2024.n_profiles})`, line: { width: 2.4, color: tc.bleach } },
      ];
      if (vp.glorys_2024) {
        seaTracesN2.push({ x: vp.glorys_2024.N2.map((v) => v * 1e4), y: vp.glorys_2024.z, name: "N² GLORYS12 3D 2024", line: { width: 1.9, color: tc.accent, dash: "dash" } });
      }
      Plotly.react("st-chart-sub", seaTracesN2, baseLayout({
        margin: { t: 24, r: 20, b: 40, l: 52 },
        xaxis: { title: "N² (×10⁻⁴ s⁻²)", gridcolor: tc.grid },
        yaxis: { title: "Kedalaman (m)", autorange: "reversed", range: [400, 0], gridcolor: tc.grid },
      }), PLOT_CFG);
    } else {
      // Mode baru: GLORYS12 3D (z20 musiman, suhu 0m vs 100m, arus 3D & validasi Argo)
      const vp = D.profiles.vertical;
      const gm = vp.glorys_monthly;
      const val24 = vp.glorys_validation["2024"];
      Plotly.react("st-chart-main", [
        { x: gm.months, y: gm.z20_2016, name: "Termoklin z₂₀ GLORYS12 2016 (m)", line: { color: tc.itide, width: 2.2 } },
        { x: gm.months, y: gm.z20_2024, name: "Termoklin z₂₀ GLORYS12 2024 (m)", line: { color: tc.bleach, width: 2.4 } },
        { x: gm.months, y: gm.t_100m_2024, name: "Suhu 100 m (2024, °C)", yaxis: "y2", line: { color: tc.accent, width: 1.8, dash: "dot" } },
      ], baseLayout({
        margin: { t: 26, r: 56, b: 42, l: 54 },
        xaxis: { title: `Evolusi Bulanan GLORYS12 3D (Validasi vs Argo 2024: RMSE T = ${formatNum(val24.T.rmse, 2)} °C, r = ${formatNum(val24.T.r, 3)})`, gridcolor: tc.grid },
        yaxis: { title: "Kedalaman Termoklin z₂₀ (m)", autorange: "reversed", gridcolor: tc.grid },
        yaxis2: { title: "Suhu 100 m (°C)", overlaying: "y", side: "right", showgrid: false },
      }), PLOT_CFG);

      Plotly.react("st-chart-sub", [
        { x: vp.glorys_2016.speed_ms, y: vp.glorys_2016.z, name: "Arus Latar 3D GLORYS 2016 (m/s)", line: { color: tc.itide, width: 2.1 } },
        { x: vp.glorys_2024.speed_ms, y: vp.glorys_2024.z, name: "Arus Latar 3D GLORYS 2024 (m/s)", line: { color: tc.accent, width: 2.3 } },
        { x: vp.glorys_2024.S, y: vp.glorys_2024.z, name: "Salinitas GLORYS 2024 (PSU)", xaxis: "x2", line: { color: tc.amber, width: 1.8, dash: "dash" } },
      ], baseLayout({
        margin: { t: 36, r: 22, b: 40, l: 54 },
        xaxis: { title: "Kecepatan Arus 3D √(u²+v²) (m/s)", gridcolor: tc.grid },
        xaxis2: { title: "Salinitas (PSU)", overlaying: "x", side: "top", showgrid: false },
        yaxis: { title: "Kedalaman (m)", autorange: "reversed", range: [400, 0], gridcolor: tc.grid },
      }), PLOT_CFG);
    }
  }

  // ============================================================================
  // PANEL 4: PREDIKSI VS HASIL & 5 KARTU HITUNGAN WAJIB B3
  // ============================================================================
  function initPanel4() {
    const a = D.calc.proposal_audit;
    if(a) document.getElementById("proposal-audit").textContent = `Evaluasi grid laut (bukan masker terumbu): ${a.n} sel valid, ${a.low} sel dengan log₁₀(h/U_max³) ≤ 2. Di antaranya ${a.low16} mencapai DHW ≥ 4 pada 2016, ${a.low24} pada 2024, dan ${a.low_both} pada kedua tahun. Kriteria perlindungan tidak terpenuhi pada semua sel berpotensi teraduk; tidak membuktikan pemutihan aktual. Hasil mendukung identifikasi kandidat wilayah dan arah hubungan positif; besaran korelasi menunjukkan peran faktor fisis lain.`;
    const pRows = D.calc.pred_vs_data.map((p) => [
      `<strong>${p.param}</strong><br><span class="small mono">${p.formula}</span>`,
      p.h3_pred,
      p.data_val,
      `<span>${p.status}</span>`,
      p.explain,
    ]);
    document.getElementById("pred-table-wrap").innerHTML = buildTable(
      ["Besaran & Rumus", "Prediksi awal berdasarkan teori", "Hasil Terolah Data", "Perbandingan", "Interpretasi Fisis (B4a)"],
      pRows
    );

    const cards = NARR.buildB3Cards(D.calc);
    document.getElementById("b3-cards").innerHTML = cards.map((k) => `
      <article class="b3-card">
        <div class="small" style="font-weight:700;color:var(--accent);">PERHITUNGAN #${k.no}</div>
        <h3 style="margin:3px 0 6px;">${k.title}</h3>
        <div class="formula-box">${k.formula}</div>
        <p class="small"><strong>Masukan:</strong> ${k.inputs}</p>
        <p style="font-size:13.5px;margin-bottom:6px;"><strong>Hasil:</strong> ${k.result}</p>
        <p class="small" style="margin:0;">${k.note}</p>
      </article>
    `).join("");
  }

  // ============================================================================
  // PANEL 5: UJI KLAIM & PEMISAHAN FORCING
  // ============================================================================
  function initPanel5() {
    document.getElementById("verdict-summary").textContent = NARR.claimVerdictText(D.calc);

    const evs = [
      {
        title: "Bukti 1 · Perbedaan stres panas antarzona",
        body: `Zona ambang teraduk (${formatNum(C.simpson_hunter.area_mixed_pct, 1)}% area laut, log₁₀(h/U³) = ${formatNum(C.simpson_hunter.sh_sill_mean, 2)}) memiliki DHW 2024 sebesar ${formatNum(C.dhw_peaks.mean_2024_mix, 2)} °C-minggu vs ${formatNum(C.dhw_peaks.mean_2024_lag, 2)} °C-minggu di laguna.`,
        btn: "Lihat Peta log₁₀(h/U³)",
        act: () => { activateTab(tabs[1], false); document.getElementById("map-layer").value = "sh_max"; renderRasterCanvas(); },
      },
      {
        title: "Bukti 2 · Proksi arus kuat di alur dalam",
        body: `Pada alur dalam (${formatNum(D.calc.regimes[1].h_mean_m, 0)} m, U_max = ${formatNum(D.calc.regimes[1].U_max_mean_ms, 2)} m/s), log₁₀(h/U³) = ${formatNum(C.simpson_hunter.sh_adv_mean, 2)} (> 2,7). Kriteria ini tidak menentukan tanda adveksi panas; lihat modul analisis aktual.`,
        btn: "Bandingkan Alur Advektif",
        act: () => { activateTab(tabs[2], false); document.getElementById("st-select").value = "advective_deep"; stMode = "series"; renderStationCharts(); },
      },
      {
        title: "Bukti 3 · Internal Tide Superkritis & Batas Ekman",
        body: `Sebanyak ${formatNum(C.itide.supercrit_pct, 1)}% area lereng bersifat superkritis terhadap M2 (γ_sill = ${formatNum(C.itide.gamma_m2_sill_med, 2)}), sementara pendekatan Ekman klasik terbatas di 0–1° LS (δ_E = ${formatNum(C.ekman.delta_E_05S_m, 0)} m, Ro = ${formatNum(C.ekman.rossby_Ro_05S, 1)}).`,
        btn: "Lihat Peta Kekritisan γ_M2",
        act: () => { activateTab(tabs[1], false); document.getElementById("map-layer").value = "gamma_m2"; renderRasterCanvas(); },
      },
    ];

    const wrap = document.getElementById("evidence-cards");
    wrap.innerHTML = evs.map((e, i) => `
      <div class="card">
        <h4 style="color:var(--accent);">${e.title}</h4>
        <p style="font-size:13.5px;">${e.body}</p>
        <button type="button" class="ev-link" data-ev="${i}">${e.btn} →</button>
      </div>
    `).join("");
    wrap.querySelectorAll(".ev-link").forEach((b) => b.addEventListener("click", () => evs[Number(b.dataset.ev)].act()));
  }

  function renderPanel5Charts() {
    const tc = themeColors();
    const pts = D.calc.scatter_pts;
    const byReg = (code) => pts.filter((p) => p.regime === code);
    const xLine = [0.5, 5.8];
    const yLine = xLine.map((x) => C.corr.ols_slope_dhw24 * x + C.corr.ols_intercept_dhw24);

    Plotly.react("scatter-chart", [
      { x: byReg("mix").map((p) => p.sh), y: byReg("mix").map((p) => p.dhw24), mode: "markers", name: "Arus Kuat Pengaduk (<2,7)", marker: { color: tc.accent, size: 6.5, opacity: 0.78 } },
      { x: byReg("adv").map((p) => p.sh), y: byReg("adv").map((p) => p.dhw24), mode: "markers", name: "Arus Kuat Advektif (Dalam)", marker: { color: tc.itide, symbol: "triangle-up", size: 7, opacity: 0.78 } },
      { x: byReg("lag").map((p) => p.sh), y: byReg("lag").map((p) => p.dhw24), mode: "markers", name: "Laguna / Perairan Lemah", marker: { color: tc.bleach, symbol: "square", size: 6.5, opacity: 0.75 } },
      { x: xLine, y: yLine, mode: "lines", name: `OLS r = +${formatNum(C.corr.r_dhw24_sh, 3)}`, line: { color: tc.ink, width: 2, dash: "dash" } },
    ], baseLayout({
      xaxis: { title: "Parameter Simpson–Hunter log₁₀(h/U³)", gridcolor: tc.grid },
      yaxis: { title: "Puncak DHW 2024 (°C-minggu)", gridcolor: tc.grid },
    }), PLOT_CFG);

    const ed = D.calc.ekman_diag;
    Plotly.react("ekman-chart", [
      { x: ed.map((e) => e.lat_S), y: ed.map((e) => e.delta_E_m), name: "Tebal Lapisan Ekman δ_E (m)", line: { color: tc.bleach, width: 2.3 } },
      { x: ed.map((e) => e.lat_S), y: ed.map((e) => e.rossby_Ro), name: "Bilangan Rossby Ro = U/(|f|L)", yaxis: "y2", line: { color: tc.itide, width: 2.2, dash: "dot" } },
    ], baseLayout({
      margin: { t: 28, r: 54, b: 44, l: 54 },
      xaxis: { title: "Lintang Selatan (° LS; Kajian = 0°–1° LS)", gridcolor: tc.grid },
      yaxis: { title: "δ_E (m) [Batas Ambang ~80 m]", type: "log", gridcolor: tc.grid },
      yaxis2: { title: "Bilangan Rossby Ro", overlaying: "y", side: "right", type: "log", showgrid: false },
      shapes: [{ type: "rect", x0: 0, x1: 1.0, y0: 0, y1: 1, yref: "paper", fillcolor: tc.amber, opacity: 0.14, line: { width: 0 } }],
    }), PLOT_CFG);
  }

  // ============================================================================
  // PANEL 6: KALKULATOR FISIKA + MODE UJI LISAN
  // ============================================================================
  let oralMode = false;
  let maskedA = false;
  let maskedB = false;
  let prevA = null;
  let prevB = null;

  function buildSliders(containerId, specs, onChange) {
    const el = document.getElementById(containerId);
    el.innerHTML = specs.map((s) => `
      <label class="slider-row" for="${s.id}">
        <span>${s.label}</span>
        <input type="range" id="${s.id}" min="${s.min}" max="${s.max}" step="${s.step}" value="${s.val}" aria-valuetext="${s.val} ${s.unit}">
        <output id="${s.id}-out">${formatNum(s.val, s.dec)} ${s.unit}</output>
      </label>
    `).join("");
    specs.forEach((s) => {
      const inp = document.getElementById(s.id);
      syncSliderVisual(inp);
      inp.addEventListener("input", () => {
        syncSliderVisual(inp);
        const v = Number(inp.value);
        inp.setAttribute("aria-valuetext", `${v} ${s.unit}`);
        document.getElementById(`${s.id}-out`).textContent = `${formatNum(v, s.dec)} ${s.unit}`;
        onChange();
      });
    });
  }

  function initPanel6() {
    const chk = document.getElementById("oral-mode-chk");
    chk.addEventListener("change", () => {
      oralMode = chk.checked;
      if (!oralMode) {
        maskedA = false; maskedB = false;
        document.getElementById("calcA-gate").hidden = true;
        document.getElementById("calcB-gate").hidden = true;
      }
      updateCalcA();
      updateCalcB();
    });

    buildSliders("calcA-sliders", [
      { id: "ca-h", label: "Kedalaman Ambang h (m)", min: 15, max: 350, step: 5, val: Math.round(D.calc.regimes[0].h_mean_m), dec: 0, unit: "m" },
      { id: "ca-u", label: "Kecepatan Arus Pasut U_max", min: 0.1, max: 2.4, step: 0.05, val: Number(D.calc.regimes[0].U_max_mean_ms.toFixed(2)), dec: 2, unit: "m/s" },
      { id: "ca-neap", label: "Faktor Siklus Pasut (1=Purnama, 0,5=Perbani)", min: 0.45, max: 1.15, step: 0.05, val: 1.0, dec: 2, unit: "×" },
    ], () => {
      if (oralMode) {
        maskedA = true;
        document.getElementById("calcA-gate").hidden = false;
        document.getElementById("calcA-guess-fb").textContent = "Pilih prediksi arah perubahan sebelum angka dibuka.";
      }
      updateCalcA();
    });

    buildSliders("calcB-sliders", [
      { id: "cb-s", label: "Kemiringan Dasar s = |∇h|", min: 0.002, max: 0.25, step: 0.005, val: Number(C.itide.slope_sill_med.toFixed(3)), dec: 3, unit: "" },
      { id: "cb-n", label: "Frekuensi Brunt–Väisälä N", min: 0.004, max: 0.025, step: 0.001, val: Number(C.strat.N_mean_s1.toFixed(3)), dec: 3, unit: "s⁻¹" },
      { id: "cb-lat", label: "Lintang Selatan |φ|", min: 0.1, max: 8.0, step: 0.1, val: 0.5, dec: 1, unit: "° LS" },
      { id: "cb-tau", label: "Tegangan Angin Monsun τ", min: 0.01, max: 0.12, step: 0.005, val: Number(C.ekman.tau_max_pa.toFixed(3)), dec: 3, unit: "Pa" },
    ], () => {
      if (oralMode) {
        maskedB = true;
        document.getElementById("calcB-gate").hidden = false;
        document.getElementById("calcB-guess-fb").textContent = "Pilih prediksi arah perubahan sebelum angka dibuka.";
      }
      updateCalcB();
    });

    document.querySelectorAll(".guess-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.calc === "A") {
          const nowSh = computeCalcAVals().sh;
          const isCooler = prevA ? nowSh <= prevA.sh : nowSh < 2.7;
          const ok = (btn.dataset.dir === "cooler") === isCooler;
          document.getElementById("calcA-guess-fb").textContent = ok
            ? "Tebakan TEPAT! Berikut nilai terhitungnya:"
            : "Tebakan kurang tepat — perhatikan bagaimana U³ mendominasi penyebut h/U³:";
          maskedA = false;
          updateCalcA();
        } else {
          const nowB = computeCalcBVals();
          const moreSuper = prevB ? nowB.gammaM2 >= prevB.gammaM2 : nowB.gammaM2 > 1.5;
          const ok = (btn.dataset.dir === "super") === moreSuper;
          document.getElementById("calcB-guess-fb").textContent = ok
            ? "Tebakan TEPAT! Berikut nilai terhitungnya:"
            : "Tebakan kurang tepat — cek hubungan s/c dan pembagi sin(|φ|):";
          maskedB = false;
          updateCalcB();
        }
      });
    });

    prevA = computeCalcAVals();
    prevB = computeCalcBVals();
  }

  function computeCalcAVals() {
    const h = Number(document.getElementById("ca-h").value);
    const u = Number(document.getElementById("ca-u").value) * Number(document.getElementById("ca-neap").value);
    const sh = Math.log10(h / (u ** 3));
    const dhwEst = Math.max(0, C.corr.ols_slope_dhw24 * sh + C.corr.ols_intercept_dhw24);
    const regime = sh < 2.4 ? "Teraduk Kuat (Refugia)" : (sh <= 2.7 ? "Zona Front / Transisi" : "Berlapis (Rentan DHW)");
    return { h, u, sh, dhwEst, regime };
  }

  function updateCalcA() {
    const v = computeCalcAVals();
    if (!maskedA) prevA = v;
    const out = document.getElementById("calcA-out");
    if (maskedA) {
      out.innerHTML = `<span>Status Output</span><span class="v">Terkunci (Mode Uji Lisan)</span>`;
      return;
    }
    out.innerHTML = `
      <span>Kecepatan arus efektif U_eff</span><span class="v">${formatNum(v.u, 2)} m/s</span>
      <span>Parameter Simpson–Hunter log₁₀(h/U³)</span><span class="v">${formatNum(v.sh, 2)}</span>
      <span>Klasifikasi Rezim Kolom Air</span><span class="v">${v.regime}</span>
      <span>Estimasi OLS DHW 2024</span><span class="v">${formatNum(v.dhwEst, 2)} °C-minggu</span>
    `;
    const tc = themeColors();
    const uGrid = Array.from({ length: 40 }, (_, k) => 0.15 + k * 0.055);
    const shCurve = uGrid.map((ug) => Math.log10(v.h / (ug ** 3)));
    Plotly.react("calcA-chart", [
      { x: uGrid, y: shCurve, name: `Kurva h = ${v.h} m`, line: { color: tc.accent, width: 2.2 } },
      { x: [v.u], y: [v.sh], mode: "markers", name: "Titik Anda", marker: { color: tc.bleach, size: 10 } },
    ], baseLayout({
      margin: { t: 20, r: 16, b: 40, l: 50 },
      xaxis: { title: "U_eff (m/s)", gridcolor: tc.grid },
      yaxis: { title: "log₁₀(h/U³)", range: [0, 6], gridcolor: tc.grid },
      shapes: [{ type: "line", x0: 0.15, x1: 2.3, y0: 2.7, y1: 2.7, line: { color: tc.amber, dash: "dot", width: 1.5 } }],
    }), PLOT_CFG);
  }

  function computeCalcBVals() {
    const s = Number(document.getElementById("cb-s").value);
    const N = Number(document.getElementById("cb-n").value);
    const lat = Number(document.getElementById("cb-lat").value);
    const tau = Number(document.getElementById("cb-tau").value);
    const f = 2 * 7.2921159e-5 * Math.sin(lat * Math.PI / 180);
    const omM2 = 1.405189e-4;
    const cM2 = Math.sqrt(Math.max(omM2 * omM2 - f * f, 1e-12) / Math.max(N * N - omM2 * omM2, 1e-8));
    const gammaM2 = s / cM2;
    const Rkm = (C.strat.c1_wkb_ms / f) / 1000;
    const deltaE = Math.sqrt(2 * 0.01 / f);
    const wE = (tau / (1025 * f * 25000)) * 86400;
    const Ro = 0.8 / (f * 25000);
    return { s, N, lat, tau, f, cM2, gammaM2, Rkm, deltaE, wE, Ro };
  }

  function updateCalcB() {
    const v = computeCalcBVals();
    if (!maskedB) prevB = v;
    const out = document.getElementById("calcB-out");
    if (maskedB) {
      out.innerHTML = `<span>Status Output</span><span class="v">Terkunci (Mode Uji Lisan)</span>`;
      return;
    }
    const cls = v.gammaM2 > 1.5 ? "Superkritis (Pecah)" : (v.gammaM2 >= 0.8 ? "Kritis (Bangkit)" : "Subkritis");
    out.innerHTML = `
      <span>Kemiringan sinar internal tide c(M2)</span><span class="v">${formatNum(v.cM2, 4)}</span>
      <span>Rasio Kekritisan γ_M2 = s/c(M2)</span><span class="v">${formatNum(v.gammaM2, 2)} (${cls})</span>
      <span>Radius Rossby R = c₁/|f|</span><span class="v">${formatNum(v.Rkm, 0)} km</span>
      <span>Tebal Ekman δ_E &amp; Bil. Rossby Ro</span><span class="v">${formatNum(v.deltaE, 0)} m · Ro=${formatNum(v.Ro, 1)}</span>
      <span>Upwelling Ekman formal w_E (L=25 km)</span><span class="v">${formatNum(v.wE, 1)} m/hari</span>
    `;
    const tc = themeColors();
    const lats = [0.2, 0.5, 1, 2, 4, 6, 8];
    const des = lats.map((la) => Math.sqrt(2 * 0.01 / (2 * 7.2921e-5 * Math.sin(la * Math.PI / 180))));
    Plotly.react("calcB-chart", [
      { x: lats, y: des, name: "Tebal Ekman δ_E(φ)", line: { color: tc.itide, width: 2 } },
      { x: [v.lat], y: [v.deltaE], mode: "markers", name: "Posisi Anda", marker: { color: tc.bleach, size: 10 } },
    ], baseLayout({
      margin: { t: 20, r: 16, b: 40, l: 50 },
      xaxis: { title: "Lintang Selatan (° LS)", gridcolor: tc.grid },
      yaxis: { title: "δ_E (m)", gridcolor: tc.grid },
    }), PLOT_CFG);
  }

  // ============================================================================
  // PANEL 7: SKENARIO TAMBAHAN (H8)
  // ============================================================================
  function renderPanel7() {
    document.getElementById("h8-badge").textContent = CFG.h8.badge;
    document.getElementById("h8-question").textContent = CFG.h8.question;
    document.getElementById("h8-config-note").textContent = CFG.h8.note;
    document.getElementById("h8-prose").innerHTML = NARR.format(`
      <p>Dengan kerangka Simpson–Hunter yang sama, ketika fase pasut berubah dari purnama/puncak (<em>spring</em>) menuju perbani (<em>neap</em>), interferensi destruktif antara M2 dan S2 menurunkan kecepatan arus pasut sehingga parameter <strong>log₁₀(h/U³)</strong> bergeser naik rata-rata sebesar <strong>+{c.h8.sh_shift_mean:2} unit log</strong>.</p>
      <p>Akibatnya, luas wilayah perairan yang memenuhi syarat teraduk vertikal (log₁₀(h/U³) &lt; 2,7) menyusut dari <strong>{c.h8.area_mix_spring_pct:1}%</strong> menjadi <strong>{c.h8.area_mix_neap_pct:1}%</strong> — penurunan sebesar <strong>{c.h8.shrink_pct:1}%</strong>. Apabila kondisi ini bertepatan dengan angin lemah masa peralihan monsun saat puncak gelombang panas, hanya <strong>{c.h8.neap_core_cells:0} sel inti</strong> (sekitar ambang paling dangkal dan sempit di Selat Dampier &amp; Selat Sagawin) yang tetap memenuhi ambang proksi pencampuran. Skenario ini mengestimasi potensi pencampuran, bukan perubahan suhu aktual.</p>
      <p><strong>Implikasi Zonasi:</strong> Delimitasi zona inti paling aman tidak boleh hanya mengandalkan rata-rata arus purnama; koridor yang tetap teraduk pada fase perbani merupakan kandidat untuk survei, bukan refugia yang telah terbukti.</p>
    `, C);

    const tc = themeColors();
    Plotly.react("h8-chart", [
      {
        x: ["Pasut Purnama / Puncak (Spring)", "Pasut Perbani (Neap)"],
        y: [C.h8.area_mix_spring_pct, C.h8.area_mix_neap_pct],
        type: "bar",
        name: "Zona Teraduk (< 2,7)",
        marker: { color: tc.accent },
      },
      {
        x: ["Pasut Purnama / Puncak (Spring)", "Pasut Perbani (Neap)"],
        y: [100 - C.h8.area_mix_spring_pct, 100 - C.h8.area_mix_neap_pct],
        type: "bar",
        name: "Zona Berlapis / Transisi (≥ 2,7)",
        marker: { color: tc.bleach },
      },
    ], baseLayout({
      barmode: "stack",
      yaxis: { title: "Persentase Luas Laut Kajian (%)", range: [0, 100], gridcolor: tc.grid },
    }), PLOT_CFG);
  }

  // ============================================================================
  // PANEL 8: METODE, QC, KETERBATASAN & MODUL KERJA (TANPA NAMA/NIM)
  // ============================================================================
  function initPanel8() {
    document.getElementById("ds-table-wrap").innerHTML = buildTable(
      ["Kode", "Produk & Identitas Dataset", "Sumber", "Resolusi", "Periode", "Catatan QC & Domain"],
      D.calc.datasets.map((d) => [d.kode, d.nama, d.sumber, d.resolusi, d.periode, d.catatan])
    );

    const steps = [
      `Kendali mutu (B2): pemeriksaan datum BATNAS v1.5 (MSL, ${formatNum(D.calc.qc.batnas.ocean_pts, 0)} piksel laut valid), penyaringan QC pada ${D.calc.qc.argo.n_2016} profil dalam Argo 2016 + ${D.calc.qc.argo.n_2024} profil dalam Argo 2024 Expanded (dari 47 profil, 11 bulan), serta validasi berkas lokal lengkap NOAA CRW DHW 2016 (${D.calc.qc.sat.dhw_2016_days} hari) & 2024 (${D.calc.qc.sat.dhw_2024_days} hari) dan NASA MUR SST 1 km lokal.`,
      `Harmonik & spektrum (B2): sintesis pasut per jam 15 konstituen TPXO10 PAAM Waisai (F = ${formatNum(C.tide.formzahl, 3)}), simulasi siklus 15 hari purnama–perbani, filter Butterworth lolos-rendah 30 hari & lolos-pita 10–20 hari, spektrum daya Welch, dan lag-korelasi (−20 s.d. +20 hari).`,
      `Pemetaan Simpson–Hunter, GLORYS12 3D & Internal Tide (B3 #1–#3): agregasi BATNAS ~185 m ke grid 1 km, downscaling kecepatan pasut TPXO10, perhitungan N² (UNESCO EOS-80), validasi CMEMS GLORYS12 3D penuh (thetao, so, uo, vo) terhadap Argo (RMSE T 2024 = ${formatNum(C.glorys_3d.val_2024.T.rmse, 2)} °C, r = ${formatNum(C.glorys_3d.val_2024.T.r, 3)}), c₁, c(M2, K1), dan γ = |∇h|/c.`,
      `Uji klaim & zonasi inti (B4–B5): korelasi spasial Pearson/Spearman DHW 2016/2024 & MUR SST 1 km vs log₁₀(h/U³), pemisahan sel pengaduk vs advektif dalam vs laguna, audit skala satu pulau (4 dataset), serta skor prioritas refugia BLUD UPTD Raja Ampat.`,
    ];
    document.getElementById("method-steps").innerHTML = steps.map((s) => `<li>${s}</li>`).join("");

    const limits = [
      "Resolusi spasial NOAA CRW DHW (5,5 km) dan CMEMS GLORYS12 3D (9,2 km) terlalu kasar untuk membedakan sisi hadap-arus vs sisi terlindung pada satu pulau kecil (Mansuar, Kri, Arborek).",
      "Profil Argo float in-situ 2016 & 2024 berada di perairan terbuka sisi utara/Pasifik Raja Ampat (0,04°–2,0° LU) sehingga tidak langsung merekam profil T/S di dalam celah dangkal Selat Dampier; dilengkapi dengan GLORYS12 3D.",
      "CMEMS GLORYS12 3D beresolusi bulanan (P1M-m) dan 1/12° sehingga menangkap sirkulasi latar regional (uo, vo) namun tidak menyelesaikan pecahnya internal tide frekuensi tinggi skala sub-kilometer.",
      "Angin ASCAT bulanan (erdQBstressmday) kosong pada 2023–2024 di domain kajian sehingga dipakai klimatologi multi-tahun 2016–2022 & angin harian CCMP 2016 untuk analisis Ekman.",
    ];
    document.getElementById("limits-list").innerHTML = limits.map((l) => `<li>${l}</li>`).join("");

    const recs = [
      "Pasang thermistor chain & pencatat suhu beresolusi tinggi (interval 10 menit) di ambang Tanjung Kri–Mansuar serta di dalam laguna kontrol Teluk Mayalibit selama minimal 1 siklus musiman + perbani–purnama.",
      "Lakukan pengamatan ADCP dasar (moored/vessel-mounted) melintasi ambang Selat Dampier dan Selat Sagawin untuk mengukur profil geser vertikal & pecahnya internal tide secara langsung.",
      "Lakukan survei transek CTD cepat di tepi terumbu skala sub-kilometer (< 200 m) saat puncak panas November–Desember untuk memvalidasi jejak dingin skala pulau.",
    ];
    document.getElementById("field-rec-list").innerHTML = recs.map((r) => `<li>${r}</li>`).join("");

    document.getElementById("repo-info").innerHTML = `
      Skrip pengolahan reprodusibel tersimpan di <code>scripts/01_process_all_raja_ampat.py</code> dan <code>webgis_3d/01_generate_3d_cockpit_data.py</code>, menggunakan data pada <code>data/raw/</code> dan deret turunan pada <code>data/supplement/</code>, sedangkan seluruh data turunan tersimpan di <code>dashboard/data/</code> (<code>*.js</code> &amp; <code>json/*.json</code>). <a href="../scripts/01_process_all_raja_ampat.py">Kode pengolahan utama</a> · <a href="../scripts/02_dieva_actual.py">Kode analisis adveksi dan transek</a> · <a href="../README.md">Dokumentasi metode</a>${CFG.repoUrl ? ` · <a href="${CFG.repoUrl}">Repositori proyek</a>` : (location.hostname.endsWith(".github.io") && location.pathname.split("/").filter(Boolean).length > 2 ? ` · <a href="https://github.com/${location.hostname.split(".")[0]}/${location.pathname.split("/").filter(Boolean)[0]}">Repositori proyek</a>` : "") }.
    `;
    document.getElementById("module-table-wrap").innerHTML = buildTable(
      ["Modul Kajian", "Cakupan Teknis (B1–B5)", "Jejak Skrip"],
      CFG.workflowModules.map((m) => [m.modul, m.cakupan, `<code>${m.skrip}</code>`])
    );

    document.getElementById("build-stamp").textContent = `Dihitung otomatis: ${D.calc.generated_utc}`;
  }

  // ---- Bootstrapping ----
  initPanel1();
  initPanel3();
  initPanel4();
  initPanel5();
  initPanel6();
  initPanel8();
})();
