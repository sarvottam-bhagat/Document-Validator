const fs = require('fs').promises;
const path = require('path');
const { AppError } = require('../middleware/errorHandler');
const logger = require('./logger');

class FileValidator {
  constructor() {
    this.allowedMimeTypes = {
      'application/pdf': ['.pdf'],
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
      'image/gif': ['.gif'],
      'image/webp': ['.webp']
    };

    this.maxFileSizes = {
      'application/pdf': 20 * 1024 * 1024, // 20MB for PDFs
      'image/jpeg': 10 * 1024 * 1024,      // 10MB for images
      'image/png': 10 * 1024 * 1024,
      'image/gif': 5 * 1024 * 1024,        // 5MB for GIFs
      'image/webp': 10 * 1024 * 1024
    };
  }

  /**
   * Validate uploaded file
   * @param {Object} file - Multer file object
   * @returns {Object} Validation result
   */
  async validateFile(file) {
    try {
      if (!file) {
        throw new AppError('No file provided', 400, 'NO_FILE_PROVIDED');
      }

      const validationResult = {
        isValid: true,
        errors: [],
        warnings: [],
        fileInfo: {
          originalName: file.originalname,
          size: file.size,
          mimeType: file.mimetype,
          extension: path.extname(file.originalname).toLowerCase()
        }
      };

      // Check file existence
      await this.checkFileExists(file.path);

      // Validate file extension
      this.validateFileExtension(file, validationResult);

      // Validate MIME type
      this.validateMimeType(file, validationResult);

      // Validate file size
      this.validateFileSize(file, validationResult);

      // Validate file content (magic numbers)
      await this.validateFileContent(file, validationResult);

      // Check for potential security issues
      await this.checkSecurityIssues(file, validationResult);

      if (validationResult.errors.length > 0) {
        validationResult.isValid = false;
      }

      logger.info('File validation completed', {
        fileName: file.originalname,
        isValid: validationResult.isValid,
        errorCount: validationResult.errors.length,
        warningCount: validationResult.warnings.length
      });

      return validationResult;
    } catch (error) {
      logger.error('File validation failed', { 
        error: error.message, 
        fileName: file?.originalname 
      });
      throw error;
    }
  }

  /**
   * Check if file exists
   * @param {string} filePath - Path to file
   */
  async checkFileExists(filePath) {
    try {
      await fs.access(filePath);
    } catch (error) {
      throw new AppError('Uploaded file not found', 400, 'FILE_NOT_FOUND');
    }
  }

  /**
   * Validate file extension
   * @param {Object} file - Multer file object
   * @param {Object} validationResult - Validation result object
   */
  validateFileExtension(file, validationResult) {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowedExtensions = Object.values(this.allowedMimeTypes).flat();

    if (!allowedExtensions.includes(extension)) {
      validationResult.errors.push({
        type: 'INVALID_EXTENSION',
        message: `File extension '${extension}' is not allowed. Allowed extensions: ${allowedExtensions.join(', ')}`,
        field: 'extension'
      });
    }
  }

  /**
   * Validate MIME type
   * @param {Object} file - Multer file object
   * @param {Object} validationResult - Validation result object
   */
  validateMimeType(file, validationResult) {
    const allowedMimeTypes = Object.keys(this.allowedMimeTypes);

    if (!allowedMimeTypes.includes(file.mimetype)) {
      validationResult.errors.push({
        type: 'INVALID_MIME_TYPE',
        message: `MIME type '${file.mimetype}' is not allowed. Allowed types: ${allowedMimeTypes.join(', ')}`,
        field: 'mimeType'
      });
    }

    // Check if extension matches MIME type
    const extension = path.extname(file.originalname).toLowerCase();
    const expectedExtensions = this.allowedMimeTypes[file.mimetype] || [];

    if (!expectedExtensions.includes(extension)) {
      validationResult.warnings.push({
        type: 'MIME_EXTENSION_MISMATCH',
        message: `File extension '${extension}' doesn't match MIME type '${file.mimetype}'`,
        field: 'mimeType'
      });
    }
  }

  /**
   * Validate file size
   * @param {Object} file - Multer file object
   * @param {Object} validationResult - Validation result object
   */
  validateFileSize(file, validationResult) {
    const maxSize = this.maxFileSizes[file.mimetype] || 10 * 1024 * 1024; // Default 10MB

    if (file.size > maxSize) {
      validationResult.errors.push({
        type: 'FILE_TOO_LARGE',
        message: `File size ${this.formatFileSize(file.size)} exceeds maximum allowed size ${this.formatFileSize(maxSize)}`,
        field: 'size'
      });
    }

    if (file.size === 0) {
      validationResult.errors.push({
        type: 'EMPTY_FILE',
        message: 'File is empty',
        field: 'size'
      });
    }
  }

  /**
   * Validate file content using magic numbers
   * @param {Object} file - Multer file object
   * @param {Object} validationResult - Validation result object
   */
  async validateFileContent(file, validationResult) {
    try {
      const buffer = await fs.readFile(file.path);
      const magicNumbers = {
        'application/pdf': [0x25, 0x50, 0x44, 0x46], // %PDF
        'image/jpeg': [0xFF, 0xD8, 0xFF],             // JPEG
        'image/png': [0x89, 0x50, 0x4E, 0x47],        // PNG
        'image/gif': [0x47, 0x49, 0x46],              // GIF
        'image/webp': [0x52, 0x49, 0x46, 0x46]        // RIFF (WebP)
      };

      const expectedMagic = magicNumbers[file.mimetype];
      if (expectedMagic) {
        const fileMagic = Array.from(buffer.slice(0, expectedMagic.length));
        const isValid = expectedMagic.every((byte, index) => byte === fileMagic[index]);

        if (!isValid) {
          validationResult.errors.push({
            type: 'INVALID_FILE_SIGNATURE',
            message: `File content doesn't match expected format for ${file.mimetype}`,
            field: 'content'
          });
        }
      }
    } catch (error) {
      validationResult.warnings.push({
        type: 'CONTENT_VALIDATION_FAILED',
        message: 'Could not validate file content',
        field: 'content'
      });
    }
  }

  /**
   * Check for potential security issues
   * @param {Object} file - Multer file object
   * @param {Object} validationResult - Validation result object
   */
  async checkSecurityIssues(file, validationResult) {
    // Check for suspicious file names
    const suspiciousPatterns = [
      /\.\./,           // Directory traversal
      /[<>:"|?*]/,      // Invalid characters
      /\.(exe|bat|cmd|scr|vbs|js)$/i, // Executable extensions
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i // Reserved names
    ];

    for (const pattern of suspiciousPatterns) {
      if (pattern.test(file.originalname)) {
        validationResult.errors.push({
          type: 'SUSPICIOUS_FILENAME',
          message: 'File name contains suspicious patterns',
          field: 'filename'
        });
        break;
      }
    }

    // Check file size for potential zip bombs (for PDFs)
    if (file.mimetype === 'application/pdf' && file.size > 50 * 1024 * 1024) {
      validationResult.warnings.push({
        type: 'LARGE_FILE_WARNING',
        message: 'File is unusually large, processing may take longer',
        field: 'size'
      });
    }
  }

  /**
   * Format file size for human reading
   * @param {number} bytes - File size in bytes
   * @returns {string} Formatted file size
   */
  formatFileSize(bytes) {
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = bytes;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }

    return `${size.toFixed(1)} ${units[unitIndex]}`;
  }

  /**
   * Get file type category
   * @param {string} mimeType - MIME type
   * @returns {string} File category
   */
  getFileCategory(mimeType) {
    if (mimeType.startsWith('image/')) {
      return 'image';
    } else if (mimeType === 'application/pdf') {
      return 'document';
    }
    return 'unknown';
  }
}

module.exports = new FileValidator();
