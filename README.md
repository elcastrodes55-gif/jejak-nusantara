# Jejak Nusantara

Gim eksplorasi jalanan 360° tebak lokasi Indonesia bergaya GeoGuessr — 100% berfokus pada kepulauan Indonesia dengan lokasi dinamis yang selalu baru dan acak di setiap ronde.

## Fitur Utama

- **Mesin Penemuan Lokasi 360° Dinamis Nusantara**: Memindai jaringan jalanan aktif Indonesia secara *real-time* melalui KartaView Public API v2 (`projection=SPHERE`, 5.7K equirectangular) dengan pengacakan kriptografis lintas Sumatera, Jawa & Banten, Bali & Nusa Tenggara, Kalimantan, dan Sulawesi — tanpa daftar lokasi statis yang berulang.
- **Anti-Cheat Token Terenkripsi**: Koordinat asli dan alamat lokasi disegel di server menggunakan AES-256-GCM hingga pemain mengunci tebakan.
- **Penampil 360° WebGL Kustom (Three.js)**: Mendukung geser 360° dengan inersia halus, zoom teleskopik (`scroll` & *pinch-to-zoom* mobile), navigasi langkah menyusuri jalanan asli, serta kompas langsung (`U · TL · T · TG · S · BD · B · BL`).
- **Peta Tebakan Indonesia Asli & Detail (Leaflet + OpenStreetMap & Esri)**: Peta asli Indonesia dari Sabang sampai Merauke lengkap dengan batas provinsi dan nama jalan hingga zoom detail, serta opsi tampilan **Peta Jalan** maupun **Satelit**.
- **3 Mode Permainan**: *Eksplorasi* (5 ronde bebas waktu), *Tantangan Cepat* (90 detik/ronde), dan *Mode NMPZ* (kamera & gerak terkunci).
- **Audio Prosedural Nusantara (Web Audio API)**: Musik latar (*BGM*) ambient pentatonis Nusantara yang menenangkan dan efek suara (*SFX*) taktil dengan kontrol volume independen.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`.
