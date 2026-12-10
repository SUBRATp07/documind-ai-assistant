import base64
import os
import re
import requests
from pypdf import PdfReader
from google import genai
from google.genai import types

client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))

HEADERS = {
    "User-Agent": "DocuMindAIStudio/1.0 (https://documind-ai-assistant-roan.vercel.app; contact@documind.local)"
}

def extract_text_from_pdf(uploaded_file) -> str:
    """Extracts readable text from an uploaded PDF file."""
    reader = PdfReader(uploaded_file)
    pages_text = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            pages_text.append(text)
    return "\n\n".join(pages_text).strip()

def ask_document_assistant(doc_text: str, history: list, question: str, user_image: str = "") -> dict:
    """Answers document/general questions with multi-model Gemini Flash fallback and optional user image."""
    system_instruction = (
        "You are DocuMind AI, an enterprise knowledge assistant. "
        "Provide clear, accurate, well-structured answers in Markdown. "
        "When document context is provided, ground your answer strictly in that context."
    )

    contents = []
    for msg in history[-10:]:
        role = "model" if msg.role == "assistant" else "user"
        contents.append(types.Content(role=role, parts=[types.Part.from_text(text=msg.content)]))

    user_parts = []
    if doc_text:
        user_parts.append(
            types.Part.from_text(
                text=f"Reference Document Content:\n\"\"\"\n{doc_text[:30000]}\n\"\"\"\n\nUser Question: {question}"
            )
        )
    else:
        user_parts.append(types.Part.from_text(text=question))

    if user_image and user_image.startswith("data:") and ";base64," in user_image:
        header, b64_data = user_image.split(";base64,", 1)
        mime_type = header.replace("data:", "") or "image/png"
        user_parts.append(
            types.Part.from_bytes(data=base64.b64decode(b64_data), mime_type=mime_type)
        )

    contents.append(types.Content(role="user", parts=user_parts))

    models_to_try = ["gemini-3.8-flash", "gemini-2.5-flash"]
    last_error = None
    for model_name in models_to_try:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=types.GenerateContentConfig(system_instruction=system_instruction),
            )
            usage = getattr(response, "usage_metadata", None)
            prompt_tokens = getattr(usage, "prompt_token_count", 0) or 0
            completion_tokens = getattr(usage, "candidates_token_count", 0) or 0
            return {
                "answer": response.text or "No response generated.",
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
            }
        except Exception as e:
            last_error = e

    raise RuntimeError(f"Gemini API failed: {last_error}")

def resolve_visual_prompt(history: list, raw_prompt: str) -> str:
    """Resolves pronouns ('him', 'her', 'more of that') and fixes spelling typos via Gemini."""
    clean = re.sub(
        r"^(show me|show|find|search for|give me|get|display|fetch)?\s*(an?|some|other|more|another|different|the)?\s*(image|images|photo|photos|picture|pictures|pic|pics)\s*(of|for|about)?\s*",
        "",
        raw_prompt.strip(),
        flags=re.IGNORECASE,
    ).strip()

    recent_turns = "\n".join(
        f"{m.role}: {m.content[:150]}" for m in history[-6:]
    ) if history else "None"

    for model_name in ["gemini-3.8-flash", "gemini-2.5-flash"]:
        try:
            res = client.models.generate_content(
                model=model_name,
                contents=(
                    f"Conversation history:\n{recent_turns}\n\n"
                    f"Latest image request: \"{raw_prompt}\"\n\n"
                    "Extract the exact, standalone search subject or image description (resolving any pronouns like 'him', 'her', 'it', or 'another one' from history, and fixing any spelling typos such as 'ganndhi' -> 'Gandhi'). "
                    "Return ONLY the clean search phrase (2 to 8 words), nothing else."
                ),
            )
            resolved = (res.text or "").strip().strip('"').strip("'")
            if resolved:
                return resolved
        except Exception:
            continue

    return clean or raw_prompt.strip()

def generate_ai_image(prompt: str, history: list = None) -> str:
    """Generates an image via Gemini and returns a Base64 data URI."""
    resolved_prompt = resolve_visual_prompt(history or [], prompt)
    response = client.models.generate_content(
        model="gemini-2.5-flash-image",
        contents=resolved_prompt,
        config=types.GenerateContentConfig(
            response_modalities=["IMAGE"],
            image_config=types.ImageConfig(aspect_ratio="16:9"),
        ),
    )
    for part in response.parts:
        if part.inline_data:
            b64 = base64.b64encode(part.inline_data.data).decode("utf-8")
            mime = part.inline_data.mime_type or "image/png"
            return f"data:{mime};base64,{b64}"
    raise ValueError("Gemini did not return an image for this prompt.")

def search_web_image(query: str, history: list = None) -> dict:
    """Context-aware web image search that resolves pronouns/typos and skips already-shown URLs."""
    history = history or []
    clean_query = resolve_visual_prompt(history, query)
    seen_urls = {m.image_url for m in history if getattr(m, "image_url", None)}

    # 1. Unsplash API (returns up to 10 results so follow-ups pick fresh unseen photos)
    unsplash_key = os.environ.get("UNSPLASH_CLIENT_ID")
    if unsplash_key:
        try:
            res = requests.get(
                "https://api.unsplash.com/search/photos",
                params={"query": clean_query, "per_page": 10, "client_id": unsplash_key},
                timeout=10,
            )
            if res.status_code == 200:
                for photo in res.json().get("results", []):
                    url = photo["urls"]["regular"]
                    if url not in seen_urls:
                        return {
                            "url": url,
                            "resolved_subject": clean_query,
                            "credit": f"Photo by {photo['user']['name']} on Unsplash",
                        }
        except Exception:
            pass

    # 2. English Wikipedia PageImages API (great for the primary portrait/topic image)
    try:
        wp_res = requests.get(
            "https://en.wikipedia.org/w/api.php",
            params={
                "action": "query",
                "generator": "search",
                "gsrsearch": clean_query,
                "gsrlimit": 5,
                "prop": "pageimages",
                "pithumbsize": 1000,
                "format": "json",
            },
            headers=HEADERS,
            timeout=10,
        )
        if wp_res.status_code == 200:
            pages = wp_res.json().get("query", {}).get("pages", {})
            sorted_pages = sorted(pages.values(), key=lambda p: p.get("index", 999))
            for page in sorted_pages:
                thumb = page.get("thumbnail", {}).get("source")
                if thumb and thumb not in seen_urls:
                    return {
                        "url": thumb,
                        "resolved_subject": clean_query,
                        "credit": f"Wikipedia · {page.get('title', clean_query)}",
                    }
    except Exception:
        pass

    # 3. Wikimedia Commons Search (returns up to 10 distinct photos so "other images" works!)
    try:
        wiki_res = requests.get(
            "https://commons.wikimedia.org/w/api.php",
            params={
                "action": "query",
                "generator": "search",
                "gsrsearch": f"filetype:bitmap {clean_query}",
                "gsrnamespace": 6,
                "gsrlimit": 10,
                "prop": "imageinfo",
                "iiprop": "url",
                "iiurlwidth": 1024,
                "format": "json",
            },
            headers=HEADERS,
            timeout=10,
        )
        if wiki_res.status_code == 200:
            pages = wiki_res.json().get("query", {}).get("pages", {})
            sorted_pages = sorted(pages.values(), key=lambda p: p.get("index", 999))
            for page in sorted_pages:
                info = page.get("imageinfo", [{}])[0]
                img_url = info.get("thumburl") or info.get("url")
                if img_url and img_url not in seen_urls:
                    return {
                        "url": img_url,
                        "resolved_subject": clean_query,
                        "credit": f"Wikimedia Commons · {page.get('title', '').replace('File:', '')}",
                    }
    except Exception:
        pass

    raise ValueError(
        f"No additional web images found for '{clean_query}'. Try 'Create Image' mode to generate a custom visual!"
    )