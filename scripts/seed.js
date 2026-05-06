require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../server/src/db/database');

const ADMIN = { name: 'Administrator', email: 'admin@elibrary.test', password: 'admin123' };
const USER = { name: 'Demo User', email: 'user@elibrary.test', password: 'user123' };

const SAMPLE_BOOKS = [
  {
    title: 'Pemrograman JavaScript Modern',
    author: 'Andi Wijaya',
    category: 'Pemrograman',
    year: 2023,
    description: 'Panduan komprehensif JavaScript ES6+ untuk pengembangan web modern. Mencakup async/await, modules, dan tooling terkini.',
    total_copies: 5,
  },
  {
    title: 'Algoritma dan Struktur Data',
    author: 'Siti Nurhaliza',
    category: 'Pemrograman',
    year: 2022,
    description: 'Pembahasan mendalam tentang algoritma fundamental dan struktur data dengan contoh implementasi praktis.',
    total_copies: 3,
  },
  {
    title: 'Sejarah Nusantara',
    author: 'Prof. Bambang Soedibyo',
    category: 'Sejarah',
    year: 2020,
    description: 'Mengupas perjalanan sejarah Nusantara dari era kerajaan kuno hingga kemerdekaan.',
    total_copies: 4,
  },
  {
    title: 'Fisika Kuantum untuk Pemula',
    author: 'Dr. Rina Hartati',
    category: 'Sains',
    year: 2021,
    description: 'Pengantar fisika kuantum dengan bahasa yang mudah dipahami, lengkap dengan ilustrasi dan analogi.',
    total_copies: 2,
  },
  {
    title: 'Strategi Bisnis Digital',
    author: 'Reza Pratama',
    category: 'Bisnis',
    year: 2024,
    description: 'Panduan praktis membangun bisnis di era digital, dari ide hingga skala global.',
    total_copies: 6,
  },
  {
    title: 'Sastra Indonesia Klasik',
    author: 'Ayu Larasati',
    category: 'Sastra',
    year: 2019,
    description: 'Kumpulan analisis karya sastra Indonesia klasik beserta konteks budayanya.',
    total_copies: 3,
  },
  {
    title: 'Belajar Python dari Nol',
    author: 'Hendra Kusuma',
    category: 'Pemrograman',
    year: 2024,
    description: 'Buku pemrograman Python untuk pemula absolut, dengan latihan progresif.',
    total_copies: 5,
  },
  {
    title: 'Filsafat Modern',
    author: 'Maya Sulistyowati',
    category: 'Filsafat',
    year: 2018,
    description: 'Membahas pemikiran tokoh-tokoh filsafat modern dan relevansinya hari ini.',
    total_copies: 2,
  },
];

function ensureUser(u, role) {
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(u.email);
  if (exists) return exists.id;
  const hash = bcrypt.hashSync(u.password, 10);
  const r = db.prepare(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
  ).run(u.name, u.email, hash, role);
  console.log(`  + Created ${role}: ${u.email} (password: ${u.password})`);
  return r.lastInsertRowid;
}

function seed() {
  console.log('Seeding database...');
  ensureUser(ADMIN, 'admin');
  ensureUser(USER, 'user');

  const insert = db.prepare(
    `INSERT INTO books (title, author, category, year, description, total_copies, available_copies)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  for (const b of SAMPLE_BOOKS) {
    const exists = db.prepare('SELECT id FROM books WHERE title = ? AND author = ?').get(b.title, b.author);
    if (exists) continue;
    insert.run(b.title, b.author, b.category, b.year, b.description, b.total_copies, b.total_copies);
    console.log(`  + Added book: ${b.title}`);
  }

  console.log('\nSeed complete!');
  console.log('Admin: admin@elibrary.test / admin123');
  console.log('User : user@elibrary.test  / user123');
}

seed();
