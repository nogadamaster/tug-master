const idLessons=[
['Tuas dan semburan air','Pertahankan daya kedua mesin di atas 10% selama 2 detik.','Skala mengikuti kapal. Haluan 0°, kanan 90°, buritan 180°, kiri 270°. Setiap tuas mengendalikan satu pendorong.','Putar gagang untuk mengatur arah. Dorong untuk menambah daya dan tarik untuk menguranginya. Tuas tetap pada posisi terakhir saat dilepas.','Panah hijau dan jingga menunjukkan arah semburan air. Gaya dorong kapal berlawanan arah dengan semburan.'],
['Maju','Maju 8 m dengan perubahan haluan maksimal 12°.','Atur kedua tuas ke 0° lalu naikkan daya bersama hingga 25%. Amati garis kisi di bawah kapal.','Kurangi daya sebelum mencapai tujuan. Kapal masih meluncur saat daya nol.'],
['Mundur','Mundur 8 m dengan perubahan haluan maksimal 12°.','Turunkan daya, putar kedua tuas ke 180°, lalu naikkan daya ke 25%. Periksa ruang di belakang kapal.','Atur kedua mesin secara seimbang. Panah semburan dapat diaktifkan di Pengaturan.'],
['Memperlambat dan berhenti','Pertahankan daya 0% dan kecepatan di bawah 0,3 kn selama 3 detik.','Saat kapal melaju, turunkan daya lalu arahkan kedua tuas ke 180°. Beri daya sekitar 20% untuk mengerem.','Kembalikan daya ke nol sebelum kapal mulai mundur. Perhatikan kecepatan dan gerakan terhadap kisi.'],
['Menjaga posisi','Tetap dalam radius 3 m dari titik awal dengan kecepatan di bawah 0,5 kn selama 5 detik.','Atur tuas kiri ke 90° dan kanan ke 270° dengan daya sama sekitar 18%. Kedua gaya saling menyeimbangkan.','Amati pergeseran titik acuan. Koreksi sedikit demi sedikit saat terjadi hanyutan.'],
...['kiri','kanan'].map((d,i)=>['Belok ke '+d,'Maju minimal 3 m sambil berbelok 25° ke '+d+'.','Atur kedua tuas ke '+(i?330:30)+'° dengan daya 25%. Perhatikan arah ayunan buritan.','Kembalikan sudut secara bertahap ke 0° sebelum haluan mencapai sasaran.']),
...['kiri','kanan'].map((d,i)=>['Putar di tempat ke '+d,'Putar 45° ke '+d+' dalam radius 6 m dari titik awal.','Atur tuas kiri ke '+(i?0:180)+'° dan kanan ke '+(i?180:0)+'°. Naikkan daya keduanya hingga 30%.','Seimbangkan dorongan maju dan mundur. Kurangi daya sebelum mencapai sudut sasaran.']),
...['kiri','kanan'].map((d,i)=>['Geser ke '+d,'Geser 6 m ke '+d+' dengan perubahan haluan maksimal 15° dan pergeseran memanjang maksimal 5 m.','Atur tuas kiri ke '+(i?23:203)+'° dan kanan ke '+(i?157:337)+'°. Naikkan kedua daya perlahan hingga 35%.','Pantau haluan dan kisi. Koreksi perbedaan daya jika kapal berputar atau bergerak maju dan mundur.'])]
const idWords=Object.fromEntries(`Start|Mulai
Continue|Lanjutkan
Stages|Tahap
Stage selection|Pilih tahap
Stage|Tahap
Free practice|Latihan bebas
Free sailing|Latihan bebas
Tutorial|Tutorial
Settings|Pengaturan
Language|Bahasa
Close|Tutup
Back|Kembali
Restart|Ulangi
Resume|Lanjutkan
Pause|Jeda
Paused|Dijeda
Mission|Misi
Menu|Menu
Vessel|Kapal
Controls|Kendali
Graphics|Grafis
Display & camera|Layar dan kamera
Audio & vibration|Suara dan getaran
Low|Rendah
Medium|Sedang
High|Tinggi
Applied|Diterapkan
Active|Aktif
Loading ship|Memuat kapal
Loading failed|Gagal memuat
Retry|Coba lagi
Next stage|Tahap berikutnya
Retry from last waypoint|Ulangi dari titik terakhir
Cleared · Replay|Selesai · Ulangi
Locked|Terkunci
Replay any cleared stage. Uncleared stages are locked; use the button below to challenge the next stage.|Tahap yang selesai bisa dimainkan lagi. Tekan tombol di bawah untuk melanjutkan.
ASD tutorial|Tutorial ASD
Manoeuvre|Manuver
Watch demo|Lihat demo
Practise|Berlatih
Reference material|Referensi
Port lever|Tuas kiri
Starboard lever|Tuas kanan
Choose a manoeuvre to read its guide and suggested lever settings. Watch a demonstration, then practise in open water.|Pilih manuver untuk melihat panduan dan posisi tuas. Tonton demo lalu berlatih di perairan terbuka.
Angles use the lever dial. Grid squares are 5 m; the start marker stays fixed. Suggested settings are starting points for this game. Watch the water jets and actual movement, then trim the controls.|Sudut mengikuti skala tuas. Tiap kotak berukuran 5 m. Penanda awal tetap. Sesuaikan tuas sambil mengamati semburan air dan gerakan kapal.
Connect|Sambungkan
Connect barge|Sambungkan tongkang
Single|Tunggal
Twin|Ganda
Screw|Baling-baling
Twin ASD tug|Tunda ASD ganda
Single ASD tug|Tunda ASD tunggal
Single-screw ship|Kapal baling-baling tunggal
Twin-screw ship|Kapal baling-baling ganda
Pivot & traverse|Putar dan geser
Bow assist|Pendorong haluan
Rudder steering|Kemudi
Differential thrust|Dorongan diferensial
Bow thruster|Pendorong haluan
Port ASD|ASD kiri
Starboard ASD|ASD kanan
Neutral|Netral
Ahead|Maju
Astern|Mundur
Forward|Maju
Reverse|Mundur
Port|Kiri
Starboard|Kanan
Wind|Angin
Current|Arus
None|Tidak ada
Flood|Pasang
Ebb|Surut
Light|Lemah
Strong|Kuat
Calm|Tenang
Still|Tenang
Dock|Sandar
Side|Samping
Stern|Buritan
Hull|Kondisi
Fuel|BBM
Entry|Kecepatan masuk
Position|Posisi
Time|Waktu
Fuel used|BBM terpakai
Trip · time|Jarak · waktu
Hits · entry|Benturan · masuk
New best|Rekor baru
Final berth|Dermaga akhir
Intermediate berth|Dermaga pertama
Enter zone|Masuk zona
Waypoint|Titik
Change view|Ganti kamera
View|Kamera
Bow|Haluan
Front|Depan
Rear|Belakang
On|Aktif
Off|Nonaktif
Done|Selesai
Return|Kembali
설정|Pengaturan
한국어 / English|Bahasa
닫기|Tutup
시점변경|Ganti kamera
일시정지|Jeda
계속하기|Lanjutkan
자유연습|Latihan bebas
전진|Maju
후진|Mundur
중립|Netral
정타|Lurus
정면|Depan
후방|Belakang
연결|Sambungkan
선수 방향|Haluan
좌현 ASD|ASD kiri
우현 ASD|ASD kanan
좌현|Kiri
우현|Kanan
선수 스러스터|Pendorong haluan
방향타 핸들|Kemudi
좌현 기관|Mesin kiri
우현 기관|Mesin kanan
기관|Mesin
쌍추진|Ganda
단추진|Tunggal
내구도|Kondisi
물 분사 화살표 표시|Tampilkan panah semburan
바람|Angin
언어 선택|Pilih bahasa
충돌 진동|Getaran benturan
화면 기준|Acuan kamera
BOW|HALUAN
PORT ASD|ASD KIRI
STBD ASD|ASD KANAN
Twin ASD tug|Tunda ASD ganda
Twin ASD|ASD ganda
Single ASD|ASD tunggal
Wind and waves|Angin dan ombak
ASD sensitivity|Sensitivitas ASD
Auto|Otomatis
Rear camera|Kamera belakang
Cleared|Selesai
Device check|Cek perangkat
Effects|Efek
Engine sound|Suara mesin
Fishing|Perikanan
Slack|Air tenang
Graphics quality|Kualitas grafis
Heading up · Bow at the top|Haluan di atas
Hide levers with pad|Sembunyikan tuas saat memakai gamepad
Hide UI|Sembunyikan antarmuka
Hold the grip: sideways turns the azimuth; push/pull along the lever changes power. Diagonal motion does both. Release to hold. Arrows show water jets.|Geser ke samping untuk memutar azimut. Dorong atau tarik untuk mengatur daya. Gerakan diagonal mengatur keduanya. Lepas untuk mempertahankan posisi. Panah menunjukkan semburan air.
Home|Beranda
Portrait|Potret
Landscape|Lanskap
Hull damage · Restart|Kerusakan lambung · Ulangi
Hull integrity depleted|Lambung rusak total
Lever size|Ukuran tuas
Mini map|Peta mini
No controller · Connect and press A|Gamepad tidak terdeteksi · Hubungkan dan tekan A
No current|Tanpa arus
North up · Fixed map heading|Utara di atas · Peta tetap
Opacity|Opasitas
Flood follows the harbor route inward; ebb flows outward. Wind arrow points FROM; current arrow points TO.|Saat pasang, arus masuk ke pelabuhan. Saat surut, arus keluar. Panah angin menunjuk ke arah asal angin. Panah arus menunjuk ke arah aliran.
Flood tide|Pasang
Ebb tide|Surut
Reduce speed, leave more clearance, and try again.|Kurangi kecepatan, jaga jarak, lalu coba lagi.
Remember angle|Ingat sudut
Low · Speed / Medium · Balanced / High · Detail|Rendah · Cepat / Sedang · Seimbang / Tinggi · Detail
Test controller|Uji gamepad
Tide|Pasang surut
Two independently controlled 360° azimuth thrusters.|Dua pendorong azimut 360° dikendalikan secara terpisah.
Independent stern azimuth and latched bow thruster.|Azimut buritan dan pendorong haluan dengan posisi tetap.
One engine lever and a rudder wheel.|Satu tuas mesin dan roda kemudi.
Independent engine levers; drag the centre link to move both together.|Tuas mesin terpisah. Geser penghubung tengah untuk menggerakkan keduanya.
Changing vessel restarts the current practice.|Mengganti kapal akan mengulang latihan.
Stage clear|Tahap selesai
Connected|Terhubung
Tug|Kapal tunda
Barge|Tongkang`.split('\n').map(x=>x.split('|')))
