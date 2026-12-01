
<div align="center">

# 🚀 LoopBack

### 🛍️ E-Commerce Returns Intelligence Platform

**Every return has a reason. Find it.**

<br/>

[![Live Demo](https://img.shields.io/badge/🌐_Live_Demo-Explore_LoopBack-294B3C?style=for-the-badge)](https://returniq-dashboard.vercel.app)
[![Frontend](https://img.shields.io/badge/Frontend-Vercel-black?style=for-the-badge&logo=vercel)](https://returniq-dashboard.vercel.app)
[![Backend](https://img.shields.io/badge/Backend-Render-46E3B7?style=for-the-badge&logo=render)](https://returniq-backend-90p6.onrender.com)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![React](https://img.shields.io/badge/React-Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)

</div>

---

## 💡 Overview

LoopBack is an AI-powered e-commerce returns intelligence platform that transforms unstructured customer return comments into actionable business insights using Natural Language Processing (NLP) and Machine Learning.

E-commerce businesses receive thousands of product return comments. These comments contain valuable information about product sizing, damaged items, incorrect products, and delivery issues.

LoopBack automatically analyzes and classifies these comments, helping businesses understand customer dissatisfaction, identify recurring issues, and make better operational decisions.

### 🧾 Try the demo CSV

Batch Intelligence includes a **Download sample CSV** button. You can also open the tracked sample file directly: [`frontend/public/demo_return_comments.csv`](frontend/public/demo_return_comments.csv).

### 🎯 Currently Trained Model Categories

| Category | Description |
|---|---|
| 📏 Sizing | Product size or fit did not meet expectations |
| 📦 Damaged Item | Product arrived damaged or defective |
| 🔄 Wrong Product | Customer received an incorrect product |
| 🚚 Late Delivery | Product arrived later than expected |

The Overview and Batch Intelligence pages also list a six-reason taxonomy. The bundled classifier is still trained for only the four categories above; Product Not as Described and Found Better Price Elsewhere are marked as needing reviewed training data and are not prediction outputs yet.

---

## ✨ Key Features

- 🤖 **AI-powered classification** – Automatically identifies customer return reasons.
- 🧠 **Two ML models** – TF-IDF + Logistic Regression and fine-tuned DistilBERT.
- 🔍 **Prediction Studio** – Classifies individual customer comments.
- 📊 **Probability distribution** – Displays scores across all four categories.
- 📁 **Batch Intelligence** – Upload a CSV, choose its review-text and optional label columns, and analyze every valid row.
- 📊 **Batch analytics** – Review category mix, confidence, low-confidence rows, and label agreement; export classified results as CSV.
- 🗂️ **Dataset Explorer** – Search and filter the current batch results.
- 🧭 **Review Intelligence** – Prioritize saved predictions and classified batch comments for human review.
- 🧪 **Model Laboratory** – Inspect model evaluation and compare the available NLP approaches.
- 🗄️ **PostgreSQL prediction history** – Individual predictions are saved and summarized on Overview; batch uploads are analyzed separately in the current browser session.
- ⬇️ **Sample CSV download** – Download a demo file from Batch Intelligence to try the workflow.
- ⚡ **Fast production inference** – The deployed API uses the lightweight TF-IDF model.

---

## 🖥️ Current Application Screenshots

These screenshots show the updated app interface: the workspace navigation, refreshed dashboard styling, live PostgreSQL status, and CSV batch analysis workflow.

### Overview Dashboard

The Overview summarizes saved individual predictions and shows the live database connection. These saved-history metrics are separate from CSV batch results.

<img src="docs/images/overview-dashboard.png" width="100%" alt="Current ReturnIQ Overview dashboard"/>

### Batch Intelligence

Upload a CSV, inspect the return-category distribution, confidence scores, and supplied ground-truth labels, then export the classified results.

<img src="docs/images/batch-intelligence.png" width="100%" alt="Current ReturnIQ Batch Intelligence dashboard"/>

---

## 🧠 Machine Learning Models

LoopBack implements two different machine learning approaches for customer return reason classification.

### 1. TF-IDF + Logistic Regression

A traditional machine learning approach that converts customer comments into numerical features using Term Frequency-Inverse Document Frequency (TF-IDF).

The extracted word and bigram features are classified using Logistic Regression.

**Advantages:**
- Lightweight model architecture.
- Fast CPU inference.
- Interpretable feature weights.
- Suitable for resource-constrained deployment.

### 2. Fine-tuned DistilBERT

A transformer-based NLP model fine-tuned for the four return reason categories.

DistilBERT uses contextual token representations to understand the meaning of customer comments beyond individual word frequencies.

**Advantages:**
- Context-aware text representations.
- Better understanding of word relationships.
- Fine-tuned for the LoopBack classification task.
- Supports contextual text classification.

### ⚖️ Model Comparison

| Feature | TF-IDF + Logistic Regression | Fine-tuned DistilBERT |
|---|---|---|
| Approach | Traditional ML | Transformer NLP |
| Text representation | Word and bigram TF-IDF | Contextual embeddings |
| Model architecture | Logistic Regression | DistilBERT |
| Inference | Lightweight | Computationally intensive |
| Interpretability | Feature weights | Contextual representations |
| Production deployment | Render | Local development |

---

## 📈 Model Evaluation

Both models were evaluated using the same **3,000-row synthetic test split**, containing 750 examples per category.

### Evaluation Metrics

| Metric | TF-IDF + Logistic Regression | Fine-tuned DistilBERT |
|---|---:|---:|
| Accuracy | 100.0% | 100.0% |
| Macro Precision | 100.0% | 100.0% |
| Macro Recall | 100.0% | 100.0% |
| Macro F1-score | 100.0% | 100.0% |
| Weighted F1-score | 100.0% | 100.0% |

### Confusion Matrix Summary

| Actual Category | TF-IDF Correct | DistilBERT Correct |
|---|---:|---:|
| Sizing | 750 | 750 |
| Damaged Item | 750 | 750 |
| Wrong Product | 750 | 750 |
| Late Delivery | 750 | 750 |
| **Total** | **3,000** | **3,000** |

### Evaluation Note

The displayed results are development results obtained using synthetic data. They do not establish real-world model performance.

Further validation using representative, independently labelled customer return comments is necessary before using these predictions for actual business decisions.

---

## 🏗️ Project Pipelines

### Pipeline infographic

This visual summarizes how a single comment and a CSV batch move through ReturnIQ.

<img src="docs/images/returniq-pipeline.png" width="100%" alt="ReturnIQ single-prediction and CSV batch pipelines"/>

### System architecture

```mermaid
flowchart LR
    USER["Customer or analyst"] --> UI["React + TypeScript frontend<br/>Vite · Vercel"]
    UI -->|"/api/* same-origin rewrite"| API["FastAPI backend · Render"]
    API --> VALIDATE["Validate input and select model"]
    VALIDATE --> TFIDF["TF-IDF + Logistic Regression<br/>Production model"]
    VALIDATE --> BERT["DistilBERT<br/>when model artifacts are available"]
    TFIDF --> RESULT["Return category, confidence<br/>and class scores"]
    BERT --> RESULT
    RESULT --> UI
    API -->|"Single-comment predictions"| DB[("PostgreSQL history")]
```

### CSV batch-analysis pipeline

```mermaid
flowchart LR
    CSV["CSV file"] --> PARSE["Browser parses rows<br/>Select comment column<br/>Optional ground-truth labels"]
    PARSE --> CHUNKS["Send rows in API chunks"]
    CHUNKS --> BATCH["FastAPI /api/predict/batch"]
    BATCH --> MODEL["Classify each comment<br/>with selected model"]
    MODEL --> ROWS["Predicted category<br/>confidence and scores"]
    ROWS --> DASH["Batch dashboard"]
    DASH --> INSIGHTS["Category mix · confidence<br/>low-score rows · label agreement"]
    DASH --> EXPORT["Download classified CSV"]
```

Single-comment predictions are saved to PostgreSQL. CSV batch results remain in the current browser session and can be exported; they are not added to saved prediction history.

### 🔄 Single-comment workflow

1. The customer enters a return comment in Prediction Studio or the landing-page demo.
2. The frontend sends it through Vercel's `/api` rewrite to FastAPI on Render.
3. FastAPI validates the request and calls the selected model.
4. The API returns a category and confidence scores; individual predictions are saved to PostgreSQL.
5. The frontend displays the result and refreshes saved-history metrics.

---

## 🛠️ Technology Stack

### Frontend
- React
- TypeScript
- Vite
- HTML5
- CSS3

### Backend
- Python
- FastAPI
- SQLAlchemy
- Pydantic

### Machine Learning & NLP
- Scikit-learn
- TF-IDF Vectorization
- Logistic Regression
- Hugging Face Transformers
- DistilBERT
- PyTorch

### Database
- PostgreSQL
- SQLite (local development, if configured)

### Tools & Deployment
- Git
- GitHub
- VS Code
- Vercel
- Render
- REST API

---

## 📁 Project Structure

```text
ReturnIQ/
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   └── ...
│   │
│   ├── requirements.txt
│   └── .python-version
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vite.config.ts
│
├── models/
│   ├── tfidf_returniq.joblib
│   │
│   └── distilbert/
│       └── final/
│
├── docs/
│   └── images/
│       ├── overview-dashboard.png
│       └── batch-intelligence.png
│
├── .gitignore
└── README.md
```

---

## ⚙️ Getting Started

### 📌 Prerequisites

Install the following:

- Python 3.12
- Node.js and npm
- Git
- PostgreSQL (if using a local PostgreSQL database)

### 1️⃣ Clone the Repository

```bash
git clone https://github.com/rakesh01k/Return-IQ.git

cd Return-IQ
```

### 2️⃣ Backend Setup

Open Terminal:

```bash
cd backend

python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

### 3️⃣ Configure Environment Variables

Create a `.env` file inside the backend directory.

```env
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@localhost:5432/returniq
FRONTEND_ORIGIN=http://localhost:5173
MODEL_DIR=models/tfidf
```

Replace the database credentials with your own local PostgreSQL credentials.

**Never commit `.env` files, database passwords, or production secrets to GitHub.**

### 4️⃣ Start the Backend

```bash
uvicorn app.main:app --reload --port 8000
```

Backend:

```text
http://localhost:8000
```

Interactive API documentation:

```text
http://localhost:8000/docs
```

### 5️⃣ Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
```

Create a `.env` file inside the frontend directory:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Start the frontend:

```bash
npm run dev
```

Open the application:

```text
http://localhost:5173
```

### 6️⃣ Local Model Availability

The local development environment supports:

- TF-IDF + Logistic Regression
- Fine-tuned DistilBERT

Ensure the corresponding trained model artifacts and required ML dependencies are available before selecting a model.

---

## 🔌 API Documentation

LoopBack provides REST API endpoints through FastAPI.

| Endpoint | Method | Description |
|---|---|---|
| `/api/health` | GET | Backend health and model availability |
| `/api/predict` | POST | Predict and save one customer return comment |
| `/api/predict/batch` | POST | Classify a list of comments for batch analysis |
| `/api/predictions/recent` | GET | Read recent saved individual predictions |
| `/api/evaluation/latest` | GET | Read the latest model evaluation summary |

### Example Prediction Request

```json
{
  "text": "The shoes are too small for my feet",
  "model": "tfidf"
}
```

### Example Prediction Response

```json
{
  "predicted_category": "Sizing",
  "predicted_reason": "Product size or fit did not meet expectations",
  "confidence": 0.5576,
  "model_used": "TF-IDF + Logistic Regression",
  "demo_fallback": false
}
```

The actual prediction confidence and probability distribution depend on the customer comment and selected model.

---

## ☁️ Deployment

The deployed frontend and API are hosted separately. Vercel serves the React app and proxies `/api/*` requests to the FastAPI service on Render.

### 🌐 Frontend – Vercel

Live application: [returniq-dashboard.vercel.app](https://returniq-dashboard.vercel.app)

### ⚙️ Backend – Render

FastAPI service: [returniq-backend-90p6.onrender.com](https://returniq-backend-90p6.onrender.com)

The workspace uses PostgreSQL-backed history for individual predictions. Batch CSV analysis is kept separate from that saved prediction history; users can export their batch results from the app.

### 🚀 Production Model Availability

| Component | Environment | Status |
|---|---|---|
| React Frontend | Vercel | Deployed |
| `/api` proxy | Vercel rewrites | Deployed |
| FastAPI Backend | Render | Deployed |
| PostgreSQL | Backend service | Connected |
| TF-IDF + Logistic Regression | Render | Production |
| Fine-tuned DistilBERT | Localhost | Development |

The production backend uses the lightweight TF-IDF model because of the memory limitations of the Render Free instance.

Both models are available in the local development environment.

---

## 🔮 Future Improvements

- Validate classification using real-world customer return datasets.
- Improve model performance on ambiguous customer comments.
- Add advanced batch analytics and return trend visualization.
- Implement explainable AI for prediction-level insights.
- Explore optimized transformer inference for resource-constrained deployment.
- Introduce product-level return analysis.
- Generate automated operational recommendations.

---

## 🎯 Project Goal

LoopBack aims to transform customer return feedback into meaningful business intelligence.

By identifying recurring return reasons, e-commerce businesses can better understand customer dissatisfaction, improve product quality, optimize product descriptions, and enhance delivery experiences.

---

<div align="center">

## 🌿 LoopBack

### Customer Signal. Business Clarity.

**Turning customer feedback into actionable intelligence.**

[🌐 Live Demo](https://returniq-dashboard.vercel.app) · [💻 GitHub Repository](https://github.com/rakesh01k/Return-IQ)

Built with ❤️ using Machine Learning, NLP and Full-Stack Development.

</div>
