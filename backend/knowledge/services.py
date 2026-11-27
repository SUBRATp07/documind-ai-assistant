import os
import time
from pypdf import PdfReader
from pypdf.errors import PdfReadError
from google import genai
from google.genai import types

FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.6-flash",
    "gemini-3.1-flash-lite",
    "gemini-3.7-flash",
]

def extract_text_from_pdf(file_obj) -> str:
    try:
        reader = PdfReader(file_obj)
        if reader.is_encrypted:
            raise ValueError("Password-protected PDFs are not supported. Please unlock the PDF first.")
        pages_text = []
        for page in reader.pages:
            text = page.extract_text()
            if text:
                pages_text.append(text)
        return "\n\n".join(pages_text).strip()
    except PdfReadError:
        raise ValueError("Invalid or corrupted PDF file.")

def ask_document_assistant(document_text: str, chat_history: list, user_question: str) -> dict:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not configured in environment variables.")

    client = genai.Client(
        api_key=api_key,
        http_options={"timeout": 15000},
    )
    context_block = document_text[:25000] if document_text else "No document attached."

    system_prompt = (
        "You are an enterprise knowledge assistant. Answer the user's question "
        "based on the provided document context. If the answer is not in the document, "
        "state that clearly and offer helpful context if appropriate.\n\n"
        f"--- DOCUMENT CONTEXT ---\n{context_block}"
    )

    contents = []
    for msg in chat_history[-6:]:
        role = "user" if msg.role == "user" else "model"
        contents.append(types.Content(role=role, parts=[types.Part.from_text(text=msg.content)]))

    contents.append(types.Content(role="user", parts=[types.Part.from_text(text=user_question)]))

    last_error = None
    for model_name in FALLBACK_MODELS:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=0.3,
                ),
            )
            usage = response.usage_metadata
            return {
                "answer": response.text or "No response generated.",
                "prompt_tokens": getattr(usage, "prompt_token_count", 0) or 0,
                "completion_tokens": getattr(usage, "candidates_token_count", 0) or 0,
            }
        except Exception as e:
            last_error = e
            time.sleep(0.2)
            continue

    raise last_error