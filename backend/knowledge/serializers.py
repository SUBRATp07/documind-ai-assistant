from rest_framework import serializers
from .models import Document, ChatSession, Message, UserMemory


class DocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Document
        fields = ("id", "title", "file_type", "word_count", "created_at")


class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = (
            "id",
            "role",
            "content",
            "image_url",
            "image_source",
            "prompt_tokens",
            "completion_tokens",
            "created_at",
        )


class ChatSessionSerializer(serializers.ModelSerializer):
    document_title = serializers.CharField(source="document.title", read_only=True, default="General Chat")

    class Meta:
        model = ChatSession
        fields = ("id", "title", "document", "document_title", "created_at")


class ChatSessionDetailSerializer(ChatSessionSerializer):
    messages = MessageSerializer(many=True, read_only=True)

    class Meta(ChatSessionSerializer.Meta):
        fields = ChatSessionSerializer.Meta.fields + ("messages",)


class UserMemorySerializer(serializers.ModelSerializer):
    class Meta:
        model = UserMemory
        fields = ("id", "fact", "created_at")