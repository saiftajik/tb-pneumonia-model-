// ============================================================================
// CONFIGURATION
// ============================================================================
const API_BASE_URL = 'http://localhost:8000';
let currentImageFile = null;
let currentResults = null;

// ============================================================================
// DOM ELEMENTS
// ============================================================================
const elements = {
    // Sections
    uploadSection: document.getElementById('uploadSection'),
    previewSection: document.getElementById('previewSection'),
    loadingSection: document.getElementById('loadingSection'),
    resultsSection: document.getElementById('resultsSection'),
    errorSection: document.getElementById('errorSection'),

    // Upload
    uploadArea: document.getElementById('uploadArea'),
    fileInput: document.getElementById('fileInput'),
    browseBtn: document.getElementById('browseBtn'),

    // Preview
    previewImage: document.getElementById('previewImage'),
    changeImageBtn: document.getElementById('changeImageBtn'),
    analyzeBtn: document.getElementById('analyzeBtn'),

    // Results
    diagnosisResult: document.getElementById('diagnosisResult'),
    confidenceBadge: document.getElementById('confidenceBadge'),
    probabilityBars: document.getElementById('probabilityBars'),
    analyzeAnotherBtn: document.getElementById('analyzeAnotherBtn'),
    downloadReportBtn: document.getElementById('downloadReportBtn'),

    // Error
    errorMessage: document.getElementById('errorMessage'),
    retryBtn: document.getElementById('retryBtn'),

    // Footer
    apiStatus: document.getElementById('apiStatus'),
    apiStatusLink: document.getElementById('apiStatusLink')
};

// ============================================================================
// INITIALIZATION
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
    initializeEventListeners();
    checkAPIStatus();
});

function initializeEventListeners() {
    // Upload interactions
    elements.browseBtn.addEventListener('click', (e) => {
        e.stopPropagation(); // Prevent event from bubbling to uploadArea
        elements.fileInput.click();
    });
    elements.uploadArea.addEventListener('click', () => elements.fileInput.click());
    elements.fileInput.addEventListener('change', handleFileSelect);

    // Drag and drop
    elements.uploadArea.addEventListener('dragover', handleDragOver);
    elements.uploadArea.addEventListener('dragleave', handleDragLeave);
    elements.uploadArea.addEventListener('drop', handleDrop);

    // Preview actions
    elements.changeImageBtn.addEventListener('click', resetToUpload);
    elements.analyzeBtn.addEventListener('click', analyzeImage);

    // Result actions
    elements.analyzeAnotherBtn.addEventListener('click', resetToUpload);
    elements.downloadReportBtn.addEventListener('click', downloadReport);

    // Error actions
    elements.retryBtn.addEventListener('click', () => {
        if (currentImageFile) {
            showSection('previewSection');
        } else {
            resetToUpload();
        }
    });

    // API status check
    elements.apiStatusLink.addEventListener('click', (e) => {
        e.preventDefault();
        checkAPIStatus();
    });
}

// ============================================================================
// FILE HANDLING
// ============================================================================
function handleFileSelect(event) {
    const file = event.target.files[0];
    if (file) {
        processFile(file);
    }
}

function handleDragOver(event) {
    event.preventDefault();
    event.stopPropagation();
    elements.uploadArea.classList.add('dragover');
}

function handleDragLeave(event) {
    event.preventDefault();
    event.stopPropagation();
    elements.uploadArea.classList.remove('dragover');
}

function handleDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    elements.uploadArea.classList.remove('dragover');

    const file = event.dataTransfer.files[0];
    if (file) {
        processFile(file);
    }
}

function processFile(file) {
    // Validate file type
    if (!file.type.startsWith('image/')) {
        showError('Please upload an image file (JPG, PNG, etc.)');
        return;
    }

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
        showError('File size must be less than 10MB');
        return;
    }

    currentImageFile = file;

    // Create preview
    const reader = new FileReader();
    reader.onload = (e) => {
        elements.previewImage.src = e.target.result;
        showSection('previewSection');
    };
    reader.readAsDataURL(file);
}

// ============================================================================
// API INTERACTIONS
// ============================================================================
async function checkAPIStatus() {
    elements.apiStatus.textContent = 'Checking...';
    elements.apiStatus.className = '';

    try {
        const response = await fetch(`${API_BASE_URL}/health`, {
            method: 'GET',
            headers: {
                'Accept': 'application/json'
            }
        });

        if (response.ok) {
            elements.apiStatus.textContent = 'Online';
            elements.apiStatus.className = 'online';
        } else {
            throw new Error('API returned error status');
        }
    } catch (error) {
        console.error('API Status Check Error:', error);
        elements.apiStatus.textContent = 'Offline';
        elements.apiStatus.className = 'offline';
    }
}

async function analyzeImage() {
    if (!currentImageFile) {
        showError('No image selected');
        return;
    }

    showSection('loadingSection');

    const formData = new FormData();
    formData.append('file', currentImageFile);

    try {
        const response = await fetch(`${API_BASE_URL}/predict`, {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Analysis failed');
        }

        const results = await response.json();
        currentResults = results;
        displayResults(results);
    } catch (error) {
        console.error('Analysis Error:', error);
        showError(error.message || 'Failed to analyze image. Please check if the API server is running.');
    }
}

// ============================================================================
// DISPLAY FUNCTIONS
// ============================================================================
function displayResults(results) {
    // Set diagnosis
    elements.diagnosisResult.textContent = results.prediction;
    elements.confidenceBadge.textContent = `${results.confidence}% Confidence`;

    // Update diagnosis container color based on result
    const diagnosisContainer = document.querySelector('.diagnosis-container');
    if (results.prediction === 'Normal') {
        diagnosisContainer.style.background = 'linear-gradient(135deg, #10b981 0%, #34d399 100%)';
    } else if (results.prediction === 'Pneumonia') {
        diagnosisContainer.style.background = 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)';
    } else if (results.prediction === 'TB') {
        diagnosisContainer.style.background = 'linear-gradient(135deg, #ef4444 0%, #f87171 100%)';
    }

    // Create probability bars
    elements.probabilityBars.innerHTML = '';
    const probabilities = results.class_probabilities;

    // Sort probabilities by value (highest first)
    const sortedProbs = Object.entries(probabilities).sort((a, b) => b[1] - a[1]);

    sortedProbs.forEach(([className, probability]) => {
        const item = document.createElement('div');
        item.className = 'probability-item';

        const header = document.createElement('div');
        header.className = 'probability-header';

        const name = document.createElement('span');
        name.className = 'probability-name';
        name.textContent = className;

        const value = document.createElement('span');
        value.className = 'probability-value';
        value.textContent = `${probability}%`;

        header.appendChild(name);
        header.appendChild(value);

        const barContainer = document.createElement('div');
        barContainer.className = 'probability-bar';

        const barFill = document.createElement('div');
        barFill.className = 'probability-fill';
        if (probability >= 70) {
            barFill.classList.add('high');
        }

        // Animate the bar
        setTimeout(() => {
            barFill.style.width = `${probability}%`;
        }, 100);

        barContainer.appendChild(barFill);
        item.appendChild(header);
        item.appendChild(barContainer);
        elements.probabilityBars.appendChild(item);
    });

    showSection('resultsSection');
}

function showError(message) {
    elements.errorMessage.textContent = message;
    showSection('errorSection');
}

function showSection(sectionId) {
    // Hide all sections
    elements.uploadSection.classList.add('hidden');
    elements.previewSection.classList.add('hidden');
    elements.loadingSection.classList.add('hidden');
    elements.resultsSection.classList.add('hidden');
    elements.errorSection.classList.add('hidden');

    // Show requested section
    elements[sectionId].classList.remove('hidden');

    // Scroll to top smoothly
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetToUpload() {
    currentImageFile = null;
    currentResults = null;
    elements.fileInput.value = '';
    elements.previewImage.src = '';
    showSection('uploadSection');
}

// ============================================================================
// REPORT GENERATION
// ============================================================================
function downloadReport() {
    if (!currentResults) return;

    const reportContent = generateReportContent();
    const blob = new Blob([reportContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `chest-xray-analysis-${Date.now()}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function generateReportContent() {
    const date = new Date().toLocaleString();
    const results = currentResults;

    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Chest X-Ray Analysis Report</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            max-width: 800px;
            margin: 40px auto;
            padding: 20px;
            color: #333;
        }
        .header {
            text-align: center;
            border-bottom: 3px solid #2563eb;
            padding-bottom: 20px;
            margin-bottom: 30px;
        }
        .header h1 {
            color: #2563eb;
            margin: 0 0 10px 0;
        }
        .section {
            margin-bottom: 30px;
        }
        .section h2 {
            color: #2563eb;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 10px;
        }
        .result-box {
            background: #f8fafc;
            border-left: 4px solid #2563eb;
            padding: 20px;
            margin: 20px 0;
        }
        .diagnosis {
            font-size: 24px;
            font-weight: bold;
            color: #0f172a;
        }
        .confidence {
            color: #2563eb;
            font-size: 18px;
            margin-top: 10px;
        }
        .probabilities {
            margin-top: 20px;
        }
        .prob-item {
            margin: 10px 0;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .disclaimer {
            background: #fef3c7;
            border-left: 4px solid #f59e0b;
            padding: 15px;
            margin-top: 30px;
            font-size: 14px;
        }
        .footer {
            text-align: center;
            margin-top: 40px;
            padding-top: 20px;
            border-top: 2px solid #e2e8f0;
            color: #64748b;
            font-size: 12px;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>Chest X-Ray Analysis Report</h1>
        <p>AI-Assisted Diagnostic Report</p>
        <p><strong>Generated:</strong> ${date}</p>
    </div>

    <div class="section">
        <h2>Analysis Results</h2>
        <div class="result-box">
            <div class="diagnosis">Diagnosis: ${results.prediction}</div>
            <div class="confidence">Confidence: ${results.confidence}%</div>
        </div>
    </div>

    <div class="section">
        <h2>Detailed Probabilities</h2>
        <div class="probabilities">
            ${Object.entries(results.class_probabilities)
                .map(([className, prob]) => `
                    <div class="prob-item">
                        <span><strong>${className}:</strong></span>
                        <span>${prob}%</span>
                    </div>
                `).join('')}
        </div>
    </div>

    <div class="disclaimer">
        <strong>Medical Disclaimer:</strong><br>
        This is an AI-assisted diagnostic tool and should not be used as the sole basis for medical decisions.
        Always consult with a qualified healthcare professional for proper diagnosis and treatment.
        This report is for informational and research purposes only.
    </div>

    <div class="footer">
        <p>Chest X-Ray AI Diagnostics System</p>
        <p>Report ID: CXR-${Date.now()}</p>
    </div>
</body>
</html>
    `.trim();
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================
function formatDate(date) {
    return new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    }).format(date);
}

// ============================================================================
// ERROR HANDLING
// ============================================================================
window.addEventListener('error', (event) => {
    console.error('Global error:', event.error);
});

window.addEventListener('unhandledrejection', (event) => {
    console.error('Unhandled promise rejection:', event.reason);
});
