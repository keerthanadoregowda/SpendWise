"""Application settings, loaded from environment variables (never hardcoded)."""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg2://spendwise:spendwise@localhost:5432/spendwise"
    secret_key: str = "dev-only-insecure-secret-change-me"
    access_token_expire_minutes: int = 60 * 24
    cors_origins: str = "http://localhost:3000,http://localhost:5173"

    # Demo account (optional). Credentials come from the environment only.
    seed_demo: bool = False
    demo_email: str = "demo@spendwise.app"
    demo_password: str = ""
    demo_name: str = "Demo User"

    @property
    def sqlalchemy_url(self) -> str:
        """Render/Heroku style URLs use postgres:// or postgresql://; normalise to psycopg2."""
        url = self.database_url
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg2://" + url[len(prefix):]
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
