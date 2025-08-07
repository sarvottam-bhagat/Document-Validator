const request = require('supertest');
const path = require('path');
const fs = require('fs');
const app = require('../../src/server');

describe('Document Routes', () => {
  describe('GET /api/v1/documents/supported-types', () => {
    test('should return supported document types and countries', async () => {
      const response = await request(app)
        .get('/api/v1/documents/supported-types')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('documentTypes');
      expect(response.body.data).toHaveProperty('countries');
      expect(response.body.data).toHaveProperty('totalTypes');
      expect(response.body.data).toHaveProperty('totalCountries');
      
      expect(Array.isArray(response.body.data.documentTypes)).toBe(true);
      expect(Array.isArray(response.body.data.countries)).toBe(true);
      expect(response.body.data.documentTypes.length).toBeGreaterThan(0);
      expect(response.body.data.countries.length).toBeGreaterThan(0);
    });
  });

  describe('POST /api/v1/documents/verify', () => {
    test('should return validation error when no file is provided', async () => {
      const response = await request(app)
        .post('/api/v1/documents/verify')
        .field('documentType', 'Indian Passport')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('NO_FILE_PROVIDED');
    });

    test('should return validation error for invalid document type', async () => {
      const response = await request(app)
        .post('/api/v1/documents/verify')
        .field('documentType', 'Invalid Document Type')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    test('should return validation error for unsupported file type', async () => {
      // Create a temporary text file
      const tempFilePath = path.join(__dirname, 'temp.txt');
      fs.writeFileSync(tempFilePath, 'This is a test file');

      const response = await request(app)
        .post('/api/v1/documents/verify')
        .field('documentType', 'Indian Passport')
        .attach('document', tempFilePath)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_FILE_TYPE');

      // Cleanup
      fs.unlinkSync(tempFilePath);
    });

    // Note: Testing with actual image files would require sample documents
    // which we're not including in this basic test setup
  });

  describe('POST /api/v1/documents/extract-fields', () => {
    test('should return validation error when no file is provided', async () => {
      const response = await request(app)
        .post('/api/v1/documents/extract-fields')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('NO_FILE_PROVIDED');
    });
  });

  describe('GET /health', () => {
    test('should return health status', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body.status).toBe('healthy');
      expect(response.body.service).toBe('diona-document-verification');
      expect(response.body).toHaveProperty('timestamp');
    });
  });

  describe('404 handler', () => {
    test('should return 404 for non-existent endpoints', async () => {
      const response = await request(app)
        .get('/api/v1/non-existent')
        .expect(404);

      expect(response.body.error).toBe('Endpoint not found');
      expect(response.body).toHaveProperty('availableEndpoints');
    });
  });
});
