# Raja Ampat — Thermal Refugia Explorer

Kajian Oseanografi Pantai · Kelompok 17 · Institut Teknologi Bandung

Kajian ini mengevaluasi potensi perlindungan termal relatif terumbu karang melalui pasut, pencampuran, stratifikasi, adveksi dan dinamika stres panas di Selat Dampier dan Raja Ampat bagian tengah (130–131,2° BT; 1° LS–0°), tahun 2016 dan 2024.

## Eksplorasi
Buka `index.html` atau jalankan `python run_dashboard.py` dan gunakan alamat yang ditampilkan pada terminal. Dashboard mencakup delapan tahap kajian serta modul eksplorasi lanjutan.

## Data dan metode
- `data/raw/`: TPXO10, BATNAS, NASA MUR, GLORYS12, Argo, NOAA Coral Reef Watch.
- `data/supplement/`: data turunan pendukung, termasuk deret angin CCMP/ASCAT yang digunakan pada analisis Ekman.
- `dashboard/data/`: data turunan dan statistik untuk visualisasi.
- `outputs/tables/`: tabel analisis yang dapat diunduh.
- `scripts/01_process_all_raja_ampat.py`: pengolahan utama.
- `scripts/02_dieva_actual.py`: adveksi horizontal, transek, sensitivitas pencampuran dan zonasi.
- `scripts/03_home_mur.py`: ekspor SST bulanan untuk peta beranda.
- `scripts/notebooks/download_data_raja_ampat.ipynb`: dokumentasi akses sumber data.

GLORYS12 bulanan digunakan pada grid asli sekitar 9 km untuk sirkulasi regional. Penampang menggabungkan geometri BATNAS dengan data model; transpor dilaporkan hanya untuk bagian dengan data arus. DHW merupakan indikator stres panas permukaan, bukan observasi pemutihan. Indeks refugia bersifat relatif. Visualisasi konseptual 3D menggunakan asumsi ilustratif yang dipisahkan dari eksplorasi data model.

## Aset visual
Foto panorama: Irma Ade, *Piaynemo Island, Raja Ampat, West Papua, Indonesia*, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Piaynemo_Island,_Raja_Ampat,_West_Papua,_Indonesia.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Ilustrasi cadangan diberi label dan tidak digunakan untuk analisis.

## Penyajian
Website statis dapat dilayani melalui GitHub Pages atau server HTTP lokal. Plotly tersedia lokal; peta dasar dan beberapa fitur WebGIS menggunakan layanan daring.
