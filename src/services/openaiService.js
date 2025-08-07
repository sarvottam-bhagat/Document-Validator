const OpenAI = require('openai');
const logger = require('../utils/logger');
const { AppError } = require('../middleware/errorHandler');
const documentProcessor = require('./documentProcessor');

class OpenAIService {
  constructor() {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }

    this.client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });

    this.model = process.env.OPENAI_MODEL || 'gpt-4o';
    this.maxTokens = 4000;
    this.temperature = 0.1; // Low temperature for consistent results
  }

  /**
   * Analyze document and verify if it matches the expected type
   * @param {string} imagePath - Path to document image
   * @param {string} expectedType - Expected document type
   * @param {string} expectedCountry - Expected country (optional)
   * @param {Object} options - Analysis options
   * @returns {Object} Analysis result
   */
  async analyzeDocument(imagePath, expectedType, expectedCountry = null, options = {}) {
    try {
      logger.info('Starting document analysis', { 
        imagePath, 
        expectedType, 
        expectedCountry 
      });

      // Convert image to base64
      const base64Image = await documentProcessor.imageToBase64(imagePath);

      // Create analysis prompt
      const prompt = this.createAnalysisPrompt(expectedType, expectedCountry, options);

      // Call OpenAI API
      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: "system",
            content: "You are an expert document verification specialist with extensive knowledge of identity documents from around the world. Analyze documents with high precision and provide detailed, accurate assessments."
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: prompt
              },
              {
                type: "image_url",
                image_url: {
                  url: base64Image,
                  detail: "high"
                }
              }
            ]
          }
        ],
        max_tokens: this.maxTokens,
        temperature: this.temperature
      });

      const analysisText = response.choices[0].message.content;
      
      // Parse the structured response
      const analysisResult = this.parseAnalysisResponse(analysisText, expectedType, expectedCountry);

      logger.info('Document analysis completed', {
        expectedType,
        detectedType: analysisResult.detectedType,
        isMatch: analysisResult.isMatch,
        confidence: analysisResult.confidence
      });

      return analysisResult;
    } catch (error) {
      logger.error('Document analysis failed', { 
        error: error.message, 
        imagePath, 
        expectedType 
      });
      
      if (error.type === 'insufficient_quota') {
        throw new AppError('AI service quota exceeded', 503, 'AI_QUOTA_EXCEEDED');
      } else if (error.type === 'rate_limit_error') {
        throw new AppError('AI service rate limit exceeded', 429, 'AI_RATE_LIMIT');
      } else {
        throw new AppError(`Document analysis failed: ${error.message}`, 500, 'AI_ANALYSIS_ERROR');
      }
    }
  }

  /**
   * Extract fields from document without type verification
   * @param {string} imagePath - Path to document image
   * @param {string} documentType - Document type hint (optional)
   * @param {Array} specificFields - Specific fields to extract (optional)
   * @returns {Object} Extracted fields
   */
  async extractFields(imagePath, documentType = null, specificFields = null) {
    try {
      logger.info('Starting field extraction', { imagePath, documentType });

      const base64Image = await documentProcessor.imageToBase64(imagePath);
      const prompt = this.createFieldExtractionPrompt(documentType, specificFields);

      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: "system",
            content: "You are an expert at extracting information from identity documents. Extract all visible text and data fields accurately, maintaining original formatting where possible."
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: prompt
              },
              {
                type: "image_url",
                image_url: {
                  url: base64Image,
                  detail: "high"
                }
              }
            ]
          }
        ],
        max_tokens: this.maxTokens,
        temperature: this.temperature
      });

      const extractionText = response.choices[0].message.content;
      const extractedFields = this.parseFieldExtractionResponse(extractionText);

      logger.info('Field extraction completed', {
        documentType,
        fieldCount: Object.keys(extractedFields).length
      });

      return extractedFields;
    } catch (error) {
      logger.error('Field extraction failed', { 
        error: error.message, 
        imagePath, 
        documentType 
      });
      throw new AppError(`Field extraction failed: ${error.message}`, 500, 'FIELD_EXTRACTION_ERROR');
    }
  }

  /**
   * Create analysis prompt for document verification
   * @param {string} expectedType - Expected document type
   * @param {string} expectedCountry - Expected country
   * @param {Object} options - Analysis options
   * @returns {string} Analysis prompt
   */
  createAnalysisPrompt(expectedType, expectedCountry, options = {}) {
    const strictMode = options.strictMode ? "Use strict validation criteria." : "Use standard validation criteria.";
    const countryClause = expectedCountry ? ` from ${expectedCountry}` : "";

    return `
Analyze this document image and determine if it matches the expected document type: "${expectedType}"${countryClause}.

Please provide a detailed analysis in the following JSON format:

{
  "isMatch": boolean,
  "confidence": number (0-100),
  "detectedType": "string",
  "detectedCountry": "string or null",
  "reasoning": "detailed explanation of your analysis",
  "visualElements": {
    "hasOfficialSeals": boolean,
    "hasSecurityFeatures": boolean,
    "layoutMatches": boolean,
    "textQuality": "string (clear/blurred/damaged)"
  },
  "extractedFields": {
    "name": "string or null",
    "passportNumber": "string or null (for passports)",
    "licenseNumber": "string or null (for driver's licenses)",
    "documentNumber": "string or null (for other documents like Aadhaar, PAN)",
    "dateOfBirth": "string or null",
    "dateOfIssue": "string or null",
    "dateOfExpiry": "string or null",
    "nationality": "string or null",
    "issuingAuthority": "string or null",
    "additionalFields": {}
  },
  "anomalies": ["list of any suspicious elements or inconsistencies"],
  "recommendations": "string with recommendations for verification"
}

Analysis criteria:
1. Document layout and design consistency with known ${expectedType} formats
2. Presence of security features (watermarks, holograms, special fonts)
3. Text clarity and authenticity
4. Official seals, logos, and emblems
5. Data field positioning and formatting
6. Language and script consistency
7. Overall document quality and condition

${strictMode}

Be thorough in your analysis and provide specific reasons for your confidence score.
`;
  }

  /**
   * Create field extraction prompt
   * @param {string} documentType - Document type hint
   * @param {Array} specificFields - Specific fields to extract
   * @returns {string} Field extraction prompt
   */
  createFieldExtractionPrompt(documentType, specificFields) {
    const typeHint = documentType ? ` This appears to be a ${documentType}.` : "";
    const fieldHint = specificFields ? 
      ` Focus on extracting these specific fields: ${specificFields.join(', ')}.` : 
      " Extract all visible fields and information.";

    return `
Extract all text and data fields from this document image.${typeHint}${fieldHint}

Please provide the extracted information in the following JSON format:

{
  "extractedFields": {
    "name": "full name as it appears",
    "firstName": "first name",
    "lastName": "last name",
    "passportNumber": "passport number (for passports only)",
    "licenseNumber": "license number (for driver's licenses only)",
    "documentNumber": "document number (for Aadhaar, PAN, and other ID cards)",
    "dateOfBirth": "date of birth (YYYY-MM-DD format if possible)",
    "dateOfIssue": "issue date",
    "dateOfExpiry": "expiry date",
    "nationality": "nationality/citizenship",
    "countryOfIssue": "issuing country",
    "issuingAuthority": "issuing authority/department",
    "placeOfBirth": "place of birth",
    "address": "address if visible",
    "gender": "gender/sex",
    "height": "height if visible",
    "weight": "weight if visible",
    "eyeColor": "eye color if visible",
    "bloodType": "blood type if visible",
    "signature": "signature present (true/false)",
    "photograph": "photograph present (true/false)",
    "additionalFields": {}
  },
  "documentMetadata": {
    "documentType": "detected document type",
    "language": "primary language",
    "textQuality": "overall text quality (excellent/good/fair/poor)",
    "completeness": "percentage of document visible (0-100)"
  },
  "rawText": "all visible text as a single string"
}

Instructions:
- Extract text exactly as it appears, maintaining original spelling and formatting
- Use null for fields that are not visible or not applicable
- For dates, try to standardize to YYYY-MM-DD format when possible
- Include any additional fields specific to this document type in "additionalFields"
- Be precise and avoid making assumptions about unclear text
`;
  }

  /**
   * Parse analysis response from OpenAI
   * @param {string} responseText - Raw response text
   * @param {string} expectedType - Expected document type
   * @param {string} expectedCountry - Expected country
   * @returns {Object} Parsed analysis result
   */
  parseAnalysisResponse(responseText, expectedType, expectedCountry) {
    try {
      // Try to extract JSON from the response
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const analysisData = JSON.parse(jsonMatch[0]);
        
        return {
          isMatch: analysisData.isMatch || false,
          confidence: Math.min(100, Math.max(0, analysisData.confidence || 0)),
          detectedType: analysisData.detectedType || 'Unknown',
          detectedCountry: analysisData.detectedCountry || null,
          reasoning: analysisData.reasoning || 'No reasoning provided',
          visualElements: analysisData.visualElements || {},
          extractedFields: analysisData.extractedFields || {},
          anomalies: analysisData.anomalies || [],
          recommendations: analysisData.recommendations || '',
          rawResponse: responseText
        };
      }
    } catch (error) {
      logger.warn('Failed to parse structured response, using fallback', { error: error.message });
    }

    // Fallback parsing if JSON extraction fails
    return this.fallbackParseAnalysis(responseText, expectedType, expectedCountry);
  }

  /**
   * Parse field extraction response from OpenAI
   * @param {string} responseText - Raw response text
   * @returns {Object} Parsed extracted fields
   */
  parseFieldExtractionResponse(responseText) {
    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const extractionData = JSON.parse(jsonMatch[0]);
        return {
          extractedFields: extractionData.extractedFields || {},
          documentMetadata: extractionData.documentMetadata || {},
          rawText: extractionData.rawText || '',
          rawResponse: responseText
        };
      }
    } catch (error) {
      logger.warn('Failed to parse field extraction response', { error: error.message });
    }

    // Fallback: return raw text
    return {
      extractedFields: {},
      documentMetadata: {},
      rawText: responseText,
      rawResponse: responseText
    };
  }

  /**
   * Fallback parsing when structured parsing fails
   * @param {string} responseText - Raw response text
   * @param {string} expectedType - Expected document type
   * @param {string} expectedCountry - Expected country
   * @returns {Object} Basic analysis result
   */
  fallbackParseAnalysis(responseText, expectedType, expectedCountry) {
    const lowerText = responseText.toLowerCase();
    
    // Simple keyword-based analysis
    const matchKeywords = ['match', 'correct', 'authentic', 'valid', 'genuine'];
    const noMatchKeywords = ['not match', 'incorrect', 'fake', 'invalid', 'suspicious'];
    
    const hasMatchKeywords = matchKeywords.some(keyword => lowerText.includes(keyword));
    const hasNoMatchKeywords = noMatchKeywords.some(keyword => lowerText.includes(keyword));
    
    let isMatch = false;
    let confidence = 50;
    
    if (hasMatchKeywords && !hasNoMatchKeywords) {
      isMatch = true;
      confidence = 75;
    } else if (hasNoMatchKeywords) {
      isMatch = false;
      confidence = 25;
    }

    return {
      isMatch,
      confidence,
      detectedType: expectedType,
      detectedCountry: expectedCountry,
      reasoning: 'Fallback analysis based on keyword detection',
      visualElements: {},
      extractedFields: {},
      anomalies: [],
      recommendations: 'Manual review recommended due to parsing issues',
      rawResponse: responseText
    };
  }
}

module.exports = new OpenAIService();
