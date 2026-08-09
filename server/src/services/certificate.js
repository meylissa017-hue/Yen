const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const outputRoot = path.join(__dirname, '../../output');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function safeFileName(name) {
  return String(name)
    .normalize('NFKD')
    .replace(/[^\w\s.-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 80) || 'peserta';
}

/**
 * Jana sijil PDF A4 landscape untuk seorang penerima.
 */
function generateCertificate(campaign, recipient) {
  const dir = path.join(outputRoot, campaign.id);
  ensureDir(dir);

  const fileName = `${String(recipient.id).padStart(4, '0')}_${safeFileName(recipient.name)}.pdf`;
  const filePath = path.join(dir, fileName);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 0,
      info: {
        Title: `Sijil - ${recipient.name}`,
        Author: campaign.organizer || 'Yen',
      },
    });

    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    const W = doc.page.width;
    const H = doc.page.height;

    // Latar
    doc.rect(0, 0, W, H).fill('#F7F3EA');

    // Bingkai luar
    doc
      .lineWidth(3)
      .strokeColor('#1F3A2E')
      .rect(28, 28, W - 56, H - 56)
      .stroke();

    // Bingkai dalam
    doc
      .lineWidth(1)
      .strokeColor('#C4A35A')
      .rect(40, 40, W - 80, H - 80)
      .stroke();

    // Brand
    doc
      .fillColor('#1F3A2E')
      .font('Times-Bold')
      .fontSize(22)
      .text(campaign.organizer || 'Yen', 60, 70, { align: 'center', width: W - 120 });

    doc
      .fillColor('#C4A35A')
      .font('Times-Roman')
      .fontSize(12)
      .text('SIJIL PENGHARGAAN', 60, 105, { align: 'center', width: W - 120 });

    doc
      .moveTo(W * 0.28, 130)
      .lineTo(W * 0.72, 130)
      .strokeColor('#C4A35A')
      .lineWidth(1)
      .stroke();

    doc
      .fillColor('#3A3A3A')
      .font('Times-Roman')
      .fontSize(13)
      .text('Dengan ini diperakui bahawa', 60, 155, { align: 'center', width: W - 120 });

    doc
      .fillColor('#0F1F18')
      .font('Times-BoldItalic')
      .fontSize(30)
      .text(recipient.name, 60, 185, { align: 'center', width: W - 120 });

    doc
      .fillColor('#3A3A3A')
      .font('Times-Roman')
      .fontSize(13)
      .text('telah berjaya menyertai / menamatkan', 60, 235, {
        align: 'center',
        width: W - 120,
      });

    doc
      .fillColor('#1F3A2E')
      .font('Times-Bold')
      .fontSize(18)
      .text(campaign.event_name, 60, 260, { align: 'center', width: W - 120 });

    if (campaign.title) {
      doc
        .fillColor('#5A5A5A')
        .font('Times-Italic')
        .fontSize(12)
        .text(campaign.title, 60, 290, { align: 'center', width: W - 120 });
    }

    doc
      .fillColor('#3A3A3A')
      .font('Times-Roman')
      .fontSize(12)
      .text(`Tarikh: ${campaign.event_date}`, 60, H - 120, {
        align: 'center',
        width: W - 120,
      });

    // Tandatangan ringkas
    const sigY = H - 95;
    doc
      .moveTo(W * 0.62, sigY)
      .lineTo(W * 0.88, sigY)
      .strokeColor('#1F3A2E')
      .lineWidth(1)
      .stroke();
    doc
      .fillColor('#1F3A2E')
      .font('Times-Roman')
      .fontSize(10)
      .text('Pihak Penganjur', W * 0.62, sigY + 8, {
        width: W * 0.26,
        align: 'center',
      });

    doc.end();

    stream.on('finish', () => resolve(filePath));
    stream.on('error', reject);
  });
}

async function generateAllCertificates(campaign, recipients, onProgress) {
  const results = [];
  for (let i = 0; i < recipients.length; i++) {
    const r = recipients[i];
    const filePath = await generateCertificate(campaign, r);
    results.push({ id: r.id, path: filePath });
    if (onProgress) onProgress(i + 1, recipients.length);
  }
  return results;
}

module.exports = {
  generateCertificate,
  generateAllCertificates,
  outputRoot,
};
