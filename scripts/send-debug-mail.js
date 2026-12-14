const nodemailer = require('./apps/api/node_modules/nodemailer');
const fs = require('fs');

const env = fs.readFileSync('.env', 'utf-8');
const getVal = (k) => {
  const m = env.match(new RegExp(`^${k}=(.*)$`, 'm'));
  return m ? m[1].trim() : '';
};

const smtpUser = getVal('SMTP_USER');
const smtpPass = getVal('SMTP_PASS');

console.log('Utilisateur SMTP:', smtpUser);
console.log('Pass SMTP:', smtpPass ? '****' + smtpPass.slice(-4) : 'MANQUANT');

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: { user: smtpUser, pass: smtpPass },
  debug: true,
  logger: true
});

async function run() {
  try {
    const info = await transporter.sendMail({
      from: `SmartMatch Nexus <${smtpUser}>`,
      to: 'am.123.321aaa@gmail.com',
      subject: 'SmartMatch Nexus — Confirmation immédiate',
      text: 'Bienvenue sur SmartMatch Nexus.',
      html: `
        <div style="font-family: sans-serif; background: #030712; color: #fff; padding: 30px; border-radius: 12px;">
          <h2 style="color: #00FFFF;">SmartMatch Nexus</h2>
          <p>Confirmation de réception directe du service d'emailing.</p>
        </div>
      `
    });
    console.log('RESULTAT ENVOI:', JSON.stringify(info, null, 2));
  } catch (err) {
    console.error('ERREUR SMTP:', err);
  }
}

run();

