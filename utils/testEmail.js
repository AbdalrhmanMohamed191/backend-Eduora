
require("dotenv").config();

const { sendEmail } = require("./emailService");

const testEmail = async () => {
  try {
    const result = await sendEmail({
      to: process.env.EMAIL_USER,
      subject: "Eduora Email Test",
      text: "Congratulations! Your Eduora email service is working successfully.",
      html: `
        <div style="font-family: Arial; padding: 25px;">
          <h2 style="color: #4f46e5;">Eduora 🎓</h2>
          <h3>Email Service Test</h3>
          <p>Congratulations!</p>
          <p>Your Eduora email service is working successfully.</p>
        </div>
      `
    });

    console.log("Email sent successfully!");
    console.log("Message ID:", result.messageId);
  } catch (error) {
    console.error("Email sending failed:", error.message);
  }
};

testEmail();
