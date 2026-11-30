# SpendWise Architecture

## System Topology

```mermaid
flowchart LR
  User["Browser (React + TypeScript + Tailwind + Recharts)"]
  Nginx["Frontend Container (nginx :80 -> host :3000)"]
  API["Backend Container (FastAPI + Uvicorn :8000)"]
  DB[("PostgreSQL 16 (pgdata volume)")]

  User -->|"HTTP / HTTPS"| Nginx
  Nginx -->|"Static SPA (/index.html, /assets/*)"| User
  Nginx -->|"/api/* reverse proxy"| API
  API -->|"SQLAlchemy 2.0 + Alembic + psycopg2"| DB
```

## Authentication & Live Calculation Flow

```mermaid
sequenceDiagram
  participant U as User Browser
  participant F as React Frontend
  participant A as FastAPI Backend
  participant P as PostgreSQL

  U->>F: Login / Demo Login
  F->>A: POST /api/v1/auth/login
  A->>P: Verify user & bcrypt password hash
  P-->>A: User record
  A-->>F: Signed JWT access token + user profile
  F->>A: POST /api/v1/transactions (Bearer JWT)
  A->>P: INSERT transaction + sync budget alerts
  P-->>A: Committed transaction
  A-->>F: 201 Created
  F->>A: GET /api/v1/dashboard/summary & /notifications
  A->>P: Live SUM/GROUP BY queries (Decimal)
  P-->>A: Updated totals, budgets & notifications
  A-->>F: Fresh JSON state
```

## Database Entity-Relationship Diagram

```mermaid
erDiagram
  users ||--o{ transactions : owns
  users ||--o{ budgets : sets
  users ||--o{ savings_goals : creates
  users ||--o{ notifications : receives
  categories ||--o{ transactions : categorizes
  categories ||--o{ budgets : scopes
  savings_goals ||--o{ goal_contributions : tracks

  users {
    int id PK
    string email UK
    string full_name
    string hashed_password
    string currency
    bool notify_budget
    bool notify_insights
    bool is_demo
  }
  categories {
    int id PK
    string name
    string type
  }
  transactions {
    int id PK
    int user_id FK
    int category_id FK
    string type
    numeric amount
    string description
    date date
    string payment_method
    text notes
  }
  budgets {
    int id PK
    int user_id FK
    int category_id FK
    date month
    numeric amount
  }
  savings_goals {
    int id PK
    int user_id FK
    string name
    numeric target_amount
    numeric current_amount
    date target_date
    bool is_completed
  }
  goal_contributions {
    int id PK
    int goal_id FK
    int user_id FK
    numeric amount
    date contributed_on
  }
  notifications {
    int id PK
    int user_id FK
    string type
    string title
    string dedupe_key
    bool is_read
  }
```
