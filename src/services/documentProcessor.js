const fs = require('fs').promises;
const path = require('path');
const sharp = require('sharp');
const pdf = require('pdf-poppler');
const Tesseract = require('tesseract.js');
const logger = require('../utils/logger');
const { AppError } = require('../middleware/errorHandler');

class DocumentProcessor {
  constructor() {
    this.tempDir = path.join(process.cwd(), 'temp');
    this.ensureTempDir();
  }

  /**
   * Ensure temporary directory exists
   */
  async ensureTempDir() {
    try {
      await fs.access(this.tempDir);
    } catch {
      await fs.mkdir(this.tempDir, { recursive: true });
    }
  }

  /**
   * Process uploaded document and prepare it for AI analysis
   * @param {string} filePath - Path to the uploaded file
   * @param {Object} options - Processing options
   * @returns {Object} Processed document data
   */
  async processDocument(filePath, options = {}) {
    try {
      const fileExtension = path.extname(filePath).toLowerCase();
      const fileName = path.basename(filePath, fileExtension);
      
      logger.info('Processing document', { filePath, fileExtension });

      let processedData = {
        originalPath: filePath,
        fileType: fileExtension.slice(1),
        images: [],
        text: '',
        metadata: {}
      };

      switch (fileExtension) {
        case '.pdf':
          processedData = await this.processPDF(filePath, fileName, options);
          break;
        case '.jpg':
        case '.jpeg':
        case '.png':
          processedData = await this.processImage(filePath, fileName, options);
          break;
        default:
          throw new AppError(`Unsupported file type: ${fileExtension}`, 400, 'UNSUPPORTED_FILE_TYPE');
      }

      // Perform OCR if requested
      if (options.performOCR && processedData.images.length > 0) {
        processedData.text = await this.performOCR(processedData.images[0]);
      }

      logger.info('Document processing completed', { 
        fileType: processedData.fileType,
        imageCount: processedData.images.length,
        textLength: processedData.text.length
      });

      return processedData;
    } catch (error) {
      logger.error('Document processing failed', { error: error.message, filePath });
      throw error;
    }
  }

  /**
   * Process PDF document
   * @param {string} filePath - Path to PDF file
   * @param {string} fileName - Base filename
   * @param {Object} options - Processing options
   * @returns {Object} Processed PDF data
   */
  async processPDF(filePath, fileName, options = {}) {
    try {
      const outputDir = path.join(this.tempDir, `${fileName}-${Date.now()}`);
      await fs.mkdir(outputDir, { recursive: true });

      // Convert PDF to images
      const pdfOptions = {
        format: 'jpeg',
        out_dir: outputDir,
        out_prefix: 'page',
        page: options.pageNumber || null, // Convert specific page or all pages
        quality: options.imageQuality || 100
      };

      const pages = await pdf.convert(filePath, pdfOptions);
      
      const images = [];
      const imageFiles = await fs.readdir(outputDir);
      
      for (const imageFile of imageFiles.sort()) {
        const imagePath = path.join(outputDir, imageFile);
        
        // Optimize image if needed
        if (options.optimizeImages) {
          const optimizedPath = await this.optimizeImage(imagePath);
          images.push(optimizedPath);
        } else {
          images.push(imagePath);
        }
      }

      // Get PDF metadata
      const stats = await fs.stat(filePath);
      const metadata = {
        fileSize: stats.size,
        pageCount: pages.length || 1,
        createdAt: stats.birthtime,
        modifiedAt: stats.mtime
      };

      return {
        originalPath: filePath,
        fileType: 'pdf',
        images,
        text: '',
        metadata,
        tempDir: outputDir
      };
    } catch (error) {
      logger.error('PDF processing failed', { error: error.message, filePath });
      throw new AppError(`Failed to process PDF: ${error.message}`, 500, 'PDF_PROCESSING_ERROR');
    }
  }

  /**
   * Process image document
   * @param {string} filePath - Path to image file
   * @param {string} fileName - Base filename
   * @param {Object} options - Processing options
   * @returns {Object} Processed image data
   */
  async processImage(filePath, fileName, options = {}) {
    try {
      let processedImagePath = filePath;

      // Optimize image if needed
      if (options.optimizeImages) {
        processedImagePath = await this.optimizeImage(filePath);
      }

      // Get image metadata
      const imageMetadata = await sharp(filePath).metadata();
      const stats = await fs.stat(filePath);

      const metadata = {
        fileSize: stats.size,
        width: imageMetadata.width,
        height: imageMetadata.height,
        format: imageMetadata.format,
        density: imageMetadata.density,
        createdAt: stats.birthtime,
        modifiedAt: stats.mtime
      };

      return {
        originalPath: filePath,
        fileType: imageMetadata.format,
        images: [processedImagePath],
        text: '',
        metadata
      };
    } catch (error) {
      logger.error('Image processing failed', { error: error.message, filePath });
      throw new AppError(`Failed to process image: ${error.message}`, 500, 'IMAGE_PROCESSING_ERROR');
    }
  }

  /**
   * Optimize image for better AI analysis
   * @param {string} imagePath - Path to image file
   * @returns {string} Path to optimized image
   */
  async optimizeImage(imagePath) {
    try {
      const fileName = path.basename(imagePath, path.extname(imagePath));
      const optimizedPath = path.join(this.tempDir, `${fileName}-optimized.jpg`);

      await sharp(imagePath)
        .resize(2048, 2048, { 
          fit: 'inside',
          withoutEnlargement: true
        })
        .jpeg({ 
          quality: 90,
          progressive: true
        })
        .toFile(optimizedPath);

      logger.info('Image optimized', { originalPath: imagePath, optimizedPath });
      return optimizedPath;
    } catch (error) {
      logger.error('Image optimization failed', { error: error.message, imagePath });
      // Return original path if optimization fails
      return imagePath;
    }
  }

  /**
   * Perform OCR on image
   * @param {string} imagePath - Path to image file
   * @returns {string} Extracted text
   */
  async performOCR(imagePath) {
    try {
      logger.info('Starting OCR processing', { imagePath });
      
      const { data: { text } } = await Tesseract.recognize(imagePath, 'eng', {
        logger: m => {
          if (m.status === 'recognizing text') {
            logger.debug(`OCR Progress: ${Math.round(m.progress * 100)}%`);
          }
        }
      });

      const cleanedText = text.replace(/\s+/g, ' ').trim();
      logger.info('OCR completed', { 
        imagePath, 
        textLength: cleanedText.length,
        preview: cleanedText.substring(0, 100)
      });

      return cleanedText;
    } catch (error) {
      logger.error('OCR processing failed', { error: error.message, imagePath });
      // Don't throw error for OCR failure, just return empty string
      return '';
    }
  }

  /**
   * Convert image to base64 for API transmission
   * @param {string} imagePath - Path to image file
   * @returns {string} Base64 encoded image
   */
  async imageToBase64(imagePath) {
    try {
      const imageBuffer = await fs.readFile(imagePath);
      const base64Image = imageBuffer.toString('base64');
      const mimeType = this.getMimeType(imagePath);
      
      return `data:${mimeType};base64,${base64Image}`;
    } catch (error) {
      logger.error('Base64 conversion failed', { error: error.message, imagePath });
      throw new AppError(`Failed to convert image to base64: ${error.message}`, 500, 'BASE64_CONVERSION_ERROR');
    }
  }

  /**
   * Get MIME type for image file
   * @param {string} filePath - Path to file
   * @returns {string} MIME type
   */
  getMimeType(filePath) {
    const extension = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp'
    };
    return mimeTypes[extension] || 'image/jpeg';
  }

  /**
   * Clean up temporary files
   * @param {string} tempDir - Temporary directory to clean
   */
  async cleanup(tempDir) {
    try {
      if (tempDir && tempDir.includes('temp')) {
        await fs.rmdir(tempDir, { recursive: true });
        logger.info('Temporary files cleaned up', { tempDir });
      }
    } catch (error) {
      logger.warn('Cleanup failed', { error: error.message, tempDir });
    }
  }
}

module.exports = new DocumentProcessor();
