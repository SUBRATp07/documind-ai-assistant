# Subrat AI — Full-Stack AI Knowledge Assistant

A full-stack AI-powered knowledge assistant built with **Python, Django, and React/Vite** that ingests, parses, and queries structured and unstructured documents while maintaining cross-session conversational memory and visual source citations.

## Key Features
* **PDF & Document Ingestion:** Extracts and indexes text from uploaded PDF documents using `pypdf` for fast context retrieval.
* **Cross-Session Memory:** Persists user conversation history across sessions so follow-up queries retain prior context.
* **Rich Media & Source Referencing:** Supports image-grounded queries (`user_image`) and structured metadata fields (`image_source` and `image_url`) alongside AI-generated responses.
* **Modern Full-Stack Architecture:** RESTful Django backend connected to a responsive React/Vite frontend interface.

## Tech Stack
* **Backend:** Python 3.14, Django, REST APIs, `pypdf`, `requests`
* **Frontend:** React, Vite, JavaScript (ES6+), HTML5, CSS3
* **Database:** PostgreSQL / SQLite

## Local Setup

### 1. Backend Setup (Django)
```bash
# Clone the repository
git clone [https://github.com/](https://github.com/)<your-username>/<your-repo-name>.git
cd <your-repo-name>/backend

# Create and activate a virtual environment
python -m venv venv
venv\Scripts\activate   # On Windows

# Install dependencies and run migrations
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
