/* Konfigurasi kajian Raja Ampat. */
window.RAJA_CONFIG = {
  groupLabel: "Kelompok 17 · Tema D (Mixing Regional & Pantai)",
  stakeholder: "BLUD UPTD Pengelolaan Kawasan Konservasi Perairan Raja Ampat",
  studyArea: "Selat Dampier & Raja Ampat Bagian Tengah (130,0°–131,2° BT; 0°–1,0° LS)",
  repoUrl: "",
  h8: {
    badge: "Simulasi siklus purnama–perbani",
    question: "Bagaimana perubahan fase pasut purnama ke perbani memengaruhi proporsi sel laut yang memenuhi ambang potensi pencampuran?",
    note: "Skenario sensitivitas terhadap perubahan fase pasang surut. Variasi angin dan gelombang panas tidak disimulasikan secara dinamis; hasil menunjukkan potensi pencampuran berdasarkan parameter Simpson–Hunter.",
  },
  workflowModules: [
    {modul:"Analisis adveksi, transek dan sensitivitas (B4–B5)",cakupan:"Adveksi GLORYS native-grid, transek A–B, transpor parsial, DHW harian, sensitivitas SH dan zonasi.",skrip:"scripts/02_dieva_actual.py & analysis_actual/*"},
    {
      modul: "Modul 1 · Pasut, Harmonik & Simpson–Hunter (T1, T3)",
      cakupan: "TPXO10 15 konstituen PAAM Waisai, bilangan Formzahl, sintesis arus 24 jam & siklus 15 hari purnama–perbani, downscaling log₁₀(h/U³) ke grid BATNAS 1 km, serta uji penyusutan zona teraduk (H8).",
      skrip: "scripts/01_process_all_raja_ampat.py (bagian BATNAS & TPXO10)",
    },
    {
      modul: "Modul 2 · Stratifikasi Vertikal, GLORYS12 3D & Internal Tide (T3)",
      cakupan: "Profil T/S Argo 2016 (38 profil dalam) + Argo 2024 Expanded (42 profil dalam, 11 bulan), reanalisis 3D CMEMS GLORYS12 2016 & 2024 penuh (thetao, so, uo, vo), validasi RMSE vs Argo, N², termoklin z₂₀ musiman, c₁, dan γ = s/c (M2, K1).",
      skrip: "scripts/01_process_all_raja_ampat.py (load_argo_year, load_glorys_3d)",
    },
    {
      modul: "Modul 3 · Satelit Termal & Forcing Ekman (T3, T4)",
      cakupan: "NASA MUR SST 1 km lokal (2016 & 2024), NOAA CRW DHW harian lokal (366 hari 2016 & 361 hari 2024), filter Butterworth, spektrum Welch, lag-korelasi, serta evaluasi batas penerapan transpor/upwelling Ekman CCMP & ASCAT pada 0–1° LS.",
      skrip: "scripts/01_process_all_raja_ampat.py & scripts/notebooks/download_data_raja_ampat.ipynb",
    },
    {
      modul: "Modul 4 · Pemisahan Rezim, Zonasi Inti, Eksplorasi spasial dan visualisasi 3D (B4–B5)",
      cakupan: "Korelasi spasial DHW & MUR SST vs log₁₀(h/U³), pemetaan proksi rezim pencampuran dan sirkulasi, audit batas resolusi skala 1 pulau (BATNAS/MUR/DHW/GLORYS), indeks refugia BLUD UPTD, WebGIS 8-panel & Three.js 3D Cockpit.",
      skrip: "dashboard/* & webgis_3d/01_generate_3d_cockpit_data.py",
    },
  ],
};
