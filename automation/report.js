
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

async function sendReport() {
  const reportPath = path.join(
    __dirname,
    '..',
    'reports',
    'latest-report.html'
  );

  // Check that the latest report exists
  if (!fs.existsSync(reportPath)) {
    throw new Error('latest-report.html not found. Generate report first.');
  }

  const report = fs.readFileSync(reportPath, 'utf8');

  if (!report || report.length < 1000) {
    throw new Error('Latest report is empty or incomplete.');
  }

  if (!process.env.SMTP_USERNAME || !process.env.SMTP_PASSWORD) {
    throw new Error('SMTP credentials are missing.');
  }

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

  await transporter.verify();

  const info = await transporter.sendMail({
    from: process.env.SMTP_USERNAME,
    to: 'pooja.yadav@vml.com',
    subject: 'Weekly QA Report – FTR Performance',
    text:
      'Hi Team,\n\n' +
      'Please find attached the latest Weekly QA Report.\n\n' +
      'Regards,\nPooja',
    attachments: [
      {
        filename: 'latest-report.html',
        path: reportPath,
        contentType: 'text/html'
      }
    ]
  });

  console.log('Weekly QA email sent successfully.');
  console.log('Message ID:', info.messageId);
}

sendReport().catch(error => {
  console.error('Email sending failed:', error);
  process.exit(1);
});
