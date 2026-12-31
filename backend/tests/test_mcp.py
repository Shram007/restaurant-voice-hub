import io
import json

from backend import mcp_server
from backend.mcp_server import TOOLS, handle_request

FIVE_TOOLS = {"menu_search", "order_create_or_update", "get_eta", "order_confirm", "handoff_to_human"}


def test_handshake_and_tool_list():
    assert handle_request({"id": 1, "method": "initialize"})["result"]["serverInfo"]["name"] == "restaurant-voice-hub"
    assert {t["name"] for t in handle_request({"id": 2, "method": "tools/list"})["result"]["tools"]} == FIVE_TOOLS
    assert set(TOOLS) == FIVE_TOOLS


def test_unknown_method_is_an_error_and_notifications_get_no_answer():
    assert handle_request({"id": 3, "method": "nope"})["error"]["code"] == -32601
    assert handle_request({"method": "notifications/initialized"}) is None


def test_stdout_carries_only_json_rpc_even_when_the_database_fails(db, monkeypatch, capsys):
    db.broken.add(("menu_items", "select"))
    call = {"id": 4, "method": "tools/call", "params": {"name": "menu_search", "arguments": {}}}
    monkeypatch.setattr("sys.stdin", io.StringIO(json.dumps(call) + "\nnot json\n"))
    mcp_server.run_stdio()
    answers = [json.loads(line) for line in capsys.readouterr().out.splitlines()]
    assert answers[0]["result"]["isError"] is True
    assert answers[1]["error"]["code"] == -32700
