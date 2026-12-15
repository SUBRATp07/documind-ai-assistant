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

TEXT_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash"]


def extract_text_from_pdf(uploaded_file) -> str:
    """Extracts readable text from an uploaded PDF file."""
    reader = PdfReader(uploaded_file)
    pages_text = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            pages_text.append(text)
    return "\n\n".join(pages_text).strip()


def detect_chat_intent(question: str, has_image: bool = False, has_history_image: bool = False) -> str:
    """Routes a single unified chat input into 'generate_image', 'search_image', or 'chat'."""
    q = question.strip()

    # 1. Explicit web photo search phrases
    if re.search(
        r"\b(find|search|show me|look up|get)\b.*\b(real|actual|web|google|wikipedia)?\s*(photo|photos|picture|pictures|pic|pics|image|images)\b",
        q,
        re.IGNORECASE,
    ) and not re.search(r"\b(generate|create|draw|paint|render|ai|make)\b", q, re.IGNORECASE):
        return "search_image"

    # 2. Explicit AI image creation
    if re.search(
        r"\b(generate|create|draw|paint|render|design|imagine)\b.*\b(image|photo|picture|pic|art|illustration|wallpaper|logo|portrait)\b",
        q,
        re.IGNORECASE,
    ):
        return "generate_image"

    # 3. Image editing (either newly uploaded image or follow-up edit on the last chat image)
    if (has_image or has_history_image) and re.search(
        r"\b(make this|now make|edit|put him|put her|put me|stand with|change the background|change background|wear|wearing|replace|turn him|turn her|turn this)\b",
        q,
        re.IGNORECASE,
    ):
        return "generate_image"

    return "chat"


def _build_chat_payload(doc_text: str, history: list, question: str, user_image: str = ""):
    system_instruction = (
        "You are Subrat AI, an intelligent multimodal knowledge assistant created by Subrat. "
        "Provide clear, accurate, well-structured answers in Markdown. "
        "When reference documents or user memory notes are provided, use them naturally and accurately to answer the user's question."
    )

    contents = []
    for msg in history[-10:]:
        role = "model" if msg.role == "assistant" else "user"
        contents.append(types.Content(role=role, parts=[types.Part.from_text(text=msg.content)]))

    user_parts = []
    if doc_text:
        user_parts.append(
            types.Part.from_text(
                text=f"Reference Context & User Memory:\n\"\"\"\n{doc_text[:30000]}\n\"\"\"\n\nUser Question: {question}"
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
    return system_instruction, contents


def ask_document_assistant(doc_text: str, history: list, question: str, user_image: str = "") -> dict:
    """Answers document/general questions as Subrat AI with multi-model fallback."""
    system_instruction, contents = _build_chat_payload(doc_text, history, question, user_image)
    errors = []
    for model_name in TEXT_MODELS:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=types.GenerateContentConfig(system_instruction=system_instruction),
            )
            usage = getattr(response, "usage_metadata", None)
            return {
                "answer": response.text or "No response generated.",
                "prompt_tokens": getattr(usage, "prompt_token_count", 0) or 0,
                "completion_tokens": getattr(usage, "candidates_token_count", 0) or 0,
            }
        except Exception as e:
            errors.append(f"{model_name}: {e}")

    raise RuntimeError(" | ".join(errors))


def stream_document_assistant(doc_text: str, history: list, question: str, user_image: str = ""):
    """Yields text chunks from Gemini and ends with a usage tuple ('__USAGE__', prompt_tok, comp_tok)."""
    system_instruction, contents = _build_chat_payload(doc_text, history, question, user_image)
    errors = []
    for model_name in TEXT_MODELS:
        try:
            stream = client.models.generate_content_stream(
                model=model_name,
                contents=contents,
                config=types.GenerateContentConfig(system_instruction=system_instruction),
            )
            prompt_tokens = 0
            completion_tokens = 0
            for chunk in stream:
                usage = getattr(chunk, "usage_metadata", None)
                if usage:
                    prompt_tokens = getattr(usage, "prompt_token_count", prompt_tokens) or prompt_tokens
                    completion_tokens = getattr(usage, "candidates_token_count", completion_tokens) or completion_tokens
                if chunk.text:
                    yield ("chunk", chunk.text)
            yield ("usage", prompt_tokens, completion_tokens)
            return
        except Exception as e:
            errors.append(f"{model_name}: {e}")

    raise RuntimeError(" | ".join(errors))


def extract_user_memory(question: str) -> str:
    """Extracts a concise personal fact if the user shared something worth remembering long-term."""
    if len(question.strip()) < 8 or question.strip().endswith("?"):
        return ""
    if not re.search(
        r"\b(my |i am |i'm |remember|is my|she is|he is|lives in|works at|born on|birthday|favorite|call me)\b",
        question,
        re.IGNORECASE,
    ):
        return ""

    for model_name in TEXT_MODELS:
        try:
            res = client.models.generate_content(
                model=model_name,
                contents=(
                    f"User message: \"{question}\"\n\n"
                    "If this message contains a factual personal detail, relationship, preference, or name "
                    "worth remembering for future conversations, rewrite it as one concise third-person fact "
                    "(e.g., 'Soumika is Subrat's close friend.'). "
                    "If it does NOT contain a memorable personal fact, reply with ONLY: NONE"
                ),
            )
            fact = (res.text or "").strip().strip('"')
            if fact and fact.upper() != "NONE" and len(fact) <= 220:
                return fact
            return ""
        except Exception:
            continue
    return ""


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

    for model_name in TEXT_MODELS:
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


def _describe_subject_with_edit(user_image: str, edit_instruction: str) -> str:
    """Uses Gemini Vision to blend an uploaded subject description with the requested edit."""
    if not (user_image and user_image.startswith("data:") and ";base64," in user_image):
        return edit_instruction

    header, b64_data = user_image.split(";base64,", 1)
    mime_type = header.replace("data:", "") or "image/png"
    img_part = types.Part.from_bytes(data=base64.b64decode(b64_data), mime_type=mime_type)

    for model_name in TEXT_MODELS:
        try:
            res = client.models.generate_content(
                model=model_name,
                contents=[
                    img_part,
                    (
                        f"User edit instruction: \"{edit_instruction}\"\n\n"
                        "Write a single, detailed, photorealistic image-generation prompt (25-45 words) "
                        "that accurately describes the exact person/subject from the uploaded photo "
                        "(age, ethnicity, hair, facial features, clothing) combined naturally with the requested scene or edit. "
                        "Return ONLY the prompt text."
                    ),
                ],
            )
            blended = (res.text or "").strip().strip('"')
            if blended:
                return blended
        except Exception:
            continue

    return edit_instruction


def generate_ai_image(prompt: str, history: list = None, user_image: str = "") -> str:
    """Generates or edits a watermark-free image for Subrat AI with face-preserving reference support."""
    has_ref_image = bool(
        user_image and user_image.startswith("data:") and ";base64," in user_image
    )
    resolved_prompt = (
        prompt.strip()
        if has_ref_image
        else resolve_visual_prompt(history or [], prompt)
    )
    errors = []

    # 1. Cloudflare Workers AI Free Tier (Primary — fast & watermark-free)
    cf_account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
    cf_token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
    if cf_account and cf_token:
        cf_headers = {"Authorization": f"Bearer {cf_token}"}

        # 1A. Face/subject-preserving image editing via FLUX.2 [klein] 4B when reference image exists
        if has_ref_image:
            try:
                header, b64_data = user_image.split(";base64,", 1)
                mime_type = header.replace("data:", "") or "image/png"
                ext = mime_type.split("/")[-1] or "png"
                img_bytes = base64.b64decode(b64_data)

                normalized_edit = re.sub(
                    r"\b(him|her|this person|the person)\b",
                    "the person from input_image_0",
                    resolved_prompt,
                    flags=re.IGNORECASE,
                )
                edit_prompt = (
                    f"Keep the exact facial features, identity, and likeness of the person in input_image_0. "
                    f"{normalized_edit}. Photorealistic, natural lighting, high detail."
                )
                cf_edit_res = requests.post(
                    f"https://api.cloudflare.com/client/v4/accounts/{cf_account}/ai/run/@cf/black-forest-labs/flux-2-klein-4b",
                    headers=cf_headers,
                    files={
                        "input_image_0": (f"reference.{ext}", img_bytes, mime_type),
                    },
                    data={
                        "prompt": edit_prompt,
                        "width": "1024",
                        "height": "576",
                    },
                    timeout=15,
                )
                if cf_edit_res.status_code == 200:
                    ct = cf_edit_res.headers.get("content-type", "")
                    if ct.startswith("image/"):
                        b64 = base64.b64encode(cf_edit_res.content).decode("utf-8")
                        return f"data:{ct.split(';')[0]};base64,{b64}"
                    data = cf_edit_res.json()
                    b64_img = data.get("result", {}).get("image")
                    if b64_img:
                        return f"data:image/png;base64,{b64_img}"
                errors.append(
                    f"Cloudflare flux-2-klein ({cf_edit_res.status_code}): {cf_edit_res.text[:140]}"
                )
            except Exception as e:
                errors.append(f"Cloudflare flux-2-klein error: {e}")

        # 1B. Fast text-to-image (or fallback if reference edit fails) via FLUX.1-schnell
        try:
            fallback_prompt = (
                _describe_subject_with_edit(user_image, prompt)
                if has_ref_image
                else resolved_prompt
            )
            cf_res = requests.post(
                f"https://api.cloudflare.com/client/v4/accounts/{cf_account}/ai/run/@cf/black-forest-labs/flux-1-schnell",
                headers=cf_headers,
                json={"prompt": fallback_prompt, "steps": 4},
                timeout=10,
            )
            if cf_res.status_code == 200:
                ct = cf_res.headers.get("content-type", "")
                if ct.startswith("image/"):
                    b64 = base64.b64encode(cf_res.content).decode("utf-8")
                    return f"data:{ct.split(';')[0]};base64,{b64}"
                data = cf_res.json()
                b64_img = data.get("result", {}).get("image")
                if b64_img:
                    return f"data:image/png;base64,{b64_img}"
            errors.append(f"Cloudflare flux-1 ({cf_res.status_code}): {cf_res.text[:120]}")
        except Exception as e:
            errors.append(f"Cloudflare flux-1 error: {e}")
    else:
        errors.append("CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN missing on Render")

    # 2. Gemini native image model (active if billing is linked to GEMINI_API_KEY)
    try:
        contents = [resolved_prompt]
        if has_ref_image:
            header, b64_data = user_image.split(";base64,", 1)
            mime_type = header.replace("data:", "") or "image/png"
            contents = [
                types.Part.from_bytes(data=base64.b64decode(b64_data), mime_type=mime_type),
                resolved_prompt,
            ]
        response = client.models.generate_content(
            model="gemini-3.1-flash-image",
            contents=contents,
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
        errors.append(f"Gemini image: {str(e)[:80]}")

    # 3. Pollinations.ai Flux fallback
    encoded_prompt = quote(resolved_prompt)
    poll_key = os.environ.get("POLLINATIONS_API_KEY", "").strip()
    poll_headers = dict(HEADERS)
    if poll_key:
        poll_headers["Authorization"] = f"Bearer {poll_key}"
        poll_url = f"https://gen.pollinations.ai/image/{encoded_prompt}?width=1024&height=576&nologo=true&model=flux"
    else:
        poll_url = f"https://image.pollinations.ai/prompt/{encoded_prompt}?width=1024&height=576&nologo=true"

    try:
        img_res = requests.get(poll_url, headers=poll_headers, timeout=10)
        if img_res.status_code == 200 and img_res.headers.get("content-type", "").startswith("image/"):
            b64 = base64.b64encode(img_res.content).decode("utf-8")
            mime = img_res.headers.get("content-type", "image/jpeg").split(";")[0]
            return f"data:{mime};base64,{b64}"
        errors.append(f"Pollinations ({img_res.status_code})")
    except Exception as e:
        errors.append(f"Pollinations error: {e}")

    raise ValueError(" | ".join(errors))


def search_web_image(query: str, history: list = None) -> dict:
    """Context-aware web image search that resolves pronouns/typos and skips already-shown URLs."""
    history = history or []
    clean_query = resolve_visual_prompt(history, query)
    seen_urls = {m.image_url for m in history if getattr(m, "image_url", None)}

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
        f"No additional web images found for '{clean_query}'. Try generating a custom visual instead!"
    )