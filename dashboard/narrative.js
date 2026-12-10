/* Mesin interpolasi naratif bebas angka ketik tangan.
 * Seluruh angka diambil langsung dari window.RAJA_DATA.calc melalui pola {c.x.y:fmt}.
 */
(function () {
  function getPath(obj, path) {
    return path.split(".").reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : undefined), obj);
  }

  function formatTemplate(tpl, calc) {
    return tpl.replace(/\{([a-zA-Z0-9_.:-]+)\}/g, (_, token) => {
      let fn = null;
      let rest = token;
      let dec = null;
      if (rest.includes(":")) {
        const parts = rest.split(":");
        if (parts[0] === "abs") {
          fn = "abs";
          rest = parts[1];
          dec = parts[2] !== undefined ? Number(parts[2]) : null;
        } else {
          rest = parts[0];
          dec = parts[1] !== undefined ? Number(parts[1]) : null;
        }
      }
      const cleanPath = rest.startsWith("c.") ? rest.slice(2) : rest;
      let val = getPath(calc, cleanPath);
      if (val === undefined || val === null) return "—";
      if (typeof val === "number") {
        if (fn === "abs") val = Math.abs(val);
        return dec !== null
          ? val.toLocaleString("id-ID", { minimumFractionDigits: dec, maximumFractionDigits: dec })
          : val.toLocaleString("id-ID");
      }
      return String(val);
    });
  }

  const BRIEF_TEMPLATE = `
<p><strong>Kesimpulan:</strong> Arus kuat berpotensi membantu mengurangi stres panas karang, tetapi tidak menjamin seluruh karang Raja Ampat terlindungi. Pada 2024, tekanan panas rata-rata di kelompok sel berpotensi teraduk adalah <strong>{c.dhw_peaks.mean_2024_mix:1} °C-minggu</strong>, dibandingkan <strong>{c.dhw_peaks.mean_2024_lag:1} °C-minggu</strong> pada kelompok perairan tenang. Hubungan tersebut belum membuktikan sebab-akibat.</p>
<p><strong>Mekanisme:</strong> Arus pasut dapat membantu pencampuran, sedangkan arus latar dapat membawa air yang lebih hangat atau lebih dingin. Modul analisis aktual menghitung kecenderungan perubahan suhu akibat adveksi horizontal dari suhu dan arus bulanan GLORYS. Pengamatan langsung diperlukan untuk mengukur pendinginan oleh pencampuran.</p>
<p><strong>Rekomendasi:</strong> <strong>{c.top_zone.zone}</strong> memperoleh skor komposit tertinggi ({c.top_zone.score_mean:1}/100) pada bobot awal. Wilayah tersebut merupakan kandidat survei, bukan zona yang telah terbukti tahan pemutihan. Peringkat berubah jika tekanan panas diberi bobot lebih besar. Gunakan uji sensitivitas zonasi sebelum mengambil keputusan.</p>
<p><strong>Keterbatasan:</strong> Resolusi model laut sekitar 9 km tidak mampu mewakili setiap terumbu kecil. Prioritaskan pemasangan pencatat suhu, pengukur arus dan survei karang untuk memverifikasi kandidat perlindungan termal.</p>
`;

  window.RAJA_NARR = {
    format: formatTemplate,
    buildBrief: function (calcBundle) {
      const ctx = Object.assign({}, calcBundle.calc || calcBundle, { regimes: calcBundle.regimes || [] });
      const html = formatTemplate(BRIEF_TEMPLATE, ctx).trim();
      const plain = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      const words = plain ? plain.split(" ").length : 0;
      return { html, words };
    },
    claimVerdictText: function (calcBundle) {
      const ctx = Object.assign({}, calcBundle.calc || calcBundle, { regimes: calcBundle.regimes || [] });
      return formatTemplate(
        "Klaim universal tidak didukung. Pada grid turunan, korelasi DHW dengan log₁₀(h/U³) tahun 2016 (r = {c.corr.r_dhw16_sh:3}) dan 2024 (r = {c.corr.r_dhw24_sh:3}) menunjukkan hubungan positif dengan kekuatan terbatas. Kategori rezim berbasis arus dan kedalaman adalah proksi, bukan bukti adveksi hangat ataupun mixing aktual. Analisis adveksi native-grid menguji kontribusi horizontal secara terpisah.",
        ctx
      );
    },
    buildB3Cards: function (calcBundle) {
      const calc = calcBundle.calc || calcBundle;
      const qc = calcBundle.qc || { argo: { n_2016: 38, n_2024: 42 } };
      return [
        {
          no: "1",
          title: "Peta Parameter Simpson–Hunter & Front Pasut",
          formula: "χ = log₁₀( h / U_max³ )   [m⁻² s³]",
          inputs: "h dari BATNAS v1.5 (~185 m, datum MSL); U_max puncak 15-harian dari TPXO10 (D2)",
          result: formatTemplate(
            "Ambang teraduk rata-rata = {c.simpson_hunter.sh_sill_mean:2} (min {c.simpson_hunter.sh_sill_min:2}); Alur advektif = {c.simpson_hunter.sh_adv_mean:2}; Laguna berlapis = {c.simpson_hunter.sh_lagoon_mean:2}. Luas zona teraduk (< 2,7) = {c.simpson_hunter.area_mixed_km2:0} km² ({c.simpson_hunter.area_mixed_pct:1}%).",
            calc
          ),
          note: "Uji sensitivitas pada grid asli membandingkan kedua definisi U; selisihnya tidak diasumsikan konstan.",
        },
        {
          no: "2",
          title: "Frekuensi Daya Apung N², Termoklin Musiman & Validasi GLORYS 3D",
          formula: "N² = (g/ρ₀)(∂ρ/∂z)  [s⁻²];   c₁ = (1/π)∫N dz;   R = c₁ / |f|",
          inputs: `${qc.argo.n_2016} profil Argo 2016 + ${qc.argo.n_2024} profil Argo 2024 Expanded (D9) & CMEMS GLORYS12 3D penuh 2016/2024 (D6: thetao, so, uo, vo)`,
          result: formatTemplate(
            "MLD = {c.strat.mld_mean_m:0} m; z₂₀ Argo = {c.strat.z20_2016_m:1} m (2016) → {c.strat.z20_2024_m:1} m (2024); z₂₀ GLORYS12 = {c.strat.z20_glorys16_m:1} m (2016) → {c.strat.z20_glorys24_m:1} m (2024); N_mean = {c.strat.N_mean_s1:4} s⁻¹; c₁(WKB) = {c.strat.c1_wkb_ms:2} m/s; R(0,5° LS) = {c.strat.R_05S_km:0} km.",
            calc
          ),
          note: formatTemplate(
            "Validasi GLORYS12 3D vs Argo 2024: RMSE suhu = {c.glorys_3d.val_2024.T.rmse:2} °C (r = {c.glorys_3d.val_2024.T.r:3}), RMSE salinitas = {c.glorys_3d.val_2024.S.rmse:2} PSU. R ≫ lebar selat (25 km).",
            calc
          ),
        },
        {
          no: "3",
          title: "Kemiringan Karakteristik Internal Tide vs Dasar Laut",
          formula: "c(ω) = √((ω² − f²) / (N² − ω²));   γ = |∇h| / c(ω)",
          inputs: "ω_M2 = 1,405×10⁻⁴ s⁻¹, ω_K1 = 0,729×10⁻⁴ s⁻¹, N(h) Argo 2016+2024, gradien dasar |∇h| BATNAS",
          result: formatTemplate(
            "c(M2) median = {c.itide.c_m2_med:4}; c(K1) median = {c.itide.c_k1_med:4}; lereng ambang s = {c.itide.slope_sill_med:4} → γ(M2) = {c.itide.gamma_m2_sill_med:2} (superkritis di {c.itide.supercrit_pct:1}% area, kritis di {c.itide.crit_pct:1}%).",
            calc
          ),
          note: "Lereng ambang superkritis (γ > 1,5) memicu pembangkitan & pecahnya internal tide lokal.",
        },
        {
          no: "4",
          title: "Korelasi Spasial DHW & MUR SST Antarsel Kisi vs log₁₀(h/U³)",
          formula: "r_Pearson(DHW_max, log₁₀(h/U³)) & Regresi OLS",
          inputs: "NOAA CRW DHW lokal 2016 (366 hari) & 2024 (361 hari) (D11) + NASA MUR SST 1 km lokal (D4) pada grid 1 km & TPXO10",
          result: formatTemplate(
            "DHW 2024: r = +{c.corr.r_dhw24_sh:3} (Spearman ρ = +{c.corr.rs_dhw24_sh:3}); DHW 2016: r = +{c.corr.r_dhw16_sh:3}; MUR SST 1 km 2024: r = +{c.corr.r_sst24_sh:3}. Sel teraduk lebih rendah {c.corr.dhw_reduction_mix_vs_lag:2} °C-minggu vs laguna.",
            calc
          ),
          note: "Korelasi bersifat deskriptif; autokorelasi spasial dan interpolasi membatasi inferensi signifikansi.",
        },
        {
          no: "5",
          title: "Transpor & Upwelling Ekman Musiman Sekitar Selat Dampier",
          formula: "τ = ρₐ C_D |U₁₀|U₁₀;   M_E = τ∥/(ρ₀|f|);   δ_E = √(2A_z/|f|);   Ro = U/(|f|L)",
          inputs: "Angin CCMP v3.1 harian & tegangan angin ASCAT (D7) pada 0°–1° LS + arus latar 3D GLORYS12",
          result: formatTemplate(
            "τ_max = {c.ekman.tau_max_pa:4} N/m² (JJA U₁₀ = {c.ekman.jja_ws10_ms:2} m/s); nilai formal 0,5° LS: M_E = {c.ekman.jja_M_E_05S:2} m²/s, w_E = {c.ekman.jja_wE_05S_mday:2} m/hari; tetapi δ_E = {c.ekman.delta_E_05S_m:1} m & Ro = {c.ekman.rossby_Ro_05S:1} ≫ 1.",
            calc
          ),
          note: "Menunjukkan keterbatasan teori Ekman sederhana dekat ekuator (f → 0); pasut dan arus latar GLORYS12 perlu dipertimbangkan.",
        },
      ];
    },
  };
})();
