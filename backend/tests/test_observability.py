"""Tests for structured observability utilities."""
import json

import pytest

from backend.observability import log_info, trace_tool


def test_trace_tool_logs_success(capsys):
    @trace_tool("test_tool")
    def my_tool():
        return {"status": "ok"}

    my_tool()
    captured = capsys.readouterr()
    lines = [line for line in captured.err.strip().splitlines() if line]
    events = [json.loads(line)["event"] for line in lines]
    assert "tool_invoked" in events
    assert "tool_success" in events


def test_trace_tool_logs_error(capsys):
    @trace_tool("failing_tool")
    def bad_tool():
        raise ValueError("boom")

    with pytest.raises(ValueError):
        bad_tool()

    captured = capsys.readouterr()
    lines = [line for line in captured.err.strip().splitlines() if line]
    records = [json.loads(line) for line in lines]
    events = [r["event"] for r in records]
    assert "tool_error" in events
    error_line = next(r for r in records if r["event"] == "tool_error")
    assert error_line["error"] == "boom"
    assert "latency_ms" in error_line


def test_log_info_is_valid_json(capsys):
    log_info("test_event", foo="bar", count=42)
    captured = capsys.readouterr()
    record = json.loads(captured.err.strip())
    assert record["event"] == "test_event"
    assert record["foo"] == "bar"
    assert record["level"] == "INFO"
