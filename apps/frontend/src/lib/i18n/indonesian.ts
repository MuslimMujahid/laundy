/**
 * Every text of the app in Indonesian, by its English text. A text that isn't
 * here doesn't compile. `{parts}` keep their names, but may change places.
 *
 * The words, always the same: order "pesanan", ticket number "nomor tiket", the
 * customer's paper "nota", service "layanan", hold "tahan", counter "kasir",
 * owner "pemilik", staff "karyawan", backup "cadangan". People are "Anda".
 */
export const indonesian = {
  // Everywhere
  "Try again": "Coba lagi",
  "Please try again": "Silakan coba lagi",
  "Trying…": "Mencoba…",
  "Check again": "Periksa lagi",
  "Checking…": "Memeriksa…",
  "Loading…": "Memuat…",
  "Saving…": "Menyimpan…",
  "Refreshing…": "Memperbarui…",
  "Refresh now": "Perbarui sekarang",
  Save: "Simpan",
  Saved: "Tersimpan",
  Cancel: "Batal",
  Close: "Tutup",
  "Go back": "Kembali",
  Done: "Selesai",
  Yes: "Ya",
  No: "Tidak",
  and: "dan",
  Someone: "Seseorang",
  "Outcome unknown": "Hasilnya belum diketahui",
  Disconnected: "Koneksi terputus",
  "Disconnected. Waiting for the network…":
    "Koneksi terputus. Menunggu jaringan…",
  "Disconnected. Nothing can be changed until the connection is back.":
    "Koneksi terputus. Tidak ada yang bisa diubah sampai koneksi kembali.",
  "Disconnected. Nothing can be saved until the connection is back.":
    "Koneksi terputus. Tidak ada yang bisa disimpan sampai koneksi kembali.",
  "Nothing was changed": "Tidak ada yang berubah",
  "Nothing is different yet.": "Belum ada yang berubah.",
  "You can make other changes once the last one has been checked.":
    "Anda bisa mengubah hal lain setelah perubahan terakhir diperiksa.",
  "You can save again once the last save has been checked.":
    "Anda bisa menyimpan lagi setelah penyimpanan terakhir diperiksa.",
  "Showing {count} of {total}": "Menampilkan {count} dari {total}",
  "Checked {time}": "Diperiksa {time}",
  "Reason: {reason}": "Alasan: {reason}",
  "Use at most 60 characters": "Paling banyak 60 karakter",
  "Use at most 100 characters": "Paling banyak 100 karakter",
  "Use at most 128 characters": "Paling banyak 128 karakter",
  "Use at most 200 characters": "Paling banyak 200 karakter",
  "Use at most 254 characters": "Paling banyak 254 karakter",

  // Days, times and amounts
  Today: "Hari ini",
  today: "hari ini",
  Tomorrow: "Besok",
  tomorrow: "besok",
  Yesterday: "Kemarin",
  yesterday: "kemarin",
  "at {time}": "pukul {time}",
  "on {date}": "pada {date}",
  Late: "Telat",
  "{minutes} min late": "Telat {minutes} menit",
  "{hours} h late": "Telat {hours} jam",
  "{hours} h {minutes} min late": "Telat {hours} jam {minutes} mnt",
  "1 day late": "Telat 1 hari",
  "{days} days late": "Telat {days} hari",
  piece: "pcs",
  pieces: "pcs",
  "1 piece": "1 pcs",
  "{count} pieces": "{count} pcs",
  Day: "Hari",
  "Two weeks earlier": "Dua minggu sebelumnya",
  "Two weeks later": "Dua minggu berikutnya",

  // The frame around every page
  "Laundy, start page": "Laundy, halaman awal",
  Menu: "Menu",
  Pages: "Halaman",
  Overview: "Ringkasan",
  Tickets: "Pesanan",
  "New ticket": "Pesanan baru",
  Payments: "Pembayaran",
  Prices: "Harga",
  Staff: "Karyawan",
  Computers: "Komputer",
  "Two-step sign-in": "Masuk dua langkah",
  "Set up two-step sign-in": "Aktifkan masuk dua langkah",
  "WhatsApp messages": "Pesan WhatsApp",
  "{name}, owner": "{name}, pemilik",
  "Sign out": "Keluar",
  "Signing out…": "Sedang keluar…",
  "Signed out.": "Anda sudah keluar.",
  "You may still be signed in": "Anda mungkin belum keluar",
  "The sign-out wasn't confirmed. Check the connection, then try again before leaving this computer.":
    "Belum ada kepastian bahwa Anda sudah keluar. Periksa koneksi, lalu coba lagi sebelum meninggalkan komputer ini.",
  "Couldn't open the shop": "Toko tidak bisa dibuka",
  "You will be signed out in a minute":
    "Sebentar lagi Anda dikeluarkan otomatis",
  "Nobody has used this computer for a while. Press any key or click to stay signed in. Otherwise, what isn't saved is lost.":
    "Komputer ini sudah lama tidak dipakai. Tekan tombol apa saja atau klik agar tetap masuk. Jika tidak, yang belum disimpan akan hilang.",
  "Trying to reach the server": "Mencoba menghubungi server",
  "Disconnected. This loads once the connection is back.":
    "Koneksi terputus. Ini akan dimuat setelah koneksi kembali.",
  "This may be out of date": "Data ini mungkin sudah tidak terbaru",
  "Can't reach the server.": "Server tidak bisa dihubungi.",
  "Last confirmed {time}.": "Terakhir dipastikan {time}.",
  "A password isn't enough here": "Di sini kata sandi saja tidak cukup",
  "This isn't a registered computer of the shop. Here, an owner also needs a code from their phone.":
    "Ini bukan komputer toko yang terdaftar. Di sini, pemilik juga perlu kode dari ponselnya.",
  "This isn't a computer of the shop": "Ini bukan komputer toko",
  "You can only work on a computer that the owner has registered. If this one is in the shop, ask the owner to register it, and then sign in again.":
    "Anda hanya bisa bekerja di komputer yang sudah didaftarkan pemilik. Jika komputer ini ada di toko, minta pemilik mendaftarkannya, lalu masuk lagi.",
  "No shop access": "Tidak ada akses ke toko",
  "This account doesn't belong to a shop, or not any more. Ask the owner for access.":
    "Akun ini tidak atau tidak lagi terhubung dengan toko. Minta akses kepada pemilik.",
  "Some records are missing": "Sebagian catatan hilang",
  "The records came back from a backup. Everything saved from {start} to {end} is lost.":
    "Catatan dipulihkan dari cadangan. Semua yang disimpan dari {start} sampai {end} hilang.",
  'Orders marked "Not checked" may have been paid or picked up since. An owner has to check each of them at the shop.':
    'Pesanan bertanda "Belum diperiksa" mungkin sudah dibayar atau diambil sejak itu. Pemilik harus memeriksanya satu per satu di toko.',
  "Orders taken in during that time aren't here at all, so take them in again at the shop. Put the old number after the customer's name, such as \"Ibu Sari (W-0017)\", so that their paper ticket can still be found.":
    'Pesanan yang diterima pada waktu itu tidak ada di sini, jadi catat lagi di toko. Tulis nomor lama setelah nama pelanggan, misalnya "Ibu Sari (W-0017)", supaya notanya masih bisa dicari.',
  "Page not found": "Halaman tidak ditemukan",
  "Return home": "Kembali ke halaman awal",

  // Signing in
  "Sign in to Laundy": "Masuk ke Laundy",
  "Sign in": "Masuk",
  "Signing in…": "Sedang masuk…",
  "Sign in again": "Masuk lagi",
  Email: "Email",
  Password: "Kata sandi",
  "Enter an email address": "Isi alamat email",
  "Enter your password": "Isi kata sandi Anda",
  "Couldn't sign in": "Tidak bisa masuk",
  "The email or password is incorrect.": "Email atau kata sandi salah.",
  "Too many attempts. Wait a moment, then try again.":
    "Terlalu banyak percobaan. Tunggu sebentar, lalu coba lagi.",
  "Check the connection, then try again.": "Periksa koneksi, lalu coba lagi.",
  "You were signed out": "Anda dikeluarkan otomatis",
  "Nobody used this computer for a while.":
    "Komputer ini sudah lama tidak dipakai.",
  "The second step took too long, or too many codes were wrong.":
    "Langkah kedua terlalu lama, atau terlalu banyak kode yang salah.",
  "Too many wrong codes. Wait 15 minutes, then sign in again.":
    "Terlalu banyak kode yang salah. Tunggu 15 menit, lalu masuk lagi.",
  "Enter a code": "Isi kode",
  "Enter a recovery code": "Isi kode pemulihan",
  "Code from your app": "Kode dari aplikasi",
  "Recovery code": "Kode pemulihan",
  "The 6 digits that your authenticator app shows for Laundy now.":
    "6 angka yang sekarang ditampilkan aplikasi autentikator untuk Laundy.",
  "One of the codes that you wrote down. Each works once.":
    "Salah satu kode yang Anda catat. Setiap kode hanya berlaku sekali.",
  "Use a recovery code": "Pakai kode pemulihan",
  "Use a code from the app": "Pakai kode dari aplikasi",
  "Start again": "Mulai dari awal",
  "Enter the 6 digits that the app shows":
    "Isi 6 angka yang ditampilkan aplikasi",
  "Enter one of your recovery codes": "Isi salah satu kode pemulihan Anda",
  "This code isn't right. Enter the newest one, and check that the time on your phone is right.":
    "Kode ini salah. Isi kode yang terbaru, dan pastikan jam di ponsel Anda benar.",
  "This recovery code isn't right, or it was used before.":
    "Kode pemulihan ini salah, atau sudah pernah dipakai.",

  // Choosing a password with a link
  "Choose a password": "Buat kata sandi",
  "Open your link again": "Buka lagi tautan Anda",
  "This page only works when it is opened with the whole link that you were given.":
    "Halaman ini hanya berfungsi jika dibuka dengan tautan lengkap yang Anda terima.",
  "New password": "Kata sandi baru",
  "At least 8 characters. Only you should know it, because what you do is recorded in your name.":
    "Minimal 8 karakter. Hanya Anda yang boleh tahu, karena semua yang Anda lakukan dicatat atas nama Anda.",
  "The same password again": "Ulangi kata sandi",
  "Use at least 8 characters": "Minimal 8 karakter",
  "This isn't the same password": "Kata sandinya tidak sama",
  "Save password": "Simpan kata sandi",
  "It isn't clear whether this was saved": "Belum jelas apakah ini tersimpan",
  "Check the connection, then save again with the same password.":
    "Periksa koneksi, lalu simpan lagi dengan kata sandi yang sama.",
  "Your password was saved": "Kata sandi Anda sudah disimpan",
  "From now on, sign in with your email address and this password.":
    "Mulai sekarang, masuk dengan alamat email dan kata sandi ini.",
  "This link doesn't work any more": "Tautan ini sudah tidak berlaku",
  "It works once, for 24 hours, and only until a newer link is made. If you have already chosen a password, sign in. Otherwise, ask the owner for a new link.":
    "Tautan hanya berlaku sekali, selama 24 jam, dan sampai tautan yang lebih baru dibuat. Jika Anda sudah membuat kata sandi, silakan masuk. Jika belum, minta tautan baru kepada pemilik.",

  // Two-step sign-in
  "Couldn't load this": "Halaman ini tidak bisa dimuat",
  "Two-step sign-in is on": "Masuk dua langkah sudah aktif",
  "You sign in with your password and a code from your phone. You can also do so outside the shop.":
    "Anda masuk dengan kata sandi dan kode dari ponsel. Ini juga bisa dilakukan di luar toko.",
  "Are you at a computer that stays in the shop? Register it, so that the staff can work on it.":
    "Apakah Anda memakai komputer yang selalu ada di toko? Daftarkan, supaya karyawan bisa bekerja di sana.",
  "Register this computer": "Daftarkan komputer ini",
  "Only owners use this. You sign in with your password.":
    "Ini hanya untuk pemilik. Anda masuk dengan kata sandi.",
  "You need a new password link first":
    "Anda perlu tautan kata sandi baru dulu",
  "This shows that it is really you, in case someone has seen your password. Ask another owner for the link, or whoever runs Laundy for you. Choose a new password with it, and set this up within a day.":
    "Ini membuktikan bahwa ini benar-benar Anda, kalau-kalau ada yang pernah melihat kata sandi Anda. Minta tautan kepada pemilik lain, atau kepada orang yang mengelola Laundy untuk Anda. Buat kata sandi baru dengan tautan itu, lalu aktifkan ini dalam waktu sehari.",
  "Start two-step sign-in": "Mulai masuk dua langkah",
  "With this on, signing in takes your password and a code from your phone. Nobody can then get in with only your password, and you can work from outside the shop. You need an authenticator app on your phone, such as Google Authenticator, and something to write on.":
    "Jika ini aktif, untuk masuk Anda perlu kata sandi dan kode dari ponsel. Tidak ada yang bisa masuk hanya dengan kata sandi Anda, dan Anda bisa bekerja dari luar toko. Anda perlu aplikasi autentikator di ponsel, misalnya Google Authenticator, dan sesuatu untuk mencatat.",
  "Your password": "Kata sandi Anda",
  Continue: "Lanjut",
  "The server's answer didn't arrive. Nothing is on yet, so try again.":
    "Jawaban server tidak sampai. Belum ada yang aktif, jadi coba lagi.",
  "Set up your phone": "Siapkan ponsel Anda",
  "It isn't on yet": "Ini belum aktif",
  "Do all three steps. What you see here is shown only now, and only you should see it.":
    "Lakukan ketiga langkahnya. Yang ada di sini hanya ditampilkan sekarang, dan hanya Anda yang boleh melihatnya.",
  "1. Add Laundy to your authenticator app":
    "1. Tambahkan Laundy ke aplikasi autentikator",
  "Scan this picture with the app. If you can't scan it, choose to enter a key in the app, and type this one:":
    "Pindai gambar ini dengan aplikasinya. Jika tidak bisa, pilih memasukkan kunci di aplikasi, lalu ketik ini:",
  "Picture to scan with an authenticator app":
    "Gambar untuk dipindai dengan aplikasi autentikator",
  "2. Write down your recovery codes": "2. Catat kode pemulihan Anda",
  "If you lose your phone, each of these lets you sign in once. Keep them on paper in a safe place, not at the counter.":
    "Jika ponsel Anda hilang, setiap kode ini bisa dipakai masuk satu kali. Simpan di kertas di tempat yang aman, jangan di kasir.",
  "3. Try it out": "3. Coba dulu",
  "I have written down the recovery codes":
    "Saya sudah mencatat kode pemulihannya",
  "Write the codes down first, then confirm it here":
    "Catat dulu kodenya, lalu centang di sini",
  "The 6 digits that the app shows for Laundy now.":
    "6 angka yang sekarang ditampilkan aplikasi untuk Laundy.",
  "Turn on two-step sign-in": "Aktifkan masuk dua langkah",
  "The server's answer didn't arrive. Check the connection, then try again. If you are asked to sign in, use a code from the app.":
    "Jawaban server tidak sampai. Periksa koneksi, lalu coba lagi. Jika Anda diminta masuk, pakai kode dari aplikasi.",
  "New phone": "Ponsel baru",
  "Set up another phone": "Pakai ponsel lain",
  "Set up another phone?": "Pakai ponsel lain?",
  "Yes, use another phone": "Ya, pakai ponsel lain",
  "The codes of your old phone and your recovery codes stop working at once. You are signed out everywhere else. Have the new phone at hand, and stay on this page until it is set up. If you leave before that, you need a new password link to go on.":
    "Kode dari ponsel lama dan kode pemulihan Anda langsung tidak berlaku. Anda dikeluarkan dari semua tempat lain. Siapkan ponsel barunya, dan tetap di halaman ini sampai selesai. Jika Anda pergi sebelum itu, Anda perlu tautan kata sandi baru untuk melanjutkan.",
  "Check first whether your old phone still works":
    "Periksa dulu apakah ponsel lama masih berlaku",
  "It is already off. Open this page again.":
    "Ini sudah tidak aktif. Buka lagi halaman ini.",
  "Your old phone may or may not still work. Checking again sends the same request once more. It can only count once.":
    "Ponsel lama Anda mungkin masih berlaku, mungkin tidak. Memeriksa lagi akan mengirim permintaan yang sama. Itu hanya dihitung sekali.",
  "Your old phone no longer works": "Ponsel lama Anda sudah tidak berlaku",
  "Set up the new one now, before you leave this page. Otherwise you need a new password link for it.":
    "Siapkan yang baru sekarang, sebelum meninggalkan halaman ini. Jika tidak, Anda perlu tautan kata sandi baru.",

  // Computers of the shop
  "Loading computers…": "Memuat komputer…",
  "Couldn't load the computers": "Komputer tidak bisa dimuat",
  "No computer is registered yet, so nobody can work in the shop.":
    "Belum ada komputer yang terdaftar, jadi belum ada yang bisa bekerja di toko.",
  "You are using {computer}. To add another computer, sign in on it with your password and a code, and open this page there.":
    "Anda memakai {computer}. Untuk menambah komputer lain, masuk di komputer itu dengan kata sandi dan kode, lalu buka halaman ini di sana.",
  "This may or may not have been saved. Checking again sends the same request once more. It can only count once.":
    "Ini mungkin sudah tersimpan, mungkin belum. Memeriksa lagi akan mengirim permintaan yang sama. Itu hanya dihitung sekali.",
  "{name} was removed": "{name} sudah dihapus",
  "Nobody can work on it any more.":
    "Tidak ada lagi yang bisa bekerja di sana.",
  "{name} is registered": "{name} sudah terdaftar",
  "Sign out now. Whoever signs in on this computer from now on works at the shop.":
    "Keluar sekarang. Mulai sekarang, siapa pun yang masuk di komputer ini bekerja di toko.",
  "You are using this one": "Anda sedang memakainya",
  "Registered {time} by {name}": "Didaftarkan {time} oleh {name}",
  "Removed {time} by {name}": "Dihapus {time} oleh {name}",
  "Removed {time} because the records came back from a backup":
    "Dihapus {time} karena catatan dipulihkan dari cadangan",
  Remove: "Hapus",
  "Remove {name}": "Hapus {name}",
  "Remove {name}?": "Hapus {name}?",
  "Yes, remove": "Ya, hapus",
  "You are using it, so you lose access too.":
    "Anda sedang memakainya, jadi Anda juga kehilangan akses.",
  "Whoever is working on it loses access at once.":
    "Siapa pun yang sedang bekerja di sana langsung kehilangan akses.",
  "Nobody can work on it until an owner registers it again.":
    "Tidak ada yang bisa bekerja di sana sampai pemilik mendaftarkannya lagi.",
  "Is this computer in the shop?": "Apakah komputer ini ada di toko?",
  "Only register a computer that stays there. On it, all staff can work with just their password. Never register your own computer or phone.":
    "Daftarkan hanya komputer yang selalu ada di sana. Di komputer itu, semua karyawan bisa bekerja hanya dengan kata sandi. Jangan daftarkan komputer atau ponsel pribadi.",
  Name: "Nama",
  "So that you recognise it in the list, such as Counter.":
    "Supaya mudah dikenali di daftar, misalnya Kasir.",
  "Give this computer a name": "Beri nama komputer ini",

  // Staff
  "Loading staff…": "Memuat karyawan…",
  "Couldn't load the staff": "Karyawan tidak bisa dimuat",
  "All staff": "Semua karyawan",
  Everyone: "Semua orang",
  "Choose someone": "Pilih seseorang",
  "Then you can change what they do, or give them a password link.":
    "Lalu Anda bisa mengubah tugasnya, atau memberinya tautan kata sandi.",
  "To give someone the owner role, or an owner a password link, you need {link}.":
    "Untuk memberi seseorang peran pemilik, atau memberi pemilik tautan kata sandi, Anda perlu {link}.",
  "two-step sign-in": "masuk dua langkah",
  Counter: "Kasir",
  Processing: "Pengerjaan",
  Owner: "Pemilik",
  "Takes in orders, records payments and hands over laundry.":
    "Menerima pesanan, mencatat pembayaran dan menyerahkan cucian.",
  "Starts and finishes the services.": "Memulai dan menyelesaikan layanan.",
  "Sets prices and staff access, corrects orders and settles disputes.":
    "Mengatur harga dan akses karyawan, memperbaiki pesanan dan menyelesaikan masalah.",
  "What do they do?": "Apa tugasnya?",
  "Choose at least one": "Pilih minimal satu",
  "Add someone": "Tambah orang",
  Add: "Tambah",
  "Enter their name": "Isi namanya",
  "Shown next to everything they record. It can't be changed later.":
    "Ditampilkan di samping semua yang dicatatnya. Tidak bisa diubah nanti.",
  "Email address": "Alamat email",
  "They sign in with it. Laundy doesn't send them anything.":
    "Dipakai untuk masuk. Laundy tidak mengirim apa pun ke sana.",
  Deactivated: "Nonaktif",
  "No password yet": "Belum punya kata sandi",
  "This is you": "Ini Anda",
  "This is you. Only another owner can change your access.":
    "Ini Anda. Hanya pemilik lain yang bisa mengubah akses Anda.",
  "Change access": "Ubah akses",
  "Change access of {name}": "Ubah akses {name}",
  "Save access": "Simpan akses",
  "This is what they do already. Change something, or cancel":
    "Tugasnya memang sudah ini. Ubah sesuatu, atau tekan Batal",
  "Make password link": "Buat tautan kata sandi",
  "New password link": "Tautan kata sandi baru",
  "for {name}": "untuk {name}",
  "Making…": "Membuat…",
  "Password link for {name}": "Tautan kata sandi untuk {name}",
  Link: "Tautan",
  "Give it only to {name}, who chooses a password with it. It works once, until {time}. It can't be shown again, but you can always make a new one.":
    "Berikan hanya kepada {name}, untuk membuat kata sandi. Berlaku sekali, sampai {time}. Tautan ini tidak bisa ditampilkan lagi, tetapi Anda selalu bisa membuat yang baru.",
  "Copy link": "Salin tautan",
  "Copied.": "Tersalin.",
  "Couldn't copy it. The link is selected, so copy it yourself.":
    "Tidak bisa disalin. Tautannya sudah terpilih, jadi salin sendiri.",
  "There is no link to pass on": "Tidak ada tautan untuk diberikan",
  "The server's answer didn't arrive. Make a link again. Earlier ones stop working.":
    "Jawaban server tidak sampai. Buat tautan lagi. Tautan sebelumnya tidak berlaku.",
  Deactivate: "Nonaktifkan",
  "Deactivate {name}": "Nonaktifkan {name}",
  "Deactivate {name}?": "Nonaktifkan {name}?",
  "Yes, deactivate": "Ya, nonaktifkan",
  "They are signed out everywhere at once and can't open the shop any more. What they recorded stays, with their name.":
    "Orang ini langsung dikeluarkan dari mana-mana dan tidak bisa membuka toko lagi. Yang pernah dicatatnya tetap ada, dengan namanya.",
  Reactivate: "Aktifkan lagi",
  "Reactivate {name}": "Aktifkan lagi {name}",
  "Reset two-step sign-in": "Reset masuk dua langkah",
  "Reset two-step sign-in of {name}": "Reset masuk dua langkah {name}",
  "Reset the two-step sign-in of {name}?": "Reset masuk dua langkah {name}?",
  "Yes, reset": "Ya, reset",
  "Do this when they lost their phone and their recovery codes. First make sure that you are really talking to them. They are signed out everywhere, and their password alone is then enough at the shop.":
    "Lakukan ini jika ponsel dan kode pemulihannya hilang. Pastikan dulu bahwa Anda benar-benar berbicara dengan orangnya. Orang ini dikeluarkan dari mana-mana, dan setelah itu kata sandi saja sudah cukup di toko.",
  "The change was not saved": "Perubahan tidak tersimpan",
  "This change may or may not have been saved. Checking again sends the same change once more. It can only count once.":
    "Perubahan ini mungkin sudah tersimpan, mungkin belum. Memeriksa lagi akan mengirim perubahan yang sama. Itu hanya dihitung sekali.",
  "The two-step sign-in of {name} is off":
    "Masuk dua langkah {name} sudah tidak aktif",
  "They were signed out everywhere. To set it up again, they need a new password link.":
    "Orang ini dikeluarkan dari mana-mana. Untuk mengaktifkannya lagi, perlu tautan kata sandi baru.",
  "Saved, but changed again since": "Tersimpan, tetapi sudah diubah lagi",
  "Another owner changed the access of {name} after you did. This page shows what counts now.":
    "Pemilik lain mengubah akses {name} setelah Anda. Halaman ini menampilkan yang berlaku sekarang.",
  "{name} was added": "{name} sudah ditambahkan",
  "They can't sign in yet. Make a password link for them and pass it on.":
    "Orang ini belum bisa masuk. Buat tautan kata sandi, lalu berikan kepadanya.",
  "The access of {name} was saved": "Akses {name} sudah disimpan",
  "{name} was deactivated": "{name} sudah dinonaktifkan",
  "From now on: {roles}.": "Mulai sekarang: {roles}.",
  "They were signed out everywhere and can't open the shop any more.":
    "Orang ini dikeluarkan dari mana-mana dan tidak bisa membuka toko lagi.",
  "Someone else changed this person first.":
    "Orang lain lebih dulu mengubah data orang ini.",
  "Someone already signs in with this email address. Use another one.":
    "Alamat email ini sudah dipakai orang lain. Pakai yang lain.",

  // Prices
  "Loading prices…": "Memuat harga…",
  "Couldn't load the prices": "Harga tidak bisa dimuat",
  "Set by {name}, {time}.": "Diatur oleh {name}, {time}.",
  "Set when the shop was set up, {time}.":
    "Diatur saat toko pertama kali disiapkan, {time}.",
  Services: "Layanan",
  "This shop has no prices yet. Add the first service, so that staff can take in orders.":
    "Toko ini belum punya harga. Tambahkan layanan pertama, supaya karyawan bisa menerima pesanan.",
  "New services": "Layanan baru",
  "New service": "Layanan baru",
  "New service {number}": "Layanan baru {number}",
  "Price in rupiah, per kg or piece": "Harga dalam rupiah, per kg atau pcs",
  "How is it counted?": "Bagaimana dihitungnya?",
  "By weight (kg)": "Per berat (kg)",
  "By piece": "Per potong (pcs)",
  "Per {unit}": "Per {unit}",
  "(rupiah per {unit})": "(rupiah per {unit})",
  "Add a service": "Tambah layanan",
  "Remove this row": "Hapus baris ini",
  Keep: "Tetap jual",
  "Stop offering": "Berhenti jual",
  "No longer offered once you save": "Tidak dijual lagi setelah Anda menyimpan",
  Changes: "Perubahan",
  "For new orders only. Saved tickets keep their prices.":
    "Hanya untuk pesanan baru. Harga di pesanan yang sudah ada tidak berubah.",
  "{before} to {after}": "{before} menjadi {after}",
  "new, {price}": "baru, {price}",
  "no longer offered": "tidak dijual lagi",
  "no longer offered, so {price} was dropped":
    "tidak dijual lagi, jadi {price} tidak dipakai",
  "Fix this price first": "Perbaiki dulu harga ini",
  "Enter whole rupiah from 1 to {most}":
    "Isi rupiah tanpa desimal, dari 1 sampai {most}",
  "Enter the name of the service": "Isi nama layanan",
  "Choose how the service is counted": "Pilih cara menghitung layanannya",
  "There is already a service with this name":
    "Sudah ada layanan dengan nama ini",
  "Save prices": "Simpan harga",
  "Prices saved": "Harga tersimpan",
  "New orders use them from now on.":
    "Mulai sekarang dipakai untuk pesanan baru.",
  "Your prices were saved, but no longer count":
    "Harga Anda tersimpan, tetapi sudah tidak berlaku",
  "The prices were changed again after that. New orders use the ones shown here.":
    "Harga diubah lagi setelah itu. Pesanan baru memakai yang ditampilkan di sini.",
  "The prices were not saved": "Harga tidak tersimpan",
  "The new prices may or may not have been saved. Checking again sends the same change once more. It can only count once.":
    "Harga baru mungkin sudah tersimpan, mungkin belum. Memeriksa lagi akan mengirim perubahan yang sama. Itu hanya dihitung sekali.",
  "Nothing is different yet. Change at least one price.":
    "Belum ada yang berubah. Ubah minimal satu harga.",
  "The prices have changed": "Harganya sudah berubah",
  "{name} set new prices while this page was open. Your changes now start from those.":
    "{name} mengatur harga baru saat halaman ini terbuka. Perubahan Anda sekarang dihitung dari harga itu.",
  "Check the new prices first.": "Periksa dulu harga barunya.",
  "I have checked the new prices": "Saya sudah memeriksa harga barunya",
  "Someone else changed the prices first.":
    "Orang lain lebih dulu mengubah harganya.",

  // Promos
  Promos: "Promo",
  Promo: "Promo",
  "No promo": "Tanpa promo",
  "New promo": "Promo baru",
  "Loading promos…": "Memuat promo…",
  "Couldn't load the promos": "Promo tidak bisa dimuat",
  "There is no promo now, so every order costs what its services cost.":
    "Sekarang tidak ada promo, jadi setiap pesanan dibayar sesuai harga layanannya.",
  Over: "Sudah berakhir",
  "Promos that are over": "Promo yang sudah berakhir",
  "Staff can give it when they take in an order. It can't be changed later, so to change it, end it and make another one.":
    "Karyawan bisa memberikannya saat menerima pesanan. Promo tidak bisa diubah nanti. Kalau perlu diubah, akhiri lalu buat yang baru.",
  "Create the promo": "Buat promo",
  "Staff and customers see it, such as Promo Januari.":
    "Dilihat karyawan dan pelanggan, misalnya Promo Januari.",
  "What does it take off?": "Potongannya berapa?",
  "A percentage": "Persentase",
  "An amount in rupiah": "Jumlah dalam rupiah",
  Percentage: "Persentase",
  "Amount in rupiah, once for each order":
    "Jumlah dalam rupiah, sekali untuk setiap pesanan",
  "Such as {example}.": "Misalnya {example}.",
  "What is it for?": "Berlaku untuk apa?",
  "The whole order": "Seluruh pesanan",
  "Only some services": "Layanan tertentu saja",
  "Which services?": "Layanan yang mana?",
  "Lowest amount in rupiah (optional)":
    "Jumlah minimum dalam rupiah (boleh kosong)",
  "What the services that it is for must cost together, before the discount.":
    "Total harga layanan yang mendapat promo, sebelum diskon.",
  "First day (optional)": "Hari pertama (boleh kosong)",
  "Without one, it starts now.": "Kalau kosong, promo mulai sekarang.",
  "Last day (optional)": "Hari terakhir (boleh kosong)",
  "Without one, it goes on until you end it.":
    "Kalau kosong, promo berlaku sampai Anda mengakhirinya.",
  "Give the promo a name": "Beri nama promonya",
  "Choose one": "Pilih salah satu",
  "Enter a whole number from 1 to 100": "Isi angka bulat dari 1 sampai 100",
  "Choose at least one service": "Pilih minimal satu layanan",
  "Enter whole rupiah, or leave it empty":
    "Isi rupiah tanpa koma, atau kosongkan",
  "This day has already passed": "Hari ini sudah lewat",
  "This is before the first day": "Ini sebelum hari pertama",
  running: "sedang berlaku",
  "not started yet": "belum mulai",
  "Made by {name}, {time}": "Dibuat oleh {name}, {time}",
  "Ended by {name}, {time}": "Diakhiri oleh {name}, {time}",
  End: "Akhiri",
  "End {name}": "Akhiri {name}",
  "End {name}?": "Akhiri {name}?",
  "Yes, end it": "Ya, akhiri",
  "New orders can't get it any more, and it can't be started again. Orders that already have it keep their discount.":
    "Pesanan baru tidak bisa mendapatkannya lagi, dan promo tidak bisa dimulai lagi. Pesanan yang sudah mendapatkannya tetap mendapat diskon.",
  "{name} has ended": "{name} sudah diakhiri",
  "{name} was created": "{name} sudah dibuat",
  "New orders can't get it any more.":
    "Pesanan baru tidak bisa mendapatkannya lagi.",
  "Staff can choose it from its first day.":
    "Karyawan bisa memilihnya mulai hari pertamanya.",
  "Staff can choose it for new orders from now on.":
    "Karyawan bisa memilihnya untuk pesanan baru mulai sekarang.",
  "{amount} off {services}": "Diskon {amount} untuk {services}",
  "{amount} off the whole order": "Diskon {amount} untuk seluruh pesanan",
  "from {amount}": "mulai {amount}",
  "Only on {day}": "Hanya {day}",
  "From {day}": "Mulai {day}",
  "Until {day}": "Sampai {day}",
  "Every day, until you end it": "Setiap hari, sampai Anda mengakhirinya",
  "Enter the services first": "Isi layanannya dulu",
  "None on this order": "Tidak ada di pesanan ini",
  "{missing} short of {minimum}": "Kurang {missing} dari {minimum}",
  "The order costs too little for it": "Harga pesanan terlalu kecil",
  "{promo} doesn't fit this order. Choose another one, or no promo":
    "{promo} tidak cocok untuk pesanan ini. Pilih yang lain, atau tanpa promo",
  "The promo can't be given any more": "Promonya sudah tidak berlaku",
  "Nothing was saved, not even a payment. Agree the total without it with the customer, then confirm it.":
    "Tidak ada yang tersimpan, termasuk pembayaran. Sepakati total tanpa promo dengan pelanggan, lalu konfirmasi.",
  Discount: "Diskon",
  "No discount": "Tanpa diskon",

  // Home delivery: what the shop offers
  "Home delivery": "Antar ke rumah",
  "This shop brings laundry to customers":
    "Toko ini mengantar cucian ke pelanggan",
  "Staff can then choose it for an order. Orders that already have it keep it when you turn this off.":
    "Karyawan lalu bisa memilihnya untuk pesanan. Pesanan yang sudah memakainya tetap diantar kalau Anda mematikan ini.",
  Rupiah: "Rupiah",
  "Remove fee {number}": "Hapus ongkos {number}",
  "Add a fee": "Tambah ongkos",
  "Add at least one fee. It can be 0.":
    "Tambahkan paling sedikit satu ongkos. Boleh 0.",
  "Give the fee a name": "Beri nama ongkos ini",
  "Another fee already has this name": "Nama ini sudah dipakai ongkos lain",
  "Enter whole rupiah from 0 to {most}":
    "Isi rupiah bulat dari 0 sampai {most}",
  "Couldn't load the settings": "Pengaturan tidak bisa dimuat",
  "Loading the settings…": "Memuat pengaturan…",
  "The settings may or may not have been saved. Checking again sends the same change once more. It can only count once.":
    "Pengaturan mungkin sudah tersimpan, mungkin belum. Memeriksa lagi mengirim perubahan yang sama sekali lagi. Perubahan itu hanya dihitung satu kali.",
  "The settings were not saved": "Pengaturan tidak tersimpan",
  "Settings saved": "Pengaturan tersimpan",
  "Staff can choose home delivery for orders from now on.":
    "Mulai sekarang karyawan bisa memilih antar ke rumah untuk pesanan.",
  "These settings have changed": "Pengaturan ini sudah berubah",
  "{name} saved other settings while this page was open. Yours start again from those.":
    "{name} menyimpan pengaturan lain saat halaman ini terbuka. Perubahan Anda dimulai lagi dari pengaturan itu.",
  "Show the new settings": "Tampilkan pengaturan baru",
  "Look at the new settings first.": "Lihat dulu pengaturan yang baru.",
  "Someone else changed the settings first.":
    "Orang lain sudah lebih dulu mengubah pengaturan.",

  // Reports
  Reports: "Laporan",
  "Loading the report…": "Memuat laporan…",
  "Couldn't load the report": "Laporan tidak bisa dimuat",
  "Reports can't be viewed here": "Laporan tidak bisa dilihat di sini",
  "Only the owner sees how the shop is doing.":
    "Hanya pemilik yang melihat perkembangan toko.",
  Period: "Periode",
  Week: "Minggu",
  Month: "Bulan",
  Dates: "Tanggal",
  "This week": "Minggu ini",
  "This month": "Bulan ini",
  "Previous week": "Minggu sebelumnya",
  "Next week": "Minggu berikutnya",
  "Previous month": "Bulan sebelumnya",
  "Next month": "Bulan berikutnya",
  "First day": "Hari pertama",
  "Last day": "Hari terakhir",
  "Show these days": "Tampilkan hari-hari ini",
  "Choose a day": "Pilih hari",
  "Choose at most a year": "Pilih paling lama setahun",
  "1 order": "1 pesanan",
  "{count} orders": "{count} pesanan",
  "{count} of {total}": "{count} dari {total}",
  "The newest {count} of {total}": "{count} terbaru dari {total}",
  "The oldest {count} of {total}": "{count} terlama dari {total}",
  "The latest {count} of {total}": "{count} paling telat dari {total}",
  "Nothing in the period before ({period})":
    "Tidak ada di periode sebelumnya ({period})",
  "About the same as {period}": "Hampir sama dengan {period}",
  "{percent}% more than {period}": "{percent}% lebih banyak dari {period}",
  "{percent}% less than {period}": "{percent}% lebih sedikit dari {period}",
  "Money received": "Uang masuk",
  "Received per day": "Uang masuk per hari",
  "Received per month": "Uang masuk per bulan",
  "Nothing yet": "Belum ada",
  "{name}: {amount}, {refunded} given back":
    "{name}: {amount}, {refunded} dikembalikan",
  "Highest on {day}": "Tertinggi {day}",
  "Highest in {month}": "Tertinggi {month}",
  "{title}. Use the arrow keys to go from one to the next.":
    "{title}. Pakai tombol panah untuk berpindah.",
  "Show as a table": "Tampilkan sebagai tabel",
  "{title}. What had no money isn't listed.":
    "{title}. Yang tidak ada uangnya tidak ditampilkan.",
  Received: "Masuk",
  "What customers brought": "Cucian yang masuk",
  "Orders taken in on these days, paid or not.":
    "Pesanan yang diterima di hari-hari ini, sudah dibayar atau belum.",
  "Worth {amount}": "Senilai {amount}",
  "By service": "Per layanan",
  "{quantity} in {orders}": "{quantity} di {orders}",
  Discounts: "Diskon",
  "Discount on {orders}": "Diskon untuk {orders}",
  "Not counted: {orders} cancelled, worth {amount}":
    "Tidak dihitung: {orders} dibatalkan, senilai {amount}",
  "Still to be paid": "Belum dibayar",
  "All unpaid orders as they are now, also from other days.":
    "Semua pesanan yang sekarang belum dibayar, juga dari hari lain.",
  "Every order is paid": "Semua pesanan sudah dibayar",
  "{orders}. None of them ready to collect.":
    "{orders}. Belum ada yang siap diambil.",
  "{orders}. {count} of them ready to collect, worth {amount}.":
    "{orders}. {count} di antaranya siap diambil, senilai {amount}.",
  "By age": "Berdasarkan umur",
  "Taken in up to 7 days ago": "Diterima sampai 7 hari lalu",
  "8 to 30 days ago": "8 sampai 30 hari lalu",
  "Longer ago": "Lebih lama",
  "Show the unpaid orders": "Tampilkan pesanan yang belum dibayar",
  "Unpaid orders": "Pesanan yang belum dibayar",
  "Taken in today": "Diterima hari ini",
  "Taken in yesterday": "Diterima kemarin",
  "Taken in {days} days ago": "Diterima {days} hari lalu",
  ready: "siap",
  "not checked": "belum diperiksa",
  "Ready when promised": "Selesai sesuai janji",
  "Orders promised for these days.":
    "Pesanan yang dijanjikan selesai di hari-hari ini.",
  "None due yet": "Belum ada yang jatuh tempo",
  "The late ones took less than a minute longer":
    "Yang telat hanya lewat kurang dari satu menit",
  "On average: {lateness}": "Rata-rata: {lateness}",
  "The promised time was moved for {orders}, and the new one counts":
    "Janji selesai {orders} dipindah, dan yang dihitung janji baru",
  Promises: "Janji selesai",
  "Ready in time": "Selesai tepat waktu",
  "Not known": "Tidak diketahui",
  "The records about it were lost": "Catatannya hilang",
  "Show the late orders": "Tampilkan pesanan yang telat",
  "Late orders": "Pesanan yang telat",
  "Still not ready": "Masih belum siap",
  "To look into": "Perlu dicek",
  "Cancelled and corrected orders, payments without a photo, discounts, and deliveries that changed a total.":
    "Pesanan yang dibatalkan dan diperbaiki, pembayaran tanpa foto, diskon, dan pengantaran yang mengubah total.",
  "Nothing on these days": "Tidak ada di hari-hari ini",
  "Show each of them": "Tampilkan satu per satu",
  "Everything to look into": "Semua yang perlu dicek",
  "The reasons are only shown at the shop.":
    "Alasannya hanya ditampilkan di toko.",
  "{count} cancelled": "{count} dibatalkan",
  "{count} cancelled ({amount} given back)":
    "{count} dibatalkan ({amount} dikembalikan)",
  "{count} corrected": "{count} diperbaiki",
  "1 payment without a photo": "1 pembayaran tanpa foto",
  "{count} payments without a photo": "{count} pembayaran tanpa foto",
  "{count} with a discount ({amount})": "{count} dengan diskon ({amount})",
  "Cancelled, {amount} given back": "Dibatalkan, {amount} dikembalikan",
  "Corrected, same total": "Diperbaiki, totalnya tetap",
  "Corrected from {before} to {after}": "Diperbaiki dari {before} ke {after}",
  "Paid {amount} without a photo": "Dibayar {amount} tanpa foto",
  "Taken in with {amount} off": "Diterima dengan diskon {amount}",
  "Delivered when planned": "Diantar sesuai rencana",
  "Home deliveries planned for these days.":
    "Pengantaran yang direncanakan pada hari-hari ini.",
  "Delivered in time": "Diantar tepat waktu",
  "Show the late deliveries": "Tampilkan pengantaran yang terlambat",
  "Late deliveries": "Pengantaran yang terlambat",
  "Still not delivered": "Masih belum diterima",
  "{count} with another delivery": "{count} dengan pengantaran diubah",
  "Delivery changed, total from {before} to {after}":
    "Pengantaran diubah, total dari {before} menjadi {after}",

  // What a nota says about the shop
  "Loading shop details…": "Memuat info toko…",
  "Couldn't load the shop details": "Info toko tidak bisa dimuat",
  "Customers read these on every nota. What you leave empty isn't shown.":
    "Pelanggan membacanya di setiap nota. Yang dikosongkan tidak ditampilkan.",
  "Texts on the nota": "Teks di nota",
  Address: "Alamat",
  "Up to 4 lines.": "Paling banyak 4 baris.",
  "Phone number": "Nomor telepon",
  "The number that customers may call or message.":
    "Nomor yang boleh ditelepon atau dikirimi pesan oleh pelanggan.",
  Terms: "Ketentuan",
  "For example what happens to laundry that nobody collects, or that is damaged. Laundy doesn't translate them. Up to 20 lines.":
    "Misalnya bagaimana jika cucian tidak diambil atau rusak. Laundy tidak menerjemahkannya. Paling banyak 20 baris.",
  Example: "Contoh",
  "How a nota looks": "Tampilan nota",
  "Enter a phone number, or leave this empty":
    "Isi nomor telepon, atau kosongkan",
  "Use at most {most} characters. Now it has {count}":
    "Paling banyak {most} karakter. Sekarang ada {count}",
  "Use at most {most} lines. Now it has {count}":
    "Paling banyak {most} baris. Sekarang ada {count}",
  "Every nota that is printed from now on has them.":
    "Mulai sekarang ada di setiap nota yang dicetak.",
  "Your texts were saved, but no longer count":
    "Teks Anda tersimpan, tetapi sudah tidak berlaku",
  "They were changed again after that. Notas show the ones on this page.":
    "Teksnya diubah lagi setelah itu. Nota menampilkan yang ada di halaman ini.",
  "The texts were not saved": "Teks tidak tersimpan",
  "The texts may or may not have been saved. Checking again sends the same change once more. It can only count once.":
    "Teksnya mungkin sudah tersimpan, mungkin belum. Memeriksa lagi akan mengirim perubahan yang sama. Itu hanya dihitung sekali.",
  "These texts have changed": "Teks ini sudah berubah",
  "{name} saved other texts while this page was open. Saving what you typed replaces all of them.":
    "{name} menyimpan teks lain saat halaman ini terbuka. Menyimpan yang Anda ketik akan mengganti semuanya.",
  "Choose which texts to go on with first.":
    "Pilih dulu teks mana yang dilanjutkan.",
  "Show the new texts": "Tampilkan teks baru",
  "Keep what I typed": "Pertahankan yang saya ketik",
  "Someone else changed them first.": "Orang lain lebih dulu mengubahnya.",

  // How the shop is doing
  "Loading the lists…": "Memuat daftar…",
  "Couldn't load the lists": "Daftar tidak bisa dimuat",
  "No data yet": "Belum ada data",
  "Work on phones may be missing": "Pekerjaan di ponsel mungkin belum masuk",
  "Phones in the shop can work without the internet. What they haven't sent yet isn't in these lists.":
    "Ponsel di toko bisa bekerja tanpa internet. Yang belum dikirim tidak ada di daftar ini.",
  "Due {time}": "Janji selesai {time}",
  "Since {time}": "Sejak {time}",
  "Not verified": "Belum dipastikan",
  "Their time has passed since the last check. They may have been finished in time.":
    "Waktunya sudah lewat sejak pemeriksaan terakhir. Mungkin sudah selesai tepat waktu.",
  "Not due yet": "Belum waktunya",
  "Nothing else is unfinished": "Tidak ada lagi yang belum selesai",
  "Late at the last check": "Telat pada pemeriksaan terakhir",
  "No overdue tickets at the last check":
    "Tidak ada pesanan telat pada pemeriksaan terakhir",

  // Payments
  "Loading the payments…": "Memuat pembayaran…",
  "Couldn't load the payments": "Pembayaran tidak bisa dimuat",
  "Payments can't be viewed here": "Pembayaran tidak bisa dilihat di sini",
  "Only the owner sees what was paid on a day.":
    "Hanya pemilik yang bisa melihat pembayaran per hari.",
  "Payments on phones may be missing":
    "Pembayaran di ponsel mungkin belum masuk",
  "Phones in the shop can work without the internet. What they haven't sent yet isn't in these totals.":
    "Ponsel di toko bisa bekerja tanpa internet. Yang belum dikirim tidak ada di jumlah ini.",
  "Previous day": "Hari sebelumnya",
  "Next day": "Hari berikutnya",
  "Some of this may be from another day":
    "Sebagian mungkin berasal dari hari lain",
  "An owner found out about these payments while checking orders after a backup. They count on the day of the check, but the money may have come in earlier.":
    "Pemilik menemukan pembayaran ini saat memeriksa pesanan setelah pemulihan cadangan. Pembayaran dihitung pada hari pemeriksaan, tetapi uangnya mungkin masuk lebih awal.",
  "No payments": "Tidak ada pembayaran",
  "1 payment": "1 pembayaran",
  "{count} payments": "{count} pembayaran",
  "By method": "Per cara bayar",
  "By staff member": "Per karyawan",
  "{amount} given back, {left} left": "{amount} dikembalikan, sisa {left}",
  "{amount} given back, {excess} more than came in":
    "{amount} dikembalikan, {excess} lebih banyak dari yang masuk",
  "Gave back {amount}{how}": "Mengembalikan {amount}{how}",
  "Every payment": "Semua pembayaran",
  "Given back for cancelled orders": "Dikembalikan untuk pesanan yang batal",
  "Recorded while checking the order after a backup":
    "Dicatat saat memeriksa pesanan setelah pemulihan cadangan",
  Cash: "Tunai",
  Transfer: "Transfer",
  "Method not recorded": "Cara bayar tidak dicatat",
  "in cash": "tunai",
  "by transfer": "lewat transfer",
  "by QRIS": "lewat QRIS",
  "How did the customer pay?": "Bagaimana pelanggan membayar?",
  "Choose how the customer paid first.": "Pilih dulu cara pelanggan membayar.",
  "Photo of the customer's screen": "Foto layar ponsel pelanggan",
  "Check the amount, the shop's name and the time on it.":
    "Periksa jumlah, nama toko dan waktu yang tertera.",
  "Take a photo": "Ambil foto",
  "Choose a picture": "Pilih gambar",
  "Picture from this device": "Gambar dari perangkat ini",
  "No photo": "Tanpa foto",
  "With a photo": "Dengan foto",
  "With a photo, which can only be opened at the shop":
    "Dengan foto, yang hanya bisa dibuka di toko",
  "Use another photo": "Pakai foto lain",
  "Add the photo first.": "Tambahkan dulu fotonya.",
  "Add a photo after all": "Tetap tambahkan foto",
  "Why is there no photo?": "Mengapa tidak ada foto?",
  "Write down why there is no photo.": "Tulis mengapa tidak ada foto.",
  "Such as a broken camera. The owner can read this. Leave out customer details.":
    "Misalnya kamera rusak. Pemilik bisa membacanya. Jangan tulis data pelanggan.",
  "Check the reason first.": "Periksa dulu alasannya.",
  "This picture can't be read. Choose a JPEG or PNG.":
    "Gambar ini tidak bisa dibaca. Pilih JPEG atau PNG.",
  Camera: "Kamera",
  "Take the photo": "Ambil foto",
  "Starting the camera…": "Menyalakan kamera…",
  "Close the camera": "Tutup kamera",
  "The camera is blocked. Allow it for this page in the browser, or choose a picture instead.":
    "Kamera diblokir. Izinkan untuk halaman ini di browser, atau pilih gambar saja.",
  "This device has no camera. Choose a picture instead.":
    "Perangkat ini tidak punya kamera. Pilih gambar saja.",
  "The camera didn't start. Another app may be using it. Try again, or choose a picture instead.":
    "Kamera tidak menyala. Mungkin sedang dipakai aplikasi lain. Coba lagi, atau pilih gambar saja.",
  "The camera only works over a secure connection (https). Choose a picture instead.":
    "Kamera hanya berfungsi lewat koneksi aman (https). Pilih gambar saja.",
  "The photo couldn't be taken. Try again, or choose a picture instead.":
    "Foto tidak bisa diambil. Coba lagi, atau pilih gambar saja.",
  "View photo": "Lihat foto",
  "Hide photo": "Tutup foto",
  "of the payment for {reference}": "pembayaran {reference}",
  "Loading the photo…": "Memuat foto…",
  "The photo couldn't be loaded": "Foto tidak bisa dimuat",
  "Disconnected. The photo loads once the connection is back.":
    "Koneksi terputus. Foto akan dimuat setelah koneksi kembali.",
  "What the customer showed as proof of the payment":
    "Bukti pembayaran yang ditunjukkan pelanggan",

  // Taking in an order
  "Loading rates…": "Memuat harga…",
  "Loading the new rates…": "Memuat harga baru…",
  "Couldn't load the rates": "Harga tidak bisa dimuat",
  "Tickets can't be taken in here": "Pesanan tidak bisa diterima di sini",
  "This account has no role at this shop yet. Ask the owner for one.":
    "Akun ini belum punya peran di toko ini. Mintalah kepada pemilik.",
  "Customer name": "Nama pelanggan",
  "Phone number (optional)": "Nomor telepon (opsional)",
  "Enter the customer's name": "Isi nama pelanggan",
  "Been here before": "Pernah ke sini",
  "Customers who have been here before": "Pelanggan yang pernah ke sini",
  "{phone}, last here {time}": "{phone}, terakhir ke sini {time}",
  "No phone number": "Tanpa nomor telepon",
  "Earlier customers can't be looked up right now. Type the details instead.":
    "Pelanggan lama sedang tidak bisa dicari. Ketik saja datanya.",
  "Send WhatsApp messages": "Kirim pesan WhatsApp",
  "Ask the customer first. They get one now, one when they have paid, and one when everything is ready.":
    "Tanyakan dulu kepada pelanggan. Pesan dikirim sekarang, saat sudah dibayar, dan saat semuanya siap.",
  "Enter a mobile number for WhatsApp, such as 0812 3456 7890, or untick the messages":
    "Isi nomor ponsel untuk WhatsApp, misalnya 0812 3456 7890, atau hapus centang pesannya",
  "Enter a quantity for at least one service":
    "Isi jumlah untuk minimal satu layanan",
  "Enter a weight above 0 with at most 2 decimals, such as 2.5":
    "Isi berat di atas 0 dengan paling banyak 2 angka desimal, misalnya 2,5",
  "Enter a whole number of pieces above 0":
    "Isi jumlah pcs yang bulat di atas 0",
  "Promised for": "Janji selesai",
  "Promised for {time}": "Janji selesai {time}",
  "Promised for {time}.": "Janji selesai {time}.",
  "Keep {time}": "Tetap {time}",
  "Other time": "Waktu lain",
  "{date}, {time} ({place} time)": "{date}, {time} (waktu {place})",
  Time: "Jam",
  "Shop time ({place}), such as 14:30": "Jam toko ({place}), misalnya 14.30",
  "Enter a date and time": "Isi tanggal dan jam",
  "Choose a time later than now": "Pilih waktu setelah sekarang",
  "When do they pay?": "Kapan pelanggan membayar?",
  Now: "Sekarang",
  "On collection": "Saat diambil",
  "Before it leaves": "Sebelum diantar",
  "Ask the customer, then choose one": "Tanyakan kepada pelanggan, lalu pilih",
  Total: "Total",
  "No name yet": "Belum ada nama",
  "No promise yet": "Belum ada janji selesai",
  "No services yet": "Belum ada layanan",
  "Save and print": "Simpan dan cetak",
  "Save without printing": "Simpan tanpa mencetak",
  "{total} received, save and print": "{total} diterima, simpan dan cetak",
  "Confirm {total}, save and print": "Setujui {total}, simpan dan cetak",
  "The last ticket may or may not have been saved, together with its payment. Don't write it again, and don't ask for the money again, until this has been checked.":
    "Pesanan terakhir beserta pembayarannya mungkin sudah tersimpan, mungkin belum. Jangan tulis lagi dan jangan minta uangnya lagi sampai ini diperiksa.",
  "No save was found": "Tidak ada yang tersimpan",
  "Check the details, then save again. If the first save still arrives, you won't get a second ticket or a second payment.":
    "Periksa datanya, lalu simpan lagi. Jika simpanan pertama tetap sampai, pesanan dan pembayarannya tidak akan jadi dua.",
  "The rates have changed": "Harganya sudah berubah",
  "Nothing was saved, not even a payment. Agree the new total with the customer, then confirm it.":
    "Tidak ada yang tersimpan, termasuk pembayaran. Sepakati total baru dengan pelanggan, lalu setujui.",
  "An earlier save went through as {link}":
    "Simpanan sebelumnya sudah masuk sebagai {link}",
  "What you just entered is different and was not saved. Open that ticket to compare. Only continue if this is another order.":
    "Yang baru Anda isi berbeda dan tidak tersimpan. Buka pesanan itu untuk membandingkan. Lanjutkan hanya jika ini pesanan lain.",
  "Compare this with the earlier ticket before saving.":
    "Bandingkan dengan pesanan sebelumnya sebelum menyimpan.",
  "This is another order": "Ini pesanan lain",
  "The ticket was not saved": "Pesanan tidak tersimpan",
  "Ticket saved": "Pesanan tersimpan",
  "Paid{how} to {name} {time}": "Lunas{how}, diterima {name} {time}",
  "Not paid yet": "Belum lunas",
  "One paper on the bag, one for the customer":
    "Satu kertas untuk tas, satu untuk pelanggan",
  "Write this on the bag": "Tulis ini di tas",
  "Open {reference}": "Buka {reference}",

  // Paper
  "Print papers": "Cetak nota",
  "Print again": "Cetak lagi",
  "Print nota": "Cetak nota",
  "Print bag paper": "Cetak kertas tas",
  "Disconnected. Nothing can be printed until the connection is back.":
    "Koneksi terputus. Tidak ada yang bisa dicetak sampai koneksi kembali.",
  "Nothing was printed.": "Tidak ada yang dicetak.",
  "Nothing was printed, because the server didn't confirm that it is up to date. Try again.":
    "Tidak ada yang dicetak, karena server belum memastikan datanya terbaru. Coba lagi.",
  "This order was cancelled, so there is nothing to pay or collect.":
    "Pesanan ini dibatalkan, jadi tidak ada yang perlu dibayar atau diambil.",
  "This ticket came back from a backup. It may have been paid or handed over since, so an owner has to check it first.":
    "Pesanan ini dipulihkan dari cadangan. Mungkin sudah dibayar atau diserahkan sejak itu, jadi pemilik harus memeriksanya dulu.",

  // Lists of orders, and searching them
  "Ticket lists": "Daftar pesanan",
  "All tickets": "Semua pesanan",
  "Loading tickets…": "Memuat pesanan…",
  "Couldn't load the list": "Daftar tidak bisa dimuat",
  "Show more": "Tampilkan lagi",
  Unfinished: "Belum selesai",
  "No unfinished tickets": "Tidak ada pesanan yang belum selesai",
  Overdue: "Telat",
  "No overdue tickets": "Tidak ada pesanan yang telat",
  "Awaiting collection": "Siap diambil",
  "No tickets awaiting collection": "Tidak ada pesanan yang siap diambil",
  "Not checked": "Belum diperiksa",
  "Every ticket has been checked": "Semua pesanan sudah diperiksa",
  "On hold": "Ditahan",
  "Call the customer": "Telepon pelanggan",
  Cancelled: "Dibatalkan",
  Collected: "Sudah diambil",
  "Ready since": "Siap sejak",
  Ready: "Siap",
  "Not started": "Belum dimulai",
  "In progress": "Dikerjakan",
  "Left: {services}": "Sisa: {services}",
  "{phone}, taken in {time}": "{phone}, diterima {time}",
  "Taken in {time}": "Diterima {time}",
  "Taken in": "Diterima",
  Paid: "Lunas",
  "Not paid": "Belum lunas",
  "Given back": "Uang kembali",
  Promised: "Janji",
  Search: "Cari",
  "Find a ticket": "Cari pesanan",
  "Ticket number, name or phone": "Nomor tiket, nama atau telepon",
  "Part of a name, at least 4 digits of a phone number, or a whole ticket number":
    "Sebagian nama, minimal 4 angka nomor telepon, atau nomor tiket lengkap",
  "Type at least 2 characters": "Ketik minimal 2 karakter",
  "Type at most 100 characters": "Ketik paling banyak 100 karakter",
  "Clear search": "Hapus pencarian",
  "Search results": "Hasil pencarian",
  "Results for “{query}”": "Hasil untuk “{query}”",
  "Searching…": "Mencari…",
  "Couldn't search": "Pencarian gagal",
  "No ticket matches. Check the spelling, or the label on the bag.":
    "Tidak ada pesanan yang cocok. Periksa ejaannya, atau label di tas.",
  "1 match, newest first": "1 hasil, terbaru dulu",
  "{count} matches, newest first": "{count} hasil, terbaru dulu",
  "Showing the newest {count} of {total} matches. Type more to find the right one.":
    "Menampilkan {count} terbaru dari {total} hasil. Ketik lebih lengkap untuk menemukan yang tepat.",
  "Choose a ticket": "Pilih pesanan",
  "Or search by the number on the bag, a name, or at least 4 digits of a phone number.":
    "Atau cari dengan nomor di tas, nama, atau minimal 4 angka nomor telepon.",
  "Tickets can't be viewed here": "Pesanan tidak bisa dilihat di sini",
  "Tickets can only be opened at the shop. You can see which ones are late in the {link}.":
    "Pesanan hanya bisa dibuka di toko. Anda bisa melihat mana yang telat di {link}.",
  overview: "ringkasan",
  Deliveries: "Pengantaran",
  "Nothing is ready to be brought to a customer": "Tidak ada yang siap diantar",
  "On its way": "Sedang diantar",
  Planned: "Rencana",

  // One order
  Ticket: "Pesanan",
  "Loading ticket…": "Memuat pesanan…",
  "Couldn't load the ticket": "Pesanan tidak bisa dimuat",
  "No ticket has the reference {reference}":
    "Tidak ada pesanan dengan nomor {reference}",
  "Check the label on the bag, then search again.":
    "Periksa label di tas, lalu cari lagi.",
  "What to do": "Yang harus dilakukan",
  "Next: start the {service}": "Berikutnya: mulai {service}",
  "Next: finish the {service}": "Berikutnya: selesaikan {service}",
  "Next: take the payment": "Berikutnya: terima pembayaran",
  "Next: hand over the laundry": "Berikutnya: serahkan cucian",
  "This order is {late}.": "{late}.",
  "The other service is ready.": "Layanan lainnya sudah siap.",
  "The other two services are ready.": "Dua layanan lainnya sudah siap.",
  "The other {count} services are ready.":
    "{count} layanan lainnya sudah siap.",
  "{left} of {total} services are left.": "Sisa {left} dari {total} layanan.",
  "The customer pays the whole amount, {amount}.":
    "Pelanggan membayar seluruhnya, {amount}.",
  "Compare the bag with the customer's ticket first.":
    "Cocokkan dulu tas dengan nota pelanggan.",
  "The customer has no ticket. Compare the bag with the accepted proof first.":
    "Pelanggan tidak punya nota. Cocokkan dulu tas dengan bukti yang diterima.",
  "Payments are recorded on this shop's designated phone.":
    "Pembayaran dicatat di ponsel khusus toko ini.",
  "Collections are confirmed on this shop's designated phone.":
    "Pengambilan dikonfirmasi di ponsel khusus toko ini.",
  "Nothing can be changed until the connection is back.":
    "Tidak ada yang bisa diubah sampai koneksi kembali.",
  "No payment can be recorded until the connection is back.":
    "Pembayaran tidak bisa dicatat sampai koneksi kembali.",
  "No collection can be confirmed until the connection is back. Don't hand over the laundry yet.":
    "Pengambilan tidak bisa dikonfirmasi sampai koneksi kembali. Jangan serahkan cuciannya dulu.",

  // Its three answers
  "Ready?": "Siap?",
  "Paid?": "Lunas?",
  "Hand over?": "Serahkan?",
  "Collected?": "Sudah diambil?",
  "Not yet": "Belum",
  "No, wait": "Jangan dulu",
  "No, on hold": "Tidak, ditahan",
  "Not known yet": "Belum diketahui",
  "Total not known": "Total belum diketahui",
  "{count} of {total} left: {services}":
    "Sisa {count} dari {total}: {services}",
  "The service is done": "Layanannya sudah selesai",
  "Both services are done": "Kedua layanan sudah selesai",
  "All {count} services are done": "Semua {count} layanan sudah selesai",
  "{amount} to pay": "{amount} harus dibayar",
  "{amount}{how} to {record}": "{amount}{how}, diterima {record}",
  "Confirmed by {record}": "Dikonfirmasi {record}",
  "Recorded by {name}'s check": "Dicatat oleh pemeriksaan {name}",
  "Collected already": "Sudah diambil sebelumnya",
  "Collected already, {time}": "Sudah diambil sebelumnya, {time}",
  "Not done in the backup": "Belum selesai di cadangan",
  "Done in the backup": "Sudah selesai di cadangan",
  "Not paid in the backup": "Belum lunas di cadangan",
  "Check the last change first": "Periksa dulu perubahan terakhir",
  "Check before asking again": "Periksa dulu sebelum menagih lagi",
  "Check before taking money": "Periksa dulu sebelum menerima uang",
  "An owner has to check it first": "Pemilik harus memeriksanya dulu",
  "Don't hand it over yet": "Jangan serahkan dulu",
  "Settle it below": "Selesaikan di bawah",
  "The owner has to settle it": "Pemilik harus menyelesaikannya",
  "Check the hold first": "Periksa dulu penahanannya",
  "Finish the services first": "Selesaikan dulu layanannya",
  "Finish the {service} first": "Selesaikan dulu {service}",
  "Check the payment first": "Periksa dulu pembayarannya",
  "Take the payment first": "Terima dulu pembayarannya",
  "Compare the number first": "Cocokkan dulu nomornya",
  "Wait for the connection first": "Tunggu dulu koneksinya",
  "Send out?": "Kirim?",
  "Delivered?": "Sudah diterima?",
  "{receiver} received it, recorded by {record}":
    "Diterima {receiver}, dicatat oleh {record}",

  // Its services
  Start: "Mulai",
  Finish: "Selesaikan",
  Reopen: "Buka lagi",
  "{quantity} at {price}": "{quantity} × {price}",
  "Started {service}": "{service} dimulai",
  "Finished {service}": "{service} selesai",
  "Reopened {service}": "{service} dibuka lagi",
  "Reopen {service}": "Buka lagi {service}",
  "Why is {service} being reopened?": "Mengapa {service} dibuka lagi?",
  "Enter why this is being reopened": "Isi mengapa ini dibuka lagi",
  "Saved: {change}.": "Tersimpan: {change}.",
  "This change may or may not have been saved.":
    "Perubahan ini mungkin sudah tersimpan, mungkin belum.",
  "Try again. If the first attempt still arrives, it won't count twice.":
    "Coba lagi. Jika percobaan pertama tetap sampai, tidak akan dihitung dua kali.",
  "This service had already changed": "Layanan ini sudah berubah lebih dulu",
  "Your change was not saved. Check the service and the history before going on.":
    "Perubahan Anda tidak tersimpan. Periksa layanan dan riwayatnya sebelum melanjutkan.",
  "You can change services again once the last change has been checked.":
    "Layanan bisa diubah lagi setelah perubahan terakhir diperiksa.",
  "This order may have just been cancelled. Don't work on it until that has been checked.":
    "Pesanan ini mungkin baru saja dibatalkan. Jangan dikerjakan sampai ini diperiksa.",

  // Its payment
  Payment: "Pembayaran",
  "Record payment": "Catat pembayaran",
  "Have you received {amount} in full?":
    "Apakah {amount} sudah diterima seluruhnya?",
  "A recorded payment can't be changed. It only goes back if the whole order is cancelled.":
    "Pembayaran yang dicatat tidak bisa diubah. Uangnya hanya kembali jika seluruh pesanan dibatalkan.",
  "Yes, record payment": "Ya, catat pembayaran",
  "The payment was not recorded": "Pembayaran tidak tercatat",
  "Record it again. If the first attempt still arrives, it won't count twice.":
    "Catat lagi. Jika percobaan pertama tetap sampai, tidak akan dihitung dua kali.",
  "This payment may or may not have been recorded. Don't ask for the money again until this has been checked.":
    "Pembayaran ini mungkin sudah tercatat, mungkin belum. Jangan minta uangnya lagi sampai ini diperiksa.",
  "This ticket had already been paid": "Pesanan ini sudah dibayar sebelumnya",
  "Nothing was recorded a second time. Don't take the money again.":
    "Tidak ada yang dicatat dua kali. Jangan terima uangnya lagi.",
  "Your payment was not recorded": "Pembayaran Anda tidak tercatat",
  "The order was cancelled first. If you took the customer's money, give it back.":
    "Pesanan ini lebih dulu dibatalkan. Jika Anda sudah menerima uang pelanggan, kembalikan.",
  "This ticket may have just been corrected or cancelled. No payment can be recorded until that has been checked.":
    "Pesanan ini mungkin baru saja diperbaiki atau dibatalkan. Pembayaran tidak bisa dicatat sampai ini diperiksa.",
  "Disconnected. No payment can be recorded until the connection is back.":
    "Koneksi terputus. Pembayaran tidak bisa dicatat sampai koneksi kembali.",
  "A payment can't be sent without its method":
    "Pembayaran tidak bisa dikirim tanpa cara bayarnya",
  "Check a payment": "Periksa pembayaran",
  "These tickets have a payment that may or may not have been recorded. Don't ask for the money again before you open the ticket.":
    "Pembayaran pesanan ini mungkin sudah tercatat, mungkin belum. Jangan minta uangnya lagi sebelum membuka pesanannya.",

  // Handing it over
  Collection: "Pengambilan",
  "Start collection": "Mulai pengambilan",
  "Is this the right laundry?": "Apakah ini cucian yang benar?",
  "A confirmed collection can't be undone.":
    "Pengambilan yang sudah dikonfirmasi tidak bisa diurungkan.",
  "If the customer has lost their ticket, cancel and put it on hold instead.":
    "Jika nota pelanggan hilang, tekan Batal lalu tahan pesanannya.",
  "The customer has lost their ticket. {name} accepted this proof:":
    "Nota pelanggan hilang. {name} menerima bukti ini:",
  "{reference} is on the customer's ticket and on the label of every bag":
    "{reference} tertulis di nota pelanggan dan di label setiap tas",
  "{reference} is on the label of every bag, and this is the customer whose proof was accepted":
    "{reference} tertulis di label setiap tas, dan ini pelanggan yang buktinya diterima",
  "Tick the box to continue.": "Centang kotaknya untuk melanjutkan.",
  "Confirm collection": "Konfirmasi pengambilan",
  "Hand over the laundry now": "Serahkan cuciannya sekarang",
  "Give the customer everything on this ticket.":
    "Berikan semua yang ada di pesanan ini kepada pelanggan.",
  "This collection had been recorded": "Pengambilan ini sudah tercatat",
  "If the laundry is still here, hand it over now. If the customer already has it, there is nothing left to do.":
    "Jika cuciannya masih di sini, serahkan sekarang. Jika sudah di tangan pelanggan, tidak ada lagi yang perlu dilakukan.",
  "Don't hand anything over": "Jangan serahkan apa pun",
  "This ticket had already been collected. Your confirmation was not recorded.":
    "Pesanan ini sudah diambil sebelumnya. Konfirmasi Anda tidak dicatat.",
  "Outcome unknown. Don't hand over the laundry yet":
    "Hasilnya belum diketahui. Jangan serahkan cuciannya dulu",
  "This collection may or may not have been recorded.":
    "Pengambilan ini mungkin sudah tercatat, mungkin belum.",
  "The collection was not recorded. Don't hand over the laundry yet":
    "Pengambilan tidak tercatat. Jangan serahkan cuciannya dulu",
  "Confirm it again. If the first attempt still arrives, it won't count twice.":
    "Konfirmasi lagi. Jika percobaan pertama tetap sampai, tidak akan dihitung dua kali.",
  "Disconnected. No collection can be confirmed until the connection is back. Don't hand over the laundry yet.":
    "Koneksi terputus. Pengambilan tidak bisa dikonfirmasi sampai koneksi kembali. Jangan serahkan cuciannya dulu.",
  "Check a collection": "Periksa pengambilan",
  "These tickets have a collection that may or may not have been recorded. Don't hand over the laundry before you open the ticket.":
    "Pengambilan pesanan ini mungkin sudah tercatat, mungkin belum. Jangan serahkan cuciannya sebelum membuka pesanannya.",

  // Bringing an order to the customer
  "How does the customer get it back?":
    "Bagaimana cucian kembali ke pelanggan?",
  "Collects at the shop": "Diambil di toko",
  "As the courier needs it: street, number and area.":
    "Lengkap untuk kurir: jalan, nomor, dan daerah.",
  "How to find it": "Petunjuk arah",
  "How to find it (optional)": "Petunjuk arah (opsional)",
  "Such as the colour of the gate. The courier reads this.":
    "Misalnya warna pagar. Kurir membaca ini.",
  "Planned delivery": "Rencana antar",
  "Delivery fee": "Ongkos antar",
  "Enter a phone number for the delivery":
    "Isi nomor telepon untuk pengantaran",
  "Enter the address": "Isi alamatnya",
  "Use at most 300 characters": "Paling banyak 300 karakter",
  "Choose what the delivery costs": "Pilih ongkos antarnya",
  "The laundry is only finished at {time}. Choose a later time":
    "Cucian baru selesai {time}. Pilih waktu setelah itu",
  "Delivery: {name}": "Antar: {name}",
  "No delivery time yet": "Belum ada waktu antar",
  "Delivery {time}": "Diantar {time}",
  "Planned for {time}": "Rencana diantar {time}",
  "Planned for {time}, now late": "Rencana diantar {time}, sekarang terlambat",
  "{name} took it {time}": "Dibawa {name} {time}",
  "Brought back {time}: {reason}": "Dibawa kembali {time}: {reason}",
  "Print the courier's slip": "Cetak kertas kurir",
  "Change the delivery": "Ubah pengantaran",
  "Bring it to the customer": "Antar ke pelanggan",
  "Save the change": "Simpan perubahan",
  "Couldn't load the delivery fees": "Ongkos antar tidak bisa dimuat",
  "Loading the delivery fees…": "Memuat ongkos antar…",
  "This order is paid, so its total can't change any more. The shop has no free delivery, so the customer collects it.":
    "Pesanan ini sudah dibayar, jadi totalnya tidak bisa berubah lagi. Toko tidak punya antar gratis, jadi pelanggan mengambilnya sendiri.",
  "The shop doesn't offer home delivery any more.":
    "Toko tidak lagi mengantar ke rumah.",
  "This order is paid, so its total stays the same.":
    "Pesanan ini sudah dibayar, jadi totalnya tetap.",
  "The courier calls it.": "Kurir menelepon nomor ini.",
  "I called {phone}, and the customer gave this address":
    "Saya sudah menelepon {phone}, dan pelanggan memberikan alamat ini",
  "The customer is here and showed the ticket {reference}":
    "Pelanggan ada di sini dan menunjukkan nota {reference}",
  "Do this first, then tick the box": "Lakukan ini dulu, lalu centang",
  "The delivery was saved": "Pengantaran tersimpan",
  "The customer now collects it at the shop":
    "Sekarang pelanggan mengambilnya di toko",
  "This ticket was changed after you opened this. Go back, then start again from the new values.":
    "Pesanan ini berubah setelah Anda membuka ini. Kembali, lalu mulai lagi dari data yang baru.",
  "This change may or may not have been saved. Don't send the order out or take a payment until this has been checked.":
    "Perubahan ini mungkin sudah tersimpan, mungkin belum. Jangan kirim pesanan atau terima pembayaran sebelum ini diperiksa.",
  "How this trip ended may or may not have been saved. Leave the laundry where it is until this has been checked.":
    "Hasil pengantaran ini mungkin sudah tersimpan, mungkin belum. Biarkan cucian di tempatnya sampai ini diperiksa.",
  "Next: send out the laundry": "Berikutnya: kirim cucian",
  "Planned for {time}. Compare the bag first.":
    "Rencana diantar {time}. Cocokkan tasnya dulu.",
  "Deliveries are recorded on this shop's designated phone.":
    "Pengantaran dicatat di ponsel khusus toko ini.",
  "Nothing can leave until the connection is back. Don't give the bag away yet.":
    "Tidak ada yang bisa dikirim sampai koneksi kembali. Jangan serahkan tasnya dulu.",
  "Next: record how it went": "Berikutnya: catat hasilnya",
  "Once {name} is back or has called.":
    "Setelah {name} kembali atau menelepon.",
  "Send out": "Kirim",
  Delivered: "Sudah diterima",
  "Brought back": "Dibawa kembali",
  Departure: "Keberangkatan",
  "Who takes it to the customer?": "Siapa yang mengantarnya?",
  Courier: "Kurir",
  "The names of the staff couldn't be loaded.":
    "Nama karyawan tidak bisa dimuat.",
  "Someone else": "Orang lain",
  "Name of the courier": "Nama kurir",
  "Or of the courier service.": "Atau nama jasa kurirnya.",
  "Choose who takes it": "Pilih siapa yang membawanya",
  "Enter who takes it": "Isi siapa yang membawanya",
  "{reference} is on the label of every bag":
    "{reference} ada di label setiap tas",
  "Compare the number first, then tick the box":
    "Cocokkan nomornya dulu, lalu centang",
  "Record the departure": "Catat keberangkatan",
  "Disconnected. Nothing can leave until the connection is back. Don't give the bag away yet.":
    "Terputus. Tidak ada yang bisa dikirim sampai koneksi kembali. Jangan serahkan tasnya dulu.",
  "Outcome unknown. Don't give the bag to anyone yet":
    "Hasilnya belum diketahui. Jangan serahkan tasnya kepada siapa pun dulu",
  "This departure may or may not have been recorded.":
    "Keberangkatan ini mungkin sudah tercatat, mungkin belum.",
  "Give the bag to {name} now": "Serahkan tasnya kepada {name} sekarang",
  "The slip with the address goes along.": "Sertakan kertas dengan alamatnya.",
  "This departure had been recorded": "Keberangkatan ini sudah tercatat",
  "If the bag is still here, give it to {name} now. If it already left, there is nothing left to do.":
    "Kalau tasnya masih di sini, serahkan kepada {name} sekarang. Kalau sudah berangkat, tidak ada lagi yang perlu dilakukan.",
  "Don't give the bag to anyone": "Jangan serahkan tasnya kepada siapa pun",
  "A colleague had already sent this order out. Your departure was not recorded.":
    "Rekan Anda sudah mengirim pesanan ini. Keberangkatan dari Anda tidak dicatat.",
  "The departure was not recorded. Don't give the bag away yet":
    "Keberangkatan tidak tercatat. Jangan serahkan tasnya dulu",
  "Check a departure": "Periksa keberangkatan",
  "These tickets may or may not have been sent out. Don't give the bag to anyone before you open the ticket.":
    "Pesanan ini mungkin sudah dikirim, mungkin belum. Jangan serahkan tasnya kepada siapa pun sebelum Anda membuka pesanannya.",
  "Who received the laundry?": "Siapa yang menerima cucian?",
  "This closes the order. It can't be undone.":
    "Ini menutup pesanan dan tidak bisa dibatalkan.",
  "Name of the person": "Nama penerima",
  "Ask the courier. It can be someone else at the address.":
    "Tanyakan kepada kurir. Boleh orang lain di alamat itu.",
  "Enter who received it": "Isi siapa yang menerimanya",
  "Record as delivered": "Catat sudah diterima",
  "The laundry is back in the shop": "Cucian kembali di toko",
  "Record this once the bag is here. Then call the customer about a new time.":
    "Catat ini setelah tasnya ada di sini. Lalu telepon pelanggan untuk waktu yang baru.",
  "Why was it brought back?": "Mengapa dibawa kembali?",
  "Enter why it was brought back": "Isi mengapa dibawa kembali",
  "Record as brought back": "Catat dibawa kembali",
  "Call {name}, who has the laundry": "Telepon {name}, yang membawa cuciannya",
  "How the trip ended can be recorded once every hold below is settled.":
    "Hasil pengantaran bisa dicatat setelah semua penahanan di bawah ini diselesaikan.",
  "This order is on its way. It can be corrected or cancelled once it is back.":
    "Pesanan ini sedang diantar. Pesanan bisa diperbaiki atau dibatalkan setelah kembali.",

  // Holding it back
  Hold: "Penahanan",
  "Put on hold": "Tahan",
  "Add another hold": "Tambah penahanan",
  "Put {reference} on hold": "Tahan {reference}",
  "Why can't the laundry be handed over?":
    "Mengapa cuciannya tidak boleh diserahkan?",
  "Choose why the laundry can't be handed over":
    "Pilih mengapa cuciannya tidak boleh diserahkan",
  "The customer has lost their ticket": "Nota pelanggan hilang",
  "The customer disputes the order": "Pelanggan mempermasalahkan pesanannya",
  "What happened?": "Apa yang terjadi?",
  "Enter what happened": "Isi apa yang terjadi",
  "Everyone who opens this ticket can read this. Leave out customer details.":
    "Semua yang membuka pesanan ini bisa membacanya. Jangan tulis data pelanggan.",
  "Lost ticket": "Nota hilang",
  Dispute: "Masalah",
  "Don't hand over the laundry": "Jangan serahkan cuciannya",
  "It stays in the shop until you have settled every hold below.":
    "Cucian tetap di toko sampai Anda menyelesaikan semua penahanan di bawah.",
  "It stays in the shop until the owner has settled this at the shop.":
    "Cucian tetap di toko sampai pemilik menyelesaikan ini di toko.",
  Settle: "Selesaikan",
  "Settle: {hold}": "Selesaikan: {hold}",
  "Settle the lost ticket": "Selesaikan nota hilang",
  "Settle the dispute": "Selesaikan masalahnya",
  "Accept the proof": "Terima buktinya",
  "What shows that this is the customer?":
    "Apa buktinya bahwa ini pelanggannya?",
  "Choose what shows that this is the customer":
    "Pilih bukti bahwa ini pelanggannya",
  "A name or an identity card isn't enough. Without one of these, cancel and keep the laundry in the shop.":
    "Nama atau KTP saja tidak cukup. Tanpa salah satu dari ini, tekan Batal dan simpan cuciannya di toko.",
  "A photo or copy of the ticket": "Foto atau salinan nota",
  "A photo or copy of the ticket that shows {reference}":
    "Foto atau salinan nota yang menunjukkan {reference}",
  "An answered call or message to the number on the ticket":
    "Telepon atau pesan yang dijawab di nomor pada pesanan",
  "They answered a call or message to {phone}, the number on this ticket":
    "Pelanggan menjawab telepon atau pesan ke {phone}, nomor di pesanan ini",
  "What did you see or hear?": "Apa yang Anda lihat atau dengar?",
  "Enter what you saw or heard": "Isi apa yang Anda lihat atau dengar",
  "Everyone who opens this ticket can read this. Leave out identity numbers and other customer details.":
    "Semua yang membuka pesanan ini bisa membacanya. Jangan tulis nomor identitas dan data pelanggan lainnya.",
  "How was it settled with the customer?":
    "Bagaimana diselesaikan dengan pelanggan?",
  "Enter how it was settled": "Isi bagaimana diselesaikan",
  "This change to the hold may or may not have been saved.":
    "Perubahan penahanan ini mungkin sudah tersimpan, mungkin belum.",
  "You can change holds again once the last change has been checked.":
    "Penahanan bisa diubah lagi setelah perubahan terakhir diperiksa.",

  // Correcting or cancelling it
  Corrections: "Perbaikan",
  "Correct this ticket": "Perbaiki pesanan ini",
  "Why is this being corrected?": "Mengapa ini diperbaiki?",
  "Enter why this is being corrected": "Isi mengapa ini diperbaiki",
  "Can't be changed until the hold for the lost ticket is settled.":
    "Tidak bisa diubah sampai penahanan karena nota hilang diselesaikan.",
  "At the rates from intake. To add or remove a service, cancel the order and take it in again.":
    "Dengan harga saat diterima. Untuk menambah atau menghapus layanan, batalkan pesanan lalu terima lagi.",
  "New total": "Total baru",
  Was: "Sebelumnya",
  "Nothing is different yet. Change at least one value.":
    "Belum ada yang berubah. Ubah minimal satu hal.",
  "Save the correction": "Simpan perbaikan",
  "The correction was saved": "Perbaikan tersimpan",
  "The total is {total}.": "Totalnya {total}.",
  "Cancel this order": "Batalkan pesanan ini",
  "Cancel the whole order?": "Batalkan seluruh pesanan?",
  "This can't be undone. Give the laundry and all of the {amount} back to the customer. If they still want something washed, make a new ticket.":
    "Ini tidak bisa diurungkan. Kembalikan cucian dan seluruh {amount} kepada pelanggan. Jika masih ada yang mau dicuci, buat pesanan baru.",
  "This can't be undone. Laundy stops tracking the laundry, so give it back to the customer yourself.":
    "Ini tidak bisa diurungkan. Laundy berhenti melacak cuciannya, jadi kembalikan sendiri kepada pelanggan.",
  "Why is the order being cancelled?": "Mengapa pesanan ini dibatalkan?",
  "Enter why the order is being cancelled":
    "Isi mengapa pesanan ini dibatalkan",
  "How did you give the {amount} back?":
    "Bagaimana Anda mengembalikan {amount}?",
  "The owner sees this with the payments of the day.":
    "Pemilik melihatnya di pembayaran hari itu.",
  "Give the money back first, then choose how":
    "Kembalikan dulu uangnya, lalu pilih caranya",
  "Yes, cancel {reference}": "Ya, batalkan {reference}",
  "This order was cancelled": "Pesanan ini dibatalkan",
  "Don't work on it or take a payment. Laundy no longer tracks this laundry, so give it back to the customer.":
    "Jangan dikerjakan dan jangan terima pembayaran. Laundy tidak lagi melacak cucian ini, jadi kembalikan kepada pelanggan.",
  "{amount} was given back{how}.": "{amount} sudah dikembalikan{how}.",
  "This order is cancelled, so nothing on it can change any more.":
    "Pesanan ini dibatalkan, jadi tidak ada yang bisa diubah lagi.",
  "This ticket has been collected, so it can't be corrected or cancelled.":
    "Pesanan ini sudah diambil, jadi tidak bisa diperbaiki atau dibatalkan.",
  "This ticket has been paid, so it can't be corrected. Cancel it and enter the order again.":
    "Pesanan ini sudah dibayar, jadi tidak bisa diperbaiki. Batalkan, lalu catat lagi pesanannya.",
  "Check this order first. It can be corrected or cancelled after that.":
    "Periksa dulu pesanan ini. Setelah itu bisa diperbaiki atau dibatalkan.",
  "Only the owner can cancel an order that is on hold.":
    "Hanya pemilik yang bisa membatalkan pesanan yang ditahan.",
  "Corrections are made on this shop's designated phone.":
    "Perbaikan dilakukan di ponsel khusus toko ini.",
  "You can go on once the last change has been checked.":
    "Anda bisa melanjutkan setelah perubahan terakhir diperiksa.",
  "This ticket was corrected after you opened this. Go back, then start again from the new values.":
    "Pesanan ini diperbaiki setelah Anda membukanya. Kembali, lalu mulai lagi dari data yang baru.",
  "This cancellation may or may not have been saved. Don't work on the laundry or take a payment until this has been checked.":
    "Pembatalan ini mungkin sudah tersimpan, mungkin belum. Jangan kerjakan cuciannya atau terima pembayaran sampai ini diperiksa.",
  "This correction may or may not have been saved. Don't take a payment until this has been checked, because the total may have changed.":
    "Perbaikan ini mungkin sudah tersimpan, mungkin belum. Jangan terima pembayaran sampai ini diperiksa, karena totalnya mungkin berubah.",

  // Checking it after a backup
  "Check after the backup": "Pemeriksaan setelah pemulihan cadangan",
  "Don't hand this over or take money yet":
    "Jangan serahkan atau terima uang dulu",
  "This order came back from a backup of {time}. It may have been finished, paid or picked up since.":
    "Pesanan ini dipulihkan dari cadangan {time}. Mungkin sudah selesai, dibayar atau diambil sejak itu.",
  "Find out what happened, then record it here.":
    "Cari tahu apa yang terjadi, lalu catat di sini.",
  "An owner has to check it at the shop first.":
    "Pemilik harus memeriksanya dulu di toko.",
  "Orders are checked on this shop's designated phone.":
    "Pesanan diperiksa di ponsel khusus toko ini.",
  "Check this order": "Periksa pesanan ini",
  "What did you find out?": "Apa yang Anda temukan?",
  "Look for the bag, the paper ticket and the money before you choose. This can't be undone.":
    "Cari tas, nota dan uangnya sebelum memilih. Ini tidak bisa diurungkan.",
  "The laundry is still here": "Cuciannya masih di sini",
  "The laundry is still here, and hasn't been paid":
    "Cuciannya masih di sini, dan belum dibayar",
  "The laundry is still here, and the customer has paid {total}":
    "Cuciannya masih di sini, dan pelanggan sudah membayar {total}",
  "The customer has the laundry already": "Cuciannya sudah di tangan pelanggan",
  "The customer has the laundry already, and has paid {total}":
    "Cuciannya sudah di tangan pelanggan, dan sudah dibayar {total}",
  "Choose what you found out": "Pilih apa yang Anda temukan",
  "Save the check": "Simpan pemeriksaan",
  "If the customer has the laundry already, cancel and settle the hold below first.":
    "Jika cuciannya sudah di tangan pelanggan, tekan Batal lalu selesaikan dulu penahanan di bawah.",
  "If it was put on hold since the backup, cancel and put it on hold again first.":
    "Jika pesanan ini ditahan setelah cadangan dibuat, tekan Batal lalu tahan lagi dulu.",
  "If it was corrected or cancelled since the backup, choose the first answer, then correct or cancel it again.":
    "Jika pesanan ini diperbaiki atau dibatalkan setelah cadangan dibuat, pilih jawaban pertama, lalu perbaiki atau batalkan lagi.",
  "Nothing had changed": "Tidak ada yang berubah",
  "Paid since, laundry still here": "Sudah dibayar, cucian masih di sini",
  "Already picked up, and paid": "Sudah diambil dan dibayar",
  "Checked by {name} {time}.": "Diperiksa oleh {name} {time}.",
  "This check may or may not have been saved. Don't take money or hand anything over yet.":
    "Pemeriksaan ini mungkin sudah tersimpan, mungkin belum. Jangan terima uang atau serahkan apa pun dulu.",
  "You can check this order again once the last attempt has been looked up.":
    "Pesanan ini bisa diperiksa lagi setelah percobaan terakhir dicari.",

  // Its history
  History: "Riwayat",
  "1 entry": "1 catatan",
  "{count} entries": "{count} catatan",
  ", last {by}{time}": ", terakhir {by}{time}",
  "by {name}": "oleh {name}",
  "Nothing since intake": "Belum ada sejak diterima",
  "Paid {amount}{how}": "Dibayar {amount}{how}",
  "No photo: {reason}": "Tanpa foto: {reason}",
  "Collected by the customer": "Diambil pelanggan",
  "Checked after the backup: {result}":
    "Diperiksa setelah pemulihan cadangan: {result}",
  "The records from after {time} were lost": "Catatan setelah {time} hilang",
  Corrected: "Diperbaiki",
  "{name}: from {from} to {to}": "{name}: dari {from} menjadi {to}",
  Phone: "Telepon",
  none: "tidak ada",
  "Put on hold: {kind}": "Ditahan: {kind}",
  "Hold settled: {kind}": "Penahanan selesai: {kind}",
  "Proof: {proof}": "Bukti: {proof}",
  "Note: {note}": "Catatan: {note}",
  "Left with {name}": "Berangkat dibawa {name}",
  "Delivered to {name}": "Diterima {name}",
  "Changed to home delivery": "Diubah menjadi antar ke rumah",
  "Changed to collection at the shop": "Diubah menjadi diambil di toko",
  "Delivery changed": "Pengantaran diubah",
  "Added the phone number {phone}": "Nomor telepon {phone} ditambahkan",
  "Checked by calling the customer": "Diperiksa dengan menelepon pelanggan",
  "Checked with the customer's ticket": "Diperiksa dengan nota pelanggan",

  // What the customer was told
  "it was taken in": "cuciannya sudah diterima",
  "everything is ready": "semuanya sudah siap",
  "the payment was received": "pembayarannya sudah diterima",
  "this number isn't on WhatsApp": "nomor ini tidak ada di WhatsApp",
  "WhatsApp refused the message": "WhatsApp menolak pesannya",
  "WhatsApp couldn't be reached in time":
    "WhatsApp tidak bisa dihubungi pada waktunya",
  "Told on WhatsApp that {news}, {time}.":
    "Diberi tahu lewat WhatsApp bahwa {news}, {time}.",
  "Waiting to tell the customer on WhatsApp that {news}.":
    "Menunggu untuk memberi tahu pelanggan lewat WhatsApp bahwa {news}.",
  "Not told that {news}:": "Belum diberi tahu bahwa {news}:",
  "Call {phone}.": "Telepon {phone}.",
  "It isn't ready any more. Call the customer, because they won't get another message.":
    "Pesanan ini tidak lagi siap. Telepon pelanggan, karena tidak akan ada pesan lagi.",
  "it is on its way": "cucian sedang diantar",

  // Setting up WhatsApp
  "Couldn't load this page": "Halaman ini tidak bisa dimuat",
  "Asking WhatsApp…": "Menghubungi WhatsApp…",
  "Customers who agree get a message when their order is taken in, one when they have paid, and one when everything is ready. Messages come from the shop's own number.":
    "Pelanggan yang setuju mendapat pesan saat pesanannya diterima, saat sudah dibayar, dan saat semuanya siap. Pesan dikirim dari nomor toko sendiri.",
  "Use a separate number for this.": "Pakai nomor terpisah untuk ini.",
  "WhatsApp doesn't support this kind of connection, and can block a number that uses it. Don't use the number that your customers know.":
    "WhatsApp tidak mendukung koneksi seperti ini, dan bisa memblokir nomor yang memakainya. Jangan pakai nomor yang dikenal pelanggan Anda.",
  "Customers get no messages": "Pelanggan tidak mendapat pesan",
  "No number is connected yet.": "Belum ada nomor yang terhubung.",
  "Connect the number": "Hubungkan nomor",
  "Disconnect the number": "Putuskan nomor",
  "Start sending messages": "Mulai kirim pesan",
  "Stop messages": "Hentikan pesan",
  "Stop sending messages?": "Berhenti mengirim pesan?",
  "Yes, stop": "Ya, hentikan",
  "Customers get no more messages, also about orders that are here now. The shop's number is disconnected, and connecting it again takes a new code.":
    "Pelanggan tidak mendapat pesan lagi, termasuk tentang pesanan yang sekarang ada di sini. Nomor toko diputuskan, dan perlu kode baru untuk menghubungkannya lagi.",
  "the shop's number": "nomor toko",
  "Customers get messages from {number}":
    "Pelanggan mendapat pesan dari {number}",
  "Counter staff ask each customer, and tick a box on the new ticket.":
    "Karyawan kasir bertanya kepada setiap pelanggan, lalu mencentang kotak di pesanan baru.",
  "{number} is connected": "{number} sudah terhubung",
  "Nobody gets a message until you start. Check that this is the right number first.":
    "Belum ada yang mendapat pesan sampai Anda memulainya. Pastikan dulu nomornya benar.",
  "The shop's number isn't connected": "Nomor toko tidak terhubung",
  "Messages wait for some hours. Connect the number again to send them. Tickets show which customers weren't told.":
    "Pesan menunggu beberapa jam. Hubungkan lagi nomornya untuk mengirimnya. Di pesanan terlihat pelanggan mana yang belum diberi tahu.",
  "WhatsApp can't be reached right now": "WhatsApp sedang tidak bisa dihubungi",
  "Messages wait for some hours, and are sent once it is back. Tickets show which customers weren't told.":
    "Pesan menunggu beberapa jam, dan dikirim setelah WhatsApp kembali. Di pesanan terlihat pelanggan mana yang belum diberi tahu.",
  "This page checks again every minute.":
    "Halaman ini memeriksa lagi setiap menit.",
  "WhatsApp isn't set up on this server":
    "WhatsApp belum disiapkan di server ini",
  "Ask whoever runs the server to add it. The README of Laundy says how.":
    "Minta pengelola server menambahkannya. Caranya ada di README Laundy.",
  "That didn't work completely": "Itu tidak sepenuhnya berhasil",
  "Below is how things are now.": "Di bawah ini keadaannya sekarang.",
  "What customers read": "Yang dibaca pelanggan",
  "When an order is taken in": "Saat pesanan diterima",
  "When everything is ready": "Saat semuanya siap",
  "When they have paid": "Saat sudah dibayar",
  "Getting a code…": "Mengambil kode…",
  "Getting a code from WhatsApp…": "Mengambil kode dari WhatsApp…",
  "Show a new code": "Tampilkan kode baru",
  "Code to scan with the shop's phone":
    "Kode untuk dipindai dengan ponsel toko",
  "The number is connected. One moment…": "Nomor sudah terhubung. Sebentar…",
  "This code has expired.": "Kode ini sudah kedaluwarsa.",
  "No code": "Tidak ada kode",
  "Open WhatsApp on the phone with the shop's number.":
    "Buka WhatsApp di ponsel dengan nomor toko.",
  "Go to Linked devices, and tap Link a device.":
    "Buka Perangkat tertaut, lalu ketuk Tautkan perangkat.",
  "Point the phone at this code.": "Arahkan ponsel ke kode ini.",
  "Whoever scans the code connects their own number, so only do this with the shop's phone. The code changes by itself.":
    "Siapa pun yang memindai kode ini menghubungkan nomornya sendiri, jadi lakukan hanya dengan ponsel toko. Kodenya berganti sendiri.",
  "When everything is ready to be brought": "Saat semua siap diantar",
  "When it leaves": "Saat berangkat",

  // The language itself
  Language: "Bahasa",
  "The language wasn't changed": "Bahasanya tidak berubah",

  // Home pickup
  "Pickup and delivery": "Antar jemput",
  "Home pickups": "Penjemputan",
  "Pickup fee changed": "Ongkos jemput diubah",
  Fee: "Ongkos",
  "Taken in, from home pickup {reference}":
    "Diterima, dari penjemputan {reference}",
  "Choose what the pickup costs": "Pilih ongkos jemput",
  "Pickup fee": "Ongkos jemput",
  "Fee for the pickup and the delivery": "Ongkos antar jemput",
  "Pickup: {name}": "Jemput: {name}",
  "Pickup and delivery: {name}": "Antar jemput: {name}",
  "For {reference}, fetched from the customer. Weigh the bag that has this number.":
    "Untuk {reference}, dijemput dari pelanggan. Timbang tas dengan nomor ini.",
  "The fees for pickup and delivery have changed":
    "Ongkos antar jemput sudah berubah",
  "Nothing was saved, not even a payment. Choose the fee again, agree the new total with the customer, then confirm it.":
    "Tidak ada yang tersimpan, pembayaran juga tidak. Pilih lagi ongkosnya, sepakati total baru dengan pelanggan, lalu konfirmasi.",
  "Someone else was first": "Sudah didahului orang lain",
  "Nothing was saved, not even a payment. A colleague made the order for this bag already, or cancelled the request. Look at the {link}.":
    "Tidak ada yang tersimpan, pembayaran juga tidak. Rekan Anda sudah membuat pesanan untuk tas ini, atau membatalkan permintaannya. Lihat {link}.",
  "home pickups": "daftar penjemputan",
  "This request is over, so it can't become an order here.":
    "Permintaan ini sudah selesai, jadi tidak bisa dijadikan pesanan di sini.",
  "It replaces {number}, so take that off the bag":
    "Ini menggantikan {number}, jadi lepas nomor itu dari tas",
  "Pickup and delivery fees": "Ongkos antar jemput",
  "Fee on {orders}": "Ongkos untuk {orders}",
  "Staff can use home pickup and home delivery from now on.":
    "Mulai sekarang karyawan bisa memakai penjemputan dan antar ke rumah.",
  "Staff can save requests for home pickup from now on.":
    "Mulai sekarang karyawan bisa menyimpan permintaan jemput.",
  "Customers bring and collect new orders themselves from now on.":
    "Mulai sekarang pelanggan membawa dan mengambil sendiri pesanan baru.",
  "This shop fetches laundry from customers":
    "Toko ini menjemput cucian dari pelanggan",
  "Counter staff can then save where to go and when. Requests that are still open stay when you turn this off.":
    "Kasir lalu bisa menyimpan ke mana dan kapan harus menjemput. Permintaan yang masih terbuka tetap ada kalau ini dimatikan.",
  Fees: "Ongkos",
  "What the customer pays on top, such as for each distance. Staff choose one of these for each order, also if it is both fetched and brought back. Customers see the name on the nota.":
    "Yang dibayar pelanggan sebagai tambahan, misalnya menurut jarak. Karyawan memilih satu untuk setiap pesanan, juga kalau dijemput dan diantar. Pelanggan melihat namanya di nota.",
  "This request was changed after you opened this. Go back, then start again from the new values.":
    "Permintaan ini diubah setelah Anda membukanya. Kembali, lalu mulai lagi dari isi yang baru.",
  "New request": "Permintaan baru",
  "The shop doesn't take new requests any more. The ones below can still be finished.":
    "Toko tidak lagi menerima permintaan baru. Yang di bawah ini masih bisa diselesaikan.",
  "Loading home pickups…": "Memuat penjemputan…",
  "Couldn't load the home pickups": "Penjemputan tidak bisa dimuat",
  "Nobody waits for a home pickup.": "Tidak ada yang menunggu dijemput.",
  "At the shop, not weighed yet": "Di toko, belum ditimbang",
  "Should have been fetched": "Seharusnya sudah dijemput",
  "Later today": "Nanti hari ini",
  "From tomorrow": "Mulai besok",
  "Ended today": "Selesai hari ini",
  "{reference} was saved": "{reference} tersimpan",
  "Give the slip to whoever fetches it. It comes back on the bag.":
    "Berikan slip kepada yang menjemput. Slip itu kembali bersama tasnya.",
  "{reference} was changed": "{reference} diubah",
  "Print the slip again if someone has the old one.":
    "Cetak lagi slipnya kalau ada yang memegang slip lama.",
  "{reference} is at the shop": "{reference} sudah di toko",
  "Leave the number on the bag until the order has its own.":
    "Biarkan nomor ini di tas sampai pesanan punya nomor sendiri.",
  "{reference} was cancelled": "{reference} dibatalkan",
  "Tell whoever was going to fetch it.": "Beri tahu yang seharusnya menjemput.",
  Changed: "Diubah",
  "Brought to the shop": "Dibawa ke toko",
  "Weigh and make the order": "Timbang dan buat pesanan",
  "The bag is here": "Tas sudah di sini",
  "Weigh it now": "Timbang sekarang",
  "Print the slip": "Cetak slip",
  Change: "Ubah",
  "Agreed for {time}, now late": "Janji {time}, sekarang terlambat",
  "Agreed for {time}": "Janji {time}",
  "Became order {link}": "Menjadi pesanan {link}",
  "Cancelled: {reason}": "Dibatalkan: {reason}",
  "{change} by {name} {time}": "{change} oleh {name} {time}",
  "Enter a phone number for the pickup": "Isi nomor telepon untuk penjemputan",
  "Change {reference}": "Ubah {reference}",
  "Save the request": "Simpan permintaan",
  "Agreed time": "Waktu yang disepakati",
  "Couldn't load the request": "Permintaan tidak bisa dimuat",
  "Loading the request…": "Memuat permintaan…",
  "Home pickups can only be opened at the shop.":
    "Penjemputan hanya bisa dibuka di toko.",
  "Home pickups are for counter staff.": "Penjemputan hanya untuk kasir.",
  "This shop doesn't fetch laundry from customers. An owner can turn it on under Settings.":
    "Toko ini tidak menjemput cucian dari pelanggan. Pemilik bisa mengaktifkannya di Pengaturan.",
  "There are no home pickups here": "Tidak ada penjemputan di sini",
  "Enter why nothing is fetched": "Isi kenapa tidak jadi dijemput",
  "Cancel {reference}?": "Batalkan {reference}?",
  "This can't be undone. The bag is at the shop, so bring it back to the customer.":
    "Ini tidak bisa diurungkan. Tasnya ada di toko, jadi kembalikan ke pelanggan.",
  "This can't be undone. Nobody goes to the customer any more.":
    "Ini tidak bisa diurungkan. Tidak ada lagi yang pergi ke pelanggan.",
  "Why is it being cancelled?": "Kenapa dibatalkan?",
  "Your colleagues can read this.": "Rekan kerja Anda bisa membaca ini.",
  "This request is over by now.": "Permintaan ini sudah selesai.",
  "This bag is an order already": "Tas ini sudah menjadi pesanan",
  "This request was cancelled": "Permintaan ini sudah dibatalkan",
  "It became {link}. Nothing has to be weighed again.":
    "Pesanannya {link}. Tidak perlu ditimbang lagi.",
  "If the laundry came anyway, take it in as a new ticket, without this request.":
    "Kalau cuciannya tetap datang, buat nota baru tanpa permintaan ini.",
  "All home pickups": "Semua penjemputan",
  Pickups: "Jemput",
  "Someone else changed this request first. Look at it again.":
    "Orang lain sudah lebih dulu mengubah permintaan ini. Lihat lagi.",
  "The shop doesn't offer home pickup any more.":
    "Toko tidak lagi menerima penjemputan.",

  // Settings
  Settings: "Pengaturan",
  "All settings": "Semua pengaturan",
  Shop: "Toko",
  "The language, and what every nota says about the shop":
    "Bahasa, dan info toko di setiap nota",
  "The services, and what each of them costs": "Layanan dan harganya",
  "The discounts that staff can give": "Diskon yang bisa diberikan karyawan",
  "Whether you fetch and bring laundry, and what that costs":
    "Apakah cucian dijemput dan diantar, dan biayanya",
  "Who can sign in, and what they may do":
    "Siapa yang bisa masuk, dan apa yang boleh dilakukan",
  "Where staff can sign in": "Tempat karyawan bisa masuk",
  "The shop's number, and what customers get from it":
    "Nomor toko, dan pesan yang diterima pelanggan",
  "The nota says nothing about the shop yet.":
    "Nota belum berisi info apa pun tentang toko.",
  "Only the owner can change the settings":
    "Hanya pemilik yang bisa mengubah pengaturan",
  "Ask them if something about the shop has to be different.":
    "Hubungi pemilik kalau ada yang perlu diubah di toko.",
  "For everyone in the shop, and for customers: also notas and WhatsApp messages change. What you typed yourself, such as the names of services, stays as it is.":
    "Untuk semua orang di toko dan juga pelanggan: nota dan pesan WhatsApp ikut berubah. Yang Anda ketik sendiri, seperti nama layanan, tetap seperti semula.",
  "The language may not have changed": "Bahasanya mungkin belum berubah",
  "Check the connection, then choose it again.":
    "Periksa koneksi, lalu pilih lagi.",

  // On paper, for customers and on bags
  "Nota {reference}": "Nota {reference}",
  "Bag {reference}": "Tas {reference}",
  "Delivery {reference}": "Antar {reference}",
  "Pickup {reference}": "Jemput {reference}",
  "Laundry ticket": "Nota laundry",
  "Tel. {phone}": "Telp. {phone}",
  "Ready by": "Selesai",
  Delivery: "Diantar",
  "Picked up": "Diambil",
  PAID: "LUNAS",
  "NOT PAID": "BELUM LUNAS",
  "as of {time}": "per {time}",
  "Please bring this ticket when you collect your laundry.":
    "Mohon bawa nota ini saat mengambil cucian.",
  "We will bring your laundry to you.": "Cucian akan kami antar.",
  "Thank you!": "Terima kasih!",
  "Discount {name}": "Diskon {name}",
  "Delivery {name}": "Antar {name}",
  "Pickup {name}": "Jemput {name}",
  "Pickup and delivery {name}": "Antar jemput {name}",
  "FOR THE LAUNDRY BAG": "UNTUK TAS CUCIAN",
  "For the laundry bag {reference}": "Untuk tas cucian {reference}",
  DELIVER: "ANTAR",
  "Ask for {amount}": "Tagih {amount}",
  "Already paid at the shop. Don't ask for money.":
    "Sudah lunas di toko. Jangan menagih.",
  "Delivery slip": "Pengantaran",
  "Pickup slip": "Penjemputan",
  "Pickup on": "Dijemput",
  "Attach this to the bag. It is weighed at the shop.":
    "Tempel di tas. Ditimbang di toko.",
};
