"""Prediksi teori dari draf awal dan revisi proposal; status penguncian H3 belum dikonfirmasi."""
import numpy as np

def align_proposal(bundle, grids):
    rows=bundle['pred_vs_data']; c=bundle['calc']
    entries=[
      ('Ambang 1,7–2,3; laguna 3,4–3,6; dalam ≈ 3,2; uji ambang 1,7–2,0 dan 2,7','Sebagian besaran berada dalam rentang','Rata-rata ambang dan alur dalam dekat prediksi; laguna lebih tinggi. Ambang operasional 2,7 dan U maksimum pada hasil berbeda dari prediksi; lihat uji sensitivitas. Klasifikasi bukan pengukuran mixing.'),
      ('c(M2) 0,007–0,014; c(K1) 0,004–0,007; lereng s 0,1–0,3; γ M2 ≈ 7–43 (superkritis)','Sebagian besaran berada dalam rentang','Kemiringan karakteristik sesuai rentang, tetapi lereng dan γ hasil lebih rendah. Superkritis tidak dengan sendirinya membuktikan pecahnya gelombang atau pendinginan.'),
      ('N asumsi 0,01–0,02 s⁻¹; N² 10⁻⁴–4×10⁻⁴ s⁻²; termoklin 100–150 m; c₁ ≈ 2,0–2,4 m/s (lapisan bawah dalam)','Sebagian besaran berada dalam rentang','z₂₀ adalah proksi termoklin. GLORYS 2016 dalam rentang, 2024 lebih dalam; kedua estimasi c₁ lebih rendah. Profil regional Argo tidak membuktikan struktur setiap selat.'),
      ('M_E 8–19 m²/s; w_E 13–33 m/hari (formal, tidak realistis menurut proposal)','Skala perhitungan berbeda','Prediksi memakai skala 1° LS dan L=50 km; hasil memakai 0,5° LS dan L berbeda serta tegangan sejajar pantai. Angka formal bukan kecepatan vertikal terukur. Data angin mentah belum disertakan.'),
      ('R 800–1.900 km pada 0,5–1° LS; R ekuator ≈ 300 km; lebih besar daripada lebar selat asumsi 20–30 km','Sebagian besaran berada dalam rentang','Nilai pada 1° LS lebih rendah dari rentang prediksi; skala deformasi masih jauh melebihi lebar selat. Rotasi relatif lemah pada skala ini, bukan berarti selalu dapat diabaikan.'),
      ('Target eksploratif: sel teraduk 0,2–0,5 °C lebih dingin; r +0,3 hingga +0,6; ΔDHW ≈ 2–6 °C-minggu; amplitudo SST 14,8 hari 0,1–0,3 °C','Besaran lebih rendah dari prediksi','Korelasi positif dengan kekuatan terbatas; ΔSST dan ΔDHW lebih kecil dari prediksi. Pencampuran saja belum cukup menjelaskan distribusi stres panas. Interpolasi tidak menambah sampel independen. Sinyal 14,8 hari perlu diuji dengan deret SST harian yang sesuai; belum terverifikasi secara spasial.')]
    for row,(pred,status,explain) in zip(rows,entries): row.update(h3_pred=pred,status=status,explain=explain)
    rows[0]['formula']='log₁₀(h / U_max³), h/U³ dalam s³/m²'
    rows[3]['data_val']='; '.join(f"{e['season']}: M_E {e['M_E_formal_05S_m2s']:.3f} m²/s, w_E {e['wE_formal_05S_mday']:.2f} m/hari" for e in bundle['ekman_seasons'])+' (formal pada 0,5° LS)'
    r_eq=(c['strat']['c1_wkb_ms']/2.29e-11)**.5/1000
    rows[4]['data_val']+=f'; R ekuator ≈ {r_eq:.0f} km (β ≈ 2,29×10⁻¹¹ m⁻¹ s⁻¹, c₁ WKB)'
    s,a,b=(np.asarray(grids[k],float) for k in ['sh_max','dhw_max_16','dhw_max_24'])
    valid=np.isfinite(s)&np.isfinite(a)&np.isfinite(b); low=valid&(s<=2)
    audit=dict(n=int(valid.sum()),low=int(low.sum()),high16=int((valid&(a>=4)).sum()),high24=int((valid&(b>=4)).sum()),low16=int((low&(a>=4)).sum()),low24=int((low&(b>=4)).sum()),low_both=int((low&(a>=4)&(b>=4)).sum()))
    bundle['proposal_audit']=audit
    return rows
