from django.contrib.auth.models import User
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from .serializers import RegisterSerializer

class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = [permissions.AllowAny]
    serializer_class = RegisterSerializer

class DemoLoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        demo_user, _ = User.objects.get_or_create(
            username="demo_client",
            defaults={"email": "demo@example.com"},
        )
        if not demo_user.has_usable_password():
            demo_user.set_password("DemoPass123!")
            demo_user.save()

        refresh = RefreshToken.for_user(demo_user)
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "username": demo_user.username,
            },
            status=status.HTTP_200_OK,
        )