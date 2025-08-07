const Joi = require('joi');

// Supported document types
const SUPPORTED_DOCUMENT_TYPES = [
  'Indian Passport',
  'US Driver\'s License',
  'UK National ID',
  'Aadhaar Card',
  'PAN Card',
  'US Passport',
  'Canadian Driver\'s License',
  'Australian Passport',
  'German ID Card',
  'French National ID',
  'Japanese Passport'
];

// Supported countries
const SUPPORTED_COUNTRIES = [
  'India',
  'United States',
  'United Kingdom',
  'Canada',
  'Australia',
  'Germany',
  'France',
  'Japan'
];

/**
 * Validation schema for document verification request
 */
const documentVerificationSchema = Joi.object({
  documentType: Joi.string()
    .valid(...SUPPORTED_DOCUMENT_TYPES)
    .required()
    .messages({
      'any.required': 'Document type is required',
      'any.only': `Document type must be one of: ${SUPPORTED_DOCUMENT_TYPES.join(', ')}`
    }),
  
  country: Joi.string()
    .valid(...SUPPORTED_COUNTRIES)
    .optional()
    .messages({
      'any.only': `Country must be one of: ${SUPPORTED_COUNTRIES.join(', ')}`
    }),
  
  // Additional validation options
  strictMode: Joi.boolean()
    .default(false)
    .optional()
    .description('Enable strict validation mode for higher accuracy'),
  
  extractFields: Joi.boolean()
    .default(true)
    .optional()
    .description('Whether to extract key fields from the document'),
  
  confidenceThreshold: Joi.number()
    .min(0)
    .max(100)
    .default(70)
    .optional()
    .description('Minimum confidence score required for positive match')
});

/**
 * Validation schema for field extraction request
 */
const fieldExtractionSchema = Joi.object({
  documentType: Joi.string()
    .valid(...SUPPORTED_DOCUMENT_TYPES)
    .optional()
    .description('Optional document type hint for better field extraction'),
  
  fields: Joi.array()
    .items(Joi.string())
    .optional()
    .description('Specific fields to extract (if not provided, extracts common fields)')
});

module.exports = {
  documentVerificationSchema,
  fieldExtractionSchema,
  SUPPORTED_DOCUMENT_TYPES,
  SUPPORTED_COUNTRIES
};
