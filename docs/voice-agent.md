# Connect an ElevenLabs agent

The agent itself lives in your ElevenLabs account. Calls use your plan's minutes.

## 1. Add the five tools

In the agent's settings, add five **webhook** tools. Replace `SERVER` with your server's address. If the server has an `API_KEY`, add an `X-API-Key` header to each tool and store the value as a secret.

| Name | Method and address | Parameters |
| --- | --- | --- |
| `menu_search` | `GET SERVER/tool/menu_search` | `restaurant_id`, `query` |
| `order_create_or_update` | `POST SERVER/tool/order_create_or_update` | `restaurant_id`, `call_id`, `order_id`, `customer_name`, `phone`, `items`, `notes` |
| `get_eta` | `POST SERVER/tool/get_eta` | `restaurant_id`, `order_id` |
| `order_confirm` | `POST SERVER/tool/order_confirm` | `restaurant_id`, `order_id` |
| `handoff_to_human` | `POST SERVER/tool/handoff_to_human` | `restaurant_id`, `call_id`, `reason`, `order_id`, `summary_for_human` |

`items` is a list of `{ "item_id": "…", "quantity": 1, "special_instructions": "no onions" }`. The server's `/docs` page has the exact shape of each request and answer, and `backend/mcp_server.py` has a description for each tool that you can paste in.

## 2. Give it a prompt

A starting point. It hasn't been tuned on real calls.

> You take pickup orders over the phone for a restaurant. Its restaurant_id is `demo_restaurant`. Say at the start that you're an automated assistant.
>
> - Look things up with menu_search before you answer about the menu, prices, hours or anything else. Never offer an item that isn't in the results, or one marked unavailable.
> - As soon as the caller picks something, call order_create_or_update. Keep the order_id it returns and send it with every change. `items` is always the whole order, not only what's new.
> - Before you confirm, you need a name and a phone number. Read back the items and the total from the tool, and wait for a clear yes. Then call order_confirm.
> - You can't check ingredients or allergens. If someone asks about either, or asks for a person, call handoff_to_human, and tell them that you've left a note and that you can't transfer the call.
> - If a tool fails, say that something went wrong. Never say an order is placed unless order_confirm said so.

## 3. Try it

Copy the agent's ID into **Settings** in the dashboard, choose **Live server**, and press **Connect agent** on the Overview page. An agent with authentication turned on won't connect this way: the dashboard supports public agents only.
