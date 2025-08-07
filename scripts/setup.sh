#!/bin/bash

# Diona Document Verification Service Setup Script

echo "🚀 Setting up Diona Document Verification Service..."

# Check Node.js version
echo "📋 Checking Node.js version..."
node_version=$(node -v 2>/dev/null)
if [ $? -ne 0 ]; then
    echo "❌ Node.js is not installed. Please install Node.js 18.0.0 or higher."
    exit 1
fi

echo "✅ Node.js version: $node_version"

# Install dependencies
echo "📦 Installing dependencies..."
npm install

if [ $? -ne 0 ]; then
    echo "❌ Failed to install dependencies."
    exit 1
fi

echo "✅ Dependencies installed successfully."

# Create required directories
echo "📁 Creating required directories..."
mkdir -p logs uploads temp test-uploads test-logs

echo "✅ Directories created."

# Copy environment file if it doesn't exist
if [ ! -f .env ]; then
    echo "⚙️ Creating environment file..."
    cp .env.example .env
    echo "✅ Environment file created. Please edit .env with your configuration."
    echo "⚠️  Don't forget to set your OPENAI_API_KEY!"
else
    echo "✅ Environment file already exists."
fi

# Check if OpenAI API key is set
if [ -f .env ]; then
    if grep -q "your_openai_api_key_here" .env; then
        echo "⚠️  Warning: Please update your OpenAI API key in .env file"
    fi
fi

# Run tests
echo "🧪 Running tests..."
npm test

if [ $? -eq 0 ]; then
    echo "✅ All tests passed!"
else
    echo "⚠️  Some tests failed. Check the output above."
fi

echo ""
echo "🎉 Setup complete!"
echo ""
echo "Next steps:"
echo "1. Edit .env file with your OpenAI API key"
echo "2. Run 'npm run dev' to start the development server"
echo "3. Visit http://localhost:3000/health to check if the service is running"
echo "4. Check the API documentation in docs/API.md"
echo ""
echo "Happy coding! 🚀"
