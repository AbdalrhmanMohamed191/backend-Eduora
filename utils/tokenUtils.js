
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const ACCESS_TOKEN_EXPIRY = "15m";
const REFRESH_TOKEN_EXPIRY = "7d";

const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

const generateAccessToken = (userId, role) => {
  return jwt.sign(
    { userId: userId.toString(), role },
    process.env.JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRY }
  );
};

const generateRefreshToken = (userId, familyId) => {
  const jti = crypto.randomUUID();

  const token = jwt.sign(
    {
      userId: userId.toString(),
      familyId,
      jti
    },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRY }
  );

  return {
    token,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_MAX_AGE)
  };
};

const hashToken = (token) => {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  REFRESH_TOKEN_MAX_AGE
};
