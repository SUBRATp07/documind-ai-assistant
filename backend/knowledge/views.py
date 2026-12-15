from datetime import timedelta
import json
import logging
from django.http import StreamingHttpResponse
from django.utils import timezone
from django.db.models import Sum, Count
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser

from .models import Document, ChatSession, Message, UserMemory
from .serializers import (
    DocumentSerializer,
    ChatSessionSerializer,
    ChatSessionDetailSerializer,
    MessageSerializer,
    UserMemorySerializer,
)
from .services import (
    extract_text_from_pdf,
    detect_chat_intent,
    ask_document_assistant,
    stream_document_assistant,
    extract_user_memory,
    generate_ai_image,
    search_web_image,
)

logger = logging.getLogger(__name__)


def _build_memory_and_doc_context(user, session) -> str:
    """Combines attached document text or cross-session UserMemory + saved notes + recent chat facts."""
    if session.document:
        return session.document.extracted_text

    blocks = []
    memories = UserMemory.objects.filter(user=user)[:30]
    if memories:
        mem_lines = "\n".join(f"- {m.fact}" for m in memories)
        blocks.append(f"Saved User Memories:\n{mem_lines}")

    saved_notes = Document.objects.filter(user=user).order_by("-created_at")[:5]
    if saved_notes:
        notes_context = "\n\n".join(
            f"[Saved Note: {d.title}]\n{d.extracted_text[:4000]}" for d in saved_notes
        )
        blocks.append(f"User's Saved Knowledge Base:\n{notes_context}")

    past_msgs = (
        Message.objects.filter(session__user=user, role="user")
        .exclude(session=session)
        .order_by("-created_at")[:25]
    )
    if past_msgs:
        past_facts = "\n".join(f"- {m.content[:220]}" for m in reversed(past_msgs))
        blocks.append(f"Recent Messages from User's Previous Chats:\n{past_facts}")

    return "\n\n".join(blocks)


def _save_extracted_memory(user, question: str):
    """Extracts and deduplicates memorable personal facts from user messages."""
    try:
        fact = extract_user_memory(question)
        if fact and not UserMemory.objects.filter(user=user, fact__iexact=fact).exists():
            UserMemory.objects.create(user=user, fact=fact)
    except Exception as e:
        logger.debug("Memory extraction skipped: %s", e)


class DocumentListCreateView(generics.ListCreateAPIView):
    serializer_class = DocumentSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        return Document.objects.filter(user=self.request.user).order_by("-created_at")

    def create(self, request, *args, **kwargs):
        uploaded_file = request.FILES.get("file")
        raw_text = request.data.get("text", "").strip()
        title = request.data.get("title", "").strip()

        if uploaded_file:
            title = title or uploaded_file.name
            if uploaded_file.name.lower().endswith(".pdf"):
                extracted_text = extract_text_from_pdf(uploaded_file)
                file_type = "pdf"
            else:
                extracted_text = uploaded_file.read().decode("utf-8", errors="ignore")
                file_type = "txt"
        elif raw_text:
            title = title or "Pasted Note"
            extracted_text = raw_text
            file_type = "paste"
        else:
            return Response(
                {"error": "Provide either a PDF/TXT file or raw text."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not extracted_text:
            return Response(
                {"error": "Could not extract any readable text from the document."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        doc = Document.objects.create(
            user=request.user,
            title=title,
            file_type=file_type,
            extracted_text=extracted_text,
            word_count=len(extracted_text.split()),
        )
        return Response(DocumentSerializer(doc).data, status=status.HTTP_201_CREATED)


class DocumentDeleteView(generics.DestroyAPIView):
    def get_queryset(self):
        return Document.objects.filter(user=self.request.user)


class UserMemoryListCreateView(generics.ListCreateAPIView):
    serializer_class = UserMemorySerializer

    def get_queryset(self):
        return UserMemory.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class UserMemoryDeleteView(generics.DestroyAPIView):
    def get_queryset(self):
        return UserMemory.objects.filter(user=self.request.user)


class ChatSessionListCreateView(generics.ListCreateAPIView):
    serializer_class = ChatSessionSerializer

    def get_queryset(self):
        return ChatSession.objects.filter(user=self.request.user).order_by("-created_at")

    def perform_create(self, serializer):
        doc_id = self.request.data.get("document")
        document = None
        if doc_id:
            document = get_object_or_404(Document, id=doc_id, user=self.request.user)
        title = self.request.data.get("title") or (
            f"Chat: {document.title[:30]}" if document else "New Conversation"
        )
        serializer.save(user=self.request.user, document=document, title=title)


class ChatSessionDetailView(generics.RetrieveDestroyAPIView):
    serializer_class = ChatSessionDetailSerializer

    def get_queryset(self):
        return ChatSession.objects.filter(user=self.request.user)


class AskQuestionView(APIView):
    """Unified endpoint supporting both non-streaming and streaming (NDJSON) responses."""

    def post(self, request, pk):
        session = get_object_or_404(ChatSession, id=pk, user=request.user)
        question = request.data.get("question", "").strip()
        user_image = request.data.get("user_image", "").strip()
        want_stream = bool(request.data.get("stream", False))

        if not question and not user_image:
            return Response(
                {"error": "Question or image is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        display_question = question or "Analyze this uploaded image"
        user_msg = Message.objects.create(
            session=session,
            role="user",
            content=display_question,
            image_url=user_image or None,
            image_source="upload" if user_image else "",
        )

        if session.messages.count() == 1 and session.title == "New Conversation":
            session.title = display_question[:45]
            session.save()

        history = list(session.messages.exclude(id=user_msg.id).order_by("created_at"))

        latest_history_image = ""
        for prev_msg in reversed(history):
            if getattr(prev_msg, "image_url", None) and prev_msg.image_url.startswith("data:"):
                latest_history_image = prev_msg.image_url
                break

        intent = detect_chat_intent(
            display_question,
            has_image=bool(user_image),
            has_history_image=bool(latest_history_image),
        )
        effective_image = user_image or (latest_history_image if intent == "generate_image" else "")

        # 1. Image Generation / Follow-up Face-Preserving Edit
        if intent == "generate_image":
            try:
                img_data_uri = generate_ai_image(
                    display_question, history=history, user_image=effective_image
                )
                assistant_msg = Message.objects.create(
                    session=session,
                    role="assistant",
                    content=f"Generated by **Subrat** for **{display_question}**",
                    image_url=img_data_uri,
                    image_source="subrat",
                )
                return Response(
                    {
                        "user_message": MessageSerializer(user_msg).data,
                        "assistant_message": MessageSerializer(assistant_msg).data,
                    },
                    status=status.HTTP_201_CREATED,
                )
            except Exception as e:
                logger.exception("Image generation failed: %s", e)
                return Response(
                    {"error": "Subrat AI couldn't generate that image right now. Please try again in a moment."},
                    status=status.HTTP_502_BAD_GATEWAY,
                )

        # 2. Web Image Search
        if intent == "search_image":
            try:
                web_img = search_web_image(display_question, history=history)
                subject = web_img.get("resolved_subject", display_question)
                assistant_msg = Message.objects.create(
                    session=session,
                    role="assistant",
                    content=f"Web image match for **{subject}** · _{web_img['credit']}_",
                    image_url=web_img["url"],
                    image_source="web",
                )
                return Response(
                    {
                        "user_message": MessageSerializer(user_msg).data,
                        "assistant_message": MessageSerializer(assistant_msg).data,
                    },
                    status=status.HTTP_201_CREATED,
                )
            except Exception as e:
                logger.exception("Web image search failed: %s", e)
                return Response(
                    {"error": "No matching web images were found for that query. Try a different description."},
                    status=status.HTTP_502_BAD_GATEWAY,
                )

        # 3. Document / General Chat (Streaming or Standard)
        doc_text = _build_memory_and_doc_context(request.user, session)

        if want_stream:
            def event_stream():
                yield json.dumps({"type": "user", "message": MessageSerializer(user_msg).data}) + "\n"
                full_answer = []
                prompt_tokens = 0
                completion_tokens = 0
                try:
                    for item in stream_document_assistant(
                        doc_text, history, display_question, user_image=user_image
                    ):
                        if item[0] == "chunk":
                            full_answer.append(item[1])
                            yield json.dumps({"type": "chunk", "text": item[1]}) + "\n"
                        elif item[0] == "usage":
                            prompt_tokens, completion_tokens = item[1], item[2]

                    answer_text = "".join(full_answer) or "No response generated."
                    assistant_msg = Message.objects.create(
                        session=session,
                        role="assistant",
                        content=answer_text,
                        prompt_tokens=prompt_tokens,
                        completion_tokens=completion_tokens,
                    )
                    _save_extracted_memory(request.user, display_question)
                    yield json.dumps(
                        {"type": "done", "message": MessageSerializer(assistant_msg).data}
                    ) + "\n"
                except Exception as e:
                    logger.exception("Streaming chat failed: %s", e)
                    yield json.dumps(
                        {
                            "type": "error",
                            "error": "Subrat AI is temporarily busy handling requests. Please try again in a few seconds.",
                        }
                    ) + "\n"

            response = StreamingHttpResponse(event_stream(), content_type="application/x-ndjson")
            response["Cache-Control"] = "no-cache"
            response["X-Accel-Buffering"] = "no"
            return response

        try:
            ai_result = ask_document_assistant(
                doc_text, history, display_question, user_image=user_image
            )
            assistant_msg = Message.objects.create(
                session=session,
                role="assistant",
                content=ai_result["answer"],
                prompt_tokens=ai_result["prompt_tokens"],
                completion_tokens=ai_result["completion_tokens"],
            )
            _save_extracted_memory(request.user, display_question)
            return Response(
                {
                    "user_message": MessageSerializer(user_msg).data,
                    "assistant_message": MessageSerializer(assistant_msg).data,
                },
                status=status.HTTP_201_CREATED,
            )
        except Exception as e:
            logger.exception("Chat failed: %s", e)
            return Response(
                {"error": "Subrat AI is temporarily busy handling requests. Please try again in a few seconds."},
                status=status.HTTP_502_BAD_GATEWAY,
            )


class UsageMetricsView(APIView):
    def get(self, request):
        user = request.user
        total_docs = Document.objects.filter(user=user).count()
        user_messages = Message.objects.filter(session__user=user)
        total_queries = user_messages.filter(role="user").count()

        token_totals = user_messages.aggregate(
            prompt=Sum("prompt_tokens"),
            completion=Sum("completion_tokens"),
        )
        total_prompt = token_totals["prompt"] or 0
        total_completion = token_totals["completion"] or 0

        seven_days_ago = timezone.now() - timedelta(days=6)
        daily_qs = (
            user_messages.filter(created_at__gte=seven_days_ago)
            .annotate(date=TruncDate("created_at"))
            .values("date")
            .annotate(
                prompt_tokens=Sum("prompt_tokens"),
                completion_tokens=Sum("completion_tokens"),
            )
            .order_by("date")
        )

        daily_usage = [
            {
                "date": str(entry["date"]),
                "tokens": (entry["prompt_tokens"] or 0) + (entry["completion_tokens"] or 0),
            }
            for entry in daily_qs
        ]

        top_docs = (
            Document.objects.filter(user=user)
            .annotate(chat_count=Count("sessions"))
            .values("id", "title", "file_type", "word_count", "chat_count")
            .order_by("-chat_count", "-created_at")[:5]
        )

        return Response(
            {
                "total_documents": total_docs,
                "total_queries": total_queries,
                "total_tokens": total_prompt + total_completion,
                "prompt_tokens": total_prompt,
                "completion_tokens": total_completion,
                "daily_usage": daily_usage,
                "top_documents": list(top_docs),
            }
        )