const documentValidator = require('../../src/services/documentValidator');
const { getDocumentTemplate } = require('../../src/config/documentTemplates');

describe('DocumentValidator', () => {
  describe('validateDocument', () => {
    const mockAnalysisResult = {
      detectedType: 'Indian Passport',
      detectedCountry: 'India',
      extractedFields: {
        name: 'John Doe',
        passportNumber: 'A1234567',
        nationality: 'INDIAN',
        dateOfBirth: '1990-01-01'
      },
      visualElements: {
        hasOfficialSeals: true,
        hasSecurityFeatures: true,
        layoutMatches: true,
        textQuality: 'clear'
      },
      anomalies: []
    };

    test('should validate matching document type successfully', () => {
      const result = documentValidator.validateDocument(
        mockAnalysisResult,
        'Indian Passport',
        'India'
      );

      expect(result.isValid).toBe(true);
      expect(result.confidence).toBeGreaterThan(70);
      expect(result.templateMatch).toBe(true);
    });

    test('should fail validation for mismatched document type', () => {
      const result = documentValidator.validateDocument(
        { ...mockAnalysisResult, detectedType: 'US Passport' },
        'Indian Passport',
        'India'
      );

      expect(result.templateMatch).toBe(false);
      expect(result.anomalies).toContainEqual(
        expect.objectContaining({
          type: 'TYPE_MISMATCH',
          severity: 'high'
        })
      );
    });

    test('should handle missing required fields', () => {
      const incompleteAnalysis = {
        ...mockAnalysisResult,
        extractedFields: {
          name: 'John Doe'
          // Missing other required fields
        }
      };

      const result = documentValidator.validateDocument(
        incompleteAnalysis,
        'Indian Passport',
        'India'
      );

      expect(result.confidence).toBeLessThan(70);
      expect(result.anomalies).toContainEqual(
        expect.objectContaining({
          type: 'MISSING_REQUIRED_FIELD'
        })
      );
    });

    test('should apply confidence threshold correctly', () => {
      const lowConfidenceAnalysis = {
        ...mockAnalysisResult,
        extractedFields: {} // No fields extracted
      };

      const result = documentValidator.validateDocument(
        lowConfidenceAnalysis,
        'Indian Passport',
        'India',
        { confidenceThreshold: 90 }
      );

      expect(result.isValid).toBe(false);
      expect(result.confidence).toBeLessThan(90);
    });
  });

  describe('getSupportedTypes', () => {
    test('should return supported document types and countries', () => {
      const result = documentValidator.getSupportedTypes();

      expect(result).toHaveProperty('documentTypes');
      expect(result).toHaveProperty('countries');
      expect(Array.isArray(result.documentTypes)).toBe(true);
      expect(Array.isArray(result.countries)).toBe(true);
      expect(result.documentTypes).toContain('Indian Passport');
      expect(result.countries).toContain('India');
    });
  });

  describe('normalizeDocumentType', () => {
    test('should normalize document types correctly', () => {
      const normalized1 = documentValidator.normalizeDocumentType('Indian Passport');
      const normalized2 = documentValidator.normalizeDocumentType('indian passport');
      const normalized3 = documentValidator.normalizeDocumentType('Indian-Passport');

      expect(normalized1).toBe(normalized2);
      expect(normalized1).toBe(normalized3);
      expect(normalized1).toBe('indianpassport');
    });
  });

  describe('normalizeCountry', () => {
    test('should normalize country names correctly', () => {
      const normalized1 = documentValidator.normalizeCountry('United States');
      const normalized2 = documentValidator.normalizeCountry('united states');
      const normalized3 = documentValidator.normalizeCountry('United-States');

      expect(normalized1).toBe(normalized2);
      expect(normalized1).toBe(normalized3);
      expect(normalized1).toBe('unitedstates');
    });
  });
});
