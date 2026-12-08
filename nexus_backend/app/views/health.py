from pydantic import BaseModel


class HealthView(BaseModel):
    status: str
    app: str
    environment: str
    database: str
