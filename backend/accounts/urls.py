from django.urls import path

from . import views

urlpatterns = [
    path("csrf/", views.csrf_token_view, name="auth-csrf"),
    path("login/", views.login_view, name="auth-login"),
    path("me/", views.current_user_view, name="auth-me"),
    path("logout/", views.logout_view, name="auth-logout"),
]
