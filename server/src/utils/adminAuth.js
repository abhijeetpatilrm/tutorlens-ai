const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const ADMIN_ROLE = "admin";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 32) {
    throw new Error(
      "JWT_SECRET must be configured with at least 32 characters.",
    );
  }

  return secret;
}

function getAdminEmail() {
  const email = process.env.ADMIN_EMAIL || "";
  if (!email.trim()) {
    throw new Error("ADMIN_EMAIL must be configured.");
  }

  return email.trim().toLowerCase();
}

function getAdminPasswordHash() {
  return process.env.ADMIN_PASSWORD_HASH || "";
}

function getAdminPasswordFallback() {
  return process.env.ADMIN_PASSWORD || "";
}

function verifyAdminPassword(password) {
  const hash = getAdminPasswordHash();
  const fallbackPassword = getAdminPasswordFallback();

  if (hash) {
    return bcrypt.compare(password, hash);
  }

  if (!fallbackPassword) {
    throw new Error(
      "ADMIN_PASSWORD_HASH or ADMIN_PASSWORD must be configured.",
    );
  }

  return Promise.resolve(password === fallbackPassword);
}

function createAdminToken(admin) {
  const expiresIn = process.env.JWT_EXPIRES_IN || "12h";

  return jwt.sign(
    {
      sub: admin.email,
      email: admin.email,
      role: ADMIN_ROLE,
      name: admin.name,
    },
    getJwtSecret(),
    { expiresIn },
  );
}

function authenticateAdmin(email, password) {
  const normalizedEmail =
    typeof email === "string" ? email.trim().toLowerCase() : "";

  if (!normalizedEmail || !password) {
    return Promise.resolve(null);
  }

  const expectedEmail = getAdminEmail();
  if (normalizedEmail !== expectedEmail) {
    return Promise.resolve(null);
  }

  return verifyAdminPassword(password).then((isValid) => {
    if (!isValid) {
      return null;
    }

    return {
      email: expectedEmail,
      name: process.env.ADMIN_NAME || "Recruiter Admin",
      role: ADMIN_ROLE,
    };
  });
}

function verifyAdminToken(token) {
  if (!token) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded?.role !== ADMIN_ROLE) {
      return null;
    }

    return {
      email: decoded.email,
      name: decoded.name || "Recruiter Admin",
      role: decoded.role,
    };
  } catch {
    return null;
  }
}

function extractBearerToken(authorizationHeader = "") {
  if (typeof authorizationHeader !== "string") {
    return "";
  }

  const [scheme, token] = authorizationHeader.split(" ");
  if (scheme !== "Bearer" || !token) {
    return "";
  }

  return token.trim();
}

module.exports = {
  authenticateAdmin,
  createAdminToken,
  extractBearerToken,
  verifyAdminToken,
};
