const { sanitizeObject } = require("../middleware/sanitization");
const { MAX_EXTRACTED_TEXT_LENGTH } = require("./studentPracticeValidation");

const PDF_SIGNATURE = "%PDF-";
const ALLOWED_RESUME_MIME_TYPES = ["application/pdf"];
const ALLOWED_JD_MIME_TYPES = ["application/pdf", "text/plain"];

function createClientError(message) {
  const error = new Error(message);
  error.statusCode = 400;
  error.expose = true;
  return error;
}

function hasPdfSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
    return false;
  }

  return buffer.slice(0, 5).toString("utf8") === PDF_SIGNATURE;
}

function sanitizeExtractedText(text) {
  const sanitized = sanitizeObject(String(text || ""));
  return sanitized
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_EXTRACTED_TEXT_LENGTH);
}

function buildResumeFallbackText(body = {}) {
  const candidateName = String(body.candidateName || "").trim();
  const targetRole = String(body.targetRole || "").trim();
  const preferredLanguage = String(body.preferredLanguage || "").trim();

  const parts = [
    "Resume text could not be extracted from uploaded PDF.",
    candidateName ? `Candidate: ${candidateName}.` : "",
    targetRole ? `Target role: ${targetRole}.` : "",
    preferredLanguage ? `Preferred language: ${preferredLanguage}.` : "",
    "Continue with role-focused interview and gather details during theory round.",
  ].filter(Boolean);

  return sanitizeExtractedText(parts.join(" "));
}

async function parsePdfText(buffer) {
  let pdfParse;
  try {
    pdfParse = require("pdf-parse");
  } catch {
    throw createClientError(
      "PDF parser is unavailable. Install dependencies and try again.",
    );
  }

  try {
    const parsed = await pdfParse(buffer);
    const text = sanitizeExtractedText(parsed?.text || "");
    if (!text) {
      throw createClientError(
        "Could not extract readable text from PDF. Upload a text-based PDF.",
      );
    }
    return text;
  } catch (error) {
    if (error?.statusCode) {
      throw error;
    }
    throw createClientError(
      "Failed to parse PDF content. Ensure the file is a valid PDF.",
    );
  }
}

async function parseJdContent({ jdFile, jdText }) {
  if (jdFile) {
    const mimeType = String(jdFile.mimetype || "").toLowerCase();
    if (!ALLOWED_JD_MIME_TYPES.includes(mimeType)) {
      throw createClientError(
        "Invalid JD file type. Allowed: PDF or text/plain.",
      );
    }

    if (mimeType === "application/pdf") {
      if (!hasPdfSignature(jdFile.buffer)) {
        throw createClientError("Invalid JD PDF file signature.");
      }
      return {
        source: "pdf",
        content: await parsePdfText(jdFile.buffer),
      };
    }

    return {
      source: "text",
      content: sanitizeExtractedText(jdFile.buffer.toString("utf8")),
    };
  }

  if (typeof jdText === "string" && jdText.trim()) {
    return {
      source: "text",
      content: sanitizeExtractedText(jdText),
    };
  }

  throw createClientError(
    "Job description is required. Provide a JD file (PDF/text) or jdText.",
  );
}

async function buildIntakePayloadFromUpload({ body, files }) {
  const resumeFile = files?.resumeFile?.[0];
  const jdFile = files?.jdFile?.[0];

  if (!resumeFile) {
    throw createClientError("Resume PDF file is required in field resumeFile.");
  }

  const resumeMimeType = String(resumeFile.mimetype || "").toLowerCase();
  if (!ALLOWED_RESUME_MIME_TYPES.includes(resumeMimeType)) {
    throw createClientError("Invalid resume file type. Allowed: PDF only.");
  }

  if (!hasPdfSignature(resumeFile.buffer)) {
    throw createClientError("Invalid resume PDF file signature.");
  }

  try {
    let resumeText;
    try {
      resumeText = await parsePdfText(resumeFile.buffer);
    } catch (error) {
      // Some valid PDFs (image-based/scanned/encrypted) cannot be parsed reliably.
      // Keep intake usable by falling back to minimal role context.
      if (error?.statusCode) {
        resumeText = buildResumeFallbackText(body);
      } else {
        throw error;
      }
    }

    const jd = await parseJdContent({ jdFile, jdText: body?.jdText });

    if (!jd.content) {
      throw createClientError(
        "JD content is empty after extraction. Provide readable content.",
      );
    }

    return {
      sessionId: body?.sessionId,
      candidateName: body?.candidateName,
      targetRole: body?.targetRole,
      preferredLanguage: body?.preferredLanguage,
      resume: {
        source: "pdf",
        content: resumeText,
      },
      jobDescription: jd,
    };
  } finally {
    // Best-effort in-memory cleanup for uploaded binary content.
    if (Buffer.isBuffer(resumeFile?.buffer)) {
      resumeFile.buffer.fill(0);
    }
    if (Buffer.isBuffer(jdFile?.buffer)) {
      jdFile.buffer.fill(0);
    }
  }
}

module.exports = {
  buildIntakePayloadFromUpload,
};
