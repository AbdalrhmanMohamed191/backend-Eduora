
const validateRegister = (data) => {
  const errors = [];

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return ["Invalid request body"];
  }

  const { fullName, email, password, phone, role } = data;

  // Full Name
  if (
    typeof fullName !== "string" ||
    fullName.trim().length < 3 ||
    fullName.trim().length > 100
  ) {
    errors.push("Full name must be between 3 and 100 characters");
  }

  // Email
  if (typeof email !== "string" || !email.trim()) {
    errors.push("Email is required");
  } else if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    errors.push("Email format is invalid");
  }

  // Password
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    errors.push("Password must be between 8 and 72 bytes");
  }

  // Phone
  if (phone !== undefined && phone !== null) {
    if (
      typeof phone !== "string" ||
      phone.trim().length > 20
    ) {
      errors.push("Phone number is invalid");
    }
  }

  // Role must never be assigned through public registration
  if (role !== undefined) {
    errors.push("Role cannot be assigned during public registration");
  }

  return errors;
};

const validateLogin = (data) => {
  const errors = [];

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return ["Invalid request body"];
  }

  const { email, password } = data;

  if (typeof email !== "string" || !email.trim()) {
    errors.push("Email is required");
  } else if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    errors.push("Email format is invalid");
  }

  if (typeof password !== "string" || !password) {
    errors.push("Password is required");
  }

  return errors;
};

module.exports = {
  validateRegister,
  validateLogin
};
