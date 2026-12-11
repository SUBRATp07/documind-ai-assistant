import base64
import os
import re
from urllib.parse import quote
import requests
from pypdf import PdfReader
from google import genai
from google.genai import types

client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))

HEADERS = {
    "User-Agent": "SubratAIStudio/1.0 (https://documind-ai-assistant-roan.vercel.app; contact@subratai.local)"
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
    """Answers document/general questions as Subrat AI with multi-model fallback and optional user image."""
    system_instruction = (
        "You are Subrat AI, an intelligent multimodal knowledge assistant created by Subrat. "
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

    models_to_try = ["gemini-3.8-flash", "gemini-3.5-flash-lite"]
    errors = []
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
            errors.append(f"{model_name}: {e}")

    raise RuntimeError(" | ".join(errors))

def resolve_visual_prompt(history: list, raw_prompt: str) -> str:
    """Resolves pronouns ('him', 'her', 'more of that') and fixes spelling typos."""
    clean = re.sub(
        r"^(show me|show|find|search for|give me|get|display|fetch|create|generate)?\s*(an?|some|other|more|another|different|the)?\s*(image|images|photo|photos|picture|pictures|pic|pics)\s*(of|for|about)?\s*",
        "",
        raw_prompt.strip(),
        flags=re.IGNORECASE,
    ).strip()

    recent_turns = "\n".join(
        f"{m.role}: {m.content[:150]}" for m in history[-6:]
    ) if history else "None"

    for model_name in ["gemini-3.8-flash", "gemini-3.5-flash-lite"]:
        try:
            res = client.models.generate_content(
                model=model_name,
                contents=(
                    f"Conversation history:\n{recent_turns}\n\n"
                    f"Latest image request: \"{raw_prompt}\"\n\n"
                    "Extract the exact, standalone search subject or image description (resolving any pronouns like 'him', 'her', 'it', or 'another one' from history, and fixing any spelling typos such as 'ganndhi' -> 'Gandhi' or 'throughing' -> 'throwing'). "
                    "Return ONLY the clean phrase (2 to 12 words), nothing else."
                ),
            )
            resolved = (res.text or "").strip().strip('"').strip("'")
            if resolved:
                return resolved
        except Exception:
            continue

    return clean or raw_prompt.strip()

def generate_ai_image(prompt: str, history: list = None) -> str:
    """Generates an image for Subrat AI using Hugging Face Inference Providers with detailed diagnostics."""
    resolved_prompt = resolve_visual_prompt(history or [], prompt)
    errors = []

    # 1. Hugging Face Free Inference Providers (FLUX.1-schnell -> SDXL fallback)
    hf_token = os.environ.get("HF_TOKEN", "").strip()
    if hf_token:
        hf_models = [
            "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell",
            "https://router.huggingface.co/hf-inference/models/stabilityai/stable-diffusion-xl-base-1.0",
        ]
        for model_url in hf_models:
            try:
                hf_res = requests.post(
                    model_url,
                    headers={"Authorization": f"Bearer {hf_token}"},
                    json={"inputs": resolved_prompt},
                    timeout=25,
                )
                if hf_res.status_code == 200 and hf_res.headers.get("content-type", "").startswith("image/"):
                    b64 = base64.b64encode(hf_res.content).decode("utf-8")
                    mime = hf_res.headers["content-type"].split(";")[0]
                    return f"data:{mime};base64,{b64}"
                errors.append(
                    f"HF {model_url.split('/')[-1]} ({hf_res.status_code}): {hf_res.text[:140]}"
                )
            except Exception as e:
                errors.append(f"HF request failed: {e}")
    else:
        errors.append("HF_TOKEN is missing or empty in Render Environment Variables")

    # 2. Gemini native image model (active if billing is linked to GEMINI_API_KEY)
    try:
        response = client.models.generate_content(
            model="gemini-3.1-flash-lite-image",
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
    except Exception as e:
        errors.append(f"Gemini image unavailable: {str(e)[:90]}")

    # 3. Authenticated Pollinations API (if POLLINATIONS_API_KEY is set)
    encoded_prompt = quote(resolved_prompt)
    poll_key = os.environ.get("POLLINATIONS_API_KEY", "").strip()
    if poll_key:
        try:
            img_res = requests.get(
                f"https://gen.pollinations.ai/image/{encoded_prompt}?width=1024&height=576&nologo=true&model=flux",
                headers={**HEADERS, "Authorization": f"Bearer {poll_key}"},
                timeout=20,
            )
            if img_res.status_code == 200 and img_res.headers.get("content-type", "").startswith("image/"):
                b64 = base64.b64encode(img_res.content).decode("utf-8")
                mime = img_res.headers.get("content-type", "image/jpeg").split(";")[0]
                return f"data:{mime};base64,{b64}"
            errors.append(f"Pollinations ({img_res.status_code}): {img_res.text[:100]}")
        except Exception as e:
            errors.append(f"Pollinations failed: {e}")

    raise ValueError(" | ".join(errors))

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

    # 2. English Wikipedia PageImages API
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

    # 3. Wikimedia Commons Search (returns up to 10 distinct photos so "other images" works)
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