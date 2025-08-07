const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { AppError } = require('../middleware/errorHandler');
const documentController = require('../controllers/documentController');
const validateRequest = require('../middleware/validateRequest');
const { documentVerificationSchema } = require('../validators/documentValidators');

const router = express.Router();

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), process.env.UPLOAD_DIR || 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    // Generate unique filename with timestamp
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const extension = path.extname(file.originalname);
    cb(null, `document-${uniqueSuffix}${extension}`);
  }
});

// File filter function
const fileFilter = (req, file, cb) => {
  const allowedTypes = (process.env.ALLOWED_FILE_TYPES || 'pdf,jpg,jpeg,png').split(',');
  const fileExtension = path.extname(file.originalname).toLowerCase().slice(1);
  
  if (allowedTypes.includes(fileExtension)) {
    cb(null, true);
  } else {
    cb(new AppError(
      `File type .${fileExtension} is not allowed. Allowed types: ${allowedTypes.join(', ')}`,
      400,
      'INVALID_FILE_TYPE'
    ), false);
  }
};

// Configure multer upload
const upload = multer({
  storage: storage,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024, // 10MB default
    files: 1 // Only allow one file per request
  },
  fileFilter: fileFilter
});

/**
 * @route   POST /api/v1/documents/verify
 * @desc    Verify if uploaded document matches the selected document type
 * @access  Public
 * @body    {
 *   documentType: string (required) - e.g., "Indian Passport", "US Driver's License"
 *   country: string (optional) - e.g., "India", "United States"
 * }
 * @file    document - The document file to verify (PDF, JPG, PNG)
 */
router.post('/verify', 
  upload.single('document'),
  validateRequest(documentVerificationSchema),
  documentController.verifyDocument
);

/**
 * @route   GET /api/v1/documents/supported-types
 * @desc    Get list of supported document types and countries
 * @access  Public
 */
router.get('/supported-types', documentController.getSupportedTypes);

/**
 * @route   POST /api/v1/documents/extract-fields
 * @desc    Extract key fields from document without type verification
 * @access  Public
 */
router.post('/extract-fields',
  upload.single('document'),
  documentController.extractFields
);

module.exports = router;
