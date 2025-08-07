// Document Verification Test Page JavaScript

document.addEventListener('DOMContentLoaded', function() {
    document.getElementById('verificationForm').addEventListener('submit', async function(e) {
        e.preventDefault();
        
        const submitBtn = document.getElementById('submitBtn');
        const resultDiv = document.getElementById('result');
        
        // Get form data
        const documentType = document.getElementById('documentType').value;
        const country = document.getElementById('country').value;
        const documentFile = document.getElementById('document').files[0];
        
        if (!documentFile) {
            showResult('Please select a document file.', 'error');
            return;
        }
        
        // Show loading state
        submitBtn.disabled = true;
        submitBtn.textContent = 'Verifying...';
        showResult('Processing document... This may take a few moments.', 'loading');
        
        try {
            // Create form data
            const formData = new FormData();
            formData.append('documentType', documentType);
            if (country) {
                formData.append('country', country);
            }
            formData.append('document', documentFile);
            
            // Make API request
            const response = await fetch('http://localhost:3000/api/v1/documents/verify', {
                method: 'POST',
                body: formData
            });
            
            const result = await response.json();
            
            if (response.ok) {
                showResult(JSON.stringify(result, null, 2), 'success');
            } else {
                showResult(JSON.stringify(result, null, 2), 'error');
            }
            
        } catch (error) {
            showResult(`Error: ${error.message}`, 'error');
        } finally {
            // Reset button
            submitBtn.disabled = false;
            submitBtn.textContent = 'Verify Document';
        }
    });
});

function showResult(message, type) {
    const resultDiv = document.getElementById('result');
    resultDiv.textContent = message;
    resultDiv.className = `result ${type}`;
}
