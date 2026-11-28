
require("dotenv").config();

const IS_PRODUCTION = process.env.IS_PRODUCTION === "true";

// ==============================
// URL VALIDATION
// ==============================
const parseUrl = (value, name, required = true) => {
  if (!value) {
    if (required) {
      throw new Error(`${name} is required.`);
    }

    return null;
  }

  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid URL.`);
  }

  if (IS_PRODUCTION && parsed.protocol !== "https:") {
    throw new Error(`${name} must use HTTPS in production.`);
  }

  return parsed.origin;
};

// ==============================
// TRUST PROXY
// ==============================
const parseTrustProxy = (value) => {
  if (!value || value === "false" || value === "0") {
    return false;
  }

  if (value === "true") {
    throw new Error(
      "Use a specific TRUST_PROXY value such as 1 instead of true."
    );
  }

  const number = Number(value);

  if (Number.isInteger(number) && number >= 0) {
    return number;
  }

  return value;
};

// ==============================
// CLIENT URL
// ==============================
const clientUrl = IS_PRODUCTION
  ? parseUrl(
      process.env.PRODUCTION_CLIENT_URL,
      "PRODUCTION_CLIENT_URL"
    )
  : parseUrl(
      process.env.LOCAL_CLIENT_URL || "http://localhost:5173",
      "LOCAL_CLIENT_URL"
    );

// ==============================
// ADDITIONAL ALLOWED ORIGINS
// ==============================
const additionalOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean)
  .map((origin) => parseUrl(origin, "ALLOWED_ORIGINS"));

const allowedOrigins = [
  ...new Set([clientUrl, ...additionalOrigins])
];

// ==============================
// PORT
// ==============================
const PORT = Number(process.env.PORT || 5000);

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("PORT must be a valid port number.");
}

// ==============================
// CONFIG
// ==============================
const config = {
  isProduction: IS_PRODUCTION,

  nodeEnv: IS_PRODUCTION ? "production" : "development",

  port: PORT,

  clientUrl,

  allowedOrigins,

  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),

  mongoUri: process.env.MONGO_URI,

  resendApiKey: process.env.RESEND_API_KEY,

  emailFrom: process.env.EMAIL_FROM
};

if (!config.mongoUri) {
  throw new Error("MONGO_URI is required.");
}

module.exports = config;
