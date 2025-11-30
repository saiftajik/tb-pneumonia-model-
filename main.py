from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import tensorflow as tf
from tensorflow.keras.preprocessing import image
import numpy as np
from PIL import Image
import io
import tempfile
import os
from typing import Dict
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize FastAPI app
app = FastAPI(
    title="TB & Pneumonia Detection API",
    description="API for detecting Tuberculosis and Pneumonia from chest X-ray images",
    version="1.0.0"
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify allowed origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global variable for model
model = None

# Class labels - MUST match train_generator.class_indices from Colab
# {'Normal': 0, 'Pneumonia': 1, 'TB': 2}
CLASS_LABELS = {
    0: "Normal",
    1: "Pneumonia",
    2: "TB"
}

# Image preprocessing parameters (adjust based on your model)
IMG_SIZE = (224, 224)  # Common size for medical imaging models


@app.on_event("startup")
async def load_model():
    """Load the trained model on startup"""
    global model
    try:
        model_path = "models/tb_pneumonia_3class_model.keras"
        model = tf.keras.models.load_model(model_path)
        logger.info(f"Model loaded successfully from {model_path}")
    except Exception as e:
        logger.error(f"Failed to load model: {str(e)}")
        raise RuntimeError(f"Could not load model: {str(e)}")


def preprocess_image(image_bytes: bytes) -> np.ndarray:
    """
    Preprocess the uploaded image for model prediction.
    This EXACTLY matches the Colab preprocessing using Keras utilities:
    - image.load_img(filename, target_size=(224, 224))
    - image.img_to_array(img)
    - x = x / 255.0
    - np.expand_dims(x, axis=0)

    Args:
        image_bytes: Raw image bytes

    Returns:
        Preprocessed image array ready for prediction
    """
    try:
        # Save bytes to temporary file (required for image.load_img)
        with tempfile.NamedTemporaryFile(delete=False, suffix='.jpg') as tmp_file:
            tmp_file.write(image_bytes)
            tmp_file_path = tmp_file.name

        try:
            # Load and resize using Keras utilities (EXACTLY as in Colab Cell 14)
            img = image.load_img(tmp_file_path, target_size=IMG_SIZE)

            # Convert to array using Keras utility (EXACTLY as in Colab)
            x = image.img_to_array(img)

            # Normalize: divide by 255.0 (EXACTLY as in Colab)
            x = x / 255.0

            # Add batch dimension (EXACTLY as in Colab)
            x = np.expand_dims(x, axis=0)

            return x

        finally:
            # Clean up temporary file
            if os.path.exists(tmp_file_path):
                os.unlink(tmp_file_path)

    except Exception as e:
        raise ValueError(f"Error preprocessing image: {str(e)}")


@app.get("/")
async def root():
    """Root endpoint with API information"""
    return {
        "message": "TB & Pneumonia Detection API",
        "version": "1.0.0",
        "endpoints": {
            "/": "API information",
            "/health": "Health check",
            "/predict": "Upload chest X-ray for prediction (POST)"
        }
    }


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    return {
        "status": "healthy",
        "model_loaded": True,
        "classes": CLASS_LABELS
    }


@app.post("/predict")
async def predict(file: UploadFile = File(...)) -> JSONResponse:
    """
    Predict TB or Pneumonia from chest X-ray image

    Args:
        file: Uploaded image file (JPG, PNG, etc.)

    Returns:
        JSON response with prediction results
    """
    # Validate model is loaded
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded")

    # Validate file type
    if not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail="File must be an image (JPEG, PNG, etc.)"
        )

    try:
        # Read image bytes
        image_bytes = await file.read()

        # Preprocess image
        processed_image = preprocess_image(image_bytes)

        # Make prediction
        predictions = model.predict(processed_image, verbose=0)

        # Get predicted class
        predicted_class_idx = int(np.argmax(predictions[0]))
        predicted_class = CLASS_LABELS.get(predicted_class_idx, "Unknown")
        confidence = float(predictions[0][predicted_class_idx])

        # Prepare all class probabilities
        class_probabilities = {
            CLASS_LABELS[i]: float(predictions[0][i])
            for i in range(len(CLASS_LABELS))
        }

        return JSONResponse(content={
            "success": True,
            "prediction": predicted_class,
            "confidence": round(confidence * 100, 2),
            "class_probabilities": {
                k: round(v * 100, 2) for k, v in class_probabilities.items()
            }
        })

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Prediction error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(e)}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
