# Jejak Nusantara

Gim eksplorasi 360° tebak lokasi Indonesia bertenaga **Google Street View** & **Google Maps** — dirancang dengan antarmuka bersih bergaya gim desktop modern.

## Fitur Utama

- **Google Street View 360° Asli & Dinamis**: Menggunakan panorama resmi mobil Google Street View (`2022–2026`, 4K *tiled progressive WebGL* dengan pemulihan *context* anti-crash) dan jalur jalan terhubung langsung sehingga pemain selalu mendarat di jalanan kota/pesisir Indonesia yang hidup — bukan hutan kosong.
- **Peta Tebakan Google Maps Asli**: Peta jalan dan satelit hibrida Google Maps berbahasa Indonesia (`hl=id`, `@2x` tajam) dengan minimap kanan-bawah yang ringkas dan dapat diperbesar saat diarahkan kursor.
- **8 Pilihan Peta (Termasuk Peta Khusus Manado)**:
  - **Seluruh Indonesia** (merata lintas pulau)
  - **Khusus Manado** *(Peta Spesial — Boulevard, Wenang, Sario, Wanea, Malalayang, Tikala, Paal Dua, Singkil, Tuminting, Mapanget dengan skala skor lokal terkalibrasi)*
  - **Sulawesi** *(merata di 6 provinsi: Manado, Tomohon, Bitung, Kotamobagu, Gorontalo, Palu, Mamuju, Makassar, Parepare, Toraja, Kendari, Baubau)*
  - **Jawa & Banten**, **Sumatera**, **Bali**, **Nusa Tenggara**, dan **Kalimantan**.
- **Kalibrasi Poin Ketat & Adil per Wilayah**: Tebakan jauh tidak lagi mendapat poin tinggi; skala jarak menyesuaikan luas peta yang dimainkan (Indonesia, per pulau, hingga lokal Kota Manado).
- **3 Mode Permainan**: *Klasik* (default GeoGuessr 5 ronde), *Cepat* (90 detik/ronde), dan *NMPZ* (kamera & gerak terkunci).
- **Audio Studio Prosedural (Web Audio API)**: Reverb aula stereo asli (`ConvolverNode`), musik latar *Rhodes electric piano* hangat, serta efek suara foley taktil.

## Menjalankan Lokal

```bash
npm install
npm run dev
```
