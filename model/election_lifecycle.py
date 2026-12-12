"""Time-aware project lifecycle; publication rules are not a legal opinion."""
from datetime import datetime


def _time(value):
    result = datetime.fromisoformat(value)
    if result.tzinfo is None or result.utcoffset() is None:
        raise ValueError("Lifecycle timestamps require a timezone")
    return result


def lifecycle(config, now):
    if now.tzinfo is None or now.utcoffset() is None:
        raise ValueError("Lifecycle evaluation requires a timezone")
    if config.get("lifecycle_override") in ("archived", "future_research"):
        return config["lifecycle_override"]
    start = _time(config["publication_pause_start"])
    end = _time(config["publication_pause_end"])
    completed = _time(config["election_completed_at"])
    if not start < end <= completed:
        raise ValueError("Inconsistent election lifecycle dates")
    if now >= completed:
        return "completed"
    if start <= now < completed:
        return "publication_pause"
    return "pre_election"


def snapshot_category(snapshot, config):
    """Classify without editing immutable archive objects."""
    stamp = _time(snapshot["generated_at"])
    if stamp >= _time(config["election_completed_at"]):
        return "post_election_generated"
    if stamp >= _time(config["publication_pause_start"]):
        return "publication_pause_generated"
    return "pre_election"
