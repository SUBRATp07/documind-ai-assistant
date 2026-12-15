from django.urls import path
from .views import (
    DocumentListCreateView,
    DocumentDeleteView,
    UserMemoryListCreateView,
    UserMemoryDeleteView,
    ChatSessionListCreateView,
    ChatSessionDetailView,
    AskQuestionView,
    UsageMetricsView,
)

urlpatterns = [
    path("documents/", DocumentListCreateView.as_view(), name="document-list"),
    path("documents/<uuid:pk>/", DocumentDeleteView.as_view(), name="document-delete"),
    path("memories/", UserMemoryListCreateView.as_view(), name="memory-list"),
    path("memories/<uuid:pk>/", UserMemoryDeleteView.as_view(), name="memory-delete"),
    path("sessions/", ChatSessionListCreateView.as_view(), name="session-list"),
    path("sessions/<uuid:pk>/", ChatSessionDetailView.as_view(), name="session-detail"),
    path("sessions/<uuid:pk>/ask/", AskQuestionView.as_view(), name="session-ask"),
    path("metrics/", UsageMetricsView.as_view(), name="usage-metrics"),
]