// Test setup file
require('dotenv').config({ path: '.env.test' });

// Mock OpenAI API for tests
jest.mock('openai', () => {
  return jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: jest.fn().mockResolvedValue({
          choices: [{
            message: {
              content: JSON.stringify({
                isMatch: true,
                confidence: 85,
                detectedType: 'Indian Passport',
                detectedCountry: 'India',
                reasoning: 'Document matches expected format',
                visualElements: {
                  hasOfficialSeals: true,
                  hasSecurityFeatures: true,
                  layoutMatches: true,
                  textQuality: 'clear'
                },
                extractedFields: {
                  name: 'John Doe',
                  passportNumber: 'A1234567',
                  nationality: 'INDIAN',
                  dateOfBirth: '1990-01-01'
                },
                anomalies: [],
                recommendations: 'Document appears authentic'
              })
            }
          }]
        })
      }
    }
  }));
});

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.OPENAI_API_KEY = 'test-key';
process.env.PORT = '3001';
process.env.LOG_LEVEL = 'error';

// Global test timeout
jest.setTimeout(30000);
