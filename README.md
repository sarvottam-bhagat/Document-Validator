# Diona Document Verification Service

An AI-powered microservice for verifying document authenticity and type matching using OpenAI GPT-4o vision capabilities. This service enhances the document upload step in the Diona mobile app's registration flow by analyzing document content and structure to determine authenticity and match with claimed types.

## Features

- **Document Type Verification**: Validates if uploaded documents match user-selected types
- **Multi-format Support**: Handles PDF, JPG, PNG document formats
- **AI-Powered Analysis**: Uses OpenAI GPT-4o for multimodal document analysis
- **Field Extraction**: Extracts key information like name, ID number, date of birth
- **Confidence Scoring**: Provides confidence scores (0-100%) for verification results
- **Multiple Document Types**: Supports passports, driver's licenses, national IDs, and more
- **International Support**: Works with documents from multiple countries
- **Rate Limiting**: Built-in protection against abuse
- **Comprehensive Logging**: Detailed logging for monitoring and debugging

## Supported Document Types

- Indian Passport
- US Driver's License
- UK National ID
- Aadhaar Card
- PAN Card
- US Passport
- Canadian Driver's License
- Australian Passport
- German ID Card
- French National ID
- Japanese Passport

## API Endpoints

### POST /api/v1/documents/verify
Verify if an uploaded document matches the selected document type.

**Request:**
- `documentType` (string, required): The expected document type
- `country` (string, optional): The expected country of origin
- `document` (file, required): The document file to verify

**Response:**
```json
{
  "success": true,
  "data": {
    "isMatch": true,
    "confidence": 95,
    "detectedType": "Indian Passport",
    "detectedCountry": "India",
    "extractedFields": {
      "name": "John Doe",
      "passportNumber": "A1234567",
      "dateOfBirth": "1990-01-01",
      "nationality": "Indian"
    }
  }
}
```

### GET /api/v1/documents/supported-types
Get list of supported document types and countries.

### POST /api/v1/documents/extract-fields
Extract key fields from a document without type verification.

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd diona-document-verification
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your OpenAI API key and other configuration
```

4. Create required directories:
```bash
mkdir -p logs uploads temp
```

5. Start the service:
```bash
# Development
npm run dev

# Production
npm start
```

## Quick Testing

### Using the Web Interface

1. **Start the server** (follow installation steps above)

2. **Open the test interface** in your browser:
   ```
   http://localhost:3000/test-page-clean.html
   ```

3. **Test document verification**:
   - Select a document type (e.g., "Indian Passport", "Aadhaar Card", "PAN Card")
   - Optionally select the expected country
   - Upload a document file (PDF, JPG, PNG - max 10MB)
   - Click "Verify Document"
   - View the AI analysis results

### Sample Test Flow

```
1. Select "Indian Passport" from dropdown
2. Select "India" as country
3. Upload passport image/PDF
4. Click "Verify Document"
5. Review results:
   ✅ Document match confirmation
   📊 Confidence score (0-100%)
   📋 Extracted fields (name, passport number, etc.)
   🔍 Security feature analysis
   ⚠️ Any anomalies detected
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | 3000 |
| `NODE_ENV` | Environment mode | development |
| `OPENAI_API_KEY` | OpenAI API key | required |
| `OPENAI_MODEL` | OpenAI model to use | gpt-4o |
| `MAX_FILE_SIZE` | Maximum file size in bytes | 10485760 (10MB) |
| `ALLOWED_FILE_TYPES` | Comma-separated file extensions | pdf,jpg,jpeg,png |

## Testing

### Automated Tests

```bash
# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

### Interactive Testing with Web Interface

The service includes a user-friendly web interface for testing document verification:

#### **Test Page Features:**
- 📋 **Document Type Selection**: Choose from 11+ supported document types
- 🌍 **Country Selection**: Optional country specification for enhanced validation
- 📁 **File Upload**: Drag & drop or browse for PDF, JPG, PNG files (up to 10MB)
- ⚡ **Real-time Processing**: Live status updates during AI analysis
- 📊 **Detailed Results**: Comprehensive JSON response with confidence scores
- 🔗 **Quick Links**: Direct access to API endpoints and documentation

#### **Access the Test Interface:**
```
http://localhost:3000/test-page-clean.html
```

#### **Supported File Formats:**
- **PDF**: Up to 20MB (automatically converted to images)
- **JPG/JPEG**: Up to 10MB (optimized for AI analysis)
- **PNG**: Up to 10MB (processed with OCR if needed)

#### **Test Results Include:**
- ✅ **Verification Status**: Document match confirmation
- 📈 **Confidence Score**: 0-100% accuracy rating
- 🏷️ **Document Classification**: Expected vs detected type
- 📝 **Extracted Fields**: Names, ID numbers, dates, addresses
- 🔒 **Security Analysis**: Official seals, security features, layout validation
- ⚠️ **Anomaly Detection**: Suspicious elements or inconsistencies
- 💡 **Recommendations**: Next steps for verification process

## Architecture

The service follows a modular architecture:

- **Routes**: Handle HTTP requests and responses
- **Controllers**: Business logic for document processing
- **Services**: AI integration and document analysis
- **Middleware**: Authentication, validation, error handling
- **Utils**: Helper functions and utilities

## Security Features

- Rate limiting to prevent abuse
- File type validation
- File size limits
- CORS protection
- Security headers via Helmet
- Input validation and sanitization

## Logging

The service uses Winston for comprehensive logging:
- Request/response logging
- Error tracking
- Performance monitoring
- Configurable log levels

## Troubleshooting

### Common Issues

**1. Server won't start - Port 3000 in use:**
```bash
# Find process using port 3000
netstat -ano | findstr :3000

# Kill the process (replace PID with actual process ID)
taskkill /PID <PID> /F

# Restart the server
npm start
```

**2. OpenAI API errors:**
- Verify your API key is correctly set in `.env`
- Check your OpenAI account has sufficient credits
- Ensure you have access to GPT-4o model

**3. File upload issues:**
- Check file size (max 10MB for images, 20MB for PDFs)
- Verify file format (PDF, JPG, PNG only)
- Ensure sufficient disk space for temporary files

**4. CSP (Content Security Policy) errors:**
- Use `test-page-clean.html` instead of `test-page.html`
- The clean version uses external JavaScript files for better security

### Getting Help

- Check the logs in `logs/combined.log` for detailed error information
- Use the health endpoint: `http://localhost:3000/health`
- Review API documentation in `docs/API.md`
