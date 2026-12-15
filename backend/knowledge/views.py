from datetime import timedelta
import logging
import re
from django.utils import timezone
from django.db.models import Sum, Count
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser

from .models import Document, ChatSession, Message
from .serializers import (
    DocumentSerializer,
    ChatSessionSerializer,
    ChatSessionDetailSerializer,
    MessageSerializer,
)
from .services import (
    extract_text_from_pdf,
    ask_document_assistant,
    generate_ai_image,
    search_web_image,
)

logger = logging.getLogger(__name__)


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
    def post(self, request, pk):
        session = get_object_or_404(ChatSession, id=pk, user=request.user)
        question = request.data.get("question", "").strip()
        mode = request.data.get("mode", "chat")  # "chat" | "generate_image" | "search_image"
        user_image = request.data.get("user_image", "").strip()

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

        # Carry forward the latest uploaded or generated image in this chat for follow-up edits
        effective_image = user_image
        if not effective_image and (
            mode == "generate_image"
            or re.search(
                r"\b(him|her|this person|the person|same person|now make|put him|put her|edit it|change the background|make it)\b",
                display_question,
                re.IGNORECASE,
            )
        ):
            for prev_msg in reversed(history):
                if getattr(prev_msg, "image_url", None) and prev_msg.image_url.startswith("data:"):
                    effective_image = prev_msg.image_url
                    break

        is_image_edit = bool(
            effective_image
            and re.search(
                r"\b(make this|now make|edit|generate|create|put him|put her|put me|stand with|change background|change the background|replace|make it)\b",
                display_question,
                re.IGNORECASE,
            )
        )

        effective_mode = "generate_image" if (mode == "generate_image" or is_image_edit) else mode

        try:
            if effective_mode == "generate_image":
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
            elif effective_mode == "search_image":
                web_img = search_web_image(display_question, history=history)
                subject = web_img.get("resolved_subject", display_question)
                assistant_msg = Message.objects.create(
                    session=session,
                    role="assistant",
                    content=f"Web image match for **{subject}** · _{web_img['credit']}_",
                    image_url=web_img["url"],
                    image_source="web",
                )
            else:
                doc_text = session.document.extracted_text if session.document else ""

                # Cross-session memory: pull saved notes & recent user messages across past chats
                if not doc_text:
                    saved_notes = Document.objects.filter(user=request.user).order_by("-created_at")[:5]
                    notes_context = "\n\n".join(
                        f"[Saved Note: {d.title}]\n{d.extracted_text[:4000]}" for d in saved_notes
                    )

                    past_msgs = (
                        Message.objects.filter(session__user=request.user, role="user")
                        .exclude(session=session)
                        .order_by("-created_at")[:30]
                    )
                    past_facts = "\n".join(f"- {m.content[:250]}" for m in reversed(past_msgs))

                    memory_blocks = []
                    if notes_context:
                        memory_blocks.append(f"User's Saved Knowledge Base:\n{notes_context}")
                    if past_facts:
                        memory_blocks.append(f"Facts & Messages from User's Previous Chats:\n{past_facts}")
                    doc_text = "\n\n".join(memory_blocks)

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
        except Exception as e:
            logger.exception("AskQuestionView failed (mode=%s): %s", effective_mode, e)
            friendly_messages = {
                "generate_image": "Subrat AI couldn't generate that image right now. Please try again in a moment.",
                "search_image": "No matching web images were found for that query. Try a different description or use Create Image.",
                "chat": "Subrat AI is temporarily busy handling requests. Please try again in a few seconds.",
            }
            return Response(
                {"error": friendly_messages.get(effective_mode, "Something went wrong. Please try again.")},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(
            {
                "user_message": MessageSerializer(user_msg).data,
                "assistant_message": MessageSerializer(assistant_msg).data,
            },
            status=status.HTTP_201_CREATED,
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