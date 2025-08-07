# Diona Document Verification API Documentation

## Base URL
```
http://localhost:3000/api/v1
```

## Authentication
Currently, the API does not require authentication. In production, implement appropriate authentication mechanisms.

## Rate Limiting
- **Window**: 15 minutes
- **Max Requests**: 100 per IP address
- **Headers**: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`

## Common Response Format

### Success Response
```json
{
  "success": true,
  "data": {
    // Response data
  },
  "warnings": [] // Optional warnings array
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "message": "Error description",
    "code": "ERROR_CODE",
    "stack": "Error stack trace (development only)"
  },
  "timestamp": "2024-01-01T00:00:00.000Z",
  "requestId": "unique-request-id"
}
```

## Endpoints

### 1. Document Verification

**POST** `/documents/verify`

Verify if an uploaded document matches the selected document type and country.

#### Request

**Content-Type**: `multipart/form-data`

**Form Fields**:
- `documentType` (string, required): Expected document type
- `country` (string, optional): Expected country of origin
- `strictMode` (boolean, optional): Enable strict validation mode (default: false)
- `extractFields` (boolean, optional): Whether to extract fields (default: true)
- `confidenceThreshold` (number, optional): Minimum confidence score (0-100, default: 70)
- `document` (file, required): Document file (PDF, JPG, PNG)

**Supported Document Types**:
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

#### Response

```json
{
  "success": true,
  "data": {
    "verification": {
      "isMatch": true,
      "confidence": 95,
      "templateMatch": true
    },
    "document": {
      "expectedType": "Indian Passport",
      "expectedCountry": "India",
      "detectedType": "Indian Passport",
      "detectedCountry": "India"
    },
    "extractedFields": {
      "name": "John Doe",
      "passportNumber": "A1234567",
      "nationality": "INDIAN",
      "dateOfBirth": "1990-01-01",
      "dateOfIssue": "2020-01-01",
      "dateOfExpiry": "2030-01-01",
      "issuingAuthority": "PASSPORT OFFICE"
    },
    "validation": {
      "fieldValidation": {
        "name": { "isValid": true, "message": "Field validation passed" },
        "passportNumber": { "isValid": true, "message": "Field validation passed" }
      },
      "securityValidation": {
        "hasOfficialSeals": true,
        "hasSecurityFeatures": true,
        "layoutMatches": true,
        "textQuality": "clear"
      },
      "layoutValidation": {
        "layoutMatches": true,
        "expectedCharacteristics": {}
      }
    },
    "anomalies": [],
    "recommendations": ["Document appears valid - proceed with standard verification process"],
    "metadata": {
      "processingTime": 2500,
      "fileInfo": {
        "originalName": "passport.jpg",
        "size": 1024000,
        "mimeType": "image/jpeg",
        "extension": ".jpg"
      },
      "documentMetadata": {
        "fileSize": 1024000,
        "width": 1920,
        "height": 1080,
        "format": "jpeg"
      }
    }
  }
}
```

#### Error Responses

**400 Bad Request**
```json
{
  "success": false,
  "error": {
    "message": "Validation error: Document type is required",
    "code": "VALIDATION_ERROR"
  }
}
```

**413 Payload Too Large**
```json
{
  "success": false,
  "error": {
    "message": "File too large",
    "code": "FILE_TOO_LARGE"
  }
}
```

**429 Too Many Requests**
```json
{
  "success": false,
  "error": {
    "message": "Too many requests from this IP, please try again later.",
    "code": "RATE_LIMIT_EXCEEDED"
  }
}
```

### 2. Field Extraction

**POST** `/documents/extract-fields`

Extract key fields from a document without type verification.

#### Request

**Content-Type**: `multipart/form-data`

**Form Fields**:
- `documentType` (string, optional): Document type hint for better extraction
- `fields` (array, optional): Specific fields to extract
- `document` (file, required): Document file (PDF, JPG, PNG)

#### Response

```json
{
  "success": true,
  "data": {
    "extractedFields": {
      "name": "John Doe",
      "documentNumber": "A1234567",
      "dateOfBirth": "1990-01-01",
      "nationality": "INDIAN"
    },
    "documentMetadata": {
      "documentType": "Indian Passport",
      "language": "English",
      "textQuality": "excellent",
      "completeness": 95
    },
    "rawText": "REPUBLIC OF INDIA PASSPORT...",
    "metadata": {
      "processingTime": 1800,
      "fileInfo": {
        "originalName": "document.pdf",
        "size": 2048000,
        "mimeType": "application/pdf",
        "extension": ".pdf"
      }
    }
  }
}
```

### 3. Supported Types

**GET** `/documents/supported-types`

Get list of supported document types and countries.

#### Response

```json
{
  "success": true,
  "data": {
    "documentTypes": [
      "Indian Passport",
      "US Driver's License",
      "UK National ID",
      "Aadhaar Card"
    ],
    "countries": [
      "India",
      "United States",
      "United Kingdom",
      "Canada"
    ],
    "totalTypes": 10,
    "totalCountries": 8
  }
}
```

## Error Codes

| Code | Description |
|------|-------------|
| `VALIDATION_ERROR` | Request validation failed |
| `NO_FILE_PROVIDED` | No document file was uploaded |
| `FILE_TOO_LARGE` | Uploaded file exceeds size limit |
| `INVALID_FILE_TYPE` | File type not supported |
| `FILE_VALIDATION_ERROR` | File failed security validation |
| `AI_ANALYSIS_ERROR` | AI analysis service error |
| `AI_RATE_LIMIT` | AI service rate limit exceeded |
| `AI_QUOTA_EXCEEDED` | AI service quota exceeded |
| `PROCESSING_ERROR` | Document processing failed |
| `INTERNAL_ERROR` | Internal server error |

## File Requirements

### Supported Formats
- **PDF**: Up to 20MB
- **JPEG/JPG**: Up to 10MB
- **PNG**: Up to 10MB

### Quality Guidelines
- **Resolution**: Minimum 300 DPI recommended
- **Clarity**: Text should be clearly readable
- **Lighting**: Even lighting without shadows
- **Orientation**: Document should be properly oriented
- **Completeness**: Entire document should be visible

## Usage Examples

### cURL Examples

**Document Verification**:
```bash
curl -X POST http://localhost:3000/api/v1/documents/verify \
  -F "documentType=Indian Passport" \
  -F "country=India" \
  -F "document=@passport.jpg"
```

**Field Extraction**:
```bash
curl -X POST http://localhost:3000/api/v1/documents/extract-fields \
  -F "documentType=Indian Passport" \
  -F "document=@passport.jpg"
```

**Get Supported Types**:
```bash
curl -X GET http://localhost:3000/api/v1/documents/supported-types
```

### JavaScript Example

```javascript
const formData = new FormData();
formData.append('documentType', 'Indian Passport');
formData.append('country', 'India');
formData.append('document', fileInput.files[0]);

fetch('/api/v1/documents/verify', {
  method: 'POST',
  body: formData
})
.then(response => response.json())
.then(data => {
  if (data.success) {
    console.log('Verification result:', data.data.verification);
  } else {
    console.error('Error:', data.error);
  }
});
```
