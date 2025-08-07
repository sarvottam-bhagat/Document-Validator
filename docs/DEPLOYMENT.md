# Deployment Guide

## Prerequisites

- Node.js 18.0.0 or higher
- npm or yarn package manager
- OpenAI API key
- Sufficient disk space for temporary file processing

## Environment Setup

### 1. Clone and Install

```bash
git clone <repository-url>
cd diona-document-verification
npm install
```

### 2. Environment Configuration

Copy the example environment file and configure:

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
# Server Configuration
PORT=3000
NODE_ENV=production

# OpenAI Configuration
OPENAI_API_KEY=your_actual_openai_api_key_here
OPENAI_MODEL=gpt-4o

# File Upload Configuration
MAX_FILE_SIZE=10485760
ALLOWED_FILE_TYPES=pdf,jpg,jpeg,png
UPLOAD_DIR=uploads

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Logging
LOG_LEVEL=info
LOG_FILE=logs/app.log

# Security
CORS_ORIGIN=https://yourdomain.com
TRUST_PROXY=true
```

### 3. Create Required Directories

```bash
mkdir -p logs uploads temp
```

## Production Deployment

### Option 1: PM2 (Recommended)

1. Install PM2 globally:
```bash
npm install -g pm2
```

2. Create PM2 ecosystem file (`ecosystem.config.js`):
```javascript
module.exports = {
  apps: [{
    name: 'diona-document-verification',
    script: 'src/server.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: 'logs/pm2-error.log',
    out_file: 'logs/pm2-out.log',
    log_file: 'logs/pm2-combined.log',
    time: true,
    max_memory_restart: '1G',
    node_args: '--max-old-space-size=1024'
  }]
};
```

3. Start the application:
```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

### Option 2: Docker

1. Create `Dockerfile`:
```dockerfile
FROM node:18-alpine

WORKDIR /app

# Install system dependencies
RUN apk add --no-cache \
    poppler-utils \
    imagemagick \
    tesseract-ocr

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy application code
COPY src/ ./src/
COPY docs/ ./docs/

# Create required directories
RUN mkdir -p logs uploads temp

# Set permissions
RUN chown -R node:node /app
USER node

EXPOSE 3000

CMD ["node", "src/server.js"]
```

2. Create `docker-compose.yml`:
```yaml
version: '3.8'

services:
  diona-document-verification:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - OPENAI_API_KEY=${OPENAI_API_KEY}
      - PORT=3000
    volumes:
      - ./logs:/app/logs
      - ./uploads:/app/uploads
      - ./temp:/app/temp
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
```

3. Deploy:
```bash
docker-compose up -d
```

### Option 3: Systemd Service

1. Create service file (`/etc/systemd/system/diona-document-verification.service`):
```ini
[Unit]
Description=Diona Document Verification Service
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/path/to/diona-document-verification
ExecStart=/usr/bin/node src/server.js
Restart=always
RestartSec=10
Environment=NODE_ENV=production
Environment=PORT=3000

[Install]
WantedBy=multi-user.target
```

2. Enable and start:
```bash
sudo systemctl enable diona-document-verification
sudo systemctl start diona-document-verification
```

## Reverse Proxy Setup

### Nginx Configuration

```nginx
server {
    listen 80;
    server_name your-domain.com;

    # Redirect HTTP to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    # SSL Configuration
    ssl_certificate /path/to/ssl/certificate.crt;
    ssl_certificate_key /path/to/ssl/private.key;

    # Security headers
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";

    # File upload size limit
    client_max_body_size 25M;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        
        # Timeout settings
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Health check endpoint
    location /health {
        proxy_pass http://localhost:3000/health;
        access_log off;
    }
}
```

## Monitoring and Logging

### 1. Log Management

Configure log rotation (`/etc/logrotate.d/diona-document-verification`):
```
/path/to/diona-document-verification/logs/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 644 www-data www-data
    postrotate
        pm2 reload diona-document-verification
    endscript
}
```

### 2. Health Monitoring

Set up monitoring for:
- Service availability (`/health` endpoint)
- Response times
- Error rates
- Resource usage (CPU, memory, disk)
- OpenAI API quota usage

### 3. Alerting

Configure alerts for:
- Service downtime
- High error rates
- API quota approaching limits
- Disk space running low
- High memory usage

## Security Considerations

### 1. API Security

- Implement authentication/authorization
- Use HTTPS in production
- Configure CORS properly
- Implement request signing for sensitive operations

### 2. File Security

- Validate file types and content
- Scan uploaded files for malware
- Implement file size limits
- Clean up temporary files regularly

### 3. Infrastructure Security

- Keep dependencies updated
- Use security headers
- Implement rate limiting
- Monitor for suspicious activity

## Performance Optimization

### 1. Scaling

- Use cluster mode with PM2
- Implement horizontal scaling with load balancer
- Consider using Redis for session storage
- Optimize image processing pipeline

### 2. Caching

- Cache document templates
- Implement response caching for supported types
- Use CDN for static assets

### 3. Resource Management

- Monitor memory usage
- Implement proper cleanup of temporary files
- Optimize image processing parameters
- Use streaming for large files

## Backup and Recovery

### 1. Configuration Backup

- Backup environment files
- Version control configuration changes
- Document deployment procedures

### 2. Log Backup

- Archive application logs
- Backup error logs for analysis
- Implement log aggregation

### 3. Disaster Recovery

- Document recovery procedures
- Test backup restoration
- Implement health checks
- Plan for service failover

## Troubleshooting

### Common Issues

1. **High Memory Usage**
   - Check for memory leaks in image processing
   - Ensure temporary files are cleaned up
   - Monitor PM2 memory restart settings

2. **OpenAI API Errors**
   - Check API key validity
   - Monitor quota usage
   - Implement retry logic with exponential backoff

3. **File Processing Errors**
   - Verify system dependencies (poppler, tesseract)
   - Check file permissions
   - Monitor disk space

4. **Performance Issues**
   - Profile image processing pipeline
   - Check network latency to OpenAI API
   - Monitor CPU usage during peak loads

### Debug Mode

Enable debug logging:
```env
LOG_LEVEL=debug
NODE_ENV=development
```

Check logs:
```bash
tail -f logs/combined.log
pm2 logs diona-document-verification
```
