"""Runs shared/tool-cases.json over HTTP and through the MCP server. Both must agree."""
import json

import pytest

from backend.mcp_server import handle_request
from backend.tests.conftest import SHARED


def over_http(client, tool, args):
    path = f"/tool/{tool}"
    response = client.get(path, params=args) if tool == "menu_search" else client.post(path, json=args)
    body = response.json()
    return (body, None) if response.status_code == 200 else (None, body["detail"])


def over_mcp(_client, tool, args):
    params = {"name": tool, "arguments": args}
    result = handle_request({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": params})["result"]
    text = result["content"][0]["text"]
    return (None, text) if result["isError"] else (json.loads(text), None)


def summary(result):
    """Search results are compared by id."""
    if "matches" not in result:
        return result
    return {
        "match_ids": [m["item_id"] for m in result["matches"]],
        "unavailable_ids": [m["item_id"] for m in result["matches"] if not m["availability"]],
        "faq_ids": [f["id"] for f in result["faqs"]],
    }


@pytest.mark.parametrize("call", [over_http, over_mcp])
@pytest.mark.parametrize("case", SHARED["cases"], ids=lambda case: case["name"])
def test_shared_case(client, call, case):
    order_id = None
    for step in case["steps"]:
        args = {key: order_id if value == "$order" else value for key, value in step["args"].items()}
        result, error = call(client, step["tool"], args)
        assert error == step.get("error")
        if result is None:
            continue
        order_id = result.get("order_id", order_id)
        actual = summary(result)
        expected = step["expect"]
        assert {key: actual[key] for key in expected} == expected
