# ReturnIQ architecture and data pipelines

## System architecture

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

## Single-comment prediction

```mermaid
flowchart LR
    COMMENT["Comment entered"] --> UI["Prediction Studio or landing demo"]
    UI --> API["POST /api/predict"]
    API --> MODEL["Selected classifier"]
    MODEL --> RESULT["Category + confidence + class scores"]
    RESULT --> UI
    API --> DB[("Save individual prediction")]
```

## CSV batch-analysis pipeline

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

## Model and storage notes

- Production deployments use TF-IDF + Logistic Regression. DistilBERT can be selected where its model artifacts and dependencies are available.
- A supplied CSV label is used as ground truth for label-agreement reporting; labels are not sent to the classifier as prediction input.
- Single-comment predictions are stored in PostgreSQL with their comment, predicted category, confidence, model, and timestamp.
- Batch results remain in the browser session and are not inserted into PostgreSQL prediction history. The user can export them as CSV.
- Model training and evaluation artifacts are separate from application prediction history.
