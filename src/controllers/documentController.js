const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');
const { AppError } = require('../middleware/errorHandler');
const fileValidator = require('../utils/fileValidator');
const documentProcessor = require('../services/documentProcessor');
const openaiService = require('../services/openaiService');
const documentValidator = require('../services/documentValidator');
const { getSupportedDocumentTypes, getSupportedCountries } = require('../config/documentTemplates');

class DocumentController {
  /**
   * Verify if uploaded document matches the selected document type
   * @route POST /api/v1/documents/verify
   */
  async verifyDocument(req, res, next) {
    let tempFiles = [];
    
    try {
      const startTime = Date.now();
      const { documentType, country, strictMode, extractFields, confidenceThreshold } = req.body;
      const uploadedFile = req.file;

      logger.info('Document verification request received', {
        documentType,
        country,
        fileName: uploadedFile?.originalname,
        fileSize: uploadedFile?.size
      });

      // Validate uploaded file
      if (!uploadedFile) {
        throw new AppError('No document file provided', 400, 'NO_FILE_PROVIDED');
      }

      // Validate file
      const fileValidation = await fileValidator.validateFile(uploadedFile);
      if (!fileValidation.isValid) {
        throw new AppError(
          `File validation failed: ${fileValidation.errors.map(e => e.message).join(', ')}`,
          400,
          'FILE_VALIDATION_ERROR'
        );
      }

      // Process document (convert to images, optimize, etc.)
      const processedDocument = await documentProcessor.processDocument(uploadedFile.path, {
        optimizeImages: true,
        performOCR: extractFields !== false
      });

      tempFiles.push(...processedDocument.images);
      if (processedDocument.tempDir) {
        tempFiles.push(processedDocument.tempDir);
      }

      // Analyze document with OpenAI
      const primaryImage = processedDocument.images[0];
      const analysisResult = await openaiService.analyzeDocument(
        primaryImage,
        documentType,
        country,
        { strictMode: strictMode === true }
      );

      // Validate against document template
      const validationResult = documentValidator.validateDocument(
        analysisResult,
        documentType,
        country,
        { 
          strictMode: strictMode === true,
          confidenceThreshold: confidenceThreshold || 70
        }
      );

      // Prepare response
      const response = {
        success: true,
        data: {
          verification: {
            isMatch: validationResult.isValid,
            confidence: validationResult.confidence,
            templateMatch: validationResult.templateMatch
          },
          document: {
            expectedType: documentType,
            expectedCountry: country,
            detectedType: analysisResult.detectedType,
            detectedCountry: analysisResult.detectedCountry
          },
          extractedFields: extractFields !== false ? analysisResult.extractedFields : null,
          validation: {
            fieldValidation: validationResult.fieldValidation,
            securityValidation: validationResult.securityValidation,
            layoutValidation: validationResult.layoutValidation
          },
          anomalies: validationResult.anomalies,
          recommendations: validationResult.recommendations,
          metadata: {
            processingTime: Date.now() - startTime,
            fileInfo: fileValidation.fileInfo,
            documentMetadata: processedDocument.metadata
          }
        }
      };

      // Add warnings if any
      if (fileValidation.warnings.length > 0) {
        response.warnings = fileValidation.warnings;
      }

      logger.info('Document verification completed', {
        documentType,
        isMatch: validationResult.isValid,
        confidence: validationResult.confidence,
        processingTime: Date.now() - startTime
      });

      res.status(200).json(response);

    } catch (error) {
      logger.error('Document verification failed', {
        error: error.message,
        stack: error.stack,
        documentType: req.body?.documentType,
        fileName: req.file?.originalname
      });
      next(error);
    } finally {
      // Cleanup temporary files
      await cleanupTempFiles(tempFiles);

      // Cleanup uploaded file
      if (req.file?.path) {
        await cleanupTempFiles([req.file.path]);
      }
    }
  }

  /**
   * Extract fields from document without type verification
   * @route POST /api/v1/documents/extract-fields
   */
  async extractFields(req, res, next) {
    let tempFiles = [];
    
    try {
      const startTime = Date.now();
      const { documentType, fields } = req.body;
      const uploadedFile = req.file;

      logger.info('Field extraction request received', {
        documentType,
        fields,
        fileName: uploadedFile?.originalname
      });

      if (!uploadedFile) {
        throw new AppError('No document file provided', 400, 'NO_FILE_PROVIDED');
      }

      // Validate file
      const fileValidation = await fileValidator.validateFile(uploadedFile);
      if (!fileValidation.isValid) {
        throw new AppError(
          `File validation failed: ${fileValidation.errors.map(e => e.message).join(', ')}`,
          400,
          'FILE_VALIDATION_ERROR'
        );
      }

      // Process document
      const processedDocument = await documentProcessor.processDocument(uploadedFile.path, {
        optimizeImages: true,
        performOCR: true
      });

      tempFiles.push(...processedDocument.images);
      if (processedDocument.tempDir) {
        tempFiles.push(processedDocument.tempDir);
      }

      // Extract fields using OpenAI
      const primaryImage = processedDocument.images[0];
      const extractionResult = await openaiService.extractFields(
        primaryImage,
        documentType,
        fields
      );

      const response = {
        success: true,
        data: {
          extractedFields: extractionResult.extractedFields,
          documentMetadata: extractionResult.documentMetadata,
          rawText: extractionResult.rawText,
          metadata: {
            processingTime: Date.now() - startTime,
            fileInfo: fileValidation.fileInfo,
            documentMetadata: processedDocument.metadata
          }
        }
      };

      logger.info('Field extraction completed', {
        documentType,
        fieldCount: Object.keys(extractionResult.extractedFields).length,
        processingTime: Date.now() - startTime
      });

      res.status(200).json(response);

    } catch (error) {
      logger.error('Field extraction failed', {
        error: error.message,
        documentType: req.body?.documentType,
        fileName: req.file?.originalname
      });
      next(error);
    } finally {
      // Cleanup temporary files
      await cleanupTempFiles(tempFiles);

      // Cleanup uploaded file
      if (req.file?.path) {
        await cleanupTempFiles([req.file.path]);
      }
    }
  }

  /**
   * Get list of supported document types and countries
   * @route GET /api/v1/documents/supported-types
   */
  async getSupportedTypes(req, res, next) {
    try {
      const supportedTypes = documentValidator.getSupportedTypes();
      
      const response = {
        success: true,
        data: {
          documentTypes: supportedTypes.documentTypes,
          countries: supportedTypes.countries,
          totalTypes: supportedTypes.documentTypes.length,
          totalCountries: supportedTypes.countries.length
        }
      };

      res.status(200).json(response);
    } catch (error) {
      logger.error('Failed to get supported types', { error: error.message });
      next(error);
    }
  }

}

/**
 * Cleanup temporary files
 * @param {Array} filePaths - Array of file paths to cleanup
 */
async function cleanupTempFiles(filePaths) {
  for (const filePath of filePaths) {
    try {
      if (filePath) {
        const stats = await fs.stat(filePath);
        if (stats.isDirectory()) {
          await documentProcessor.cleanup(filePath);
        } else {
          await fs.unlink(filePath);
        }
        logger.debug('Cleaned up temporary file', { filePath });
      }
    } catch (error) {
      logger.warn('Failed to cleanup temporary file', {
        filePath,
        error: error.message
      });
    }
  }
}

module.exports = new DocumentController();
