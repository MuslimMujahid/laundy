/**
 * What the server says when it refuses something, in Indonesian. It always
 * answers in English. A refusal that isn't here shows what the page itself
 * says about it, such as "Perubahan tidak tersimpan".
 */
export const serverMessages: Record<string, string> = {
  // From the browser, when nothing came back
  "Network Error": "Server tidak bisa dihubungi",
  "The server took too long to respond": "Server terlalu lama menjawab",
  "Internal server error": "Ada kesalahan di server",

  // Who may do it
  "This person doesn't work at a shop": "Orang ini tidak bekerja di toko",
  "This is only possible after signing in on a computer of the shop":
    "Ini hanya bisa setelah masuk di komputer toko",
  "This is only possible from a session at the shop":
    "Ini hanya bisa dilakukan di toko",
  "Outside the shop, an owner needs two-step sign-in":
    "Di luar toko, pemilik perlu masuk dua langkah",
  "This takes two-step sign-in. Sign in with a code first":
    "Ini perlu masuk dua langkah. Masuk dulu dengan kode",
  "This shop approves this on its designated phone":
    "Toko ini menyetujuinya di ponsel khusus toko",
  "Someone else has signed in since this page was opened":
    "Orang lain sudah masuk sejak halaman ini dibuka",
  "This session has no access to a shop": "Anda tidak punya akses ke toko",

  // Signing in and two-step sign-in
  "Too many wrong passwords. Wait 15 minutes, then try again":
    "Terlalu banyak kata sandi yang salah. Tunggu 15 menit, lalu coba lagi",
  "The password is incorrect": "Kata sandi salah",
  "The code is wrong": "Kodenya salah",
  "Start again with your password": "Mulai lagi dengan kata sandi Anda",
  "Only owners use two-step sign-in": "Masuk dua langkah hanya untuk pemilik",
  "This is only possible soon after choosing a password with a link":
    "Ini hanya bisa segera setelah membuat kata sandi dengan tautan",
  "Two-step sign-in is already on": "Masuk dua langkah sudah aktif",

  // Computers and staff
  "This computer is already registered": "Komputer ini sudah terdaftar",
  "This computer has been removed. Register it again":
    "Komputer ini sudah dihapus. Daftarkan lagi",
  "No computer of this shop has this ID": "Komputer ini tidak ada di toko ini",
  "Only another owner can change your access":
    "Hanya pemilik lain yang bisa mengubah akses Anda",
  "This person is deactivated, so they can have no password link":
    "Orang ini nonaktif, jadi tidak bisa mendapat tautan kata sandi",
  "Nobody at this shop has this ID": "Orang ini tidak ada di toko ini",

  // Prices
  "This shop has no rates yet": "Toko ini belum punya harga",
  "Two services have the same name": "Ada dua layanan dengan nama yang sama",
  "Nothing has changed": "Tidak ada yang berubah",
  "A line uses a service without a current rate":
    "Ada layanan yang harganya sudah tidak berlaku",

  // Promos
  "The last day is before the first day":
    "Hari terakhir lebih awal dari hari pertama",
  "The last day has already passed": "Hari terakhirnya sudah lewat",
  "A shop can have 50 promos at a time. End one first":
    "Satu toko bisa punya 50 promo sekaligus. Akhiri salah satu dulu",
  "Another promo already has this name": "Promo lain sudah memakai nama ini",
  "A promo is only for services that the shop offers":
    "Promo hanya untuk layanan yang ada di toko",
  "No promo of this shop has this ID": "Promo ini tidak ada di toko ini",
  "This promo can't be given to an order that comes in now":
    "Promo ini tidak bisa diberikan untuk pesanan yang masuk sekarang",
  "This promo doesn't fit the order": "Promo ini tidak cocok untuk pesanannya",

  // Orders
  "No ticket has this reference": "Tidak ada pesanan dengan nomor ini",
  "No ticket has this ID": "Pesanan ini tidak ada",
  "The promised time must be later than now":
    "Janji selesai harus setelah sekarang",
  "WhatsApp messages need a mobile number": "Pesan WhatsApp perlu nomor ponsel",
  "The ticket amount is too large": "Total pesanan terlalu besar",
  "This ticket has been corrected since it was shown":
    "Pesanan ini sudah diperbaiki sejak ditampilkan",
  "This ticket has been cancelled": "Pesanan ini sudah dibatalkan",
  "This ticket has already been collected": "Pesanan ini sudah diambil",
  "This ticket has already been paid": "Pesanan ini sudah dibayar",
  "This ticket has been paid": "Pesanan ini sudah dibayar",
  "This ticket has not been paid": "Pesanan ini belum dibayar",
  "This ticket has been paid. Give the money back, then cancel it":
    "Pesanan ini sudah dibayar. Kembalikan uangnya, lalu batalkan",
  "This ticket hasn't been paid, so nothing can be returned":
    "Pesanan ini belum dibayar, jadi tidak ada yang bisa dikembalikan",
  "Only the owner can cancel a ticket that is on hold":
    "Hanya pemilik yang bisa membatalkan pesanan yang ditahan",
  "This ticket is on hold until the owner has settled it":
    "Pesanan ini ditahan sampai pemilik menyelesaikannya",
  "A service on this ticket is unfinished":
    "Ada layanan di pesanan ini yang belum selesai",
  "This service has changed since it was shown":
    "Layanan ini sudah berubah sejak ditampilkan",
  "An owner first has to check what became of this ticket since the backup":
    "Pemilik harus memeriksa dulu pesanan ini setelah pemulihan cadangan",
  "This ticket has nothing left to check":
    "Tidak ada lagi yang perlu diperiksa di pesanan ini",
  "This ticket had been paid before the backup":
    "Pesanan ini sudah dibayar sebelum cadangan dibuat",
  "Settle the hold first, as it was settled before the handover":
    "Selesaikan dulu penahanannya, seperti sebelum cucian diserahkan",
  "The customer of a lost ticket stays until the hold is settled":
    "Data pelanggan dengan nota hilang tidak bisa diubah sampai penahanannya selesai",
  "This correction changes nothing": "Perbaikan ini tidak mengubah apa pun",
  "This ticket is already on hold for this":
    "Pesanan ini sudah ditahan karena ini",
  "This hold has already been settled": "Penahanan ini sudah diselesaikan",
  "This ticket has no phone number to check":
    "Pesanan ini tidak punya nomor telepon untuk diperiksa",
  "This isn't the ticket's total. It may have been corrected":
    "Ini bukan total pesanannya. Mungkin sudah diperbaiki",
  "This action ID was already used for something else":
    "Permintaan ini sudah dipakai untuk hal lain",

  // Home delivery
  "The shop doesn't offer home delivery for this fee now":
    "Toko sekarang tidak mengantar dengan ongkos ini",
  "The delivery settings have changed since this page showed them":
    "Pengaturan pengantaran sudah berubah sejak halaman ini dibuka",
  "Home delivery and home pickup need at least one fee":
    "Antar jemput perlu paling sedikit satu ongkos",
  "The shop doesn't offer home pickup for this fee now":
    "Toko sekarang tidak menjemput dengan ongkos ini",
  "The shop doesn't offer home pickup now":
    "Toko sekarang tidak menerima penjemputan",
  "The agreed time must be later than now":
    "Waktu yang disepakati harus lebih lambat dari sekarang",
  "This bag is at the shop already": "Tas ini sudah di toko",
  "This request does not exist": "Permintaan ini tidak ada",
  "This request has changed since this page showed it":
    "Permintaan ini sudah berubah sejak halaman ini menampilkannya",
  "This request became an order or was cancelled already":
    "Permintaan ini sudah menjadi pesanan atau dibatalkan",
  "Laundry that was fetched needs a fee": "Cucian yang dijemput perlu ongkos",
  "The fee of the delivery is for the pickup too":
    "Ongkos antar sudah termasuk jemput",
  "Only laundry that was fetched has a fee for that":
    "Hanya cucian yang dijemput yang punya ongkos itu",
  "Two fees have the same name": "Ada dua ongkos dengan nama yang sama",
  "This ticket is on its way to the customer":
    "Pesanan ini sedang diantar ke pelanggan",
  "This ticket is for delivery. Change it to collection first":
    "Pesanan ini akan diantar. Ubah dulu menjadi diambil di toko",
  "The customer collects this ticket at the shop":
    "Pelanggan mengambil pesanan ini di toko",
  "This ticket has been paid, so its total stays":
    "Pesanan ini sudah dibayar, jadi totalnya tetap",
  "This changes nothing about the delivery":
    "Ini tidak mengubah apa pun pada pengantaran",
  "The planned time must be later than now":
    "Rencana antar harus setelah sekarang",
  "The laundry is only finished at the promised time":
    "Cucian baru selesai pada waktu yang dijanjikan",
  "A number is only added to a ticket without one, for a delivery":
    "Nomor hanya ditambahkan ke pesanan yang belum punya nomor, untuk pengantaran",
  "A delivery needs a phone number": "Pengantaran perlu nomor telepon",
  "Make sure that the address is the customer’s":
    "Pastikan alamat ini memang dari pelanggan",
  "Either someone of the shop takes it, or someone else":
    "Pilih karyawan toko atau orang lain, tidak keduanya",
  "Nobody at this shop has this membership":
    "Orang ini tidak bekerja di toko ini",
  "This ticket has no such trip": "Pesanan ini tidak punya pengantaran itu",
  "This ticket has already been handed over": "Pesanan ini sudah diserahkan",
  "Someone has already recorded how this trip ended":
    "Orang lain sudah mencatat hasil pengantaran ini",

  // Photos and WhatsApp
  "The photo isn't a JPEG picture, or it is too large":
    "Fotonya bukan gambar JPEG, atau terlalu besar",
  "The photo can't be stored right now. Try again, or record the payment without a photo":
    "Foto sedang tidak bisa disimpan. Coba lagi, atau catat pembayaran tanpa foto",
  "The photos can't be reached right now": "Foto sedang tidak bisa dibuka",
  "This photo is missing or damaged": "Foto ini hilang atau rusak",
  "The shop's number isn't connected with WhatsApp":
    "Nomor toko tidak terhubung dengan WhatsApp",
  "WhatsApp is not set up on this server":
    "WhatsApp belum disiapkan di server ini",
  "WhatsApp can't be reached right now": "WhatsApp sedang tidak bisa dihubungi",
};
