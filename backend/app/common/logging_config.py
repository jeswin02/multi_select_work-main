import logging


def configure_logging(level: str = "INFO") -> logging.Logger:
    """Configure root logging format and return the application logger."""
    logging.basicConfig(
        level=level.upper(),
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    )
    return logging.getLogger("ruleflow.ai")
