
const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || "smtp.gmail.com",
  port: Number(process.env.EMAIL_PORT) || 587,
  secure: process.env.EMAIL_SECURE === "true",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

const sendEmail = async ({ to, subject, html, text }) => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    throw new Error("Email service credentials are missing.");
  }

  return transporter.sendMail({
    from:
      process.env.EMAIL_FROM ||
      `"Eduora" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text,
    html
  });
};

const sendVerificationEmail = async (email, otp, fullName) => {
  const html = `
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:30px;background:#f5f6fa;font-family:Arial,sans-serif;">
        <div style="max-width:520px;margin:auto;background:#fff;padding:35px;border-radius:12px;">
          <h1 style="color:#586fda;margin-bottom:10px;">Eduora</h1>

          <h2 style="color:#202a38;">Verify your email address</h2>

          <p style="color:#687385;line-height:1.7;">
            Hello ${escapeHtml(fullName)},
            <br />
            Use the verification code below to verify your Eduora account.
          </p>

          <div style="margin:30px 0;text-align:center;">
            <div style="display:inline-block;background:#f0f3ff;color:#586fda;
              padding:18px 35px;border-radius:10px;font-size:32px;
              font-weight:bold;letter-spacing:9px;">
              ${otp}
            </div>
          </div>

          <p style="color:#687385;line-height:1.7;">
            This code expires in <strong>10 minutes</strong>.
            Do not share it with anyone.
          </p>

          <hr style="border:0;border-top:1px solid #edf0f4;margin:25px 0;" />

          <p style="color:#a0a8b5;font-size:12px;">
            If you did not create an Eduora account, you can ignore this email.
          </p>
        </div>
      </body>
    </html>
  `;

  return sendEmail({
    to: email,
    subject: "Verify your Eduora account",
    text: `Hello ${fullName}, your Eduora verification code is ${otp}. It expires in 10 minutes.`,
    html
  });
};

const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };

    return entities[char];
  });

module.exports = {
  sendEmail,
  sendVerificationEmail
};
