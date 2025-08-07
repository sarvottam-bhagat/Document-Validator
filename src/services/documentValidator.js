const logger = require('../utils/logger');
const { 
  getDocumentTemplate, 
  validateField,
  getSupportedDocumentTypes,
  getSupportedCountries 
} = require('../config/documentTemplates');

class DocumentValidator {
  constructor() {
    this.confidenceWeights = {
      typeMatch: 0.3,
      countryMatch: 0.2,
      requiredFields: 0.25,
      securityFeatures: 0.15,
      layoutCharacteristics: 0.1
    };
  }

  /**
   * Validate document analysis result against template
   * @param {Object} analysisResult - Result from OpenAI analysis
   * @param {string} expectedType - Expected document type
   * @param {string} expectedCountry - Expected country
   * @param {Object} options - Validation options
   * @returns {Object} Enhanced validation result
   */
  validateDocument(analysisResult, expectedType, expectedCountry = null, options = {}) {
    try {
      logger.info('Starting document validation', { 
        expectedType, 
        expectedCountry,
        detectedType: analysisResult.detectedType 
      });

      const template = getDocumentTemplate(expectedType);
      if (!template) {
        throw new Error(`No template found for document type: ${expectedType}`);
      }

      // Base validation result
      const validationResult = {
        isValid: false,
        confidence: 0,
        templateMatch: false,
        fieldValidation: {},
        securityValidation: {},
        layoutValidation: {},
        anomalies: [],
        recommendations: [],
        details: {
          expectedType,
          expectedCountry,
          detectedType: analysisResult.detectedType,
          detectedCountry: analysisResult.detectedCountry,
          template: template
        }
      };

      // Perform comprehensive validation
      this.validateDocumentType(analysisResult, expectedType, validationResult);
      this.validateCountry(analysisResult, expectedCountry, template, validationResult);
      this.validateRequiredFields(analysisResult, template, validationResult);
      this.validateSecurityFeatures(analysisResult, template, validationResult);
      this.validateLayoutCharacteristics(analysisResult, template, validationResult);
      this.checkAnomalies(analysisResult, template, validationResult);

      // Calculate overall confidence score
      this.calculateConfidenceScore(validationResult, options);

      // Determine if document is valid
      const confidenceThreshold = options.confidenceThreshold || 70;
      validationResult.isValid = validationResult.confidence >= confidenceThreshold;

      // Generate recommendations
      this.generateRecommendations(validationResult, options);

      logger.info('Document validation completed', {
        expectedType,
        isValid: validationResult.isValid,
        confidence: validationResult.confidence,
        templateMatch: validationResult.templateMatch
      });

      return validationResult;
    } catch (error) {
      logger.error('Document validation failed', { 
        error: error.message, 
        expectedType, 
        expectedCountry 
      });
      throw error;
    }
  }

  /**
   * Validate document type match
   * @param {Object} analysisResult - Analysis result
   * @param {string} expectedType - Expected document type
   * @param {Object} validationResult - Validation result to update
   */
  validateDocumentType(analysisResult, expectedType, validationResult) {
    const detectedType = analysisResult.detectedType;
    const typeMatch = this.isDocumentTypeMatch(detectedType, expectedType);

    validationResult.templateMatch = typeMatch;
    validationResult.details.typeMatchScore = typeMatch ? 100 : 0;

    if (!typeMatch) {
      validationResult.anomalies.push({
        type: 'TYPE_MISMATCH',
        severity: 'high',
        message: `Expected ${expectedType}, but detected ${detectedType}`,
        impact: 'Document type does not match expectation'
      });
    }
  }

  /**
   * Validate country match
   * @param {Object} analysisResult - Analysis result
   * @param {string} expectedCountry - Expected country
   * @param {Object} template - Document template
   * @param {Object} validationResult - Validation result to update
   */
  validateCountry(analysisResult, expectedCountry, template, validationResult) {
    const detectedCountry = analysisResult.detectedCountry;
    const templateCountry = template.country;
    
    let countryMatchScore = 0;
    
    if (expectedCountry) {
      const countryMatch = this.normalizeCountry(detectedCountry) === this.normalizeCountry(expectedCountry);
      countryMatchScore = countryMatch ? 100 : 0;
      
      if (!countryMatch) {
        validationResult.anomalies.push({
          type: 'COUNTRY_MISMATCH',
          severity: 'medium',
          message: `Expected country ${expectedCountry}, but detected ${detectedCountry}`,
          impact: 'Document country does not match expectation'
        });
      }
    } else {
      // Check against template country
      const templateMatch = this.normalizeCountry(detectedCountry) === this.normalizeCountry(templateCountry);
      countryMatchScore = templateMatch ? 100 : 50; // Partial score if no expected country specified
    }
    
    validationResult.details.countryMatchScore = countryMatchScore;
  }

  /**
   * Validate required fields
   * @param {Object} analysisResult - Analysis result
   * @param {Object} template - Document template
   * @param {Object} validationResult - Validation result to update
   */
  validateRequiredFields(analysisResult, template, validationResult) {
    const extractedFields = analysisResult.extractedFields || {};
    const requiredFields = template.requiredFields || [];
    
    let fieldScore = 0;
    let totalFields = requiredFields.length;
    let validFields = 0;

    for (const fieldName of requiredFields) {
      const fieldValue = extractedFields[fieldName];
      const hasField = fieldValue && fieldValue.trim() !== '';
      
      if (hasField) {
        // Validate field format if rules exist
        const fieldValidation = validateField(template.type, fieldName, fieldValue);
        validationResult.fieldValidation[fieldName] = fieldValidation;
        
        if (fieldValidation.isValid) {
          validFields++;
        } else {
          validationResult.anomalies.push({
            type: 'FIELD_FORMAT_ERROR',
            severity: 'medium',
            message: `${fieldName}: ${fieldValidation.message}`,
            impact: 'Field format does not match expected pattern'
          });
        }
      } else {
        validationResult.fieldValidation[fieldName] = {
          isValid: false,
          message: 'Required field is missing or empty'
        };
        
        validationResult.anomalies.push({
          type: 'MISSING_REQUIRED_FIELD',
          severity: 'high',
          message: `Required field '${fieldName}' is missing`,
          impact: 'Critical information is not available'
        });
      }
    }

    fieldScore = totalFields > 0 ? (validFields / totalFields) * 100 : 100;
    validationResult.details.requiredFieldsScore = fieldScore;
  }

  /**
   * Validate security features
   * @param {Object} analysisResult - Analysis result
   * @param {Object} template - Document template
   * @param {Object} validationResult - Validation result to update
   */
  validateSecurityFeatures(analysisResult, template, validationResult) {
    const visualElements = analysisResult.visualElements || {};
    const securityFeatures = template.securityFeatures || [];
    
    let securityScore = 0;
    
    // Check for presence of security elements
    if (visualElements.hasOfficialSeals) securityScore += 25;
    if (visualElements.hasSecurityFeatures) securityScore += 25;
    if (visualElements.layoutMatches) securityScore += 25;
    if (visualElements.textQuality === 'clear') securityScore += 25;
    
    validationResult.securityValidation = {
      hasOfficialSeals: visualElements.hasOfficialSeals || false,
      hasSecurityFeatures: visualElements.hasSecurityFeatures || false,
      layoutMatches: visualElements.layoutMatches || false,
      textQuality: visualElements.textQuality || 'unknown'
    };
    
    validationResult.details.securityFeaturesScore = securityScore;
    
    if (securityScore < 50) {
      validationResult.anomalies.push({
        type: 'INSUFFICIENT_SECURITY_FEATURES',
        severity: 'high',
        message: 'Document lacks expected security features',
        impact: 'Document authenticity is questionable'
      });
    }
  }

  /**
   * Validate layout characteristics
   * @param {Object} analysisResult - Analysis result
   * @param {Object} template - Document template
   * @param {Object} validationResult - Validation result to update
   */
  validateLayoutCharacteristics(analysisResult, template, validationResult) {
    const layoutCharacteristics = template.layoutCharacteristics || {};
    let layoutScore = 100; // Start with perfect score
    
    // This would be enhanced with more specific layout validation
    // For now, we rely on the AI analysis
    if (analysisResult.visualElements && !analysisResult.visualElements.layoutMatches) {
      layoutScore = 50;
      validationResult.anomalies.push({
        type: 'LAYOUT_MISMATCH',
        severity: 'medium',
        message: 'Document layout does not match expected format',
        impact: 'Document may not be authentic or may be damaged'
      });
    }
    
    validationResult.layoutValidation = {
      layoutMatches: analysisResult.visualElements?.layoutMatches || false,
      expectedCharacteristics: layoutCharacteristics
    };
    
    validationResult.details.layoutCharacteristicsScore = layoutScore;
  }

  /**
   * Check for anomalies from AI analysis
   * @param {Object} analysisResult - Analysis result
   * @param {Object} template - Document template
   * @param {Object} validationResult - Validation result to update
   */
  checkAnomalies(analysisResult, template, validationResult) {
    const aiAnomalies = analysisResult.anomalies || [];
    const commonAnomalies = template.commonAnomalies || [];
    
    // Add AI-detected anomalies
    for (const anomaly of aiAnomalies) {
      validationResult.anomalies.push({
        type: 'AI_DETECTED_ANOMALY',
        severity: 'medium',
        message: anomaly,
        impact: 'Potential authenticity issue detected by AI analysis'
      });
    }
  }

  /**
   * Calculate overall confidence score
   * @param {Object} validationResult - Validation result to update
   * @param {Object} options - Validation options
   */
  calculateConfidenceScore(validationResult, options = {}) {
    const weights = options.customWeights || this.confidenceWeights;
    const details = validationResult.details;
    
    let confidence = 0;
    confidence += (details.typeMatchScore || 0) * weights.typeMatch;
    confidence += (details.countryMatchScore || 0) * weights.countryMatch;
    confidence += (details.requiredFieldsScore || 0) * weights.requiredFields;
    confidence += (details.securityFeaturesScore || 0) * weights.securityFeatures;
    confidence += (details.layoutCharacteristicsScore || 0) * weights.layoutCharacteristics;
    
    // Apply penalties for high-severity anomalies
    const highSeverityAnomalies = validationResult.anomalies.filter(a => a.severity === 'high').length;
    const mediumSeverityAnomalies = validationResult.anomalies.filter(a => a.severity === 'medium').length;
    
    confidence -= highSeverityAnomalies * 15;
    confidence -= mediumSeverityAnomalies * 5;
    
    // Ensure confidence is within bounds
    validationResult.confidence = Math.max(0, Math.min(100, Math.round(confidence)));
  }

  /**
   * Generate recommendations based on validation results
   * @param {Object} validationResult - Validation result to update
   * @param {Object} options - Validation options
   */
  generateRecommendations(validationResult, options = {}) {
    const recommendations = [];
    
    if (!validationResult.templateMatch) {
      recommendations.push('Document type verification failed - manual review required');
    }
    
    if (validationResult.confidence < 50) {
      recommendations.push('Low confidence score - consider requesting alternative documentation');
    }
    
    const highSeverityAnomalies = validationResult.anomalies.filter(a => a.severity === 'high').length;
    if (highSeverityAnomalies > 0) {
      recommendations.push('High-severity anomalies detected - thorough manual verification recommended');
    }
    
    if (validationResult.details.securityFeaturesScore < 50) {
      recommendations.push('Insufficient security features detected - verify document authenticity');
    }
    
    if (recommendations.length === 0) {
      recommendations.push('Document appears valid - proceed with standard verification process');
    }
    
    validationResult.recommendations = recommendations;
  }

  /**
   * Check if detected document type matches expected type
   * @param {string} detectedType - AI detected document type
   * @param {string} expectedType - User selected document type
   * @returns {boolean} Whether types match
   */
  isDocumentTypeMatch(detectedType, expectedType) {
    const normalizedDetected = this.normalizeDocumentType(detectedType);
    const normalizedExpected = this.normalizeDocumentType(expectedType);

    // Exact match
    if (normalizedDetected === normalizedExpected) {
      return true;
    }

    // Smart matching for common cases
    const smartMatches = {
      // Passport variations
      'passport': ['indianpassport', 'uspassport', 'americanpassport', 'britishpassport', 'ukpassport', 'canadianpassport', 'australianpassport', 'germanpassport', 'frenchpassport', 'japanesepassport'],
      'indianpassport': ['passport', 'indiapassport'],
      'uspassport': ['passport', 'americanpassport', 'unitedstatespassport'],
      'americanpassport': ['passport', 'uspassport', 'unitedstatespassport'],

      // Driver's License variations
      'driverslicense': ['usdriverslicense', 'americandriverslicense', 'canadiandriverslicense'],
      'driverlicense': ['driverslicense', 'usdriverslicense', 'canadiandriverslicense'],
      'license': ['driverslicense', 'driverlicense'],

      // ID Card variations
      'idcard': ['nationalid', 'uknationalid', 'germanidcard', 'frenchidcard'],
      'nationalid': ['idcard', 'uknationalid'],
      'id': ['idcard', 'nationalid'],

      // Indian documents
      'aadhaar': ['aadhaarcard', 'aadharcard', 'aadhar'],
      'aadhaarcard': ['aadhaar', 'aadharcard', 'aadhar'],
      'pan': ['pancard'],
      'pancard': ['pan']
    };

    // Check if detected type matches any variation of expected type
    const expectedVariations = smartMatches[normalizedExpected] || [];
    if (expectedVariations.includes(normalizedDetected)) {
      return true;
    }

    // Check if expected type matches any variation of detected type
    const detectedVariations = smartMatches[normalizedDetected] || [];
    if (detectedVariations.includes(normalizedExpected)) {
      return true;
    }

    // Partial word matching for compound document types
    const expectedWords = normalizedExpected.split(/(?=[A-Z])|[\s\-_]/).filter(w => w.length > 2);
    const detectedWords = normalizedDetected.split(/(?=[A-Z])|[\s\-_]/).filter(w => w.length > 2);

    // If detected type contains key words from expected type
    const keyWordsMatch = expectedWords.some(word =>
      detectedWords.some(detectedWord =>
        detectedWord.includes(word) || word.includes(detectedWord)
      )
    );

    return keyWordsMatch && expectedWords.length > 0;
  }

  /**
   * Normalize document type for comparison
   * @param {string} type - Document type
   * @returns {string} Normalized type
   */
  normalizeDocumentType(type) {
    return (type || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  /**
   * Normalize country name for comparison
   * @param {string} country - Country name
   * @returns {string} Normalized country
   */
  normalizeCountry(country) {
    return (country || '').toLowerCase().replace(/[^a-z]/g, '');
  }

  /**
   * Get supported document types
   * @returns {Array} Supported document types
   */
  getSupportedTypes() {
    return {
      documentTypes: getSupportedDocumentTypes(),
      countries: getSupportedCountries()
    };
  }
}

module.exports = new DocumentValidator();
