
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

async function sendReport() {
  const reportsDir = path.join(__dirname, '..', 'reports');

  if (!fs.existsSync(reportsDir)) {
    throw new Error('Reports folder not found.');
  }

  const files = fs.readdirSync(reportsDir)
    .filter(file => file.toLowerCase().endsWith('.html'));

  if (files.length === 0) {
    throw new Error('No HTML report found in reports folder.');
  }

  const reportPath = path.join(reportsDir, files[0]);

  const transporter = nodemailer.createTransport({
    host: 'smtp.office365.com',
    port: 587,
    secure: false,
    requireTLS: true,
    auth: {
      user: process.env.SMTP_USERNAME,
      pass: process.env.SMTP_PASSWORD
    }
  });

  await transporter.sendMail({
    from: process.env.SMTP_USERNAME,
    to: 'pooja.yadav@vml.com',
    subject: 'Weekly QA Report – FTR Performance',
    text: 'Hi Team,\n\nPlease find attached the Weekly QA Report for the previous week.\n\nRegards,\nPooja',
    attachments: [
      {
        filename: path.basename(reportPath),
        path: reportPath
      }
    ]
  });

  console.log('Weekly QA report email sent successfully.');
}

sendReport().catch(error => {
  console.error('Email sending failed:', error.message);
  process.exit(1);
});
